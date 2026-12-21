// Checks of uu5string before it is saved or published (uuBookKit itself saves invalid content and it breaks only when read):
// the validator of uu_businessbrickg02_ecc vendored from the uubookkit plugin (pairs of tags, attributes, uu5json, the prefix).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { AiEccUu5Validator } = require("./vendor/uu5validate/validate-uu5string.cjs");

// found in real books written by the uuBookKit editor (a style or a cell in <uu5json/> inside a uu5json table), rendered without problems
const LENIENT = [/Nested <uu5json\/> prefix/];

/** → { ok, errors: [{ code, message, line?, column? }], warnings }. An empty section ("" or only the prefix) is fine. */
export function checkUu5(text) {
  const src = String(text ?? "").trim();
  if (!src || /^<uu5string\s*\/>$/.test(src)) return { ok: true, errors: [], warnings: [] };
  const v = new AiEccUu5Validator();
  const prefixed = /^<uu5string\s*\/>/.test(src);
  const r = v.validate(v.preprocess(src));
  // the validator is strict for new content written by AI; what uuBookKit itself writes and renders fine is only a warning
  const soft = (e) => LENIENT.some((re) => re.test(e.message ?? ""));
  const all = r.errors ?? [];
  const errors = [...(prefixed ? [] : [{ code: "uu5/noPrefix", message: "The content must start with <uu5string/>." }]), ...all.filter((e) => !soft(e))];
  return { ok: errors.length === 0, errors, warnings: [...(r.warnings ?? []), ...all.filter(soft).map((e) => ({ ...e, code: "uu5/validationWarning" }))] };
}

const kindOf = (e) => String(e.message ?? "").split("\n")[0].replace(/\b(at )?(position|line|column) \d+/g, "").replace(/\d+/g, "#").trim();
/**
 * The errors of `after` that `before` did not have (compared without positions): a section from uuBookKit may hold content the
 * validator does not know but uuBookKit renders, and the author must not be stopped by it — only by what the edit broke.
 * → { ok, errors, warnings, known } (known = errors the section had already).
 */
export function checkEdit(before, after) {
  const a = checkUu5(after);
  if (a.ok) return { ...a, known: [] };
  const had = new Map();
  for (const e of checkUu5(before).errors) had.set(kindOf(e), (had.get(kindOf(e)) ?? 0) + 1);
  const fresh = [], known = [];
  for (const e of a.errors) { const k = kindOf(e), n = had.get(k) ?? 0; if (n > 0) { had.set(k, n - 1); known.push(e); } else fresh.push(e); }
  return { ok: fresh.length === 0, errors: fresh, warnings: a.warnings, known };
}

/**
 * HTML where the book has a uu5 component: a book of uuBookKit is made of uu5 components (primarily Uu5Bricks); in the text of a
 * Uu5RichTextBricks.Block only the rich text (p, strong, em, a, ul/ol/li, br, code…) belongs. The tag → what to use instead.
 */
export const HTML_INSTEAD = {
  details: "Uu5Bricks.Panel (a collapsible panel: header, open/closed; check its props with brickDefinitionGet)",
  summary: "the header of Uu5Bricks.Panel",
  div: "Uu5Bricks.Block / Uu5Bricks.Section",
  section: "Uu5Bricks.Section",
  article: "Uu5Bricks.Section",
  aside: "Uu5Bricks.HighlightedBox",
  table: "Uu5TilesBricks.Table",
  thead: "Uu5TilesBricks.Table", tbody: "Uu5TilesBricks.Table", tr: "Uu5TilesBricks.Table", td: "Uu5TilesBricks.Table", th: "Uu5TilesBricks.Table",
  img: "Uu5ImagingBricks.Image",
  figure: "Uu5ImagingBricks.Image with its caption",
  figcaption: "the caption of Uu5ImagingBricks.Image",
  iframe: "a uu5 component for the content (a video: Uu5Bricks video component; check brickSearch)",
  button: "a uu5 component (Uu5Bricks), not a form control",
  input: "a uu5 component (Uu5Bricks), not a form control",
  form: "a uu5 component (Uu5Bricks), not a form",
  select: "a uu5 component (Uu5Bricks), not a form control",
  textarea: "a uu5 component (Uu5Bricks), not a form control",
  style: "the props of the components (colorScheme, significance…), not CSS",
  script: "nothing: no scripts in a book",
  font: "the props of the components, not <font>",
  center: "the props of the components, not <center>",
};
const HTML_RE = new RegExp(`<(${Object.keys(HTML_INSTEAD).join("|")})\\b`, "gi");
const htmlCounts = (text) => {
  const n = {};
  for (const m of String(text ?? "").matchAll(HTML_RE)) { const k = m[1].toLowerCase(); n[k] = (n[k] ?? 0) + 1; }
  return n;
};
/** The HTML tags of `after` that `before` did not have (what an edit adds; what a section of uuBookKit has already is left). */
export function htmlAdded(before, after) {
  const was = htmlCounts(before), now = htmlCounts(after);
  return Object.keys(now).filter((k) => now[k] > (was[k] ?? 0));
}

/**
 * Components of uuBookKit that are deprecated (its editor asks the author to replace them) → what to write instead. A section that
 * has them already keeps them; only what an edit adds is found.
 */
export const DEPRECATED_INSTEAD = {
  "Uu5Bricks.InfoBlock": "Uu5Bricks.HighlightedBox (the same props: colorScheme, icon, significance…; no header, the heading goes in bold at the start of its text)",
};
const DEPRECATED_RE = new RegExp(`<(${Object.keys(DEPRECATED_INSTEAD).map((k) => k.replace(/\./g, "\\.")).join("|")})\\b`, "g");
// A prop the component does not have that an agent writes out of habit (the header of an old info block).
const BOX_HEADER_RE = /<Uu5Bricks\.HighlightedBox\b[^>]*?\sheader=/g;
const count = (re, text) => [...String(text ?? "").matchAll(re)].length;
/** What an edit adds of the deprecated components and of the props they lost: ["<tag> → use …", …]. */
export function deprecatedAdded(before, after) {
  const out = [];
  const tags = (text) => { const n = {}; for (const m of String(text ?? "").matchAll(DEPRECATED_RE)) n[m[1]] = (n[m[1]] ?? 0) + 1; return n; };
  const was = tags(before), now = tags(after);
  for (const k of Object.keys(now)) if (now[k] > (was[k] ?? 0)) out.push(`${k} is deprecated (uuBookKit asks the author to replace it): use ${DEPRECATED_INSTEAD[k]}`);
  if (count(BOX_HEADER_RE, after) > count(BOX_HEADER_RE, before)) out.push("Uu5Bricks.HighlightedBox has no header prop (uuBookKit drops it): put the heading in bold at the start of its text");
  return out;
}
