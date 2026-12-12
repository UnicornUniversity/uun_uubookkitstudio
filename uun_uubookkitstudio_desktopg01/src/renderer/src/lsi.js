// The languages of a section: uuBookKit wraps every section in <UU5.Bricks.Lsi> with one <UU5.Bricks.Lsi.Item language="…"> per
// language (also in a book with one language). The editors work on the content of one item, so the wrapper and the other languages
// stay exactly as they were. A section edited in the uuBookKit editor is often several such blocks one after another (each its own
// <uu5string/>…</UU5.Bricks.Lsi>): splitBlocks() gives them, each is edited on its own. What is not an Lsi block is edited whole.
const WRAP = /^(\s*<uu5string\s*\/>\s*<(UU5|Uu5)\.Bricks\.Lsi>)([\s\S]*)(<\/\2\.Bricks\.Lsi>\s*)$/;
const ITEM = /<(UU5|Uu5)\.Bricks\.Lsi\.Item\s+language=(['"])([A-Za-z]{2}(?:-[A-Za-z]{2})?)\2\s*>([\s\S]*?)<\/\1\.Bricks\.Lsi\.Item>/g;

/** → { head, tail, items: [{ lang, open, inner, close }], gaps: [text between items] } or null when the section is not one Lsi block. */
export function splitLsi(content) {
  const m = WRAP.exec(String(content ?? ""));
  if (!m) return null;
  const body = m[3], items = [], gaps = [];
  let last = 0;
  for (const it of body.matchAll(ITEM)) {
    gaps.push(body.slice(last, it.index));
    const whole = it[0], inner = it[4];
    const open = whole.slice(0, whole.length - inner.length - `</${it[1]}.Bricks.Lsi.Item>`.length);
    items.push({ lang: it[3], open, inner, close: `</${it[1]}.Bricks.Lsi.Item>` });
    last = it.index + whole.length;
  }
  gaps.push(body.slice(last));
  // a nested Lsi or anything the patterns do not read exactly: not split (the section is edited whole)
  if (!items.length || gaps.some((g) => /<\/?(UU5|Uu5)\.Bricks\.Lsi/.test(g)) || items.some((i) => /<(UU5|Uu5)\.Bricks\.Lsi[\s>.]/.test(i.inner))) return null;
  const parts = { head: m[1], tail: m[4], items, gaps };
  return joinLsi(parts) === content ? parts : null;
}

export function joinLsi({ head, tail, items, gaps }) {
  return head + items.map((it, i) => gaps[i] + it.open + it.inner + it.close).join("") + gaps[items.length] + tail;
}

/** The content of one language as a uu5string of its own (what the editor gets): null when the section has no such item. */
export function lsiGet(content, lang) {
  const p = splitLsi(content);
  const it = p?.items.find((x) => x.lang === lang);
  if (!it) return null;
  const inner = it.inner.trim();
  return /^<uu5string\s*\/>/.test(inner) ? inner : `<uu5string/>${inner}`;
}

/** The section with the content of `lang` replaced (an item is added when the language is missing). `text` is a uu5string. */
export function lsiSet(content, lang, text) {
  const p = splitLsi(content);
  if (!p) throw new Error("The section is not one Lsi block.");
  const inner = String(text ?? "").replace(/^\s*<uu5string\s*\/>/, "");
  const it = p.items.find((x) => x.lang === lang);
  if (it) it.inner = inner;
  else {
    const kind = p.items[0].close.startsWith("</Uu5") ? "Uu5" : "UU5";
    p.items.push({ lang, open: `<${kind}.Bricks.Lsi.Item language="${lang}">`, inner, close: `</${kind}.Bricks.Lsi.Item>` });
    p.gaps.splice(p.items.length - 1, 0, "");
  }
  return joinLsi(p);
}

export const languagesOf = (content) => splitLsi(content)?.items.map((i) => i.lang) ?? [];

/** A new empty section in `lang`, the way uuBookKit writes it. */
export const emptySection = (lang) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="${lang}"><Uu5RichTextBricks.Block uu5String="<uu5string/>"/></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;

// the end of one Lsi block where the next one starts
const BLOCK_END = /<\/(?:UU5|Uu5)\.Bricks\.Lsi>\s*(?=<uu5string\s*\/>\s*<(?:UU5|Uu5)\.Bricks\.Lsi>)/g;

/** The blocks of a section: [{ text, lsi: splitLsi(text) | null }]; their texts joined give the section back exactly. */
export function splitBlocks(content) {
  const s = String(content ?? "");
  const out = [];
  let last = 0;
  for (const m of s.matchAll(BLOCK_END)) { out.push(s.slice(last, m.index + m[0].length)); last = m.index + m[0].length; }
  out.push(s.slice(last));
  const blocks = out.map((text) => ({ text, lsi: splitLsi(text) }));
  // a block that does not read as Lsi: the section is one block (edited whole)
  if (blocks.length > 1 && blocks.some((b) => !b.lsi)) return [{ text: s, lsi: splitLsi(s) }];
  return blocks;
}

/** The section with block `i` replaced by `text`. */
export function setBlock(content, i, text) {
  const b = splitBlocks(content);
  if (!b[i]) throw new Error(`No block ${i}.`);
  b[i] = { text };
  return b.map((x) => x.text).join("");
}

/**
 * A text for a section as uuBookKit keeps it: wrapped in one Lsi block in `lang` (a text that already is an Lsi block, or several,
 * stays as it is).
 */
export function wrapLsi(text, lang) {
  const s = String(text ?? "").trim();
  if (splitBlocks(s).every((b) => b.lsi)) return s;
  const body = s.replace(/^<uu5string\s*\/>/, "");
  return `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="${lang}">${body}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
}
