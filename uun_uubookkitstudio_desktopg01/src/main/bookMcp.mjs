// The tools of the agent for a book (MCP server "book-studio"): reading the book and its sources, and changing it through the same
// operations as the editors (bookModel/edit.mjs) and the same check of uu5string. Everything stays in the project until the author
// publishes; the agent never writes to uuBookKit. `tool()` objects serve Claude in-process and Codex over HTTP (studioMcpHttp).
import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import path from "node:path";
import { readModel } from "./bookStore.mjs";
import { PAGE_STATES } from "./bookModel/schemas.mjs";
import { checkUu5, checkEdit } from "./uu5String.mjs";
import { splitBlocks, lsiGet, lsiSet, languagesOf, wrapLsi } from "../renderer/src/lsi.js";
import { textParts, plainText } from "../renderer/src/textBlocks.js";
import { addAssetFile, assetUrl, imageTag } from "./bookAssets.mjs";
import { figuresForAgent, figureOf } from "./sourceFigures.mjs";
import { listSources, readSource, searchSources, saveSources } from "@uun/uustudio-core/sources";
import { readRules, readGlobalRules, appendRule, appendGlobalRule, writeRules, writeGlobalRules } from "@uun/uustudio-core/rules";
import { parseRules, editItem } from "@uun/uustudio-core/rulesDoc";
import { diagramFromMermaid, withDiagram, readDiagrams } from "@uun/uustudio-core/uubmlDiagram";
import { quoteOf } from "../renderer/src/anchors.js";
import { sectionObjects, parseObjectRef } from "../renderer/src/sectionObjects.js";
import { coverage, pageStatus, sectionStatus, setTranslation } from "../renderer/src/translation.js";
import { readTranslations, recordTranslation, readGlossary, setGlossaryTerm } from "./translations.mjs";
import { readFile } from "node:fs/promises";
import { startDesign, readDesign, patchDesign, setPicture, removePicture, COLOR_MAP, STYLES, MOTIFS } from "./bookLogoDesign.mjs";

export const SERVER = "book-studio";
const text = (t) => ({ content: [{ type: "text", text: typeof t === "string" ? t : JSON.stringify(t, null, 2) }] });
const fail = (t) => ({ content: [{ type: "text", text: t }], isError: true });
const lsi = (v, lang) => (v && typeof v === "object" ? v[lang] ?? Object.values(v).find(Boolean) ?? "" : v ?? "");

/** Tools that change the book: taken away in Plan mode (reading and the rules stay). */
export const WRITE_TOOLS = ["translation_set", "page_name_set", "book_languages_set", "page_add", "page_update", "page_move", "page_remove", "section_add", "section_update", "section_move", "section_remove", "state_set", "visibility_set", "diagram_set", "image_insert", "source_figure_insert", "coverage_set", "logo_set"];
export const writeToolNames = () => WRITE_TOOLS.map((t) => `mcp__${SERVER}__${t}`);
export const RULE_WRITE_TOOLS = ["rules_add", "rules_update"].map((t) => `mcp__${SERVER}__${t}`);

/** The plain text of a uu5string for reading: tags give no stray spaces before punctuation ("overload :" → "overload:"). */
export const readerText = (uu5) => plainText(uu5).replace(/\s+([,.;:!?)\]%])/g, "$1").replace(/([(\[„])\s+/g, "$1");

/** Search / replace in a text: `search` must be found exactly once. */
export function replaceOnce(s, search, replace) {
  const i = s.indexOf(search);
  if (!search || i < 0) throw new Error("`search` was not found in the section (copy it exactly from section_get, including escaped quotes).");
  if (s.indexOf(search, i + 1) >= 0) throw new Error("`search` is found more than once: make it longer so it is unique.");
  return s.slice(0, i) + replace + s.slice(i + search.length);
}

/**
 * The tools for one book folder. `mutate(op, ...args)` changes the model (bookChanges.agentMutate with the journal of the request);
 * `lang()` is the editing language; `onRules()` tells the window the rules changed.
 */
export function createBookTools({ dir, mutate, lang: langOf = () => "cs", onRules = () => {}, onSources = () => {}, annotations = null, images = null, appDir = null, onLogo = () => {} }) {
  const guard = (fn) => async (args) => { try { return await fn(args); } catch (e) { return fail(String(e?.message ?? e)); } };
  const page = z.string().describe("code of the page (from book_outline), or a local id like local:ab12cd34ef56 for a new one");
  const section = z.string().describe("code of the section (from page_get)");
  const root = path.dirname(dir);

  async function pageOf(code) {
    const model = await readModel(dir);
    const p = model.page[code];
    if (!p) throw new Error(`No page ${code} (see book_outline).`);
    return { model, p };
  }
  /** A text for a section: checked, wrapped in Lsi of the editing language. */
  function sectionText(content, before = "") {
    const t = wrapLsi(content, langOf());
    const r = before ? checkEdit(before, t) : checkUu5(t);
    if (!r.ok) throw new Error(`Not saved, the uu5string has errors: ${r.errors.map((e) => String(e.message).split("\n")[0]).join("; ")}`);
    return t;
  }
  const done = (r, what = {}) => text({ ok: true, ...what, changed: r.changed, removed: r.removed, ...(Object.keys(r.issues ?? {}).length ? { problems: r.issues } : {}) });

  const tools = [
    tool("book_outline", "The book: name, languages, the editing language, and its pages in reading order with code, name, depth (indent 0 = top level), state, visibility and the number of sections; plus the counts of states. Start here.", {},
      guard(async () => {
        const model = await readModel(dir), lang = langOf();
        const pages = model.structure.map((s) => { const p = model.page[s.code] ?? {}; return { code: s.code, name: lsi(p.name, lang), indent: s.indent, state: p.state, visible: s.visible !== false, sections: p.sectionOrderList?.length ?? 0 }; });
        const states = pages.reduce((a, p) => { a[p.state] = (a[p.state] ?? 0) + 1; return a; }, {});
        return text({ book: { name: lsi(model.book?.name, lang), languages: model.book?.languages, primaryLanguage: model.book?.primaryLanguage, editingLanguage: lang }, states, pages });
      })),
    tool("page_get", "A page: name, perex (desc), state, and its sections in order with code, languages and the uu5string content. With `text: true` the sections come as plain text only (cheaper, for reading or a review). `objects` of a section lists its pictures, diagrams, tables, code samples, videos, charts and formulas (\"image 1\", \"diagram 2\"…), which annotation_add can comment on; `source` is the line next to the object that says where it comes from (\"Zdroj: …\", \"vlastní zpracování\", a licence), null when the app found none.", { code: page, text: z.boolean().optional() },
      guard(async ({ code, text: plain }) => {
        const { model, p } = await pageOf(code);
        // the objects of a section (pictures, diagrams, tables, code…): what annotation_add can point at with `object`
        const objectsIn = (content) => { const list = sectionObjects(content, langOf(), model.book?.primaryLanguage ?? null).map((o) => ({ object: `${o.type} ${o.n}`, component: o.name, ...(o.label ? { label: o.label } : {}), ...(o.caption ? { caption: o.caption } : {}), source: o.source ?? null })); return list.length ? { objects: list } : {}; };
        const sections = p.sectionOrderList.map((c) => { const content = model.section[`${code}/${c}`]?.content ?? ""; return { code: c, languages: languagesOf(content), ...(plain ? { text: readerText(lsiGet(content, langOf()) ?? content) } : { content }), ...objectsIn(content) }; });
        return text({ code, name: p.name, desc: p.desc ?? "", state: p.state, sections });
      })),
    tool("section_get", "One section: its uu5string content, its blocks (a section may be several Lsi blocks) and its editable texts in the editing language (rich-text blocks and headers, with the components around them). Use it before section_update with search/replace.", { page, code: section },
      guard(async ({ page: pg, code }) => {
        const { model } = await pageOf(pg);
        const s = model.section[`${pg}/${code}`];
        if (!s) throw new Error(`No section ${code} on page ${pg}.`);
        const lang = langOf();
        return text({ page: pg, code, content: s.content, blocks: splitBlocks(s.content).length, languages: languagesOf(s.content), texts: textParts(s.content).filter((x) => !x.lang || x.lang === lang).map((x) => ({ kind: x.kind, path: x.path.join(" > "), text: x.kind === "text" ? plainText(x.value) : x.value })) });
      })),
    tool("page_add", "Add a page. after = the code of the page it goes after (with that page's subpages it goes after them; default the end of the book); child: true makes it the first subpage of `after`. name in the editing language. sections = uu5string contents of its sections in order (each is wrapped into the Lsi of the editing language as uuBookKit keeps it; give only the content). state default underConstruction. Returns the code of the new page.", {
      name: z.string(), after: page.optional(), child: z.boolean().optional(), desc: z.string().optional().describe("perex: uu5string"), state: z.enum(PAGE_STATES).optional(), sections: z.array(z.string()).optional(),
    }, guard(async ({ name, after, child, desc, state, sections = [] }) => {
      const texts = sections.map((c) => sectionText(c));
      if (after) await pageOf(after);
      const r = await mutate("addPage", { name, lang: langOf(), after: after ?? null, child: Boolean(child), state });
      const code = r.result;
      if (desc) await mutate("updatePage", code, { desc: desc.startsWith("<uu5string") ? desc : `<uu5string/>${desc}` });
      // addPage makes one empty section, as uuBookKit does: the first given content goes into it
      const model = await readModel(dir), first = model.page[code].sectionOrderList[0];
      for (const [i, t] of texts.entries()) await (i === 0 && first ? mutate("updateSection", code, first, t) : mutate("addSection", code, { content: t }));
      return done(r, { code });
    })),
    tool("page_update", "Change a page: name (in the editing language), desc (perex, uu5string).", { code: page, name: z.string().optional(), desc: z.string().optional() },
      guard(async ({ code, name, desc }) => done(await mutate("updatePage", code, { name, lang: langOf(), desc: desc == null ? undefined : desc.startsWith("<uu5string") ? desc : `<uu5string/>${desc}` }), { code }))),
    tool("page_move", "Move a page with its subpages: after = the page it goes after (after that page's subpages), or `index` = a position in the reading order; indent = the depth (0 top level; at most one level under the page before it).", { code: page, after: page.optional(), index: z.number().int().min(0).optional(), indent: z.number().int().min(0).max(5).optional() },
      guard(async ({ code, after, index, indent }) => {
        let to = index;
        if (after) {
          const model = await readModel(dir), st = model.structure;
          const from = st.findIndex((s) => s.code === code); let end = from + 1; while (end < st.length && st[end].indent > st[from].indent) end++;
          const rest = [...st.slice(0, from), ...st.slice(end)];
          const i = rest.findIndex((s) => s.code === after);
          if (i < 0) throw new Error(`No page ${after}, or it is under the moved page.`);
          let k = i + 1; while (k < rest.length && rest[k].indent > rest[i].indent) k++;
          to = k;
        }
        return done(await mutate("movePage", code, { index: to, indent }), { code });
      })),
    tool("page_remove", "Remove a page (its subpages move one level up). Ask the author before removing what they did not ask to remove.", { code: page },
      guard(async ({ code }) => done(await mutate("removePage", code), { code }))),
    tool("section_add", "Add a section to a page: content = uu5string (wrapped into the Lsi of the editing language); index = its position (default the end).", { page, content: z.string(), index: z.number().int().min(0).optional() },
      guard(async ({ page: pg, content, index }) => { await pageOf(pg); const r = await mutate("addSection", pg, { content: sectionText(content), index }); return done(r, { page: pg, code: r.result }); })),
    tool("section_update", "Change a section. Either `search` + `replace` (an exact piece of the section's uu5string, found once — the cheapest for small edits), or `content` = the new content of the editing language only (the other languages stay; for a section of several blocks give `block`, from 0), or `whole` = the whole uu5string of the section. The result is checked: only errors the change added stop it.", {
      page, code: section, search: z.string().optional(), replace: z.string().optional(), content: z.string().optional(), block: z.number().int().min(0).optional(), whole: z.string().optional(),
    }, guard(async ({ page: pg, code, search, replace, content, block = 0, whole }) => {
      const { model } = await pageOf(pg);
      const before = model.section[`${pg}/${code}`]?.content;
      if (before == null) throw new Error(`No section ${code} on page ${pg}.`);
      let next;
      if (search != null) next = replaceOnce(before, search, replace ?? "");
      else if (content != null) {
        const blocks = splitBlocks(before);
        if (!blocks[block]) throw new Error(`The section has ${blocks.length} blocks.`);
        if (!blocks[block].lsi) next = sectionText(content);
        else { blocks[block] = { text: lsiSet(blocks[block].text, langOf(), content.startsWith("<uu5string") ? content : `<uu5string/>${content}`) }; next = blocks.map((b) => b.text).join(""); }
      } else if (whole != null) next = whole;
      else throw new Error("Give search + replace, content, or whole.");
      const r = checkEdit(before, next);
      if (!r.ok) throw new Error(`Not saved, the change breaks the uu5string: ${r.errors.map((e) => String(e.message).split("\n")[0]).join("; ")}`);
      return done(await mutate("updateSection", pg, code, next), { page: pg, code });
    })),
    // ---- translation (phase 7): languages inside the sections (Lsi items), one block at a time
    tool("translation_status", "Which pages (or, with `page`, which sections of one page) have the language `lang`: done, missing, stale (the source text changed after the translation), neutral (not in Lsi, the same for all languages), and whether the page name is translated. Source = the primary language of the book unless `from` is given.", { lang: z.string(), page: page.optional(), from: z.string().optional() },
      guard(async ({ lang, page: pg, from }) => {
        const model = await readModel(dir), src = from ?? model.book?.primaryLanguage ?? langOf(), recs = await readTranslations(dir);
        if (pg) {
          const { p } = await pageOf(pg);
          return text({ page: pg, name: p.name, nameMissing: !p.name?.[lang], desc: sectionStatus(p.desc ?? "<uu5string/>", lang, src), sections: p.sectionOrderList.map((c) => ({ code: c, blocks: splitBlocks(model.section[`${pg}/${c}`]?.content ?? "").length, status: sectionStatus(model.section[`${pg}/${c}`]?.content ?? "", lang, src, recs[`${pg}/${c}`]?.[lang]) })) });
        }
        const rows = coverage(model, [lang], src, recs).map((r) => ({ code: r.code, name: lsi(r.name, src), status: pageStatus(r.langs[lang], lang, src), missing: r.langs[lang].missing, stale: r.langs[lang].stale, nameMissing: !r.langs[lang].name })).filter((r) => r.status !== "done");
        return text({ from: src, lang, languagesOfBook: model.book?.languages ?? [], pagesToDo: rows.length, pages: rows });
      })),
    tool("translation_get", "The source of a translation (code \"desc\" = the perex of the page): each Lsi block of a section with the uu5string of the source language (`from`, default the primary language) and the current text in `lang` (null when missing). Translate block by block with translation_set.", { page, code: section, lang: z.string(), from: z.string().optional() },
      guard(async ({ page: pg, code, lang, from }) => {
        const { model, p } = await pageOf(pg);
        const s = code === "desc" ? { content: p.desc ?? "<uu5string/>" } : model.section[`${pg}/${code}`];
        if (!s) throw new Error(`No section ${code} on page ${pg}.`);
        const src = from ?? model.book?.primaryLanguage ?? langOf();
        const blocks = splitBlocks(s.content);
        if (!blocks.every((b) => b.lsi)) return text({ page: pg, code, neutral: true, note: "The section is not in Lsi: it is shown the same in every language. Leave it, or ask the author." });
        return text({ page: pg, code, from: src, lang, blocks: blocks.map((b, i) => ({ block: i, source: lsiGet(b.text, src), current: lsiGet(b.text, lang) })) });
      })),
    tool("translation_set", "Write the translation of one Lsi block of a section (code \"desc\" = the perex of the page) into `lang` (content = uu5string of that language only: the same components and attributes as the source, texts translated; codes, links, pictures, code samples and diagram JSON unchanged). The other languages stay. The app remembers which source text it was made from, so a later change of the source marks it stale.", {
      page, code: section, lang: z.string().regex(/^[a-z]{2}(-[a-z]{2})?$/), content: z.string(), block: z.number().int().min(0).optional(), from: z.string().optional(),
    }, guard(async ({ page: pg, code, lang, content, block = 0, from }) => {
      const { model, p } = await pageOf(pg);
      const before = code === "desc" ? p.desc ?? "<uu5string/>" : model.section[`${pg}/${code}`]?.content;
      if (before == null) throw new Error(`No section ${code} on page ${pg}.`);
      if (!(model.book?.languages ?? []).includes(lang)) throw new Error(`The book has no language ${lang}: add it first with book_languages_set (ask the author).`);
      const next = setTranslation(before, lang, content.startsWith("<uu5string") ? content : `<uu5string/>${content}`, block);
      const r = checkEdit(before, next);
      if (!r.ok) throw new Error(`Not saved, the translation breaks the uu5string: ${r.errors.map((e) => String(e.message).split("\n")[0]).join("; ")}`);
      const src = from ?? model.book?.primaryLanguage ?? langOf();
      if (code === "desc") return done(await mutate("updatePage", pg, { desc: next }), { page: pg, code, lang });
      const out = await mutate("updateSection", pg, code, next);
      if (sectionStatus(next, lang, src) !== "missing") await recordTranslation(dir, pg, code, lang, src, next);
      return done(out, { page: pg, code, lang, status: sectionStatus(next, lang, src) });
    })),
    tool("page_name_set", "The name of a page in one language (a translation of the name).", { code: page, lang: z.string(), name: z.string().min(1) },
      guard(async ({ code, lang, name }) => done(await mutate("updatePage", code, { name, lang }), { code }))),
    tool("book_languages_set", "The languages of the book (1–10 codes like en, cs, de) and the primary one. Adding a language is the first step of translating the book inside its pages. Only when the author asks.", { languages: z.array(z.string()).min(1).max(10), primary: z.string().optional() },
      guard(async ({ languages, primary }) => done(await mutate("setBookLanguages", languages, primary)))),
    tool("glossary_get", "The terminology of the book: terms with their text in each language, a note, and keep = not translated (a product name, a term kept in English). Follow it when translating and reviewing.", {},
      guard(async () => text(await readGlossary(dir)))),
    tool("glossary_set", "Add or change a term of the glossary (text = { <lang>: term }; a term matching an existing one in any language changes it), or remove one (id + remove). Add terms the author confirms or that the book uses consistently.", { id: z.string().optional(), text: z.record(z.string(), z.string()).optional(), note: z.string().optional(), keep: z.boolean().optional(), remove: z.boolean().optional() },
      guard(async (a) => text({ ok: true, terms: (await setGlossaryTerm(dir, { ...a, text: a.text ?? {} })).length }))),
    tool("section_move", "Move a section within its page to `index`.", { page, code: section, index: z.number().int().min(0) },
      guard(async ({ page: pg, code, index }) => done(await mutate("moveSection", pg, code, index), { page: pg, code }))),
    tool("section_remove", "Remove a section. Ask first when the author did not ask for it.", { page, code: section },
      guard(async ({ page: pg, code }) => done(await mutate("removeSection", pg, code), { page: pg, code }))),
    tool("state_set", `Set the state of many pages at once (${PAGE_STATES.join(", ")}). withSubpages: also all pages under each given page. from: change only pages now in one of these states.`, {
      codes: z.array(page).min(1), state: z.enum(PAGE_STATES), withSubpages: z.boolean().optional(), from: z.array(z.enum(PAGE_STATES)).optional(),
    }, guard(async ({ codes, state, withSubpages, from }) => {
      const model = await readModel(dir), st = model.structure, all = new Set();
      for (const c of codes) {
        const i = st.findIndex((s) => s.code === c);
        if (i < 0) throw new Error(`No page ${c}.`);
        all.add(c);
        if (withSubpages) for (let k = i + 1; k < st.length && st[k].indent > st[i].indent; k++) all.add(st[k].code);
      }
      const pick = [...all].filter((c) => !from || from.includes(model.page[c]?.state));
      if (!pick.length) return text({ ok: true, changed: [], note: "No page matched." });
      return done(await mutate("setStates", pick, state), { pages: pick.length });
    })),
    tool("visibility_set", "Show or hide pages in the menu of the book (hidden pages stay in the book).", { codes: z.array(page).min(1), visible: z.boolean() },
      guard(async ({ codes, visible }) => done(await mutate("setVisible", codes, visible)))),
    tool("diagram_set", "Draw a uuBml diagram (UuBml.Draw.Diagram) from Mermaid: the app lays it out (never write the diagram JSON yourself). Into the section `code` of `page` in the editing language (mode append | prepend | replace with `index` of the diagram there; for a section of several blocks give `block`), or, without `code`, as a new section at the end of the page. Mermaid kinds: flowchart/graph (TD|LR), stateDiagram-v2, classDiagram, erDiagram, C4Context/C4Container, mindmap, timeline. Shapes: [text] box, [(text)] database, ((text)) circle, {text} decision; edge labels -->|label|; subgraph = a group. Labels in the editing language. Returns the layout report: simplify the Mermaid when it warns.", {
      page, code: section.optional(), block: z.number().int().min(0).optional(), mermaid: z.string(), direction: z.enum(["TD", "LR", "BT", "RL"]).optional(), overlay: z.record(z.string(), z.any()).optional(),
      mode: z.enum(["append", "prepend", "replace"]).optional(), index: z.number().int().min(0).optional(), simpleMode: z.boolean().optional(),
    }, guard(async ({ page: pg, code, block = 0, mermaid, direction, overlay, mode, index, simpleMode = true }) => {
      const { model } = await pageOf(pg);
      let tag, report;
      try { ({ tag, report } = diagramFromMermaid(mermaid, { direction, overlay, simpleMode })); } catch (e) { return fail(`The Mermaid could not be turned into a diagram: ${e?.message ?? e}`); }
      if (!code) { const r = await mutate("addSection", pg, { content: sectionText(`<uu5string/>${tag}`) }); return done(r, { page: pg, code: r.result, diagram: report }); }
      const before = model.section[`${pg}/${code}`]?.content;
      if (before == null) throw new Error(`No section ${code} on page ${pg}.`);
      const blocks = splitBlocks(before), b = blocks[block];
      if (!b) throw new Error(`The section has ${blocks.length} blocks.`);
      const lang = langOf();
      const inner = b.lsi ? lsiGet(b.text, lang) ?? "<uu5string/>" : b.text;
      const edited = withDiagram(inner, tag, { mode, index });
      blocks[block] = { text: b.lsi ? lsiSet(b.text, lang, edited) : edited };
      return done(await mutate("updateSection", pg, code, blocks.map((x) => x.text).join("")), { page: pg, code, diagram: report });
    })),
    tool("image_insert", "Put a picture into the book: a file (an absolute path, e.g. a picture from a material or one you made) or, with `prompt`, a picture generated by OpenAI (if the author turned picture generation on). It is kept in the project and uploaded to uuBookKit when the author publishes. Into the section `code` of `page` (appended at the end of the section, or of its block `block` in the editing language when `inLanguage` is true; by default the picture is the same for all languages), or, without `code`, as a new section at the end of the page. `alt` = a short description in the editing language.", {
      page, code: section.optional(), file: z.string().optional(), prompt: z.string().optional(), size: z.enum(["1024x1024", "1536x1024", "1024x1536"]).optional(), alt: z.string().optional(), inLanguage: z.boolean().optional(), block: z.number().int().min(0).optional(),
    }, guard(async ({ page: pg, code, file, prompt, size, alt = "", inLanguage = false, block = 0 }) => {
      const { model } = await pageOf(pg);
      let name;
      if (file) name = await addAssetFile(dir, path.isAbsolute(file) ? file : path.join(dir, file));
      else if (prompt) {
        if (!images) return fail("Picture generation is not available in this app.");
        const r = await images.generate(dir, { prompt, size, name: alt || "picture" });
        if (!r.file) return fail(r.message ?? "No picture was generated.");
        name = path.basename(r.file);
      } else return fail("Give `file` or `prompt`.");
      const tag = imageTag(assetUrl(dir, name), alt);
      if (!code) { const r = await mutate("addSection", pg, { content: `<uu5string/>${tag}` }); return done(r, { page: pg, code: r.result, picture: name }); }
      const before = model.section[`${pg}/${code}`]?.content;
      if (before == null) throw new Error(`No section ${code} on page ${pg}.`);
      let next;
      if (inLanguage) {
        const blocks = splitBlocks(before), b = blocks[block];
        if (!b?.lsi) throw new Error("That block is not in Lsi: leave out inLanguage.");
        blocks[block] = { text: lsiSet(b.text, langOf(), `${lsiGet(b.text, langOf()) ?? "<uu5string/>"}${tag}`) };
        next = blocks.map((x) => x.text).join("");
      } else next = `${before}${tag}`;
      return done(await mutate("updateSection", pg, code, next), { page: pg, code, picture: name });
    })),
    tool("diagram_read", "The uuBml diagrams of a section as Mermaid (to check or change one: edit the Mermaid and write it back with diagram_set mode replace and its index).", { page, code: section },
      guard(async ({ page: pg, code }) => {
        const { model } = await pageOf(pg);
        const s = model.section[`${pg}/${code}`]?.content;
        if (s == null) throw new Error(`No section ${code} on page ${pg}.`);
        return text({ page: pg, code, diagrams: readDiagrams(s) });
      })),
    tool("uu5string_check", "Check uu5string before saving it (pairs of tags, attributes, uu5json, the <uu5string/> prefix).", { text: z.string() },
      guard(async ({ text: t }) => { const r = checkUu5(t); return text(r.ok ? { ok: true, warnings: r.warnings.length } : { ok: false, errors: r.errors.map((e) => String(e.message).split("\n")[0]) }); })),
    tool("sources_list", "The materials of the book the author added (files — md, txt, html, docx, pptx, pdf — and links), with the pages each one is used for.", {},
      guard(async () => text((await listSources(dir)).map(({ id, kind, title, url, chars, lessonOids, error }) => ({ id, kind, title, url, chars, pages: lessonOids ?? [], error }))))),
    tool("source_read", "Read the text of a material (part by part for long ones: offset, limit in characters).", { id: z.string(), offset: z.number().int().optional(), limit: z.number().int().optional() },
      guard(async ({ id, offset, limit }) => text(await readSource(dir, id, { offset, limit })))),
    tool("sources_search", "Find lines in the texts of the materials that contain all the given words.", { query: z.string() },
      guard(async ({ query }) => text(await searchSources(dir, query)))),
    tool("source_figures", "The pictures and diagrams of a material (a uuBookKit book, a uuManagementKit document, a uuCourseKit course), kept as they were: its text has a marker in their place, \"[F3 diagram: …]\" or \"[F2 picture: …]\". A picture has `file` (look at it) and alt, a diagram a summary of its blocks; with `figure` one of them, a diagram also as Mermaid. Take them over into the book with source_figure_insert; do not draw them again.", { id: z.string(), figure: z.string().optional() },
      guard(async ({ id, figure }) => {
        const list = await figuresForAgent(dir, id, { figure, full: Boolean(figure) });
        if (!list.length) return text(figure ? `The material ${id} has no figure ${figure}.` : `The material ${id} has no pictures or diagrams kept (download it again in Materials if it should have some).`);
        return text(list);
      })),
    tool("source_figure_insert", "Put a picture or a diagram of a material into the book as it was in the material (from source_figures: material `id`, `figure` like F3): a diagram as the same UuBml.Draw.Diagram, a picture as a picture of the book. Into the section `code` of `page` (a diagram into the editing language: mode append | prepend | replace with `index`, `block` for a section of several blocks; a picture appended to the section), or, without `code`, as a new section at the end of the page. To change a diagram afterwards (labels in another language, a detail), read it with diagram_read and write it with diagram_set mode replace. `alt` overrides the description of a picture.", {
      id: z.string(), figure: z.string(), page, code: section.optional(), block: z.number().int().min(0).optional(), mode: z.enum(["append", "prepend", "replace"]).optional(), index: z.number().int().min(0).optional(), alt: z.string().optional(),
    }, guard(async ({ id, figure, page: pg, code, block = 0, mode, index, alt }) => {
      const { model } = await pageOf(pg);
      const f = await figureOf(dir, id, figure);
      if (f.kind === "image") {
        const tag = f.file ? imageTag(assetUrl(dir, await addAssetFile(dir, f.file)), alt ?? f.alt) : imageTag(f.src, alt ?? f.alt);
        if (!code) { const r = await mutate("addSection", pg, { content: `<uu5string/>${tag}` }); return done(r, { page: pg, code: r.result, figure }); }
        const before = model.section[`${pg}/${code}`]?.content;
        if (before == null) throw new Error(`No section ${code} on page ${pg}.`);
        return done(await mutate("updateSection", pg, code, `${before}${tag}`), { page: pg, code, figure });
      }
      if (!code) { const r = await mutate("addSection", pg, { content: sectionText(`<uu5string/>${f.tag}`) }); return done(r, { page: pg, code: r.result, figure }); }
      const before = model.section[`${pg}/${code}`]?.content;
      if (before == null) throw new Error(`No section ${code} on page ${pg}.`);
      const blocks = splitBlocks(before), b = blocks[block];
      if (!b) throw new Error(`The section has ${blocks.length} blocks.`);
      const lang = langOf();
      const inner = b.lsi ? lsiGet(b.text, lang) ?? "<uu5string/>" : b.text;
      blocks[block] = { text: b.lsi ? lsiSet(b.text, lang, withDiagram(inner, f.tag, { mode, index })) : withDiagram(inner, f.tag, { mode, index }) };
      return done(await mutate("updateSection", pg, code, blocks.map((x) => x.text).join("")), { page: pg, code, figure });
    })),
    tool("coverage_set", "Record which materials a page is written from (the author sees which materials are used and where).", { page, sourceIds: z.array(z.string()) },
      guard(async ({ page: pg, sourceIds }) => {
        const want = new Set(sourceIds);
        const list = (await listSources(dir)).map((s) => ({ ...s, lessonOids: want.has(s.id) ? [...new Set([...(s.lessonOids ?? []), pg])] : (s.lessonOids ?? []).filter((o) => o !== pg) }));
        await saveSources(dir, list); onSources();
        return text({ ok: true, page: pg, sources: list.filter((s) => s.lessonOids.includes(pg)).map((s) => s.id) });
      })),
    tool("rules_get", "The rules the author keeps: of this book (scope 'book': readers, language, tone, length of pages, terminology …) or of all books (scope 'global'). Follow them.", { scope: z.enum(["book", "global"]).optional() },
      guard(async ({ scope }) => text((scope === "global" ? await readGlobalRules(root) : await readRules(dir)) || "(no rules)"))),
    tool("rules_add", "Record a rule the author stated or confirmed (one rule per call, in the author's language). scope 'book' (default) or 'global' (only when the author says it holds for all books); section e.g. 'Obecné', 'Struktura knihy', 'Jazyk a styl', 'Terminologie', 'Grafika'. Returns its id.", { text: z.string(), scope: z.enum(["book", "global"]).optional(), section: z.string().optional() },
      guard(async ({ text: t, scope, section }) => { const r = scope === "global" ? await appendGlobalRule(root, t, section) : await appendRule(dir, t, section); onRules(); return text(r); })),
    tool("rules_update", "Change or delete (empty text) a rule by its id (R-001 of the book, G-001 of all books).", { id: z.string().regex(/^[RG]-\d+$/), text: z.string() },
      guard(async ({ id, text: t }) => {
        const global = id.startsWith("G"), md = global ? await readGlobalRules(root) : await readRules(dir);
        const line = parseRules(md).find((l) => l.kind === "item" && l.id === id);
        if (!line) return fail(`No rule ${id}.`);
        const next = editItem(md, line.i, t);
        if (global) await writeGlobalRules(root, next); else await writeRules(dir, next);
        onRules();
        return text({ ok: true, id });
      })),
    ...(annotations ? annotationTools() : []),
  ];

  /** Review: comments, highlights and suggested edits over a quoted piece of a section (they do not change the book). */
  function annotationTools() {
    const brief = (a) => ({
      id: a.id, kind: a.kind, status: a.status, page: a.page, section: a.section, color: a.color ?? undefined, label: a.label ?? undefined,
      ...(a.target ? { object: `${a.target.type} ${a.target.n}${a.target.label ? ` „${a.target.label}“` : ""}${a.target.gone ? " (gone from the section)" : ""}` }
        : { quote: a.anchor ? quoteOf(a.anchor) : `(orphaned — the text is gone; it was „${a.lastAnchor?.exact ?? ""}“)` }),
      replacement: a.replacement ?? undefined,
      thread: a.thread.map((m) => `${m.agent ? "Agent" : m.authorName ?? "?"}: ${m.body}`),
      fromBook: a.origin?.bookThreadId ? true : undefined,
    });
    return [
      tool("annotations_list", "The review annotations of the book (or of one page): comments, colour highlights, suggested edits and tasks, each with the quoted text ([[…]] marks the annotated part), its thread and status. Comments imported from uuBookKit are marked fromBook.", { page: page.optional(), status: z.enum(["open", "resolved", "accepted", "rejected", "all"]).optional(), kind: z.enum(["comment", "highlight", "suggestion", "task"]).optional() },
        guard(async ({ page: pg, status = "open", kind }) => {
          const { items } = await annotations.list(dir, { page: pg ?? null });
          return text(items.filter((a) => (status === "all" || a.status === status) && (!kind || a.kind === kind)).map(brief));
        })),
      tool("annotation_add", "Annotate a piece of a section without changing it. quote = the exact text as the reader sees it (plain text, no tags; a sentence or a few words, unique in the section — add prefix/suffix when it repeats). kind: comment (a remark, body required), suggestion (a proposed rewrite of the quoted text: replacement = the new plain text, body = why; the author accepts or rejects it), highlight (color: yellow check, green ok, red rewrite, blue translate, purple expand), task. Use suggestions for language review findings, one per finding. To comment on a picture, a UuBml diagram, a table, a code sample, a video, a chart or a formula give `object` instead of quote (as page_get lists it, e.g. \"image 1\", \"diagram 2\"); kinds comment, highlight or task.", {
        page, section, quote: z.string().min(1).optional(), object: z.string().optional().describe("instead of quote: an object of the section as page_get lists it, e.g. 'image 1', 'diagram 2', 'table 1'"), prefix: z.string().optional(), suffix: z.string().optional(),
        kind: z.enum(["comment", "suggestion", "highlight", "task"]), body: z.string().optional(), replacement: z.string().optional(),
        color: z.enum(["yellow", "green", "red", "blue", "purple"]).optional(),
      }, guard(async (a) => {
        if (a.kind === "suggestion" && a.replacement == null) return fail("A suggestion needs `replacement`.");
        if ((a.kind === "comment" || a.kind === "task") && !a.body) return fail("A comment needs `body`.");
        const { object, ...rest } = a;
        let target;
        if (object) {
          target = parseObjectRef(object);
          if (!target) return fail(`\`object\` is like "image 1" or "diagram 2" (types: image, diagram, table, code, video, chart, formula), not „${object}“.`);
          if (a.kind === "suggestion") return fail("A suggestion needs a quoted text; comment on an object with kind comment.");
        } else if (!a.quote) return fail("Give `quote` (a piece of the text) or `object` (a picture, diagram, table… of the section).");
        const r = await annotations.add(dir, { ...rest, ...(target ? { target, quote: undefined } : {}), lang: langOf(), agent: true, visibility: "team" });
        return text({ ok: true, id: r.id, ...(r.target ? { object: `${r.target.type} ${r.target.n}` } : { quote: quoteOf(r.anchor) }) });
      })),
      tool("annotation_reply", "Reply in the thread of an annotation (answer the author's question or comment; say what you changed).", { id: z.string(), body: z.string().min(1) },
        guard(async ({ id, body }) => { await annotations.reply(dir, id, body, { agent: true }); return text({ ok: true }); })),
      tool("annotation_resolve", "Mark an annotation resolved (after doing what it asked) — not for suggestions, which the author accepts.", { id: z.string() },
        guard(async ({ id }) => { await annotations.update(dir, id, { status: "resolved" }); return text({ ok: true }); })),
    ];
  }
  // ---- the logo of the book (bookLogoDesign.mjs): the agent designs it, the author sees it in Graphics and uploads it
  const logoOut = (d) => { const { version, ...rest } = d; return rest; };
  tools.push(
    tool("logo_get", "The design of the book logo (tab Graphics: six pictures 16:9, 3:2, 4:3, 2:3, 10:1, 1:10 per language, drawn from this design) and the options for logo_set.", {},
      guard(async () => {
        const model = await readModel(dir);
        const d = await startDesign(dir, model.book ?? {}, { appDir });
        return text({ design: logoOut(d), languages: model.book?.languages ?? [], options: { style: STYLES, color: [...Object.keys(COLOR_MAP), "#rrggbb"], motif: MOTIFS }, notes: "style book = flat colour with a motif, a white title (max 3 lines), a white line picture, the company logo and a badge; style plus4u = gradient of the type colour with subtitle, title, generation (gNN), author (2:3) and the picture as a faint icon. Texts are per language ({ en, cs })." });
      })),
    tool("logo_set", "Change the design of the book logo. Give only what changes: title / subtitle / author as { <language>: text } (a line break with \\n), generation (\"01\"), badge (e.g. BOOK, COURSE, max 16 chars), color (a type colour or #rrggbb), motif, style. picture: { file: absolute path of an SVG/PNG } or { prompt: what a simple line icon shows } (generated, transparent, drawn white), or null to remove it. company: { file } or null. The author uploads the logo to uuBookKit, not you.", {
      style: z.enum(STYLES).optional(), title: z.record(z.string()).optional(), subtitle: z.record(z.string()).optional(), author: z.record(z.string()).optional(),
      generation: z.string().regex(/^\d{0,2}$/).optional(), badge: z.string().max(16).optional(), color: z.string().optional(), motif: z.enum(MOTIFS).optional(),
      pictureTint: z.enum(["white", "none"]).optional(),
      picture: z.union([z.object({ file: z.string() }), z.object({ prompt: z.string().min(3) }), z.null()]).optional(),
      company: z.union([z.object({ file: z.string() }), z.null()]).optional(),
    }, guard(async ({ picture, company, ...patch }) => {
      const model = await readModel(dir), book = model.book ?? {};
      await startDesign(dir, book, { appDir });
      const before = (await readDesign(dir)) ?? {};
      for (const k of ["title", "subtitle", "author"]) if (patch[k]) patch[k] = { ...(before[k] ?? {}), ...patch[k] };
      if (patch.color && !COLOR_MAP[patch.color] && !/^#[0-9a-f]{6}$/i.test(patch.color)) return fail(`Unknown colour ${patch.color}: one of ${Object.keys(COLOR_MAP).join(", ")} or #rrggbb.`);
      let d = await patchDesign(dir, patch, book);
      const fileOf = (f) => readFile(path.isAbsolute(f) ? f : path.join(dir, f));
      if (picture === null) d = await removePicture(dir, "picture");
      else if (picture?.file) d = await setPicture(dir, "picture", await fileOf(picture.file));
      else if (picture?.prompt) {
        if (!images) return fail("Picture generation is not available in this app (the author can turn it on in Settings); give picture.file instead.");
        const r = await images.generate(dir, { prompt: `${picture.prompt}. A simple flat line icon, white strokes on a transparent background, no text, no frame.`, size: "1024x1024", transparent: true, name: "logo-picture" });
        if (!r.file) return fail(r.message ?? "No picture was generated.");
        d = await setPicture(dir, "picture", await readFile(r.file));
      }
      if (company === null) d = await removePicture(dir, "company");
      else if (company?.file) d = await setPicture(dir, "company", await fileOf(company.file), { appDir });
      onLogo();
      return text({ ok: true, design: logoOut(d), shown: "The author sees the logo in the tab Graphics → Design the logo." });
    })),
  );
  return { tools, server: () => createSdkMcpServer({ name: SERVER, version: "0.1.0", tools }) };
}

