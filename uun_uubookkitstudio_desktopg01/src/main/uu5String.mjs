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
