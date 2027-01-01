// The tools of the agent for a book (MCP server "book-studio"): reading the book and its sources, and changing it through the same
// operations as the editors (bookModel/edit.mjs) and the same check of uu5string. Everything stays in the project until the author
// publishes; the agent never writes to uuBookKit. `tool()` objects serve Claude in-process and Codex over HTTP (studioMcpHttp).
import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import path from "node:path";
import { readModel } from "./bookStore.mjs";
import { listProjects } from "./projects.mjs";
import { PAGE_STATES } from "./bookModel/schemas.mjs";
import { checkUu5, checkEdit, htmlAdded, HTML_INSTEAD } from "./uu5String.mjs";
import { TAKE } from "./logoModels.mjs";
import { splitBlocks, lsiGet, lsiSet, languagesOf, wrapLsi } from "../renderer/src/lsi.js";
import { textParts, plainText } from "../renderer/src/textBlocks.js";
import { feedbackOf, buttonsOf } from "../renderer/src/feedbackButton.js";
import { addAssetFile, saveAsset, assetUrl, imageTag } from "./bookAssets.mjs";
import { figuresForAgent, figureOf } from "./sourceFigures.mjs";
import { shownBy } from "@uun/uustudio-core/materialPages";
import { listSources, readSource, searchSources, saveSources } from "@uun/uustudio-core/sources";
import { readRules, readGlobalRules, appendRule, appendGlobalRule, writeRules, writeGlobalRules } from "@uun/uustudio-core/rules";
import { parseRules, editItem } from "@uun/uustudio-core/rulesDoc";
import { diagramFromMermaid, withDiagram, readDiagrams, diagramIcons, iconRegister } from "@uun/uustudio-core/uubmlDiagram";
import { quoteOf } from "../renderer/src/anchors.js";
import { pageFingerprint } from "./annotations.mjs";
import { sectionObjects, parseObjectRef } from "../renderer/src/sectionObjects.js";
import { captionTypesOf, captionsOf } from "../renderer/src/bookRefs.js";
import { coverage, pageStatus, sectionStatus, setTranslation } from "../renderer/src/translation.js";
import { readTranslations, recordTranslation, readGlossary, setGlossaryTerm } from "./translations.mjs";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { analyzeLook, readLook, listLooks } from "./bookLook.mjs";
import { readFacts, recordFacts, removeFacts, conflictsOf, factsForText, contradictionsIn, contradictionText, pageText, uu5Text } from "./factRegister.mjs";
import { checkStyle, deviationText, readStyleProfile, setStyleRule, setStyleAllowed, styleProfileOf, styleUsage, pageGaps, pagePatterns, readPageSettings } from "./styleProfile.mjs";
import { startDesign, readDesign, patchDesign, setPicture, removePicture, missingTexts, colorsOf, COLOR_MAP, STYLES, MOTIFS } from "./bookLogoDesign.mjs";
import { themeFromDesign, toHex } from "../renderer/src/bookTheme.js";
import { sniff } from "@uun/uustudio-core/imageGen";

export const SERVER = "book-studio";
const text = (t) => ({ content: [{ type: "text", text: typeof t === "string" ? t : JSON.stringify(t, null, 2) }] });
const fail = (t) => ({ content: [{ type: "text", text: t }], isError: true });
const lsi = (v, lang) => (v && typeof v === "object" ? v[lang] ?? Object.values(v).find(Boolean) ?? "" : v ?? "");

/** Tools that change the book: taken away in Plan mode (reading and the rules stay). */
export const WRITE_TOOLS = ["translation_set", "page_name_set", "book_languages_set", "book_text_set", "book_info_set", "book_authors_set", "book_colophon_set", "book_feedback_set", "caption_type_set", "page_add", "page_update", "page_move", "page_remove", "section_add", "section_update", "section_move", "section_remove", "state_set", "visibility_set", "diagram_set", "image_insert", "image_edit_area", "source_figure_insert", "coverage_set", "logo_set", "book_theme_set", "book_style_from", "fact_record", "fact_remove"];
export const writeToolNames = () => WRITE_TOOLS.map((t) => `mcp__${SERVER}__${t}`);
export const RULE_WRITE_TOOLS = ["rules_add", "rules_update", "style_rule_set", "style_exception_set"].map((t) => `mcp__${SERVER}__${t}`);

/** What a file among the materials can be looked at by (shownBy of materialPages). */
const SEE = { page: "its pages can be seen: source_pages, source_page_view", slide: "its slides can be seen: source_pages, source_page_view", picture: "its pictures and drawings can be seen: source_pages, source_page_view" };
const cropArg = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).optional().describe("a part of the figure in percent (0–100): x, y = its left top corner");

/** The index of a file (source_pages) as short lines: a document of a hundred pages has to stay cheap to read. */
export function pagesText(r, from = 1, to = Infinity) {
  if (r.figures) return [`${r.title}: a Word document has no fixed pages; its pictures and drawings in order (${r.figures.length}):`, ...r.figures.filter((f) => f.n >= from && f.n <= to).map((f) => `d${f.n} ${f.kind}${f.type ? ` (${f.type})` : ""}${f.name ? ` "${f.name.slice(0, 120)}"` : ""}${f.heading ? ` | under: ${f.heading.slice(0, 100)}` : ""}${f.before ? ` | by: ${f.before}` : ""}${f.after ? ` | after: ${f.after.slice(0, 100)}` : ""}`)].join("\n");
  const line = (p) => [`p${p.page}${p.title ? ` ${p.title}` : ""}${p.hidden ? " [hidden slide]" : ""}`, p.pictures.length ? `pictures: ${p.pictures.map((x, i) => `p${p.page}.${i + 1}${x.name ? ` "${x.name.slice(0, 80)}"` : ""} (x ${x.box.x}, y ${x.box.y}, ${x.box.width} × ${x.box.height} %)`).join("; ")}` : "", p.shapes ? `drawn: ${p.shapes} lines and shapes` : "", p.other?.length ? p.other.join(", ") : "", p.noText ? "no text, only a picture" : ""].filter(Boolean).join(" | ");
  return [`${r.title}: ${r.pages.length} ${r.unit}s. What repeats on every ${r.unit} (logo, lines of the template) is left out.`, ...r.pages.filter((p) => p.page >= from && p.page <= to).map(line)].join("\n");
}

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
export function createBookTools({ dir, mutate, lang: langOf = () => "cs", onRules = () => {}, onSources = () => {}, annotations = null, images = null, appDir = null, onLogo = () => {}, templates = null, logoModels = null, styleFromBook = null, lookFromBook = null, pageView = null, pictures = null, materialPages = null, onStyle = () => {}, onStyleException = () => {}, onFacts = () => {} }) {
  const guard = (fn) => async (args) => { try { return await fn(args); } catch (e) { return fail(String(e?.message ?? e)); } };
  const page = z.string().describe("code of the page (from book_outline), or a local id like local:ab12cd34ef56 for a new one");
  const section = z.string().describe("code of the section (from page_get)");
  const root = path.dirname(dir);

  /** A page, a slide or a picture of a file of the materials, kept as a picture of the project: what figureOf gives for the others. */
  async function pictureOfFile(id, figure, crop) {
    const p = await materialPages.take(dir, id, figure, { crop });
    const where = p.page ? (p.unit === "slide" ? { cs: `snímek ${p.page}`, en: `slide ${p.page}` } : { cs: `strana ${p.page}`, en: `page ${p.page}` }) : null;
    return { kind: "image", file: path.join(dir, "assets", await saveAsset(dir, p.data, p.type)), alt: p.name, origin: `${p.title}${where ? `, ${where[langOf()] ?? where.en}` : ""}`, notShown: p.missing.length ? p.missing : undefined };
  }

  /** A picture to generate from (image_insert `from`): a file, a picture of the project or of the book by its src. → { buf, mime, name } */
  async function modelPicture(ref) {
    let f = String(ref ?? "").trim();
    const asset = /app:\/\/studio\/project-asset\/[^/"'\s]+\/([\w.-]+)/.exec(f);
    const bin = /getBinaryData\?(?:[^"'\s]*&)?code=([\w.-]+)/.exec(f);
    // a picture of this book is in its cache; another address (the web, another book, a document) is downloaded first
    const cached = bin && (await readFile(path.join(dir, ".studio", "images", bin[1])).then(() => true, () => false));
    if (asset) f = path.join(dir, "assets", asset[1]);
    else if (cached) f = path.join(dir, ".studio", "images", bin[1]);
    else if (/^https?:\/\//i.test(f)) {
      if (!pictures) throw new Error("Downloading pictures is not available in this app.");
      f = (await pictures.download(dir, f)).file;
    } else if (bin) f = path.join(dir, ".studio", "images", bin[1]);
    else if (!path.isAbsolute(f)) f = path.join(dir, f);
    let buf;
    try { buf = await readFile(f); } catch { throw new Error(`No picture ${ref} (give an absolute path, a path in the project like assets/…, or the src of a picture of the book).`); }
    const mime = sniff(buf);
    if (!mime) throw new Error(`${ref} is not a PNG, JPEG or WebP picture.`);
    return { buf, mime, name: path.basename(f).replace(/\.[^.]*$/, "") + "." + mime.split("/")[1] };
  }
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
    const html = htmlAdded(before, t);
    if (html.length) throw new Error(`Not saved: the book is made of uu5 components (primarily Uu5Bricks), not HTML. Instead of ${html.map((k) => `<${k}> use ${HTML_INSTEAD[k]}`).join("; ")}. Look the component up with brickSearch / brickDefinitionGet and write the section again.`);
    return t;
  }
  /** The sections of a template the agent writes: each must be a valid uu5string (it is kept as it is). */
  function templateSections(list) {
    list.forEach((c, i) => { const r = checkUu5(wrapLsi(c, langOf())); if (!r.ok) throw new Error(`Not saved, section ${i + 1} has uu5string errors: ${r.errors.map((e) => String(e.message).split("\n")[0]).join("; ")}`); });
  }
  /**
   * The look of the book (styleProfile.mjs): a section checked against how the book writes the same content. Deviations from rules
   * the author confirmed stop the change unless `exception` says why; the others come back with the result for the agent to unify.
   */
  const STYLE_EXCEPTION = z.string().optional().describe("only when this place must look other than the rest of the book (the author asked, or a rule of the book allows it): the reason; a change that breaks a confirmed rule of the look is refused without it");
  async function styleOf(list, exception = null) {
    const model = await readModel(dir), profile = await readStyleProfile(dir), lang = langOf();
    const found = [];
    for (const x of list) {
      const r = checkStyle({ model, lang, next: x.next, before: x.before ?? null, skip: x.key ?? null, profile });
      found.push(...r.refused.map((d) => ({ ...d, where: x.where })), ...r.warnings.map((d) => ({ ...d, where: x.where })));
    }
    const refused = found.filter((d) => d.confirmed);
    if (refused.length && !exception) throw new Error(`Not saved: it breaks the look of the book the author confirmed — ${refused.map(deviationText).join("; ")}. Write it as the rest of the book (style_usage shows where and how it is written), or call again with styleException = the reason when the author or a rule of the book wants this place different.`);
    if (!found.length) return {};
    return { style: { deviations: found.map((d) => `${d.where ? `${d.where}: ` : ""}${deviationText(d)}`), ...(exception ? { exception } : { todo: "Unify these with the rest of the book (style_usage shows how the book writes it) in this request, or say in your answer why this place differs; never defend a difference the author did not ask for." }) } };
  }
  const nameIn = (n, lang) => (typeof n === "string" ? n : n?.[lang] ?? Object.values(n ?? {})[0] ?? "");
  // the facts of the book (factRegister.mjs): a sentence just written that gives a fact of another page another number
  async function factsOf(pg, texts) {
    const facts = await readFacts(dir);
    if (!facts.length) return {};
    const model = await readModel(dir), lang = langOf();
    const found = texts.flatMap((t) => contradictionsIn(uu5Text(t, lang), facts, pg));
    if (!found.length) return {};
    const names = new Map(Object.entries(model.page).map(([c, p]) => [c, nameIn(p.name, lang) || c]));
    return { facts: { contradictions: found.map((c) => contradictionText(c, names)), todo: "These sentences give a fact of the book another value than the page that states it. Write the book's value here; or, when the new value is the right one, record it with fact_record supersede: true and fix the other page in this request. Never leave two values of one fact in the book." } };
  }
  // the make-up of the pages: what a page lacks against the other pages of its level (the uu5strings of the model page the first time)
  const makeUpShown = new Set(), madeHere = new Set(); // madeHere: the pages page_add made in this run, held to the make-up whatever they have
  async function makeUpOf(pg) {
    const model = await readModel(dir), settings = await readPageSettings(dir);
    const first = !makeUpShown.has(pg);
    const g = pageGaps(model, langOf(), pg, { ...settings, withModel: first, isNew: madeHere.has(pg) });
    if (!g) return {};
    makeUpShown.add(pg);
    const parts = g.missing.filter((k) => k !== "perex");
    const todo = [
      `Every ${g.level} of this book is made of: ${g.makeUp.join(", ")}${g.perexExpected ? ", with a perex" : ""}. This page lacks: ${g.missing.join(", ")}. Add it in this request without waiting to be asked, as the other pages have it (the author must not have to ask for it page by page).`,
      parts.length ? (first ? `Take each missing part from \`parts\` (the same part on the model page "${g.model.name}"): keep its components, props, icons, colours and columns exactly, change only the texts and values that belong to this page (its numbers such as the count of its subpages, the time, the difficulty; its links) and put it where the book has it (at start = section_add index 0, at end = the last section).` : `The uu5strings of the missing parts: page_makeup with this page (from the model page "${g.model.name}").`) : "",
      g.missing.includes("perex") ? `Write the perex with page_update desc, in the form of the model page's perex${first && g.modelPerex ? " (modelPerex)" : ""}.` : "",
      "Only a page the author wants different stays without them: then say so in your answer.",
    ].filter(Boolean).join(" ");
    return { pageMakeUp: { ...g, todo } };
  }

  const done = (r, what = {}) => text({ ok: true, ...what, changed: r.changed, removed: r.removed, ...(Object.keys(r.issues ?? {}).length ? { problems: r.issues } : {}) });

  const tools = [
    tool("book_outline", "The book: name, languages, the editing language, and its pages in reading order with code, name, depth (indent 0 = top level), state, visibility and the number of sections; plus the counts of states. Start here.", {},
      guard(async () => {
        const model = await readModel(dir), lang = langOf();
        const pages = model.structure.map((s) => { const p = model.page[s.code] ?? {}; return { code: s.code, name: lsi(p.name, lang), indent: s.indent, state: p.state, visible: s.visible !== false, sections: p.sectionOrderList?.length ?? 0 }; });
        const states = pages.reduce((a, p) => { a[p.state] = (a[p.state] ?? 0) + 1; return a; }, {});
        return text({ book: { name: lsi(model.book?.name, lang), languages: model.book?.languages, primaryLanguage: model.book?.primaryLanguage, editingLanguage: lang, captionTypes: captionTypesOf(model.book) }, states, pages });
      })),
    tool("page_get", "A page: name, perex (desc), state, and its sections in order with code, languages and the uu5string content. With `text: true` the sections come as plain text only (cheaper, for reading or a review). `objects` of a section lists its pictures, diagrams, tables, code samples, videos, charts and formulas (\"image 1\", \"diagram 2\"…), which annotation_add can comment on; `source` is the line next to the object that says where it comes from (\"Zdroj: …\", \"vlastní zpracování\", a licence), null when the app found none.", { code: page, text: z.boolean().optional() },
      guard(async ({ code, text: plain }) => {
        const { model, p } = await pageOf(code);
        // the objects of a section (pictures, diagrams, tables, code…): what annotation_add can point at with `object`
        const objectsIn = (content) => { const list = sectionObjects(content, langOf(), model.book?.primaryLanguage ?? null).map((o) => ({ object: `${o.type} ${o.n}`, component: o.name, ...(o.label ? { label: o.label } : {}), ...(o.caption ? { caption: o.caption } : {}), source: o.source ?? null })); return list.length ? { objects: list } : {}; };
        const sections = p.sectionOrderList.map((c) => { const content = model.section[`${code}/${c}`]?.content ?? ""; return { code: c, languages: languagesOf(content), ...(plain ? { text: readerText(lsiGet(content, langOf()) ?? content) } : { content }), ...objectsIn(content) }; });
        const facts = await readFacts(dir), mine = facts.length ? factsForText(facts, pageText(await readModel(dir), code, langOf()), code) : [];
        return text({ code, name: p.name, desc: p.desc ?? "", state: p.state, sections, ...(mine.length ? { bookFacts: mine.map(({ id, subject, value, statement, page: on }) => ({ id, subject, value, statement, page: on })) } : {}), ...(await makeUpOf(code)) });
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
      name: z.string(), after: page.optional(), child: z.boolean().optional(), desc: z.string().optional().describe("perex: uu5string"), state: z.enum(PAGE_STATES).optional(), sections: z.array(z.string()).optional(), styleException: STYLE_EXCEPTION,
    }, guard(async ({ name, after, child, desc, state, sections = [], styleException }) => {
      const texts = sections.map((c) => sectionText(c));
      const style = await styleOf(texts.map((t, i) => ({ next: t, where: `section ${i + 1}` })), styleException);
      if (after) await pageOf(after);
      const r = await mutate("addPage", { name, lang: langOf(), after: after ?? null, child: Boolean(child), state });
      const code = r.result;
      madeHere.add(code);
      if (styleException) onStyleException(code);
      if (desc) await mutate("updatePage", code, { desc: desc.startsWith("<uu5string") ? desc : `<uu5string/>${desc}` });
      // addPage makes one empty section, as uuBookKit does: the first given content goes into it
      const model = await readModel(dir), first = model.page[code].sectionOrderList[0];
      for (const [i, t] of texts.entries()) await (i === 0 && first ? mutate("updateSection", code, first, t) : mutate("addSection", code, { content: t }));
      return done(r, { code, ...style, ...(await factsOf(code, texts)), ...(await makeUpOf(code)) });
    })),
    tool("page_update", "Change a page: name (in the editing language), desc (perex, uu5string).", { code: page, name: z.string().optional(), desc: z.string().optional() },
      guard(async ({ code, name, desc }) => done(await mutate("updatePage", code, { name, lang: langOf(), desc: desc == null ? undefined : desc.startsWith("<uu5string") ? desc : `<uu5string/>${desc}` }), { code, ...(desc != null ? await makeUpOf(code) : {}) }))),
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
    tool("page_remove", "Remove a page: its subpages move one level up, or with withSubpages they go too (a whole chapter). Ask the author before removing what they did not ask to remove.", { code: page, withSubpages: z.boolean().optional() },
      guard(async ({ code, withSubpages }) => done(await mutate("removePage", code, { withSubpages: Boolean(withSubpages) }), { code }))),
    tool("section_add", "Add a section to a page: content = uu5string (wrapped into the Lsi of the editing language); index = its position (default the end).", { page, content: z.string(), index: z.number().int().min(0).optional(), styleException: STYLE_EXCEPTION },
      guard(async ({ page: pg, content, index, styleException }) => {
        await pageOf(pg);
        const t = sectionText(content), style = await styleOf([{ next: t }], styleException);
        const r = await mutate("addSection", pg, { content: t, index });
        if (styleException) onStyleException(pg);
        return done(r, { page: pg, code: r.result, ...style, ...(await factsOf(pg, [t])), ...(await makeUpOf(pg)) });
      })),
    tool("section_update", "Change a section. Either `search` + `replace` (an exact piece of the section's uu5string, found once — the cheapest for small edits), or `content` = the new content of the editing language only (the other languages stay; for a section of several blocks give `block`, from 0), or `whole` = the whole uu5string of the section. The result is checked: only errors the change added stop it.", {
      page, code: section, search: z.string().optional(), replace: z.string().optional(), content: z.string().optional(), block: z.number().int().min(0).optional(), whole: z.string().optional(), styleException: STYLE_EXCEPTION,
    }, guard(async ({ page: pg, code, search, replace, content, block = 0, whole, styleException }) => {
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
      const style = await styleOf([{ next, before, key: `${pg}/${code}` }], styleException);
      const saved = await mutate("updateSection", pg, code, next);
      if (styleException) onStyleException(pg);
      return done(saved, { page: pg, code, ...style, ...(await factsOf(pg, [next])), ...(await makeUpOf(pg)) });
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
    // what uuBookKit shows about the book besides its pages: …/book/intro (the intro, for readers who cannot open the book) and
    // …/aboutBook (the name, the description, the logo, the copyright, the ISBN); all published with Publish as the rest
    tool("book_about_get", "What uuBookKit shows ABOUT the book, outside its pages: name and copyright (per language), isbn, tags; desc = the DESCRIPTION of the book (its desc section in the settings of the book), aboutDesc = the TEXT OF THE PAGE About the book (…/aboutBook, above its authors; another text than desc; null = not downloaded yet, pull the book) and intro = the INTRO (…/book/intro: what a reader who cannot open the book sees — what it is about, for whom, in which language, how to get access). Each per language as uu5string (`missing` = languages of the book without the text). The logo of the book: logo_get.", {},
      guard(async () => {
        const model = await readModel(dir), b = model.book ?? {}, langs = b.languages?.length ? b.languages : [b.primaryLanguage ?? langOf()];
        const textOf = (key) => {
          const raw = b[key] ?? "", byLang = {};
          for (const l of langs) byLang[l] = lsiGet(raw, l);
          if (!languagesOf(raw).length && raw.replace(/^\s*<uu5string\s*\/>/, "").trim()) byLang[b.primaryLanguage ?? langs[0]] = raw; // a text without Lsi
          return { byLanguage: byLang, missing: langs.filter((l) => !byLang[l] || !plainText(byLang[l]).trim() && !/<(?!uu5string)\w/.test(byLang[l].replace(/^<uu5string\s*\/>/, ""))), text: Object.fromEntries(Object.entries(byLang).map(([l, v]) => [l, v ? readerText(v).slice(0, 2000) : null])) };
        };
        return text({ name: b.name ?? {}, languages: langs, primaryLanguage: b.primaryLanguage ?? null, copyright: b.copyright ?? {}, isbn: b.isbn ?? null, tags: b.tags ?? [], desc: textOf("desc"), intro: textOf("intro"), aboutDesc: b.aboutDesc == null ? null : textOf("aboutDesc"),
          leadingAuthorList: b.leadingAuthorList ?? null, otherAuthorList: b.otherAuthorList ?? null, colophon: b.colophon ?? null,
          feedback: b.aboutDesc == null ? null : feedbackOf(b.aboutDesc) ?? "none: aboutDesc has no button for feedback (book_feedback_set adds one)",
          aboutPage: "The page About the book shows: aboutDesc (as \"Popis\"), the authors, the colophon (\"Tiráž\": publisher, yearOfPublishing, edition and isbn per language). desc, intro, copyright and the isbn of the settings are not on it.",
          aboutDescForm: "aboutDesc as uuBookKit books write it: <Uu5RichTextBricks.Block uu5String=\"<uu5string/><p>What the book is, what it teaches, for whom.</p><p></p><p>An invitation to send comments on the book with the button (named by its buttonName).</p>\"/> followed by the button for feedback (UuFls.Bricks.CreateIssueButton, kept exactly as it is).",
          notes: "Change them with book_text_set (desc, intro, aboutDesc: one language at a time, keep the components and the look the text has; in a book of several languages write each language), book_info_set (name, copyright, isbn, tags) and book_colophon_set (the colophon of About the book), book_authors_set (the authors on About the book; null = not downloaded from uuBookKit yet — they can still be set: the publish writes them while uuBookKit has none, else it asks the author). The author publishes them." });
      })),
    tool("book_text_set", "Write the DESCRIPTION (text \"desc\": a short paragraph or two on what the book is about, the desc of the settings of the book), the TEXT OF THE PAGE About the book (text \"aboutDesc\": what …/aboutBook shows above the authors — what the book is, for whom, how to report a request; keep the components it has, e.g. a button of the support) or the INTRO (text \"intro\": the page …/book/intro for readers without access — what the book is about, for whom, its language, how to get access) in ONE language: content = uu5string of that language only (Uu5 components, no UU5.Bricks.Lsi, no HTML); the other languages stay. Keep the structure and components the text has (book_about_get) unless the author wants another; write facts that match the book (its name, outline, languages). For a book of several languages write every language (a translation keeps the same components).", { text: z.enum(["desc", "intro", "aboutDesc"]), lang: z.string().optional().describe("language of the content (the editing language by default)"), content: z.string() },
      guard(async ({ text: key, lang, content }) => {
        const l = lang ?? langOf();
        if (key === "aboutDesc" && (await readModel(dir)).book?.aboutDesc == null) throw new Error("The studio does not have the page About the book yet: the author pulls the book from uuBookKit first.");
        const body = content.trim().startsWith("<uu5string") ? content.trim() : `<uu5string/>${content.trim()}`;
        const raw = (await readModel(dir)).book?.[key] ?? "";
        const before = lsiGet(raw, l) ?? "";
        if (key === "aboutDesc") {
          // the button for feedback stays as it is: its uuFls is changed with book_feedback_set
          const had = buttonsOf(before || (languagesOf(raw).length ? "" : raw)), has = buttonsOf(body);
          if (had.length && !has.length) throw new Error(`Not saved: the text of About the book lost its button for feedback. Keep ${had[0].whole} in it (write the text around it).`);
          const was = feedbackOf(before || raw), now = feedbackOf(body);
          if (was && now && (was.flsBaseUri !== now.flsBaseUri || was.productCode !== now.productCode)) throw new Error("Not saved: the uuFls of the button for feedback changed. Keep the button as it is; its uuFls is changed with book_feedback_set.");
        }
        const r = before ? checkEdit(before, body) : checkUu5(body);
        if (!r.ok) throw new Error(`Not saved, the uu5string has errors: ${r.errors.map((e) => String(e.message).split("\n")[0]).join("; ")}`);
        const html = htmlAdded(before, body);
        if (html.length) throw new Error(`Not saved: the book is made of uu5 components, not HTML. Instead of ${html.map((k) => `<${k}> use ${HTML_INSTEAD[k]}`).join("; ")}.`);
        const out = await mutate("setBookText", key, l, body);
        const now = (await readModel(dir)).book ?? {};
        const missing = (now.languages ?? []).filter((x) => !lsiGet(now[key] ?? "", x));
        return done(out, { text: key, lang: l, ...(missing.length ? { stillMissing: missing, todo: `Write the ${{ desc: "description", intro: "intro", aboutDesc: "text of About the book" }[key]} also in ${missing.join(", ")}.` } : {}) });
      })),
    tool("book_info_set", "Change what the page About the book shows besides the description: name and copyright as { <language>: text } (only the languages given change; \"\" removes one), isbn (ISBN-10 or ISBN-13, \"\" removes it), tags (the whole list). Change the name only when the author asks; in a book of several languages give the name and copyright in each language.", { name: z.record(z.string(), z.string()).optional(), copyright: z.record(z.string(), z.string()).optional(), isbn: z.string().optional(), tags: z.array(z.string()).max(20).optional() },
      guard(async (a) => done(await mutate("setBookInfo", a)))),
    tool("book_authors_set", "Set the AUTHORS of the book shown on the page About the book (…/aboutBook): leadingAuthorList = the main authors, otherAuthorList = the other authors; each given list replaces the whole list (read book_about_get first and keep the authors the author did not ask to change, with their uuIdentity or code). An author: name, role (the role in the book, { <language>: text } for each language of the book, e.g. { cs: \"Autor\", en: \"Author\" }), desc (optional uu5string about the author), uuIdentity (a person of Plus4U, like 1234-5678-1) — never invent a uuIdentity: without one leave it out and the author can pick the person in the card About the book.", {
        leadingAuthorList: z.array(z.object({ name: z.string(), role: z.union([z.string(), z.record(z.string(), z.string())]).optional(), desc: z.string().optional(), uuIdentity: z.string().optional(), code: z.string().optional() })).max(50).optional(),
        otherAuthorList: z.array(z.object({ name: z.string(), role: z.union([z.string(), z.record(z.string(), z.string())]).optional(), desc: z.string().optional(), uuIdentity: z.string().optional(), code: z.string().optional() })).max(50).optional(),
      },
      guard(async (a) => done(await mutate("setBookAuthors", a)))),
    tool("book_colophon_set", "Set the COLOPHON (\"Tiráž\") of the page About the book: publisher (text), yearOfPublishing (a year, null removes it), edition and isbn as { <language>: text } (only the languages given change; \"\" removes one; an ISBN must be valid ISBN-10 or ISBN-13). Only what is given changes; the copyright of the settings becomes \"© <year> <publisher>\" and their ISBN the ISBN of the primary language (do not write them again with book_info_set). Write only facts the author or the materials give (the publisher, the year, the ISBN) — ask for what is missing, never invent an ISBN.", {
        publisher: z.string().optional(), yearOfPublishing: z.union([z.number().int(), z.null()]).optional(),
        edition: z.record(z.string(), z.string()).optional(), isbn: z.record(z.string(), z.string()).optional(),
      },
      guard(async (a) => done(await mutate("setBookColophon", a)))),
    tool("book_feedback_set", "Set the uuFls of the button for feedback on the page About the book (UuFls.Bricks.CreateIssueButton in aboutDesc; the readers report their comments with it): flsBaseUri = the address of the uuFls (https://uuapp.plus4u.net/uu-flsg01-main/<awid>; an address with /userGate/… is cut to its base), productCode = the product of the book in it (group/code, e.g. support/bkbacsys). The buttons in every language get them; a text without one gets one at its end. Both \"\" removes the button. Only values the author gives — never invent a uuFls or a product code.", {
        flsBaseUri: z.string(), productCode: z.string(),
      },
      guard(async (a) => done(await mutate("setBookFeedback", a), { feedback: feedbackOf((await readModel(dir)).book?.aboutDesc) }))),
    tool("caption_types", "The TYPES OF CAPTIONS of the book (uuBookKit caption manager): { code, name: { <language>: text }, captions: how many captions of the book have it }. uuBookKit numbers the captions (<UuBookKit.References.Caption type=\"<code>\" content=\"…\"/>) of each type on its own (\"Obrázek 3\", \"Ukázka kódu 2\") and lists them in the index of captions; a caption whose type the book does not have shows no name.", {},
      guard(async () => {
        const model = await readModel(dir), types = captionTypesOf(model.book);
        const used = captionsOf(model, langOf(), model.book?.primaryLanguage ?? null).reduce((a, c) => { a[c.type] = (a[c.type] ?? 0) + 1; return a; }, {});
        return text({ types: Object.entries(types).map(([code, name]) => ({ code, name, captions: used[code] ?? 0 })), unknown: Object.keys(used).filter((c) => !(c in types)) });
      })),
    tool("caption_type_set", "Add or rename a TYPE OF CAPTIONS of the book (e.g. code \"code\", name { cs: \"Ukázka kódu\", en: \"Code sample\" } for code samples, \"equation\" for formulas): `code` 3–64 letters, digits or _ (never changes: the captions point at it), `name` in EVERY language of the book. With remove: true the type goes away (refused while a caption has it). Create the type BEFORE the first caption of it; read caption_types first and reuse a type the book has.", {
        code: z.string(), name: z.record(z.string(), z.string()).optional(), remove: z.boolean().optional(),
      },
      guard(async ({ code, name, remove }) => (remove ? done(await mutate("removeCaptionType", code), { code }) : done(await mutate("setCaptionType", code, name ?? {}), { code, types: captionTypesOf((await readModel(dir)).book) })))),
    tool("glossary_get","The terminology of the book: terms with their text in each language, a note, and keep = not translated (a product name, a term kept in English). Follow it when translating and reviewing.", {},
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
    tool("diagram_set", "Draw a uuBml diagram (UuBml.Draw.Diagram) from Mermaid: the app lays it out (never write the diagram JSON yourself). Into the section `code` of `page` in the editing language (mode append | prepend | replace with `index` of the diagram there; for a section of several blocks give `block`), or, without `code`, as a new section at the end of the page. Mermaid kinds: flowchart/graph (TD|LR), stateDiagram-v2, classDiagram, erDiagram, C4Context/C4Container, mindmap, timeline. Shapes: [text] box, [(text)] database, ((text)) circle, {text} decision; edge labels -->|label|; subgraph = a group. Labels in the editing language. ICONS: one thing has one icon in the whole book — a node with no icon of its own gets by itself the icon its thing (by its caption: \"EMBER\", \"HARDWARIO FIBER\", \"Notebook\") has in the other diagrams of the book (the report lists them in icons.sameAsElsewhere); give a node another icon only on purpose, in `overlay`: { \"nodes\": { \"<node id>\": { \"type\": … } } } where type is a key (server, notebook, router, antenna, uuGateway…), \"stencil/icon\" or { \"stencil\", \"icon\" } exactly as diagram_read gives it in its overlay for the icons of another diagram. Returns the layout report: simplify the Mermaid when it warns; icons.differentFromElsewhere = a node whose icon differs from the same thing elsewhere (make it the same unless the author wants otherwise).", {
      page, code: section.optional(), block: z.number().int().min(0).optional(), mermaid: z.string(), direction: z.enum(["TD", "LR", "BT", "RL"]).optional(), overlay: z.record(z.string(), z.any()).optional(),
      mode: z.enum(["append", "prepend", "replace"]).optional(), index: z.number().int().min(0).optional(), simpleMode: z.boolean().optional(),
    }, guard(async ({ page: pg, code, block = 0, mermaid, direction, overlay, mode, index, simpleMode = true }) => {
      const { model } = await pageOf(pg);
      let tag, report;
      // the icons of the things the book already draws (all its diagrams): the same thing gets the same icon
      const icons = iconRegister(Object.values(model.section).flatMap((x) => diagramIcons(x?.content ?? "")));
      try { ({ tag, report } = diagramFromMermaid(mermaid, { direction, overlay, simpleMode, icons })); } catch (e) { return fail(`The Mermaid could not be turned into a diagram: ${e?.message ?? e}`); }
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
    tool("image_insert", "Put a picture into the book: a file (an absolute path, e.g. a picture from a material, one you downloaded with picture_download, or one you made), `url` = the address of a picture on the web, in a uuBookKit book or a uuManagementKit document (downloaded first, as picture_download), or, with `prompt`, a picture generated by the image model the author picked, OpenAI or Google (if the author turned picture generation on). With `prompt`, `from` gives pictures to make it FROM (up to 10): a photo of a device, a person, a screenshot… that the new picture must show the same (redraw a device from its photos, an illustration of a set made of the devices of the photos). Use it whenever the author attaches pictures for a generated one or asks to use pictures as a model (\"použij obrázky jako předlohu\"): items are absolute paths of files (the pictures attached in the chat, .studio/attachments/…), paths in the project (assets/…), or the src of a picture of the book as page_get / section_get show it (…/getBinaryData?code=… or app://studio/project-asset/…), or addresses of pictures on the web. Say in the prompt what to keep from them. It is kept in the project and uploaded to uuBookKit when the author publishes. Into the section `code` of `page` (appended at the end of the section, or of its block `block` in the editing language when `inLanguage` is true; by default the picture is the same for all languages), or, without `code`, as a new section at the end of the page. `alt` = a short description in the editing language.", {
      page, code: section.optional(), file: z.string().optional(), url: z.string().optional(), prompt: z.string().optional(), size: z.enum(["1024x1024", "1536x1024", "1024x1536"]).optional(), from: z.array(z.string()).max(10).optional(), alt: z.string().optional(), inLanguage: z.boolean().optional(), block: z.number().int().min(0).optional(),
    }, guard(async ({ page: pg, code, file, url, prompt, size, from = [], alt = "", inLanguage = false, block = 0 }) => {
      const { model } = await pageOf(pg);
      let name;
      if (url && !prompt) {
        if (!pictures) return fail("Downloading pictures is not available in this app.");
        name = await addAssetFile(dir, (await pictures.download(dir, url)).file);
      } else if (file) name = await addAssetFile(dir, path.isAbsolute(file) ? file : path.join(dir, file));
      else if (prompt) {
        if (!images) return fail("Picture generation is not available in this app.");
        const models = await Promise.all(from.map(modelPicture));
        const r = await images.generate(dir, { prompt, size, name: alt || "picture", images: models });
        if (!r.file) return fail(r.message ?? "No picture was generated.");
        name = path.basename(r.file);
      } else return fail("Give `file`, `url` or `prompt`.");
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
    ...(images?.canEdit ? [
      tool("image_edit_area", "Change only a PART of a picture of the book with the image model (when the author marks an area of a picture, or a picture is right except for one place: a cable, a device, a label). The marked `areas` are made again as `prompt` says, everything else stays as it was, pixel for pixel, so the rest of a good picture is never lost. Prefer it to generating the whole picture again. `picture` = the src of the picture as it is in the section (or assets/… of the project); `areas` = rectangles in fractions of the picture's width and height from its top left ({ x, y, w, h }, 0–1; at most 4), taken from the area the author marked or from looking at the picture; make an area a little larger than the thing to change. `prompt` = what the areas must show (concrete: what is there, how it is connected, where it leads). The new picture replaces the old one wherever it is on the page (or only in section `code`); its alt and caption stay. Look at the result before you report it.", {
        page, code: section.optional(), picture: z.string(), areas: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })).min(1).max(4), prompt: z.string(),
      }, guard(async ({ page: pg, code, picture, areas, prompt }) => {
        const { model } = await pageOf(pg);
        const base = await modelPicture(picture);
        const r = await images.edit(dir, { base, areas, prompt, name: base.name.replace(/\.[^.]*$/, "") });
        if (!r.file) return fail(r.message ?? "The picture was not changed.");
        const name = path.basename(r.file);
        const src = /^assets\//.test(picture.trim()) ? assetUrl(dir, path.basename(picture.trim())) : picture.trim();
        const next = assetUrl(dir, name);
        const keys = Object.keys(model.section).filter((k) => k.startsWith(`${pg}/`) && (!code || k === `${pg}/${code}`));
        const changed = [];
        let last = null;
        for (const k of keys) {
          const content = model.section[k].content ?? "";
          if (!content.includes(src)) continue;
          last = await mutate("updateSection", pg, k.slice(pg.length + 1), content.split(src).join(next));
          changed.push(k.slice(pg.length + 1));
        }
        if (!changed.length) return text({ ok: true, picture: `assets/${name}`, note: `The picture is made (assets/${name}) but ${src} is in no section of the page${code ? ` ${code}` : ""}: put it in with image_insert file or section_update.` });
        return done(last, { page: pg, sections: changed, picture: `assets/${name}`, reused: Boolean(r.reused) });
      })),
    ] : []),
    ...(pictures ? [
      tool("pictures_find", "The pictures of a page elsewhere, to take one into the book: a web page (e.g. the product page of a device), a page of a uuBookKit book (…/book/page?code=…) or a uuManagementKit document (…?oid=…, its page with pageOid), read with the author's sign-in. → the addresses of its pictures (src) with their alt texts (and width/height when the page gives them), in the order of the page; the first ones of a web page are often its main picture (meta). Then picture_download the one you want and look at it, or give its address to image_insert url.", { url: z.string().describe("the address of the page") },
        guard(async ({ url }) => text(await pictures.find(url)))),
      tool("picture_download", "Download a picture by its address (a picture on the web, …/getBinaryData?code=… of a uuBookKit book or of a uuManagementKit document, with the author's sign-in) into the project: → `file`, its absolute path. Look at it with Read before you use it (is it the right thing, good enough?); then image_insert file, or image_insert prompt + from to generate a picture from it. Downloading changes nothing in the book.", { url: z.string().describe("the address of the picture (from pictures_find, or one you know)") },
        guard(async ({ url }) => text(await pictures.download(dir, url)))),
    ] : []),
    tool("diagram_read", "The uuBml diagrams of a section as Mermaid with their `overlay` (the icons of its nodes): to check or change one, edit the Mermaid and write it back with diagram_set mode replace, its index and the overlay; to draw another diagram with the same icons, use the types of this overlay.", { page, code: section },
      guard(async ({ page: pg, code }) => {
        const { model } = await pageOf(pg);
        const s = model.section[`${pg}/${code}`]?.content;
        if (s == null) throw new Error(`No section ${code} on page ${pg}.`);
        return text({ page: pg, code, diagrams: readDiagrams(s) });
      })),
    tool("uu5string_check", "Check uu5string before saving it (pairs of tags, attributes, uu5json, the <uu5string/> prefix).", { text: z.string() },
      guard(async ({ text: t }) => { const r = checkUu5(t); return text(r.ok ? { ok: true, warnings: r.warnings.length } : { ok: false, errors: r.errors.map((e) => String(e.message).split("\n")[0]) }); })),
    tool("sources_list", "The materials of the book the author added (files — md, txt, html, docx, pptx, pdf — and links), with the pages each one is used for. A web page has `look`: a picture of how it looks (open it with Read when its layout matters); a document with `figures` has pictures and diagrams kept (source_figures); a file with `see` (pdf, pptx, docx) can be SEEN, not only read: source_pages says on which page or slide its pictures and schemes are, source_page_view shows them.", {},
      guard(async () => text((await listSources(dir)).map(({ id, kind, file, title, url, chars, lessonOids, error, look, figures }) => ({ id, kind, title, url, chars, pages: lessonOids ?? [], error, look: look ? path.join(dir, "sources", look) : undefined, figures, see: SEE[materialPages && shownBy({ kind, file })] }))))),
    tool("source_read", "Read the text of a material (part by part for long ones: offset, limit in characters). `look` = a picture of how a web page looks.", { id: z.string(), offset: z.number().int().optional(), limit: z.number().int().optional() },
      guard(async ({ id, offset, limit }) => { const r = await readSource(dir, id, { offset, limit }); const look = r.source?.look, see = materialPages && SEE[shownBy(r.source)]; if (see) return text({ ...r, see }); return text(look ? { ...r, look: path.join(dir, "sources", look) } : r); })),
    // the colours of the book (uuBookKit settings, published with updateBook): taken from its logo
    tool("book_theme_get", "The colours of the book as uuBookKit shows it: theme.main (the colour of its bars, hsla) and fontColor (light = white text on it, dark = black). Also what the logo suggests: fromDesign = the colour of the logo designed here (logo_get), and logoPicture = the file of the logo of uuBookKit (Read it to see its colours when there is no design).", {},
      guard(async () => {
        const model = await readModel(dir), d = await readDesign(dir).catch(() => null);
        const pic = (await readdir(path.join(dir, ".studio")).catch(() => [])).find((x) => /^logo\.(png|jpg|jpeg|webp|svg)$/.test(x));
        const theme = model.book?.theme ?? null;
        return text({ theme, themeHex: theme ? toHex(theme.main) : null, fromDesign: d ? themeFromDesign({ style: d.style, colors: colorsOf(d), textColor: d.textColor }) : null, logoPicture: pic ? path.join(dir, ".studio", pic) : null });
      })),
    tool("book_theme_set", "Set the colours of the book (its settings in uuBookKit; the author publishes them): main = the colour of the bars (#rrggbb or hsla(h,s%,l%,1)); fontColor light | dark (left out = what reads better on it). Take the colour from the logo (book_theme_get) unless the author names one: the colour that covers most of the logo, not its text.", { main: z.string(), fontColor: z.enum(["light", "dark"]).optional() },
      guard(async ({ main, fontColor }) => text({ theme: await mutate("setBookTheme", { main, fontColor }) }))),
    ...(styleFromBook ? [tool("book_style_from", "Take over the look of another book at once: its colours (the settings of uuBookKit, theme) and the style of its logo (style, colours, motif, badge, colour of the title; from a logo picture made elsewhere only its colours). book = the name or folder of a book here (projects in the Studio), or url = a link to a uuBookKit book. take = what to take (both by default). The texts and pictures of the logo stay.", { book: z.string().optional(), url: z.string().optional(), take: z.array(z.enum(["theme", "logo"])).optional() },
      guard(async ({ book, url, take }) => {
        if (!book === !url) throw new Error("Give either book or url.");
        let folder = null;
        if (book) {
          const all = await listProjects(root);
          const hit = all.find((p) => p.dir === book || path.basename(p.dir) === book) ?? all.find((p) => String(p.name ?? "").toLowerCase() === book.toLowerCase());
          if (!hit) throw new Error(`No book "${book}" in the Studio. Books: ${all.map((p) => p.name || path.basename(p.dir)).join("; ")}`);
          folder = hit.dir;
        }
        const r = await styleFromBook(folder ? { book: folder } : { url }, take ?? ["theme", "logo"]);
        onLogo(); return text(r);
      }))] : []),
    // the look of a sample book (for rules of formatting): its pages as uu5strings and what they are made of
    tool("look_list", "Sample books the author gave for rules of the look (formatting): id, title, address, number of pages read.", {},
      guard(async () => text(await listLooks(dir)))),
    ...(lookFromBook ? [tool("look_add", "Read a sample book for rules of its look (formatting) when the author gives books to learn the style from (links in the message, or books here): its pages are kept as uu5strings, then look_get and look_page show them. url = a link to a uuBookKit book (up to 40 pages spread over it), or book = the name or folder of a book here. One call per book; a book already among look_list needs no new call. Not a material: never use sources for the look.", { url: z.string().optional(), book: z.string().optional() },
      guard(async ({ url, book }) => {
        if (!book === !url) throw new Error("Give either book or url.");
        let folder = null;
        if (book) {
          const all = await listProjects(root);
          const hit = all.find((p) => p.dir === book || path.basename(p.dir) === book) ?? all.find((p) => String(p.name ?? "").toLowerCase() === book.toLowerCase());
          if (!hit) throw new Error(`No book "${book}" in the Studio. Books: ${all.map((p) => p.name || path.basename(p.dir)).join("; ")}`);
          folder = hit.dir;
        }
        return text(await lookFromBook(folder ? { book: folder } : { url }));
      }))] : []),
    tool("style_profile", "THE LOOK OF THIS BOOK as the book itself writes it: rules derived from its sections where it is consistent (a component and the value of a prop in at least 80 % of at least 4 uses, e.g. Uu5Bricks.Section headerSeparator, HighlightedBox colorScheme; the outer component of a section), each with how many uses keep to it and its status: confirmed by the author (a change that breaks it is refused), auto (derived; a change that breaks it comes back as a deviation to unify) or off. Read it before you write or restyle sections, together with the rules of the section \"Vzhled\".", {},
      guard(async () => { const model = await readModel(dir); return text(await styleProfileOf(dir, model, langOf())); })),
    // ---- the facts of the book (factRegister.mjs): one value of every key fact in the whole book
    tool("facts_list", "THE FACTS OF THE BOOK: the key statements recorded for its pages (numbers, defaults, versions of standards, limits, names, definitions), each with its page, and the subjects that have two values (contradictions). With `page`: the facts that matter for that page (its own and those of other pages it speaks of). Read it before you write content that states such facts, and keep to them.", { page: page.optional() },
      guard(async ({ page: pg }) => {
        const facts = await readFacts(dir);
        const model = await readModel(dir), lang = langOf();
        const list = pg ? factsForText(facts, pageText(model, pg, lang), pg, { max: 80 }) : facts;
        const conflicts = conflictsOf(facts);
        return text({ count: facts.length, facts: list.map(({ id, subject, value, statement, page: on, source }) => ({ id, subject, value, statement, page: on, pageName: nameIn(model.page[on]?.name, lang) || null, ...(source ? { source } : {}) })), ...(conflicts.length ? { conflicts } : {}), ...(facts.length ? {} : { hint: "No facts are recorded yet: record the key facts of the pages you write (fact_record)." }) });
      })),
    tool("fact_record", "Record the KEY FACTS a page states, after you write or change it: numbers with units, default values, limits, versions of standards and specifications, dates, names of devices and products, definitions the rest of the book relies on. subject = what it is about, short and the same every time (e.g. \"výchozí interval odesílání zpráv\", \"verze specifikace LoRaWAN\"), value = the value as the page gives it (\"30 min\", \"1.0.4\"), statement = the sentence of the page. 3–10 per page, not every sentence. A subject another page gives another value is refused as a contradiction: write the book's value, or with supersede: true the new value replaces it and you must fix the pages returned in toFix in this request.", {
      page, facts: z.array(z.object({ subject: z.string(), value: z.string(), statement: z.string().optional(), source: z.string().optional() })).min(1).max(30), supersede: z.boolean().optional(),
    }, guard(async ({ page: pg, facts, supersede }) => {
      await pageOf(pg);
      const r = await recordFacts(dir, pg, facts, { supersede: Boolean(supersede) });
      if (r.saved.length) onFacts();
      return text({ saved: r.saved.length, ...(r.contradictions.length ? { contradictions: r.contradictions, todo: "Not saved: the book states these subjects with another value. Use the book's value on this page (fix the text), or call again with supersede: true when the new value is the right one and then fix the other pages." } : {}), ...(r.toFix.length ? { toFix: r.toFix, todo: "Fix these pages to the new value in this request (search the old value with page_get)." } : {}) });
    })),
    tool("fact_remove", "Remove facts from the register (ids from facts_list): a fact the page no longer states, or one recorded wrongly.", { ids: z.array(z.string()).min(1) },
      guard(async ({ ids }) => { const n = await removeFacts(dir, ids); if (n) onFacts(); return text({ removed: n }); })),
    tool("page_makeup", "THE MAKE-UP OF THE PAGES of this book: what its chapters (top-level pages), subpages and deeper pages are made of (the parts most of them have: e.g. a row of cards with the difficulty, time and lessons at the start, the contents of the chapter at the end, a section with a panel of questions at the end of a subpage; and the perex), the model page of each level and the pages that lack parts. With `page`: what that page lacks and the uu5strings of the same parts on the model page, to build them the same way. Read it before you write new chapters or subpages, so they come out like the rest of the book without the author asking.", { page: page.optional() },
      guard(async ({ page: pg }) => {
        const model = await readModel(dir), settings = await readPageSettings(dir);
        if (pg) return text(pageGaps(model, langOf(), pg, settings) ?? { page: pg, missing: [], note: "This page has all parts of its level (or its level has no make-up)." });
        const names = ["chapters", "subpages", "deeper pages"];
        return text({ levels: pagePatterns(model, langOf(), settings).map((l) => ({ level: names[l.level], builtPages: l.built, parts: l.slots.map((x) => ({ kind: x.kind, components: [x.outer, ...x.markers], at: x.at, pages: x.count })), perex: l.perex, model: { page: l.model, name: l.modelName, chosenByAuthor: l.chosen }, lacking: l.pages })) });
      })),
    tool("style_usage", "Where and how the book uses a component (and the values of one of its props), with the counts of the values: use it when a place looks other than the rest (the author asks why one heading is underlined, one box another colour) to see what the book does and unify it, and to check a deviation section_update reported. depth = how many components of the same tag it is inside (a nested Uu5Bricks.Section is a sub-heading).", { tag: z.string().describe("e.g. Uu5Bricks.Section"), prop: z.string().optional().describe("e.g. headerSeparator") },
      guard(async ({ tag, prop }) => text(styleUsage(await readModel(dir), langOf(), { tag, prop: prop ?? null })))),
    tool("style_rule_set", "Change the status of a rule of the look (id from style_profile, or of a deviation a tool reported: \"<component>:<prop>\", \"outer\"): confirmed (keep to it strictly), off (do not check it) or auto. ONLY when the author says so (\"tohle tak má být všude\", \"tady je výjimka v pořádku\").", { id: z.string(), status: z.enum(["confirmed", "off", "auto"]), value: z.string().optional().describe("for confirmed: the value to keep (default the one the book has); \"(none)\" = without the prop") },
      guard(async ({ id, status, value }) => {
        const model = await readModel(dir), prof = await styleProfileOf(dir, model, langOf());
        const [key, prop] = id === "outer" ? [null, null] : [id.slice(0, id.lastIndexOf(":")), id.slice(id.lastIndexOf(":") + 1)];
        const rule = prof.rules.find((r) => r.id === id) ?? (id === "outer" ? { id, kind: "outer", label: "the outer component of a section" } : { id, kind: "prop", key, tag: key.split("@")[0], depth: Number(key.split("@")[1] ?? 0), prop, label: `${key} ${prop}` });
        if (status === "confirmed" && rule.value == null && value == null) throw new Error("Give value: the book has no consistent value for it.");
        await setStyleRule(dir, rule, status, value);
        onStyle();
        return text({ ok: true, id, status });
      })),
    tool("style_exception_set", "Record that ONE SECTION is rightly other than a rule of the look (id from style_profile, e.g. \"outer\" or \"Uu5Bricks.Section:headerSeparator\"), with the reason: the rule of the book that wants it so (with its id, e.g. \"R-005: the row of cards at the start of a chapter\") or what the author said. Then the section is no longer reported for that rule nor counted among the places to unify, in the app and to you. Use it when you unify a rule and keep a place on purpose: one call per section you keep, never for a place you simply did not fix. Without `reason` it takes the exception away. The exceptions of a rule are in style_profile (exceptions).", {
      id: z.string(), page, section: z.string(), reason: z.string().optional().describe("why the section differs; empty = take the exception away"),
    }, guard(async ({ id, page: pg, section, reason }) => {
      const model = await readModel(dir);
      if (!model.section?.[`${pg}/${section}`]) throw new Error(`No section ${section} on page ${pg} (see page_get).`);
      const prof = await styleProfileOf(dir, model, langOf());
      if (reason?.trim() && !prof.rules.some((r) => r.id === id)) throw new Error(`No rule ${id} of the look (see style_profile).`);
      await setStyleAllowed(dir, id, `${pg}/${section}`, reason ?? "");
      onStyle();
      return text({ ok: true, id, page: pg, section, exception: reason?.trim() ? reason.trim() : null });
    })),
    tool("look_get", "What a sample book is made of, for rules of its look: the components it uses (on how many pages and sections, the values of their props such as colorScheme, significance, headerSeparator, level), the tags of its rich text, the number of sections of a page, the skeleton of each page (the outer component of each section), the perex, and the shortest example section of each main component as its uu5string. Read whole pages with look_page.", { id: z.string() },
      guard(async ({ id }) => { const l = await readLook(dir, id); return text({ id: l.id, title: l.title, url: l.url, language: l.lang, pagesInBook: l.total, ...analyzeLook(l.pages) }); })),
    tool("look_page", "One page of a sample book as it is: its perex and the uu5string of each section in order (one language), to see how a page of the kind is built.", { id: z.string(), page: z.string().describe("code of the page (from look_get skeleton)") },
      guard(async ({ id, page: code }) => { const l = await readLook(dir, id); const p = l.pages.find((x) => x.code === code); if (!p) throw new Error(`No page ${code} in the sample (see the skeleton of look_get).`); return text(p); })),
    // how the page looks: drawn as uuBookKit shows it over the whole screen, the pictures go to the model (and into .studio/shots)
    ...(pageView ? [tool("page_view", "SEE a page of the book as the reader sees it in uuBookKit over the whole screen (a desktop window, the content at most 1152 px wide as uuBookKit has it), drawn from the book here with all changes not yet published: screenshots of the page, one screen (1280 × 900) each, from the top. Use it whenever how the page LOOKS matters: before and after you change the size or place of a picture, columns, cards, tables, colours or the layout, when you design or improve the look of a page, and when the author says something looks wrong (too big, too small, crowded…): judge sizes from the screenshot, never from the props alone, and check your change in a new screenshot before you say it is done. A long page has more screens: `from` = the first screen (0-based), up to 4 a call; the answer says how many there are.", { page, lang: z.string().optional().describe("language of the page (the editing language by default)"), from: z.number().int().min(0).optional() },
      guard(async ({ page: pg, lang, from = 0 }) => {
        await pageOf(pg);
        const r = await pageView(pg, { lang: lang ?? langOf(), from, max: 4 });
        if (!r.screens.length) throw new Error(from >= r.total ? `The page has only ${r.total} screen(s) (from 0 to ${r.total - 1}).` : "The page could not be captured.");
        const shots = path.join(dir, ".studio", "shots");
        await mkdir(shots, { recursive: true });
        const files = [];
        for (const s of r.screens) { const f = path.join(shots, `${pg}-${s.index + 1}.jpg`); await writeFile(f, s.jpeg); files.push(f); }
        const last = r.screens.at(-1).index;
        const info = { page: pg, screens: `${r.screens[0].index + 1}–${last + 1} of ${r.total}`, window: `${r.width} × 900 px per screen, page ${r.height} px high`, files, ...(last + 1 < r.total ? { more: `from: ${last + 1} for the next screens` } : {}) };
        return { content: [{ type: "text", text: JSON.stringify(info, null, 2) }, ...r.screens.map((s) => ({ type: "image", data: s.jpeg.toString("base64"), mimeType: "image/jpeg" }))] };
      }))] : []),
    tool("sources_search", "Find lines in the texts of the materials that contain all the given words.", { query: z.string() },
      guard(async ({ query }) => text(await searchSources(dir, query)))),
    // templates of how a page looks: the uu5strings of a model page kept exactly, for building another page the same way
    ...(templates ? [
      tool("template_list", "The templates of how a page looks (shared by all books): id, name, where it comes from (url / page), number of sections and the components it is made of. When the author wants a page done 'like' a model page or a template, use one of them, or make one with template_from_link / template_from_page.", {},
        guard(async () => text(await templates.list()))),
      tool("template_get", "One template: its sections in order, each `content` = the uu5string of the model page exactly (the Lsi wrapper taken off), `components` it uses and `replace` = the texts and values that belong to the model page. Build the page from these contents: keep every component, prop, style, icon, colour, column width and the order of the sections; change only the texts and values in `replace` (and the perex) to fit the page you write, in the editing language. Then page_add (sections) for a new page, or section_add / section_update for an existing one. Do not substitute other components and do not invent a look of your own. `instructions` = what the author wants changed, kept or left out: follow them.", { id: z.string() },
        guard(async ({ id }) => {
          const t = await templates.get(id), lang = langOf();
          const inner = (c) => { const p = splitBlocks(c).find((b) => b.lsi); if (!p) return c; const m = c.match(/<UU5\.Bricks\.Lsi\.Item[^>]*>([\s\S]*?)<\/UU5\.Bricks\.Lsi\.Item>/); return m ? `<uu5string/>${m[1].trim()}` : c; };
          return text({ id: t.id, name: t.name, url: t.url, from: t.from, ...(t.note ? { instructions: `The author's instructions for this template (follow them): ${t.note}` } : {}), perex: t.desc ? (lsiGet(t.desc, lang) ?? inner(t.desc)) : "", sections: t.sections.map((x) => ({ index: x.index, content: lsiGet(x.content, lang) ?? inner(x.content), components: x.components, replace: x.replace })) });
        })),
      tool("template_from_link", "Make a template from a page of a uuBookKit book on Plus4U (a link …/book/page?code=…): its sections are kept exactly as uu5strings. Use it when the author gives a link to a model page ('like this', 'jako vzor'); the material downloaded from such a link has only its text, not its look. Returns the template; then template_get.", { url: z.string(), name: z.string().optional() },
        guard(async ({ url, name }) => text(await templates.fromLink(url, name)))),
      tool("template_from_page", "Make a template from a page of this book (its sections as they are), e.g. when the author says a page is the model for others.", { code: page, name: z.string().optional() },
        guard(async ({ code, name }) => text(await templates.fromPage(dir, code, name)))),
      tool("template_create", "Define a new template of how a page looks from uu5strings you write (when the author describes a look to keep, or asks to save one): name, sections = the uu5string of each section in order (only the content, no Lsi; with example texts and values the agent replaces later), note = how to fill it (what each value means, what to keep), perex optional. Check the uu5strings first (uu5string_check).", { name: z.string(), sections: z.array(z.string()).min(1), note: z.string().optional(), perex: z.string().optional() },
        guard(async ({ name, sections, note, perex }) => { templateSections(sections); return text(await templates.create({ name, sections, note: note ?? "", desc: perex ?? "" })); })),
      tool("template_update", "Change an existing template (template_list for its id) when the author asks to adjust or save it: name, note (the instructions; give the whole new text), perex, sections (ALL its sections in order, the uu5string of each, no Lsi; take them from template_get and change what the author asked), or page = a page of this book to take its sections from again (e.g. after the page was reworked into the model).", { id: z.string(), name: z.string().optional(), note: z.string().optional(), perex: z.string().optional(), sections: z.array(z.string()).optional(), page: page.optional() },
        guard(async ({ id, name, note, perex, sections, page: from }) => {
          if (sections && from) throw new Error("Give either sections or page, not both.");
          if (sections) templateSections(sections);
          let r = from ? await templates.refreshFromPage(id, dir, from) : null;
          if (name != null || note != null || perex != null || sections) r = await templates.update(id, { name, note, desc: perex, sections });
          if (!r) throw new Error("Nothing to change: give name, note, perex, sections or page.");
          return text(r);
        })),
    ] : []),
    tool("source_figures", "The pictures and diagrams of a material (a uuBookKit book, a uuManagementKit document, a uuCourseKit course), kept as they were: its text has a marker in their place, \"[F3 diagram: …]\" or \"[F2 picture: …]\". A picture has `file` (look at it) and alt, a diagram a summary of its blocks; with `figure` one of them, a diagram also as Mermaid. Take them over into the book with source_figure_insert; do not draw them again.", { id: z.string(), figure: z.string().optional() },
      guard(async ({ id, figure }) => {
        // a file: the answer itself says where the pictures are, so the agent does not end with "no pictures kept"
        if (materialPages && shownBy((await listSources(dir)).find((s) => s.id === id))) return text(`This material is a file and its pictures CAN be seen and taken over: look at the right one with source_page_view (id ${id}), then source_figure_insert puts it into the book (figure p5 = the whole page, p5.1, d3; crop for a part). Where they are (as source_pages ${id}):\n${pagesText(await materialPages.index(dir, id))}`);
        const list = await figuresForAgent(dir, id, { figure, full: Boolean(figure) });
        if (!list.length) return text(figure ? `The material ${id} has no figure ${figure}.` : `The material ${id} has no pictures or diagrams kept (download it again in Materials if it should have some).`);
        return text(list);
      })),
    ...(materialPages ? [
      tool("source_pages", "Where the pictures and schemes of a FILE of the materials are (pdf, pptx, docx; also one added long ago). Of a pdf or a presentation: its pages or slides with their titles, the pictures on each (p20.1 = the first picture of page 20, its place in % of the page) and how much is drawn there by lines and shapes (a scheme drawn in the program is no picture file: look at the whole page p20). Of a Word document, which has no fixed pages: its pictures and drawings d1, d2, … with the heading they are under and the text around them (the caption). Then look at the right one with source_page_view; do not look at all of them.", { id: z.string(), from: z.number().int().min(1).optional().describe("the first page or slide to list"), to: z.number().int().min(1).optional() },
        guard(async ({ id, from = 1, to = Infinity }) => text(pagesText(await materialPages.index(dir, id), from, to)))),
      tool("source_page_view", "SEE pages, slides and pictures of a file of the materials (pdf, pptx, docx) as real pictures, with everything on them: embedded pictures, schemes drawn by lines and shapes, tables, equations. `figures` = up to 4 of: p20 (the whole page or slide 20), p20.1 (its first picture), d3 (the third picture of a Word document) from source_pages. `crop` shows a part of it bigger, in % of that figure: use it to read small labels, and to find the part with just the scheme (without the title and the footer of the slide) that you then take over with the same crop in source_figure_insert. You CAN see the pictures of materials: never say the studio gives you only their text. Changes nothing in the book.", { id: z.string(), figures: z.array(z.string()).min(1).max(4), crop: cropArg },
        guard(async ({ id, figures, crop }) => {
          const seen = [], failed = [];
          for (const figure of figures) try { seen.push({ figure, ...(await materialPages.look(dir, id, figure, { crop })) }); } catch (e) { if (figures.length === 1) throw e; failed.push({ figure, error: String(e?.message ?? e) }); }
          if (!seen.length) return fail(failed.map((f) => `${f.figure}: ${f.error}`).join("\n"));
          const info = { material: id, pictures: seen.map(({ figure, file, name, missing }) => ({ figure, name: name || undefined, file, notShown: missing.length ? missing : undefined })), failed: failed.length ? failed : undefined };
          return { content: [{ type: "text", text: JSON.stringify(info, null, 2) }, ...seen.map((s) => ({ type: "image", data: s.data.toString("base64"), mimeType: s.type }))] };
        })),
    ] : []),
    tool("source_figure_insert", "Put a picture or a diagram of a material into the book as it was in the material (from source_figures: material `id`, `figure` like F3; of a file pdf, pptx, docx from source_pages: p20 = the whole page, p20.1 = a picture on it, d3 = a picture of a Word document, with `crop` only a part in %: look at it with source_page_view first, and for a scheme on a slide crop away the title and the footer): a diagram as the same UuBml.Draw.Diagram, a picture as a picture of the book. Into the section `code` of `page` (a diagram into the editing language: mode append | prepend | replace with `index`, `block` for a section of several blocks; a picture appended to the section), or, without `code`, as a new section at the end of the page. To change a diagram afterwards (labels in another language, a detail), read it with diagram_read and write it with diagram_set mode replace. `alt` overrides the description of a picture.", {
      id: z.string(), figure: z.string(), page, code: section.optional(), block: z.number().int().min(0).optional(), mode: z.enum(["append", "prepend", "replace"]).optional(), index: z.number().int().min(0).optional(), alt: z.string().optional(), crop: cropArg,
    }, guard(async ({ id, figure, page: pg, code, block = 0, mode, index, alt, crop }) => {
      const { model } = await pageOf(pg);
      const ofFile = /^[pd]\d/i.test(figure) && materialPages;
      if (ofFile && code && model.section[`${pg}/${code}`]?.content == null) throw new Error(`No section ${code} on page ${pg}.`);
      const f = ofFile ? await pictureOfFile(id, figure, crop) : await figureOf(dir, id, figure);
      if (f.kind === "image") {
        const more = { figure, ...(f.origin ? { origin: f.origin, notShown: f.notShown, note: `Write under the picture a caption with its origin, in the words the rules of the book give (the material: ${f.origin}; if the page itself names the author or the source of the picture, name that), and refer to the picture in the text.` } : {}) };
        const tag = f.file ? imageTag(assetUrl(dir, await addAssetFile(dir, f.file)), alt ?? f.alt) : imageTag(f.src, alt ?? f.alt);
        if (!code) { const r = await mutate("addSection", pg, { content: `<uu5string/>${tag}` }); return done(r, { page: pg, code: r.result, ...more }); }
        const before = model.section[`${pg}/${code}`]?.content;
        if (before == null) throw new Error(`No section ${code} on page ${pg}.`);
        return done(await mutate("updateSection", pg, code, `${before}${tag}`), { page: pg, code, ...more });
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
    tool("rules_add", "Record a rule yourself, without asking: one the author stated or confirmed, the general rule behind a correction of the author (what you did wrong or forgot), or a convention your work settled (end it with \"(odvozeno)\"). One rule per call, in the language of the book; rules_get first, rules_update instead of a duplicate. scope 'book' (default) or 'global' (only when the author says it holds for all books); section e.g. 'Obecné', 'Struktura knihy', 'Jazyk a styl', 'Terminologie', 'Grafika'. Returns its id.", { text: z.string(), scope: z.enum(["book", "global"]).optional(), section: z.string().optional() },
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
      id: a.id, kind: a.kind, status: a.status, page: a.page, section: a.section, lang: a.lang ?? undefined, color: a.color ?? undefined, label: a.label ?? undefined,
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
      tool("annotation_add", "Annotate a piece of a section without changing it. quote = the exact text as the reader sees it (plain text, no tags; a sentence or a few words, unique in the section — add prefix/suffix when it repeats). kind: comment (a remark, body required), suggestion (a proposed rewrite of the quoted text: replacement = the new plain text, body = why; the author accepts or rejects it), highlight (color: yellow check, green ok, red rewrite, blue translate, purple expand), task. Use suggestions for language review findings, one per finding. To comment on a picture, a UuBml diagram, a table, a code sample, a video, a chart or a formula give `object` instead of quote (as page_get lists it, e.g. \"image 1\", \"diagram 2\"); kinds comment, highlight or task. Only sections can be annotated, not the name or the perex of a page (write a proposal for them in the chat).", {
        page, section, quote: z.string().min(1).optional(), object: z.string().optional().describe("instead of quote: an object of the section as page_get lists it, e.g. 'image 1', 'diagram 2', 'table 1'"), prefix: z.string().optional(), suffix: z.string().optional(),
        kind: z.enum(["comment", "suggestion", "highlight", "task"]), body: z.string().optional(), replacement: z.string().optional(),
        color: z.enum(["yellow", "green", "red", "blue", "purple"]).optional(),
        lang: z.string().optional().describe("language of the book the quoted text (or the object) is in, e.g. 'en'; give it when it is not the editing language"),
      }, guard(async (a) => {
        if (a.lang) {
          const langs = [...new Set([langOf(), ...((await readModel(dir)).book?.languages ?? [])])];
          if (!langs.includes(a.lang)) return fail(`The book has no language ${a.lang} (languages: ${langs.join(", ")}).`);
        }
        if (a.kind === "suggestion" && a.replacement == null) return fail("A suggestion needs `replacement`.");
        if ((a.kind === "comment" || a.kind === "task") && !a.body) return fail("A comment needs `body`.");
        const { object, ...rest } = a;
        let target;
        if (object) {
          target = parseObjectRef(object);
          if (!target) return fail(`\`object\` is like "image 1" or "diagram 2" (types: image, diagram, table, code, video, chart, formula), not „${object}“.`);
          if (a.kind === "suggestion") return fail("A suggestion needs a quoted text; comment on an object with kind comment.");
        } else if (!a.quote) return fail("Give `quote` (a piece of the text) or `object` (a picture, diagram, table… of the section).");
        const r = await annotations.add(dir, { ...rest, ...(target ? { target, quote: undefined } : {}), lang: a.lang ?? langOf(), agent: true, visibility: "team" });
        return text({ ok: true, id: r.id, lang: r.lang, ...(r.target ? { object: `${r.target.type} ${r.target.n}` } : { quote: quoteOf(r.anchor) }) });
      })),
      tool("annotation_reply", "Reply in the thread of an annotation (answer the author's question or comment; say what you changed).", { id: z.string(), body: z.string().min(1) },
        guard(async ({ id, body }) => { await annotations.reply(dir, id, body, { agent: true }); return text({ ok: true }); })),
      tool("page_checked", "Record that you finished a check of the review on a page (call it once per page when its check is done, also when you found nothing): check = language (the language review), citation (citations and copyright), fact (the fact review) or persona (reading as a persona). The Review of the Studio shows the pages checked by the agent and which changed since.", { page, check: z.enum(["language", "citation", "fact", "persona"]) },
        guard(async ({ page: pg, check }) => {
          const model = await readModel(dir);
          if (!model.page[pg]) throw new Error(`No page ${pg}.`);
          const r = await annotations.setAgentChecked(dir, pg, check, pageFingerprint(model, pg));
          return text({ ok: true, page: pg, checks: Object.keys(r.checks ?? {}) });
        })),
      tool("annotation_resolve", "Mark an annotation resolved (after doing what it asked) — not for suggestions, which the author accepts.", { id: z.string() },
        guard(async ({ id }) => { await annotations.update(dir, id, { status: "resolved" }); return text({ ok: true }); })),
    ];
  }
  // ---- the logo of the book (bookLogoDesign.mjs): the agent designs it, the author sees it in Graphics and uploads it
  const logoOut = (d) => { const { version, ...rest } = d; return rest; };
  tools.push(
    // model logos the author likes (all books): the logo of the book follows their style
    ...(logoModels ? [
      tool("logo_models", "The model logos the author keeps for all books (pictures of logos they like, logos made in uuCourseKit Studio): id, name, note (what to take from it), path of the picture (look at it with Read), colors read from it, design (a course logo: style plus4u with its gradient). `take` = what the author wants taken from each (colors, style, motif, icon): combine the models by it. Look at them before designing a logo and follow them unless the author says otherwise. Also the courses of uuCourseKit Studio and the other books of the studio with a logo that can become a model.", {},
        guard(async () => text({ models: await logoModels.list(), courses: (await logoModels.courses()).map(({ course, name }) => ({ course, name })), books: (await logoModels.books(dir)).map(({ book, name, designed }) => ({ book, name, designed })) }))),
      tool("logo_model_add", "Keep a model logo: a picture (file: e.g. a logo or a screenshot the author attached in the chat, its path from the message, relative to the book folder or absolute), the logo of a course of uuCourseKit Studio (course) or of another book of the studio (book) — names from logo_models. note = what the author says about it; take = what to take from it (colors, style, motif, icon).", { file: z.string().optional(), course: z.string().optional(), book: z.string().optional(), name: z.string().optional(), note: z.string().optional(), take: z.array(z.enum(TAKE)).optional() },
        guard(async ({ file, course, book, name, note, take }) => {
          if ([file, course, book].filter(Boolean).length !== 1) throw new Error("Give one of file, course or book.");
          let m = course ? await logoModels.addCourse(course, { note }) : book ? await logoModels.addBook(book, { note }, dir) : await logoModels.addFile(dir, file, { name, note });
          if ((course || book) && name || take) m = await logoModels.update(m.id, { ...(name && (course || book) ? { name } : {}), ...(take ? { take } : {}) });
          return text(m);
        })),
      tool("logo_model_update", "Change a model logo: name, note, take (what to take from it: colors, style, motif, icon), or remove it (remove: true).", { id: z.string(), name: z.string().optional(), note: z.string().optional(), take: z.array(z.enum(TAKE)).optional(), remove: z.boolean().optional() },
        guard(async ({ id, name, note, take, remove }) => text(remove ? { removed: await logoModels.remove(id) } : await logoModels.update(id, { name, note, take })))),
      tool("logo_model_apply", "Give the logo of this book what model logos have: one id, or several to combine (in order, a later one wins; of each what its `take` says, or `take` here for all). Then adjust the rest (titles, picture) with logo_set.", { ids: z.array(z.string()).min(1), take: z.array(z.enum(TAKE)).optional() },
        guard(async ({ ids, take }) => { const r = await logoModels.apply(dir, ids, take ?? null); onLogo(); return text({ ok: true, taken: r?.applied ?? {}, design: logoOut((await readDesign(dir)) ?? {}) }); })),
    ] : []),
    tool("logo_get", "The design of the book logo (tab Graphics: six pictures 16:9, 3:2, 4:3, 2:3, 10:1, 1:10 per language, drawn from this design) and the options for logo_set.", {},
      guard(async () => {
        const model = await readModel(dir);
        const d = await startDesign(dir, model.book ?? {}, { appDir });
        const languages = model.book?.languages ?? [], missing = missingTexts(d, languages);
        return text({ design: logoOut(d), languages, ...(languages.length > 1 ? { onePerLanguage: `The book has ${languages.length} languages: uuBookKit keeps a logo for each (${languages.join(", ")}). Give every text in every language.`, ...(Object.keys(missing).length ? { missing } : {}) } : {}), options: { style: STYLES, color: [...Object.keys(COLOR_MAP), "#rrggbb"], motif: MOTIFS }, notes: "style book = flat colour with a motif, a white title (max 3 lines), a white line picture, the company logo and a badge; style plus4u = gradient of the type colour with subtitle, title, generation (gNN), author (2:3) and the picture as a faint icon. Texts are per language ({ en, cs }); the badge is one text for all languages or per language; `pictures` = a picture of one language over the common `picture`." });
      })),
    tool("logo_set", "Change the design of the book logo. Give only what changes: title / subtitle / author as { <language>: text } (a line break with \\n) — in a book of several languages one for EVERY language, in its words; generation (\"01\"), badge (e.g. BOOK, COURSE, max 16 chars: one text for all languages, or { <language>: text } when it differs, e.g. { en: \"BOOK\", cs: \"KNIHA\" }), color (a type colour or #rrggbb), motif, style. picture: { file: absolute path of an SVG/PNG } or { prompt: what a simple line icon shows } (generated, transparent, drawn white), or null to remove it; with `lang` the picture is of that language only (a picture with words, or one that must differ), and { lang, remove: true } takes it away (the common picture shows again). company: { file } or null. The author uploads the logo to uuBookKit, not you.", {
      style: z.enum(STYLES).optional(), title: z.record(z.string()).optional(), subtitle: z.record(z.string()).optional(), author: z.record(z.string()).optional(),
      generation: z.string().regex(/^\d{0,2}$/).optional(), badge: z.union([z.string().max(16), z.record(z.string(), z.string().max(16))]).optional(), color: z.string().optional(), color2: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(), motif: z.enum(MOTIFS).optional(),
      pictureTint: z.enum(["white", "none"]).optional(),
      picture: z.union([z.object({ file: z.string(), lang: z.string().optional() }), z.object({ prompt: z.string().min(3), lang: z.string().optional() }), z.object({ lang: z.string(), remove: z.literal(true) }), z.null()]).optional(),
      company: z.union([z.object({ file: z.string() }), z.null()]).optional(),
    }, guard(async ({ picture, company, ...patch }) => {
      const model = await readModel(dir), book = model.book ?? {};
      await startDesign(dir, book, { appDir });
      const before = (await readDesign(dir)) ?? {};
      for (const k of ["title", "subtitle", "author"]) if (patch[k]) patch[k] = { ...(before[k] ?? {}), ...patch[k] };
      if (patch.color && !COLOR_MAP[patch.color] && !/^#[0-9a-f]{6}$/i.test(patch.color)) return fail(`Unknown colour ${patch.color}: one of ${Object.keys(COLOR_MAP).join(", ")} or #rrggbb.`);
      let d = await patchDesign(dir, patch, book);
      const fileOf = (f) => readFile(path.isAbsolute(f) ? f : path.join(dir, f));
      const pictureLang = picture?.lang ?? null;
      if (pictureLang && !(book.languages ?? []).includes(pictureLang)) return fail(`The book has no language ${pictureLang}.`);
      if (picture === null) d = await removePicture(dir, "picture");
      else if (picture?.remove) d = await removePicture(dir, "picture", { lang: pictureLang });
      else if (picture?.file) d = await setPicture(dir, "picture", await fileOf(picture.file), { lang: pictureLang });
      else if (picture?.prompt) {
        if (!images) return fail("Picture generation is not available in this app (the author can turn it on in Settings); give picture.file instead.");
        const r = await images.generate(dir, { prompt: `${picture.prompt}. A simple flat line icon, white strokes on a transparent background, no text, no frame.`, size: "1024x1024", transparent: true, name: "logo-picture" });
        if (!r.file) return fail(r.message ?? "No picture was generated.");
        d = await setPicture(dir, "picture", await readFile(path.resolve(dir, r.file)), { lang: pictureLang });
      }
      if (company === null) d = await removePicture(dir, "company");
      else if (company?.file) d = await setPicture(dir, "company", await fileOf(company.file), { appDir });
      onLogo();
      const missing = missingTexts(d, book.languages ?? []);
      return text({ ok: true, design: logoOut(d), shown: "The author sees the logo in the tab Graphics → Design the logo.", ...((book.languages ?? []).length > 1 && Object.keys(missing).length ? { missing, todo: `One logo per language: give ${Object.entries(missing).map(([l, k]) => `${k.join(", ")} in ${l}`).join("; ")} (otherwise that logo shows the text of another language).` } : {}) });
    })),
  );
  return { tools, server: () => createSdkMcpServer({ name: SERVER, version: "0.1.0", tools }) };
}

