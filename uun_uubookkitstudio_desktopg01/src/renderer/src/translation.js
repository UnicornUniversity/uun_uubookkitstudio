// Translation of a book (plan, phase 7): which pages and sections have which languages (Lsi items of uuBookKit), and which translations
// are stale. A translation remembers the fingerprint of the source text it was made from (translations.json of the project, written by
// the main process); when the source text changes later, the translation is "stale". Pure, used by the window and the main process.
import { splitBlocks, lsiGet, lsiSet } from "./lsi.js";
import { projectUu5, fingerprint } from "./anchors.js";

/** The reader's text of a uu5string. */
const textOf = (uu5) => projectUu5(String(uu5 ?? ""), null).text.replace(/\s+/g, " ").trim();
/** A language item has something to show: text, or an object without text (a video, a picture, a diagram: a self-closing component). */
const hasContent = (uu5) => Boolean(textOf(uu5)) || /<(?!uu5string\b|br\b)[A-Za-z][\w.]*\b(?:[^>"]|"(?:[^"\\]|\\.)*")*\/>/.test(String(uu5 ?? ""));

/** The text of a section in `lang` (all its Lsi blocks): "" when it has none; null when the section is not in Lsi (language-neutral). */
export function sectionLangText(content, lang) {
  const blocks = splitBlocks(content);
  if (!blocks.every((b) => b.lsi)) return null;
  return blocks.map((b) => textOf(lsiGet(b.text, lang) ?? "")).filter(Boolean).join("\n");
}

/** Like sectionLangText, for reading: paragraphs, list items and headings on lines of their own. */
export function sectionLangLines(content, lang) {
  const blocks = splitBlocks(content);
  if (!blocks.every((b) => b.lsi)) return null;
  const END = /(<\/(?:p|li|h[1-6]|UU5\.Bricks\.(?:P|Li|Header|Div|Section)|Uu5Bricks\.(?:P|Li|Div)|Uu5Elements\.Text|Uu5RichTextBricks\.Block)>|\/>(?=\s*<Uu5RichTextBricks\.Block\b))/g;
  return blocks.map((b) => projectUu5(String(lsiGet(b.text, lang) ?? "").replace(END, "$1\u2029"), null).text.split("\u2029").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n")).filter(Boolean).join("\n");
}

/** The fingerprint of the source text a translation is made from. */
export const sourceFingerprint = (content, lang) => fingerprint(sectionLangText(content, lang) ?? "");

/**
 * The state of one section in `lang`: "source" (the source language), "neutral" (not in Lsi: the same for all languages), "missing"
 * (some block lacks the language or its text), "stale" (the source changed since the translation), "done".
 * `record` = translations.json entry of the section for `lang` ({ from, fp }) or null.
 */
export function sectionStatus(content, lang, source, record = null) {
  if (lang === source) return "source";
  const blocks = splitBlocks(content);
  if (!blocks.every((b) => b.lsi)) return "neutral";
  const has = (b, l) => Boolean(textOf(lsiGet(b.text, l) ?? ""));
  if (blocks.some((b) => has(b, source) && !has(b, lang))) return "missing";
  if (record?.fp && record.fp !== sourceFingerprint(content, record.from ?? source)) return "stale";
  return "done";
}

/**
 * The translation matrix: for each page (reading order) and each language of `languages` → { done, missing, stale, total, name }.
 * `records` = translations.json items ({ "<page>/<section>": { <lang>: { from, fp } } }).
 */
export function coverage(model, languages, source, records = {}) {
  const pages = model.structure.map((s) => model.page[s.code]).filter(Boolean);
  return pages.map((p) => {
    const sections = p.sectionOrderList.map((c) => model.section[`${p.code}/${c}`]).filter(Boolean);
    const byLang = {};
    for (const lang of languages) {
      const st = sections.map((s) => ({ code: s.code, status: sectionStatus(s.content, lang, source, records[`${p.code}/${s.code}`]?.[lang]) }));
      const count = (k) => st.filter((x) => x.status === k).length;
      byLang[lang] = { done: count("done") + count("source"), missing: count("missing"), stale: count("stale"), neutral: count("neutral"), total: st.length, name: Boolean(p.name?.[lang]), sections: st };
    }
    return { code: p.code, name: p.name, langs: byLang };
  });
}

/** The state of a page in `lang` as one word: "source" | "done" | "partial" | "missing" | "stale" | "empty". */
export function pageStatus(c, lang, source) {
  if (lang === source) return "source";
  if (!c.total) return c.name ? "done" : "missing";
  if (c.missing === c.total - c.neutral && c.missing > 0) return "missing";
  if (c.missing) return "partial";
  if (c.stale) return "stale";
  return c.name ? "done" : "partial";
}

/** Writes the translation of one Lsi block (`block` index, default every block from the same text when there is one block). */
export function setTranslation(content, lang, text, block = 0) {
  const blocks = splitBlocks(content);
  if (!blocks[block]?.lsi) throw new Error(block ? `The section has no Lsi block ${block}.` : "The section is not in Lsi: it is the same for all languages.");
  blocks[block] = { text: lsiSet(blocks[block].text, lang, text) };
  return blocks.map((b) => b.text).join("");
}

/** The section with only `lang` (taken from `fallback` where it is missing): for a copy of the book in one language. */
export function onlyLanguage(content, lang, fallback = null) {
  const blocks = splitBlocks(content);
  if (!blocks.every((b) => b.lsi)) return content;
  return blocks.map((b) => {
    const p = b.lsi;
    const it = p.items.find((x) => x.lang === lang && textOf(x.inner)) ?? (fallback && p.items.find((x) => x.lang === fallback));
    if (!it) return "";
    const open = it.open.replace(/language=(['"])[^'"]*\1/, `language="${lang}"`);
    return p.head + p.gaps[0] + open + it.inner + it.close + p.tail;
  }).filter(Boolean).join("") || content;
}

/**
 * What the preview shows in `lang`: each Lsi block becomes the content of its `lang` item (else of `fallback`, else of the first one).
 * UU5.Bricks.Lsi itself picks the language of the app, not the editing language of the studio.
 */
export function inLanguage(content, lang, fallback = null) {
  const blocks = splitBlocks(content);
  if (!blocks.some((b) => b.lsi)) return content;
  return "<uu5string/>" + blocks.map((b) => {
    if (!b.lsi) return String(b.text).replace(/^\s*<uu5string\s*\/>/, "");
    const items = b.lsi.items;
    const it = items.find((x) => x.lang === lang && hasContent(x.inner)) ?? items.find((x) => x.lang === fallback) ?? items[0];
    return String(it?.inner ?? "").replace(/^\s*<uu5string\s*\/>/, "");
  }).join("");
}
