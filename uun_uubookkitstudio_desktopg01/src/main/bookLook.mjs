// The look of a sample book, for rules of formatting: the uu5strings of its pages (a uuBookKit book on Plus4U, or a book here) kept
// as they are, and what they are made of — which components, with which props and values, how a page and a section are built. The
// agent reads it (look_get, look_page) and proposes rules of the look; the material of a link has only the text, not the look.
// A sample is kept in the project: .studio/looks/<id>.json.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { STUDIO_DIR } from "@uun/uustudio-core/store";
import { pageOrder } from "@uun/uustudio-core/bookDownload";

const lsiText = (v, lang) => (v && typeof v === "object" ? v[lang] || v.cs || v.en || Object.values(v).find(Boolean) || "" : String(v ?? ""));
const LSI = /<(UU5|Uu5)\.Bricks\.Lsi>([\s\S]*?)<\/\1\.Bricks\.Lsi>/g;
const ITEM = /<(?:UU5|Uu5)\.Bricks\.Lsi\.Item\s+language=["']?([\w-]+)["']?\s*>([\s\S]*?)<\/(?:UU5|Uu5)\.Bricks\.Lsi\.Item>/g;

/** A section (or a perex) in one language: each Lsi block gives the item of `lang` (or its first item); the rest stays as it is. */
export function oneLanguage(content, lang) {
  const s = String(content ?? "").replace(LSI, (whole, _g, body) => {
    const items = [...body.matchAll(ITEM)].map((m) => ({ lang: m[1], inner: m[2].replace(/^\s*<uu5string\s*\/>/, "").trim() }));
    return (items.find((i) => i.lang === lang) ?? items[0])?.inner ?? "";
  });
  const body = s.replace(/^\s*<uu5string\s*\/>/, "").trim();
  return body ? `<uu5string/>${body}` : "";
}

/** The uu5string with the quotes of nested uu5strings unescaped, so the components inside attributes are read too. */
const flat = (s) => String(s ?? "").replace(/\\+"/g, '"').replace(/\\+n/g, "\n");
const TAG = /<([A-Z]\w*(?:\.\w+)+)\b([^<>]*)/g; // the props up to the first < or > (a nested uu5string in a prop ends them)
const HTML = /<(p|h[1-6]|ul|ol|li|strong|b|em|i|u|code|pre|blockquote|table|br|a|span|div|sub|sup|mark)\b/gi;
const SKIP_PROP = /^(uu5string|uu5String|content|value|data|src|href|code|header|label|title|alt|desc|id|key|ref|style|className|text)$/;

/** The props of a tag: { name: value } (a bare prop = "true"); long values and values that are texts are left out. */
export function propsOf(attrs) {
  const out = {};
  for (const m of String(attrs ?? "").matchAll(/([A-Za-z][\w-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>/]+)))?/g)) {
    const [, name, a, b, c] = m;
    const v = a ?? b ?? c ?? "true";
    if (SKIP_PROP.test(name) || /^(data|aria)-/.test(name) || v.length > 40 || /<|\n/.test(v)) continue;
    out[name] = v.trim();
  }
  return out;
}

/** The outer component of a section (Lsi left out): what the section is, e.g. Uu5Bricks.Section or UU5.Bricks.Row. */
const OUTER = new RegExp(TAG.source);
const outerOf = (content) => OUTER.exec(flat(content))?.[1] ?? (String(content ?? "").replace(/<uu5string\s*\/>/, "").trim() ? "text" : null);

/**
 * What a sample is made of. `pages` = [{ code, title, desc, sections: [uu5string in one language] }]. Returns the components with the
 * number of pages and sections they are in and the values of their props, the HTML tags of rich text, how many sections a page has,
 * the skeleton of each page (the outer component of each of its sections) and one shortest example section of each component.
 */
export function analyzeLook(pages, { examples = 14, exampleChars = 2500 } = {}) {
  const comp = new Map(), html = {}, perex = { pages: 0, components: {} };
  let sections = 0;
  const counts = [];
  const skeleton = [];
  for (const p of pages) {
    const list = (p.sections ?? []).filter((c) => String(c ?? "").replace(/<uu5string\s*\/>/, "").trim());
    counts.push(list.length);
    skeleton.push({ code: p.code, title: p.title, sections: list.map(outerOf) });
    if (String(p.desc ?? "").replace(/<uu5string\s*\/>/, "").trim()) {
      perex.pages++;
      for (const m of flat(p.desc).matchAll(TAG)) perex.components[m[1]] = (perex.components[m[1]] ?? 0) + 1;
    }
    list.forEach((content, index) => {
      sections++;
      const f = flat(content), inSection = new Set();
      for (const m of f.matchAll(TAG)) {
        const tag = m[1];
        if (/\.Lsi(\.Item)?$/.test(tag)) continue;
        let c = comp.get(tag);
        if (!c) comp.set(tag, (c = { tag, uses: 0, pages: new Set(), sections: 0, props: {}, example: null }));
        c.uses++; c.pages.add(p.code);
        if (!inSection.has(tag)) {
          inSection.add(tag); c.sections++;
          if (!c.example || content.length < c.example.content.length) c.example = { page: p.code, pageTitle: p.title, index, content };
        }
        for (const [k, v] of Object.entries(propsOf(m[2]))) { const pv = (c.props[k] ??= {}); pv[v] = (pv[v] ?? 0) + 1; }
      }
      for (const m of f.matchAll(HTML)) { const t = m[1].toLowerCase(); html[t] = (html[t] ?? 0) + 1; }
    });
  }
  const components = [...comp.values()].sort((a, b) => b.pages.size - a.pages.size || b.uses - a.uses).map((c) => ({
    tag: c.tag, pages: c.pages.size, sections: c.sections, uses: c.uses,
    props: Object.fromEntries(Object.entries(c.props).map(([k, vals]) => [k, Object.fromEntries(Object.entries(vals).sort((a, b) => b[1] - a[1]).slice(0, 8))])),
  }));
  // examples: the shortest section of each of the most used components, each section once (`for` = the components it shows)
  const seen = new Set(), picked = [];
  for (const c of [...comp.values()].sort((a, b) => b.pages.size - a.pages.size || b.uses - a.uses)) {
    if (picked.length >= examples || !c.example) continue;
    const key = `${c.example.page}#${c.example.index}`;
    if (seen.has(key)) { picked.find((e) => `${e.page}#${e.section}` === key)?.for.push(c.tag); continue; }
    seen.add(key);
    const s = c.example.content;
    picked.push({ for: [c.tag], page: c.example.page, pageTitle: c.example.pageTitle, section: c.example.index, content: s.length > exampleChars ? `${s.slice(0, exampleChars)}…` : s, truncated: s.length > exampleChars });
  }
  const sum = counts.reduce((a, b) => a + b, 0);
  return {
    pages: pages.length, sections,
    sectionsPerPage: counts.length ? { min: Math.min(...counts), max: Math.max(...counts), avg: Math.round((sum / counts.length) * 10) / 10 } : null,
    perex: { pages: perex.pages, components: perex.components },
    components, html, skeleton, examples: picked,
  };
}

/** Up to `max` codes spread evenly over the book (its first pages, its middle, its end), in the order of the book. */
export function spread(codes, max) {
  if (codes.length <= max) return codes;
  const out = new Set();
  for (let i = 0; i < max; i++) out.add(codes[Math.round((i * (codes.length - 1)) / (max - 1))]);
  return [...out];
}

/** The pages of a uuBookKit book for a sample: `get(cmd, params)` calls the book. `only` = the codes picked (else spread over the book). */
export async function sampleFromBook(get, { only = null, maxPages = 40, parallel = 6 } = {}) {
  const [book, structure] = await Promise.all([get("loadBook"), get("getBookStructure")]);
  const lang = book.primaryLanguage || book.languages?.[0] || "cs";
  const map = structure.itemMap ?? {};
  const visible = pageOrder(structure).filter((c) => map[c] && map[c].visible !== false && map[c].state !== "closed");
  const pick = Array.isArray(only) && only.length ? new Set(only) : null;
  const codes = spread(visible.filter((c) => !pick || pick.has(c)), maxPages);
  const pages = new Array(codes.length), failed = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(parallel, codes.length) }, async () => {
    while (next < codes.length) {
      const i = next++, code = codes[i];
      try {
        const p = await get("loadPage", { code });
        pages[i] = { code, title: lsiText(p?.name, lang) || lsiText(map[code]?.label, lang) || code, desc: oneLanguage(p?.desc?.content ?? p?.desc ?? "", lang), sections: (Array.isArray(p?.body) ? p.body : []).map((s) => oneLanguage(s?.content, lang)) };
      } catch (e) { failed.push({ code, error: e.message }); }
    }
  }));
  return { title: lsiText(book.name, lang) || "uuBookKit", lang, total: visible.length, pages: pages.filter(Boolean), failed };
}

/** The pages of a book here (its model) for a sample. */
export function sampleFromModel(model, { maxPages = 60 } = {}) {
  const lang = model.book?.primaryLanguage || model.book?.languages?.[0] || "cs";
  const order = (model.structure ?? []).map((s) => s.code).filter((c) => model.page[c]);
  const codes = spread(order, maxPages);
  const pages = codes.map((code) => {
    const p = model.page[code];
    return { code, title: lsiText(p.name, lang) || code, desc: oneLanguage(p.desc ?? "", lang), sections: (p.sectionOrderList ?? []).map((c) => oneLanguage(model.section[`${code}/${c}`]?.content ?? "", lang)) };
  });
  return { title: lsiText(model.book?.name, lang) || "", lang, total: order.length, pages, failed: [] };
}

const looksDir = (dir) => path.join(dir, STUDIO_DIR, "looks");
const lookFile = (dir, id) => path.join(looksDir(dir), `${String(id).replace(/[^\w-]/g, "")}.json`);
const summaryOf = (l) => ({ id: l.id, title: l.title, url: l.url ?? null, from: l.from ?? null, created: l.created, pages: l.pages.length, total: l.total ?? l.pages.length, failed: l.failed?.length ?? 0 });

/** Keeps a sample in the project; returns its summary. */
export async function saveLook(dir, { title, url = null, from = null, lang, total, pages, failed = [] }) {
  if (!pages?.length) throw new Error("The sample book has no pages that could be read.");
  await mkdir(looksDir(dir), { recursive: true });
  const l = { id: `look${randomBytes(4).toString("hex")}`, title: String(title || "Vzorová kniha").slice(0, 200), url, from, lang, total, created: new Date().toISOString(), pages, failed };
  await writeFile(lookFile(dir, l.id), JSON.stringify(l, null, 1));
  return summaryOf(l);
}

export async function readLook(dir, id) {
  try { return JSON.parse(await readFile(lookFile(dir, id), "utf8")); } catch { throw new Error(`No sample book ${id} (see look_list).`); }
}

export async function listLooks(dir) {
  const names = await readdir(looksDir(dir)).catch(() => []);
  const all = await Promise.all(names.filter((n) => n.endsWith(".json")).map((n) => readFile(path.join(looksDir(dir), n), "utf8").then((x) => summaryOf(JSON.parse(x)), () => null)));
  return all.filter(Boolean).sort((a, b) => String(b.created).localeCompare(String(a.created)));
}
