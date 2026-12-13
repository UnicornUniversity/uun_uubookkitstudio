// The editable parts of a section as the uuBookKit editor sees them: the texts of the rich-text blocks (UU5.RichText.Block uu5string="…",
// Uu5RichTextBricks.Block uu5String="…") and the headers of the components around them, each with where it sits (the language of its
// Lsi item, the components it is in). An edit replaces only the value of that one attribute, so everything else in the section —
// components, layout, attributes the studio does not know — stays exactly as it was.

// a tag of the section itself (attribute values may hold whole uu5strings with \" inside)
const TAG = /<(\/?)([A-Za-z][\w.]*)((?:\s+[\w-]+(?:=(?:"(?:[^"\\]|\\.)*"|[^\s"/>]+))?)*)\s*(\/?)>/g;
const ATTR = /([\w-]+)(?:=("(?:[^"\\]|\\.)*"|[^\s"/>]+))?/g;
const TEXT_BLOCK = /^(UU5\.RichText\.Block|Uu5RichTextBricks\.Block)$/;
const TEXT_ATTR = /^uu5string$/i;
const HEADER_ATTR = /^(header|title)$/;

/** The value of an attribute in the section's text → the uu5string it holds. */
export const unescapeAttr = (v) => v.replace(/\\(.)/gs, "$1");
export const escapeAttr = (s) => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');

const short = (name) => name.replace(/^(UU5\.Bricks\.|Uu5Bricks\.|UuContentKit\.Bricks\.|Uu5RichTextBricks\.|UU5\.RichText\.)/, "");

/**
 * → [{ kind: "text" | "header" | "plain", start, end (of the value without quotes), value (unescaped), lang, path: ["Section", …], tag }].
 * Only the parts of the section's own level: a block written inside another block's uu5String is part of that text.
 * "plain" = the text inside a component that has nothing but text (UU5.Bricks.Text, P, Header, Li…): edited as plain text.
 */
export function textParts(content) {
  const s = String(content ?? "");
  const out = [], stack = [];
  let prev = null; // the tag before this one: { name, end, open }
  for (const m of s.matchAll(TAG)) {
    const [whole, close, name, attrs, selfClose] = m;
    if (name === "uu5string" || name === "uu5json") { prev = null; continue; }
    if (close) {
      // the text between <X …> and </X> with no tag in between
      if (prev?.open && prev.name === name && !/Lsi/.test(name)) {
        const raw = s.slice(prev.end, m.index), lead = raw.length - raw.trimStart().length, core = raw.trim();
        if (core && !/^[\[{]/.test(core)) {
          const lang = [...stack].reverse().find((x) => x.lang)?.lang ?? null;
          const path = stack.filter((x) => !/Lsi/.test(x.name)).map((x) => short(x.name));
          out.push({ kind: "plain", start: prev.end + lead, end: prev.end + lead + core.length, value: decodeText(core), lang, path, tag: short(name) });
        }
      }
      const i = stack.findLastIndex((x) => x.name === name); if (i >= 0) stack.length = i;
      prev = { name, end: m.index + whole.length, open: false };
      continue;
    }
    const lang = [...stack].reverse().find((x) => x.lang)?.lang ?? null;
    const path = stack.filter((x) => !/Lsi/.test(x.name)).map((x) => short(x.name));
    const attrsAt = m.index + 1 + name.length; // where `attrs` starts in s
    let myLang = null;
    for (const a of attrs.matchAll(ATTR)) {
      const [, key, raw] = a;
      if (!raw?.startsWith('"')) continue;
      const start = attrsAt + a.index + key.length + 2, end = start + raw.length - 2;
      if (key === "language" && /Lsi\.Item$/.test(name)) myLang = raw.slice(1, -1);
      else if (TEXT_BLOCK.test(name) && TEXT_ATTR.test(key)) out.push({ kind: "text", start, end, value: unescapeAttr(raw.slice(1, -1)), lang, path, tag: short(name) });
      else if (HEADER_ATTR.test(key) && !TEXT_BLOCK.test(name)) {
        const v = unescapeAttr(raw.slice(1, -1));
        // a header written as uu5string or uu5json (an Lsi object) is edited in the source
        if (!/^<uu5(string|json)\s*\/>/.test(v)) out.push({ kind: "header", start, end, value: v, lang, path, tag: short(name) });
      }
    }
    const open = !selfClose && !whole.endsWith("/>");
    if (open) stack.push({ name, lang: myLang });
    prev = { name, end: m.index + whole.length, open };
  }
  return out;
}

const decodeText = (x) => x.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, "\u00a0").replace(/&amp;/g, "&");
const encodeText = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\u00a0/g, "&nbsp;");

/** The section with the value of `part` replaced by `value` (the attribute is escaped back; a plain text gets its entities). */
export function setPart(content, part, value) {
  const s = String(content ?? "");
  return s.slice(0, part.start) + (part.kind === "plain" ? encodeText(value) : escapeAttr(value)) + s.slice(part.end);
}

/** The text of a uu5string without tags (for the label of a part, a search, a count of words). */
export const plainText = (uu5) => String(uu5 ?? "").replace(/<uu5string\s*\/>/g, "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
