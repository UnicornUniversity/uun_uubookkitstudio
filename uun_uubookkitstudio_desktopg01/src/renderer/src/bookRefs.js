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

export const CAPTION_TYPES = ["figure", "diagram", "table", "video"];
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
      const type = CAPTION_TYPES.includes(a.type) ? a.type : "figure";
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
