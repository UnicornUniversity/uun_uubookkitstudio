// Anchors of annotations (W3C Web Annotation: a quote with its context + a position), shared by the window and the main process.
//
// An annotation points at a piece of the text of a section as the reader sees it. The window takes that text from the rendered section
// (the DOM), the main process from the uu5string (projectUu5). The two differ in whitespace (the source has line breaks between tags, the
// DOM none), so positions and comparisons work on the text WITHOUT whitespace ("squashed"): both sides agree on it. After any change of
// the text the anchor is found again: by its position when the quote is still there, else by the quote with the best context, else by
// a fuzzy match of its beginning and end; when none of that works the annotation is orphaned (shown with its last quote).

const CONTEXT = 32;
const WS = /\s/;

/** The text without whitespace → { s, idx } where idx[k] is the position in `text` of the k-th character of `s`. */
export function squash(text) {
  const idx = [];
  let s = "";
  for (let i = 0; i < text.length; i++) if (!WS.test(text[i])) { s += text[i]; idx.push(i); }
  return { s, idx };
}

/** A short fingerprint of a text (FNV-1a of the squashed text): says whether the positions of an anchor were taken from this text. */
export function fingerprint(text) {
  let h = 0x811c9dc5;
  const { s } = squash(String(text ?? ""));
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

/** An anchor of text.slice(start, end) (positions in `text`). Whitespace around the quote is dropped. → anchor or null (nothing to anchor). */
export function makeAnchor(text, start, end) {
  while (start < end && WS.test(text[start])) start++;
  while (end > start && WS.test(text[end - 1])) end--;
  if (end <= start) return null;
  const { idx } = squash(text);
  const a = idx.findIndex((i) => i >= start), b = idx.findIndex((i) => i >= end);
  const sStart = a, sEnd = b < 0 ? idx.length : b;
  return {
    exact: text.slice(start, end).replace(/\s+/g, " "),
    prefix: text.slice(Math.max(0, start - CONTEXT * 2), start).replace(/\s+/g, " ").slice(-CONTEXT),
    suffix: text.slice(end, end + CONTEXT * 2).replace(/\s+/g, " ").slice(0, CONTEXT),
    start: sStart, end: sEnd,
    fingerprint: fingerprint(text),
  };
}

/** How many characters of a and b agree, counted from their ends (a) / starts (b). */
const tailMatch = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; };
const headMatch = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };

function occurrences(s, q) {
  const out = [];
  if (!q) return out;
  for (let i = s.indexOf(q); i >= 0; i = s.indexOf(q, i + 1)) out.push(i);
  return out;
}

/**
 * Finds the anchor in `text` → { start, end (positions in `text`), how: "position" | "quote" | "fuzzy" } or null (orphaned).
 */
export function locate(text, anchor) {
  if (!anchor?.exact) return null;
  const { s, idx } = squash(text);
  const q = squash(anchor.exact).s, pre = squash(anchor.prefix ?? "").s, suf = squash(anchor.suffix ?? "").s;
  if (!q) return null;
  const out = (a, b, how) => ({ start: idx[a], end: idx[b - 1] + 1, how });
  // 1. the same place
  if (anchor.start != null && s.slice(anchor.start, anchor.start + q.length) === q) return out(anchor.start, anchor.start + q.length, "position");
  // 2. the quote; of more occurrences the one whose context agrees best, then the nearest to the old place
  const hits = occurrences(s, q);
  if (hits.length) {
    const score = (i) => tailMatch(s.slice(Math.max(0, i - pre.length), i), pre) + headMatch(s.slice(i + q.length, i + q.length + suf.length), suf);
    const best = hits.map((i) => [i, score(i), Math.abs(i - (anchor.start ?? 0))]).sort((x, y) => y[1] - x[1] || x[2] - y[2])[0][0];
    return out(best, best + q.length, "quote");
  }
  // 3. fuzzy: the beginning and the end of the quote (or the context around it) still there, at a sensible distance
  const k = Math.max(4, Math.min(16, Math.floor(q.length / 3)));
  const head = q.slice(0, k), tail = q.slice(-k);
  const fits = (a, b) => b > a && (b - a) >= q.length * 0.5 && (b - a) <= q.length * 2 + 8;
  const cands = [];
  for (const a of occurrences(s, head)) {
    for (const t of occurrences(s, tail)) { const b = t + tail.length; if (fits(a, b)) cands.push([a, b]); }
  }
  const p = pre.slice(-k), f = suf.slice(0, k);
  if (!cands.length && p.length >= 4 && f.length >= 4) {
    for (const i of occurrences(s, p)) { const a = i + p.length; const j = s.indexOf(f, a); if (j >= 0 && fits(a, j)) cands.push([a, j]); }
  }
  if (!cands.length) return null;
  const [a, b] = cands.sort((x, y) => Math.abs(x[1] - x[0] - q.length) - Math.abs(y[1] - y[0] - q.length) || Math.abs(x[0] - (anchor.start ?? 0)) - Math.abs(y[0] - (anchor.start ?? 0)))[0];
  return out(a, b, "fuzzy");
}

/** The anchor moved to where `locate` found it (positions, quote and context of the current text). */
export function reanchor(text, anchor) {
  const at = locate(text, anchor);
  return at ? makeAnchor(text, at.start, at.end) : null;
}

/** The sentence of `text` around position `at` (for a comment of uuBookKit anchored by a CommentPoint). → { start, end } or null. */
export function sentenceAround(text, at) {
  // a point right after the end of a sentence belongs to that sentence
  const before = text.slice(0, at).replace(/\s+$/, "");
  if (/[.!?…]$/.test(before)) at = before.length - 1;
  const rest = text.slice(at).search(/[.!?…](\s|$)|\n\s*\n/);
  let end = rest < 0 ? text.length : at + rest + 1;
  let start = at;
  while (start > 0 && !/[.!?…]\s$/.test(text.slice(Math.max(0, start - 2), start)) && !/\n\s*\n$/.test(text.slice(Math.max(0, start - 3), start))) start--;
  while (start < end && WS.test(text[start])) start++;
  while (end > start && WS.test(text[end - 1])) end--;
  if (end - start > 400) end = start + 400;
  return end > start ? { start, end } : null;
}

// ---- the text of a uu5string (main process: agent, suggestions, comments of uuBookKit) ----------------------------------------

const TAG = /<(\/?)([A-Za-z][\w.]*)((?:\s+[\w-]+(?:=(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^\s"'/>]+))?)*)\s*(\/?)>/y;
const ATTR = /([\w-]+)(?:=("(?:[^"\\]|\\.)*"|'[^']*'|[^\s"'/>]+))?/g;
const ENTITY = /&(nbsp|amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/iy;
const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const TEXT_BLOCK = /^(UU5\.RichText\.Block|Uu5RichTextBricks\.Block)$/;
const POINT = /(^|\.)CommentPoint$/;

/**
 * The text of a uu5string as the reader sees it in `lang`: { text, chars: [{ at, len, depth }], points: [{ code, at }] }.
 * chars[i] says where the i-th character of `text` comes from in `content` (`depth` = how many attribute values deep it sits, each
 * one escaped once more); points are the CommentPoints with their position in `text`. The texts of rich-text blocks (their uu5String
 * attribute) and the headers of components are part of the text, in place of their component.
 */
export function projectUu5(content, lang = null) {
  const src = String(content ?? "");
  let text = "";
  const chars = [], points = [];
  const hasLang = lang ? new RegExp(`language=\\\\*"${lang}\\\\*"`).test(src) : false;

  // s: the string being read, pos(i): where s[i] is in src, len(i): how long it is there, depth: escaping level
  function walk(s, pos, len, depth) {
    const stack = []; // open tags: { name, skip }
    const skipping = () => stack.some((x) => x.skip);
    let i = 0;
    while (i < s.length) {
      if (s.startsWith("<uu5json/>", i)) return; // data, not text
      if (s[i] === "<") {
        TAG.lastIndex = i;
        const m = TAG.exec(s);
        if (m) {
          const [whole, close, name, attrs, selfClose] = m;
          i += whole.length;
          if (name === "uu5string" || name === "uu5json") continue;
          if (close) { const k = stack.findLastIndex((x) => x.name === name); if (k >= 0) stack.length = k; continue; }
          let itemLang = null;
          const values = [];
          const attrsAt = m.index + 1 + name.length;
          for (const a of attrs.matchAll(ATTR)) {
            const [, key, raw] = a;
            if (!raw) continue;
            const v0 = attrsAt + a.index + key.length + 2; // the first character of the value in s
            const unq = raw[0] === '"' || raw[0] === "'" ? raw.slice(1, -1) : raw;
            if (key === "language" && /Lsi\.Item$/.test(name)) itemLang = unq;
            if (key === "code" && POINT.test(name) && !skipping()) points.push({ code: unq, at: text.length });
            if (raw[0] === '"' && ((TEXT_BLOCK.test(name) && /^uu5string$/i.test(key)) || (/^(header|title)$/.test(key) && !TEXT_BLOCK.test(name)))) values.push(v0);
          }
          const skip = Boolean(itemLang && lang && hasLang && itemLang !== lang);
          if (!skipping() && !skip) {
            for (const v0 of values) {
              // unescape the value, keeping where each character came from
              let v = "";
              const vPos = [], vLen = [];
              for (let j = v0; j < s.length && s[j] !== '"'; j++) {
                const esc = s[j] === "\\" && j + 1 < s.length;
                const from = j;
                if (esc) j++;
                v += s[j];
                vPos.push(pos(from));
                vLen.push(esc ? pos(j) + len(j) - pos(from) : len(from));
              }
              walk(v, (k) => vPos[k], (k) => vLen[k], depth + 1);
            }
          }
          if (!selfClose && !whole.endsWith("/>")) stack.push({ name, skip });
          continue;
        }
      }
      let ch = s[i], n = 1;
      if (ch === "&") { ENTITY.lastIndex = i; const e = ENTITY.exec(s); if (e) { const k = e[1].toLowerCase(); ch = ENTITIES[k] ?? String.fromCodePoint(k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10)); n = e[0].length; } }
      if (!skipping()) { text += ch; chars.push({ at: pos(i), len: pos(i + n - 1) + len(i + n - 1) - pos(i), depth }); }
      i += n;
    }
  }
  walk(src, (i) => i, () => 1, 0);
  return { text, chars, points };
}

const escapeLevel = (s, depth) => { let v = s; for (let d = 0; d < depth; d++) v = v.replace(/\\/g, "\\\\").replace(/"/g, '\\"'); return v; };
const escapeText = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * The uu5string with the anchored text replaced by `replacement` (a suggestion accepted). Tags inside the range stay (only their text
 * goes), so the uu5string stays whole. → { content, at } or null when the anchor is not found.
 */
export function replaceAnchored(content, lang, anchor, replacement) {
  const { text, chars } = projectUu5(content, lang);
  const at = locate(text, anchor);
  if (!at) return null;
  let out = String(content);
  const span = chars.slice(at.start, at.end);
  // from the end, so the earlier positions stay valid; the first character takes the new text
  for (let k = span.length - 1; k >= 1; k--) out = out.slice(0, span[k].at) + out.slice(span[k].at + span[k].len);
  const first = span[0];
  out = out.slice(0, first.at) + escapeLevel(escapeText(replacement), first.depth) + out.slice(first.at + first.len);
  return { content: out, at };
}

/**
 * Inserts a CommentPoint of uuBookKit right after the anchored text (the place uuBookKit shows the comment): → { content, at } or null
 * when the anchor is not found. Inside a uu5String attribute the tag uses single quotes (the attribute itself is in double quotes).
 */
export function insertCommentPoint(content, lang, anchor, code) {
  const { text, chars } = projectUu5(content, lang);
  const at = locate(text, anchor);
  if (!at || at.end <= at.start) return null;
  const last = chars[at.end - 1];
  const tag = last.depth ? `<UuBookKit.Review.CommentPoint code='${code}'/>` : `<UuBookKit.Review.CommentPoint code="${code}"/>`;
  const pos = last.at + last.len;
  return { content: String(content).slice(0, pos) + tag + String(content).slice(pos), at };
}

/** Plain text as uu5string content (a comment of uuBookKit): escaped, lines kept. */
export const textToUu5 = (s) => `<uu5string/>${escapeText(String(s ?? "")).replace(/\r?\n/g, "<br/>")}`;

/** The text of a section around an anchor, for the agent: "…prefix[[exact]]suffix…". */
export const quoteOf = (a) => (a ? `…${a.prefix ?? ""}[[${a.exact}]]${a.suffix ?? ""}…` : "");

// ---- the rendered section (window) ---------------------------------------------------------------------------------------------

/** The text of a rendered element with its text nodes: { text, nodes: [{ node, start }] }. */
export function domText(root) {
  const nodes = [];
  let text = "";
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.parentElement?.closest("[data-annot-skip]")) continue;
    nodes.push({ node: n, start: text.length });
    text += n.nodeValue;
  }
  return { text, nodes };
}

/** The position in domText of a DOM point (container, offset) or null when it is outside. */
export function domOffset(proj, container, offset) {
  if (container.nodeType === 3) { const n = proj.nodes.find((x) => x.node === container); return n ? n.start + offset : null; }
  // an element: the first text node at or after the point
  const r = container.ownerDocument.createRange();
  r.setStart(container, offset);
  r.collapse(true);
  for (const n of proj.nodes) if (r.comparePoint(n.node, 0) >= 0) return n.start;
  return proj.text.length;
}

/** A DOM Range of domText positions [start, end). */
export function domRange(proj, start, end) {
  const find = (p, isEnd) => {
    for (let k = proj.nodes.length - 1; k >= 0; k--) {
      const n = proj.nodes[k];
      if (n.start < p || (n.start === p && !isEnd)) return { node: n.node, offset: Math.min(p - n.start, n.node.nodeValue.length) };
    }
    return proj.nodes[0] ? { node: proj.nodes[0].node, offset: 0 } : null;
  };
  const a = find(start, false), b = find(end, true);
  if (!a || !b) return null;
  const r = a.node.ownerDocument.createRange();
  r.setStart(a.node, a.offset);
  r.setEnd(b.node, b.offset);
  return r;
}
