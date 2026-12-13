// Editing a section where it stands (WYSIWYG): the section is rendered by uu5 as the book shows it, its texts are typed into in place.
// Every text the reader sees comes from a piece of the uu5string — a text between tags, a text attribute (header, content…), or a text
// inside the uu5string of a rich-text block (UU5.RichText.Block uu5string="…", escaped once more for each level). textSegments() finds
// those pieces with where they are in the section; align() pairs them with the text nodes the browser shows; applyTexts() writes the
// typed texts back into exactly those pieces, so the components, rows, columns, styles and colours around them stay as they were.

const TAG = /<(\/?)([A-Za-z][\w.]*)((?:\s+[\w-]+(?:=(?:"(?:[^"\\]|\\.)*"|[^\s"/>]+))?)*)\s*(\/?)>/g;
const ATTR = /([\w-]+)(?:=("(?:[^"\\]|\\.)*"|[^\s"/>]+))?/g;
// attributes whose value is a uu5string of its own (a rich-text block) and attributes shown as a text
const UU5_ATTR = /^(uu5string|content|header|title|caption|footer|label)$/i;
const TEXT_ATTR = /^(content|header|title|caption|footer|label)$/i;
// components whose text is not shown as it is written (code, formulas, diagrams, data)
const RAW = /^(UU5\.Bricks\.(Code|Pre)|Uu5CodeKit\w*\.\w+|Uu5Bricks\.Code|UuBml\.\w+|UU5\.Bricks\.Math\w*|Uu5Math\w*\.\w+|Uu5Elements\.Code\w*)$/;

const decode = (x) => x.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const encode = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/ /g, "&nbsp;");
const escapeAttr = (s) => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
/** The text as it is compared: white space as the browser shows it. */
export const norm = (x) => String(x ?? "").replace(/[\s ]+/g, " ").trim();

/** An attribute value without its escapes, and where each of its characters was in the value. */
function unescapeMap(raw) {
  let out = "";
  const at = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === "\\" && i + 1 < raw.length) i++;
    at.push(i);
    out += raw[i];
  }
  at.push(raw.length);
  return { out, at };
}

/**
 * The pieces of text of a section, in the order they are shown: [{ start, end, text, kind: "text" | "attr", depth }]. `start`/`end`
 * are positions in the section's uu5string; `text` is what the reader sees; `depth` is how many attribute values the piece is inside.
 */
export function textSegments(uu5) {
  const out = [];
  walk(String(uu5 ?? ""), 0, (i) => i, out);
  return out;
}

function walk(s, depth, pos, out) {
  let last = 0, raw = 0;
  const text = (from, to) => {
    if (raw) return;
    const chunk = s.slice(from, to);
    const core = chunk.trim();
    if (!core || /^[[{]/.test(core) && /[\]}]$/.test(core)) return;
    const lead = chunk.length - chunk.trimStart().length;
    out.push({ start: pos(from + lead), end: pos(from + lead + core.length), text: decode(core), kind: "text", depth });
  };
  for (const m of s.matchAll(TAG)) {
    const [whole, close, name, attrs] = m;
    text(last, m.index);
    last = m.index + whole.length;
    if (RAW.test(name)) { if (close) raw = Math.max(0, raw - 1); else if (!whole.endsWith("/>")) raw++; continue; }
    if (close || raw) continue;
    const attrsAt = m.index + 1 + name.length;
    for (const a of attrs.matchAll(ATTR)) {
      const [, key, val] = a;
      if (!val?.startsWith('"') || !UU5_ATTR.test(key)) continue;
      const vs = attrsAt + a.index + key.length + 2;
      const { out: v, at } = unescapeMap(val.slice(1, -1));
      if (/^\s*<uu5string\s*\/>/.test(v)) walk(v, depth + 1, (i) => pos(vs + at[i]), out);
      else if (TEXT_ATTR.test(key) && v.trim() && !/^\s*<uu5json\s*\/>/.test(v)) {
        const lead = v.length - v.trimStart().length, core = v.trim();
        out.push({ start: pos(vs + at[lead]), end: pos(vs + at[lead + core.length]), text: core, kind: "attr", depth: depth + 1 });
      }
    }
  }
  text(last, s.length);
}

/**
 * Pairs the text nodes shown (in order) with the pieces of the source: a node gets the next piece with the same text. Texts the
 * source does not have (made by a component: a number of a caption, the stars of a rating, a table of contents) stay unpaired.
 * → [segment index | -1] per node.
 */
export function align(nodeTexts, segments) {
  const out = [];
  let from = 0;
  for (const t of nodeTexts) {
    const n = norm(t);
    let hit = -1;
    if (n) for (let k = from; k < segments.length; k++) if (norm(segments[k].text) === n) { hit = k; break; }
    out.push(hit);
    if (hit >= 0) from = hit + 1;
  }
  return out;
}

/** The uu5string with the texts of some pieces replaced: Map(segment index → the new text as shown). */
export function applyTexts(uu5, segments, texts) {
  let s = String(uu5 ?? "");
  const order = [...texts.keys()].sort((a, b) => segments[b].start - segments[a].start);
  for (const k of order) {
    const seg = segments[k];
    let v = String(texts.get(k)).replace(/[\r\n]+/g, " ");
    if (norm(v) === norm(seg.text)) continue;
    v = seg.kind === "text" ? encode(v.replace(/\s+/g, " ")) : v.replace(/\s+/g, " ");
    for (let d = 0; d < seg.depth; d++) v = escapeAttr(v);
    s = s.slice(0, seg.start) + v + s.slice(seg.end);
  }
  return s;
}
