// What the components of uuBookKit show from the whole book, worked out by the studio (uuBookKit makes them in its own app):
//  - UuBookKit.References.Caption: the captions of figures, diagrams and tables, numbered by type in the reading order of the book
//  - UuBookKit.References.CaptionIndex: the list of those captions (of one type, or all) with the pages they are on
//  - UuBookKit.Bricks.Contents: the table of contents (the whole book, or with `subtree` the pages under one page)
//  - UuBookKit.References.Quotation: the content of an entry of the dictionary of the book (codes collected here, content downloaded)
// Pure, used by the window and the main process.
import { inLanguage } from "./translation.js";

/** Attributes of a tag, whatever the escaping level of its quotes (a tag inside an attribute has \" or \\\"); `page ="1"` too. */
export function attrs(tag) {
  const out = {};
  for (const m of String(tag).matchAll(/([\w-]+)\s*=\s*(\\*)"([\s\S]*?)\2"/g)) out[m[1]] = m[3];
  // a flag without a value (<UuBookKit.Bricks.Contents subtree/>)
  for (const m of String(tag).replace(/([\w-]+)\s*=\s*(\\*)"[\s\S]*?\2"/g, " ").matchAll(/\s([\w-]+)(?=[\s/>]|$)/g)) if (!(m[1] in out)) out[m[1]] = true;
  return out;
}


// ---- the types of captions of the book (uuBookKit …/book/captionManager: getCaptionTypeMap / setCaptionTypeMap) ----------------------
// uuBookKit keeps them as typeMap { <code>: { name: { <lang>: text | null } } }; the studio keeps book.captionTypes { <code>: { <lang>: text } }.
// A Caption of a type the book does not have shows no word before its number in uuBookKit ("3 – …"), so a type is created before it is used.
/** The code of a type of captions as uuBookKit takes it. */
export const CAPTION_TYPE_CODE = /^[A-Za-z0-9_]{3,64}$/;
/** What a new book of uuBookKit has. */
export const DEFAULT_CAPTION_TYPES = {
  figure: { cs: "Obrázek", en: "Figure" },
  table: { cs: "Tabulka", en: "Table" },
  diagram: { cs: "Diagram", en: "Diagram" },
};
/** The types of captions of the book: { <code>: { <lang>: name } } (the defaults of uuBookKit when the book has not been read with them). */
export const captionTypesOf = (book) => (book?.captionTypes && typeof book.captionTypes === "object" && Object.keys(book.captionTypes).length ? book.captionTypes : DEFAULT_CAPTION_TYPES);
/** The name of a type in `lang` (another language of the type, then the code, when it has none). */
export function captionTypeName(types, code, lang, fallback = null) {
  const n = (types ?? DEFAULT_CAPTION_TYPES)[code] ?? DEFAULT_CAPTION_TYPES[code];
  if (!n) return null;
  return n[lang] || (fallback && n[fallback]) || n.en || Object.values(n).find(Boolean) || code;
}
/** typeMap of uuBookKit → { <code>: { <lang>: name } } (empty names left out); null when there is no map. */
export function captionTypesFromMap(typeMap) {
  if (!typeMap || typeof typeMap !== "object") return null;
  const out = {};
  for (const [code, v] of Object.entries(typeMap)) {
    const name = v?.name && typeof v.name === "object" ? v.name : {};
    out[code] = Object.fromEntries(Object.entries(name).filter(([, x]) => typeof x === "string" && x.trim()).map(([l, x]) => [l, x.trim()]));
  }
  return out;
}
/** { <code>: { <lang>: name } } → typeMap of uuBookKit (every language of the book, null where a name is missing, as its form sends it). */
export function captionTypeMap(types, languages = []) {
  const out = {};
  for (const [code, names] of Object.entries(types ?? {})) {
    const name = {};
    for (const l of new Set([...languages, ...Object.keys(names ?? {})])) name[l] = typeof names?.[l] === "string" && names[l].trim() ? names[l].trim() : null;
    out[code] = { name };
  }
  return out;
}
/** The types the captions of a text use: Set of codes. */
export const captionTypesUsed = (text) => new Set([...String(text ?? "").matchAll(CAPTION)].map((m) => attrs(m[0]).type).filter((x) => typeof x === "string" && x));
const CAPTION = /<UuBookKit\.References\.Caption\b([^>]*?)\/>/g;
const QUOTATION = /<UuBookKit\.References\.Quotation\b([^>]*?)\/>/g;

/** The languages of the book: its list, else the primary language. */
export const bookLanguages = (book) => (book?.languages?.length ? book.languages : [book?.primaryLanguage ?? "cs"]);

/** The sections of the book in the reading order: [{ page, code, content }]. */
function sectionsInOrder(model) {
  const out = [];
  for (const { code } of model?.structure ?? []) {
    const p = model.page?.[code];
    for (const c of p?.sectionOrderList ?? []) { const s = model.section?.[`${code}/${c}`]; if (s) out.push({ page: code, code: c, content: s.content ?? "" }); }
  }
  return out;
}

/**
 * The captions of the book in `lang` (the text as a reader of that language sees it, `fallback` where a section lacks it), numbered by
 * type in the reading order: [{ code, type, content, page, n }].
 */
export function captionsOf(model, lang, fallback = null) {
  const counts = {}, out = [];
  for (const s of sectionsInOrder(model)) {
    for (const m of inLanguage(s.content, lang, fallback).matchAll(CAPTION)) {
      const a = attrs(m[0]);
      // numbered by the type as written (uuBookKit numbers each type of its typeMap on its own); no type = a figure
      const type = typeof a.type === "string" && a.type ? a.type : "figure";
      counts[type] = (counts[type] ?? 0) + 1;
      out.push({ code: typeof a.code === "string" ? a.code : null, type, content: typeof a.content === "string" ? a.content : "", page: s.page, n: counts[type] });
    }
  }
  return out;
}

/**
 * Every caption without a code gets one from `newCode()` (uuBookKit numbers its captions and links its indexes to them by the code, as
 * its editor writes it): the same quotes as the tag's other attributes, whatever their escaping level. A text without such a caption
 * comes back as it was.
 */
export function codeCaptions(text, newCode) {
  return String(text ?? "").replace(CAPTION, (tag, inner) => {
    if (typeof attrs(tag).code === "string" && attrs(tag).code) return tag;
    const q = (/=\s*(\\*)"/.exec(inner)?.[1] ?? "") + '"';
    const rest = inner.replace(/\s+code\s*=\s*\\*"\\*"/, "").replace(/\s+$/, "");
    return `<UuBookKit.References.Caption${rest} code=${q}${newCode()}${q}/>`;
  });
}

/** Whether the text has a caption without a code. */
export const captionWithoutCode = (text) => [...String(text ?? "").matchAll(CAPTION)].some((m) => { const c = attrs(m[0]).code; return typeof c !== "string" || !c; });

/** The codes of the dictionary entries the book quotes (UuBookKit.References.Quotation code, in this book: without baseUri). */
export function quotationCodes(model) {
  const out = new Set();
  for (const s of sectionsInOrder(model)) for (const m of String(s.content).matchAll(QUOTATION)) {
    const a = attrs(m[0]);
    if (typeof a.code === "string" && a.code && typeof a.baseUri !== "string") out.add(a.code);
  }
  return [...out];
}

/** What the window needs for the components: { captions: { <lang>: [...] }, quotations: [code] }. */
export function bookRefs(model) {
  const langs = bookLanguages(model?.book), fallback = model?.book?.primaryLanguage ?? langs[0];
  return { captions: Object.fromEntries(langs.map((l) => [l, captionsOf(model, l, fallback)])), quotations: quotationCodes(model) };
}

/**
 * The rows of a table of contents from the pages of the book ([{ code, indent, visible, name }] in the reading order): all of them, or
 * with `subtree` the pages under `page` (its descendants, their indent made relative). → [{ code, depth, visible, name }].
 */
export function contentsOf(pages, { subtree = false, page = null } = {}) {
  const list = pages ?? [];
  if (!subtree) return list.map((p) => ({ code: p.code, depth: p.indent ?? 0, visible: p.visible !== false, name: p.name }));
  const i = list.findIndex((p) => p.code === page);
  if (i < 0) return [];
  const base = list[i].indent ?? 0, out = [];
  for (const p of list.slice(i + 1)) {
    if ((p.indent ?? 0) <= base) break;
    out.push({ code: p.code, depth: (p.indent ?? 0) - base - 1, visible: p.visible !== false, name: p.name });
  }
  return out;
}

/** Where the tags of a uu5string start that are on its own level (not written inside an attribute of another tag): Set of offsets. */
export function topLevelTags(text) {
  const out = new Set();
  // a whole tag with its attributes; a quoted value skips everything written inside it (nested tags have their quotes escaped)
  for (const m of String(text).matchAll(/<[A-Za-z][\w.]*(?:\s+[\w-]+(?:\s*=\s*(?:"(?:[^"\\]|\\[\s\S])*"|'[^']*'|[^\s>"']+))?)*\s*\/?>/g)) out.add(m.index);
  return out;
}
