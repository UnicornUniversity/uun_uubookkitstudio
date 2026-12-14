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
// components whose content is a text (with formatting inside), and the formatting a text may hold
const TEXTISH = /^(UU5\.Bricks\.(Text|P|Span|Div|Li|Strong|Em|Blockquote|Paragraph)|Uu5Bricks\.(Text|P|Span|Div|Li)|Uu5Elements\.Text)$/;
const INLINE = /^(strong|b|em|i|u|s|sup|sub|br|span|a|code|mark|UU5\.Bricks\.(Span|Strong|Em|Link|Lsi\.Item)|Uu5Bricks\.(Span|Link)|Uu5Elements\.(Link|Text)|UuContentKit\.Links\.Link|UuBookKit\.Bricks\.GoToPageLink)$/;
/** Where a part sits in a layout: the Row and the Column it is in (their positions) and the icon of the column. */
function where(stack) {
  const col = stack.findLast((x) => /\.Column$/.test(x.name));
  const row = stack.findLast((x) => /\.Row$/.test(x.name));
  return col && row ? { row: row.at, col: col.at, icon: col.icon ?? null } : {};
}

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
      const i = stack.findLastIndex((x) => x.name === name);
      // the text between <X …> and </X>: with no tag in between, or (in a text component) with inline formatting only
      const from = prev?.open && prev.name === name ? prev.end : i >= 0 && TEXTISH.test(name) ? stack[i].end : -1;
      if (from >= 0 && !/Lsi/.test(name)) {
        const raw = s.slice(from, m.index), lead = raw.length - raw.trimStart().length, core = raw.trim();
        const inlineOnly = [...core.matchAll(TAG)].every((x) => INLINE.test(x[2]));
        if (core && !/^[\[{]/.test(core) && inlineOnly) {
          const outer = i >= 0 ? stack.slice(0, i + 1) : stack;
          const lang = [...outer].reverse().find((x) => x.lang)?.lang ?? null;
          const path = outer.filter((x) => !/Lsi/.test(x.name)).map((x) => short(x.name));
          const start = from + lead, end = start + core.length;
          // the parts of the formatting inside are this one text
          for (let k = out.length - 1; k >= 0; k--) if (out[k].start >= start && out[k].end <= end) out.splice(k, 1);
          out.push({ kind: "plain", start, end, value: decodeText(core), raw: core, lang, path, tag: short(name), ...where(outer) });
        }
      }
      if (i >= 0) stack.length = i;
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
      else if (TEXT_BLOCK.test(name) && TEXT_ATTR.test(key)) out.push({ kind: "text", start, end, value: unescapeAttr(raw.slice(1, -1)), lang, path, tag: short(name), ...where(stack) });
      else if (HEADER_ATTR.test(key) && !TEXT_BLOCK.test(name)) {
        const v = unescapeAttr(raw.slice(1, -1));
        // a header written as uu5string or uu5json (an Lsi object) is edited in the source
        if (!/^<uu5(string|json)\s*\/>/.test(v)) out.push({ kind: "header", start, end, value: v, lang, path, tag: short(name), ...where(stack) });
      }
    }
    const open = !selfClose && !whole.endsWith("/>");
    if (open) stack.push({ name, lang: myLang, at: m.index, end: m.index + whole.length, icon: null });
    // an icon of a column (shown above its text, as uuBookKit shows it)
    if (!open && /\.Icon$/.test(name) && stack.length) { const ic = /\sicon="([^"]+)"/.exec(attrs); if (ic) stack[stack.length - 1].icon ??= ic[1]; }
    prev = { name, end: m.index + whole.length, open };
  }
  return out;
}

const decodeText = (x) => x.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, "\u00a0").replace(/&amp;/g, "&");
const encodeText = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\u00a0/g, "&nbsp;");

/** The section with the text of a "plain" part replaced by a uu5string (from the rich-text editor; written as the component's content). */
export function setPartRich(content, part, uu5) {
  const s = String(content ?? "");
  return s.slice(0, part.start) + String(uu5 ?? "").replace(/^\s*<uu5string\s*\/>/, "").trim() + s.slice(part.end);
}

/** The section with the value of `part` replaced by `value` (the attribute is escaped back; a plain text gets its entities). */
export function setPart(content, part, value) {
  const s = String(content ?? "");
  return s.slice(0, part.start) + (part.kind === "plain" ? encodeText(value) : escapeAttr(value)) + s.slice(part.end);
}

/** The text of a uu5string without tags (for the label of a part, a search, a count of words). */
export const plainText = (uu5) => String(uu5 ?? "").replace(/<uu5string\s*\/>/g, "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** Whether a uu5string has any text: between tags or in a text attribute (uuBookKit writes a perex as <UU5.RichText.Block uu5string="…"/>). */
export const hasText = (uu5) => Boolean(plainText(uu5) || textParts(uu5).some((p) => plainText(p.value)));
