// The objects of a section that are not text (pictures, UuBml diagrams, tables, code, videos, charts, formulas): what a review comment
// can point at besides a piece of text. Shared by the window (markObjects wraps each object of the shown section in
// <span data-annot-object=…>, so the review layer finds it) and the main process (the agent, re-anchoring after a change).
//
// An object is found in the uu5string of the section in its language, in the order of the document: tags of the section and tags
// inside the uu5String attributes of its components (rich-text blocks). An annotation keeps { type, n, key, label, count }: n = the
// n-th object of its type (from 1), key = what identifies it (the code of a picture, a hash of the tag), count = how many of the type.
import { inLanguage } from "./translation.js";
import { fingerprint, projectUu5 } from "./anchors.js";
import { attrs } from "./bookRefs.js";

export const OBJECT_TYPES = ["image", "diagram", "table", "code", "video", "chart", "formula"];
const RULES = [
  ["diagram", /^UuBml\.|(^|\.)(Mermaid|Diagram)$/],
  ["chart", /^Uu5ChartsBricks\.|(^|\.)Charts?\.\w+$/],
  ["image", /(^|\.)Image$|^img$/],
  ["video", /(^|\.)(Video|YouTube|Vimeo|Iframe)$|^(video|iframe)$/],
  ["code", /^Uu5CodeKitBricks\.|^UU5\.CodeKit\.|(^|\.)(CodeViewer|CodeEditor)$/], // not UU5.Bricks.Code: code inside a line of text
  ["table", /(^|\.)(Table|DataTable)$|^table$/],
  ["formula", /^Uu5MathBricks\.|(^|\.)(Math|Formula|Latex|Equation)$/],
];
export const objectType = (name) => RULES.find(([, re]) => re.test(name))?.[0] ?? null;

const LABELS = {
  cs: { image: "Obrázek", diagram: "Diagram", table: "Tabulka", code: "Ukázka kódu", video: "Video", chart: "Graf", formula: "Vzorec" },
  en: { image: "Picture", diagram: "Diagram", table: "Table", code: "Code sample", video: "Video", chart: "Chart", formula: "Formula" },
};
/** "Obrázek 2" / "Diagram 1 · Proces objednávky". */
export const objectName = (target, lang = "cs") => {
  if (!target) return "";
  const base = `${(LABELS[lang === "cs" ? "cs" : "en"])[target.type] ?? target.type} ${target.n ?? ""}`.trim();
  return target.label ? `${base} · ${target.label}` : base;
};

const TAG = /<(\/?)([A-Za-z][\w.]*)((?:\s+[\w-]+(?:\s*=\s*(?:"(?:[^"\\]|\\[\s\S])*"|'[^']*'|[^\s"'/>]+))?)*)\s*(\/?)>/y;
// the attributes of a tag, each whole (a quoted value is skipped as one piece, so nothing inside it is taken for an attribute)
const ATTR = /([\w-]+)(\s*=\s*)("(?:[^"\\]|\\[\s\S])*"|'[^']*'|[^\s"'/>]+)/g;
const unescape = (v) => v.replace(/\\([\s\S])/g, "$1");
const escape = (v) => v.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

/** What identifies an object across edits: the code / file of a picture, the code of a diagram, else a hash of its tag. */
function keyOf(type, name, tag) {
  const a = attrs(tag);
  const src = typeof a.src === "string" ? a.src : "";
  if (type === "image" && src) {
    const code = /[?&](?:amp;)?code=([\w.-]+)/.exec(src)?.[1] ?? /([\w.-]+)(?:[?#].*)?$/.exec(src)?.[1];
    if (code) return `src:${code}`;
  }
  for (const k of ["code", "uuBmlCode", "videoId", "url"]) if (typeof a[k] === "string" && a[k].trim()) return `${k}:${a[k].trim().replace(/[^\w.:/-]/g, "").slice(0, 80)}`;
  return `h:${fingerprint(`${name} ${tag}`)}`;
}
function labelOf(type, tag) {
  const a = attrs(tag);
  for (const k of ["alt", "title", "header", "caption", "name", "label"]) if (typeof a[k] === "string" && a[k].trim() && !a[k].startsWith("<uu5")) return a[k].replace(/\s+/g, " ").trim().slice(0, 80);
  if (type === "code" && typeof a.codeStyle === "string") return a.codeStyle;
  return "";
}

/**
 * Walks one level of a uu5string: objects go to `out` (in the order of the document), the uu5String attributes are walked as a level of
 * their own. With `mark` returns the string with each object wrapped in <span data-annot-object="<index>">…</span>.
 */
function walk(s, out, mark) {
  let res = "", i = 0;
  const open = []; // object tags waiting for their close tag: { name, at }
  while (i < s.length) {
    if (s[i] === "<") {
      TAG.lastIndex = i;
      const m = TAG.exec(s);
      if (m) {
        const [whole, close, name, attrText, self] = m;
        i += whole.length;
        if (close) {
          res += whole;
          const k = open.findLastIndex((x) => x.name === name);
          if (k >= 0) { for (const x of open.slice(k)) out[x.at].end = i; if (mark) res += "</span>".repeat(open.length - k); open.length = k; }
          continue;
        }
        const type = name === "uu5string" ? null : objectType(name);
        let at = -1;
        if (type) { at = out.length; out.push({ type, name, key: keyOf(type, name, whole), label: labelOf(type, whole), level: s, start: m.index, end: i }); }
        // texts inside the tag (rich-text blocks) are a level of their own
        const at0 = 1 + name.length;
        const attrsOut = attrText.replace(ATTR, (all, key, eq, v) => {
          if (!/^uu5string$/i.test(key) || v[0] !== '"') return all;
          const inner = walk(unescape(v.slice(1, -1)), out, mark);
          return mark ? `${key}${eq}"${escape(inner)}"` : all;
        });
        const tag = whole.slice(0, at0) + attrsOut + whole.slice(at0 + attrText.length);
        if (mark && type) res += `<span class="bk-obj" data-annot-object="${at}">`;
        res += tag;
        if (type) { if (self || whole.endsWith("/>")) { if (mark) res += "</span>"; } else open.push({ name, at }); }
        continue;
      }
    }
    res += s[i];
    i++;
  }
  if (mark) res += "</span>".repeat(open.length);
  for (const x of open) out[x.at].end = s.length;
  return res;
}

// ---- where an object comes from: a line "Zdroj: …" under it, a caption, a licence ------------------------------------------------
const SOURCE = /((?:^|[^\p{L}])(?:zdroje?|zdroj obrázku|zdroj tabulky|source|sources|foto|photo|obr\.|autor(?:ka)?|author|credit|data)\s*:|převzat[oáýé]?\s+(?:z|ze|od|podle)\s|upraven[oáý]?\s+(?:podle|dle|z)\s|adapted from|reproduced from|courtesy of|vlastní\s+(?:zpracování|tvorba|obrázek|foto|ilustrace)|own (?:work|elaboration)|(?:vytvořen|vygenerován)\w*\s+(?:(?:s\s+)?pomocí\s+)?(?:nástroj\w*\s+)?umělou\s+inteligenc|vytvořen\w*\s+(?:s\s+pomocí|pomocí)\s+(?:nástroje\s+)?(?:umělé\s+inteligence|AI)|(?:generated|created|made)\s+(?:by|with)\s+(?:an?\s+)?(?:AI|artificial intelligence)|AI[- ]generated|©|\(c\)\s|copyright|licen[cs]e\s*:|pod licencí|under (?:a|the) [\w ]{0,20}licen[cs]e|CC[ -]BY|CC0|public domain|volné dílo|wikimedia commons)/iu;
const WINDOW = 400;
/** The text of a piece of a uu5string as the reader sees it, captions with their text. */
const plainOf = (x) => projectUu5(String(x)
  .replace(/<UuBookKit\.References\.Caption\b[^>]*?\/>/g, (tag) => { const c = attrs(tag).content; return typeof c === "string" ? ` ${c.replace(/[<>"\\]/g, " ")}. ` : " "; })).text
  .replace(/\s+/g, " ").trim();
/** The sentence of `text` with a source in it, or null. */
function sourceIn(text) {
  const m = SOURCE.exec(text);
  if (!m) return null;
  const from = Math.max(0, text.lastIndexOf(". ", m.index) + 1), to = text.indexOf(". ", m.index);
  return text.slice(from, to < 0 ? Math.min(text.length, m.index + 200) : to + 1).trim().slice(0, 200);
}
/** The text around each object on its level (up to the next object) → { source, caption } of the object. */
function sourcesOf(list) {
  for (const o of list) {
    const same = list.filter((x) => x.level === o.level && x !== o);
    const prevEnd = Math.max(0, ...same.filter((x) => x.end <= o.start).map((x) => x.end));
    const nextStart = Math.min(o.level.length, ...same.filter((x) => x.start >= o.end).map((x) => x.start));
    const before = plainOf(o.level.slice(Math.max(prevEnd, o.start - WINDOW), o.start));
    const after = plainOf(o.level.slice(o.end, Math.min(nextStart, o.end + WINDOW)));
    const tag = /^<[^>]*>/.exec(o.level.slice(o.start))?.[0] ?? "";
    const own = attrs(tag);
    const inTag = ["alt", "title", "caption", "author", "source", "copyright"].map((k) => (typeof own[k] === "string" ? own[k] : "")).filter(Boolean).join(". ");
    // the source: in the object's own attributes, the text right under it (first), or right above it
    // above it only the line right before it (a sentence of the text above belongs to that text, or to the object before)
    const lastLine = before.slice(before.search(/[^.!?:]*$/)).trim();
    o.source = sourceIn(inTag) ?? sourceIn(after.slice(0, 250)) ?? sourceIn(lastLine);
    const capAfter = /<UuBookKit\.References\.Caption\b[^>]*?\/>/.exec(o.level.slice(o.end, Math.min(nextStart, o.end + WINDOW)));
    const above = o.level.slice(Math.max(prevEnd, o.start - WINDOW), o.start);
    const capBefore = [...above.matchAll(/<UuBookKit\.References\.Caption\b[^>]*?\/>/g)].at(-1);
    // a caption above counts only when nothing is written between it and the object
    const cap = capAfter ?? (capBefore && !plainOf(above.slice(capBefore.index + capBefore[0].length)) ? capBefore : null);
    const ca = cap ? attrs(cap[0]) : {};
    o.caption = typeof ca.content === "string" ? ca.content : null;
    o.captionType = o.caption != null && typeof ca.type === "string" ? ca.type : null;
    o.captionCode = o.caption != null && typeof ca.code === "string" && ca.code ? ca.code : null;
  }
  return list;
}

const numbered = (list) => {
  const n = {}, count = {};
  for (const o of list) count[o.type] = (count[o.type] ?? 0) + 1;
  return list.map(({ level, start, end, ...o }, index) => ({ ...o, index, n: (n[o.type] = (n[o.type] ?? 0) + 1), count: count[o.type] }));
};

/**
 * The objects of a uu5string (already in one language): [{ index, type, name, n, count, key, label, source, caption }]. `source` is the
 * sentence that says where the object comes from ("Zdroj: …", "vlastní zpracování", a licence) or null; `caption` its caption.
 */
export function objectsOf(text) {
  const out = [];
  walk(String(text ?? ""), out, false);
  return numbered(sourcesOf(out));
}
/** The objects of a section in `lang` (as the window shows it: `fallback` when the section has no text in `lang`). */
export const sectionObjects = (content, lang, fallback = null) => objectsOf(inLanguage(String(content ?? ""), lang, fallback));

/**
 * The uu5string with each object wrapped for the review layer (display only): <span class="bk-obj" data-annot-object="<type>|<n>|<key>">.
 */
export function markObjects(text) {
  const out = [];
  const marked = walk(String(text ?? ""), out, true);
  const list = numbered(out);
  return marked.replace(/data-annot-object=(\\*)"(\d+)\1"/g, (all, q, i) => { const o = list[Number(i)]; return o ? `data-annot-object=${q}"${o.type}|${o.n}|${o.key}${q}"` : all; });
}
/** The data of a wrapper of markObjects: { type, n, key }. */
export const objectOfElement = (el) => { const [type, n, key] = String(el?.dataset?.annotObject ?? "").split("|"); return type ? { type, n: Number(n), key: key ?? "" } : null; };

/** What an annotation keeps of an object. */
export const targetOf = (o) => (o ? { type: o.type, n: o.n, key: o.key, label: o.label || "", count: o.count } : null);

/**
 * The object of `list` an annotation points at: the same key (of more, the nearest n), else the same n of its type while the number
 * of objects of that type did not change. → the object or null (gone).
 */
export function findObject(list, target) {
  if (!target?.type) return null;
  const same = list.filter((o) => o.type === target.type);
  const byKey = same.filter((o) => o.key === target.key);
  if (byKey.length) return byKey.sort((a, b) => Math.abs(a.n - target.n) - Math.abs(b.n - target.n))[0];
  if (target.count != null && same.length === target.count) return same.find((o) => o.n === target.n) ?? null;
  return null;
}

/** "image 2", "diagram 1" (the agent) → { type, n } or null. */
export function parseObjectRef(s) {
  const m = /^\s*([a-z]+)\s*#?\s*(\d+)\s*$/i.exec(String(s ?? ""));
  if (!m) return null;
  const alias = { picture: "image", obrazek: "image", obrázek: "image", figure: "image", uubml: "diagram", tabulka: "table", graf: "chart", vzorec: "formula", math: "formula" };
  const type = alias[m[1].toLowerCase()] ?? m[1].toLowerCase();
  return OBJECT_TYPES.includes(type) ? { type, n: Number(m[2]) } : null;
}
