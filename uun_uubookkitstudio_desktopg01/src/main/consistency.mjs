// The consistency of the whole book (Revize → Konzistence): the look of its sections against the rules of the book (styleProfile.mjs),
// the make-up of its pages, its facts (factRegister.mjs) and its terms (one form of a term: LoRaWAN, not LoRaWan; e-mail or email; the
// term of the glossary, not its translation). Found in code over the whole book; the simple deviations of the look are fixed in code
// too (a prop set or taken away in every section), the rest goes to the agent.
import { bookStats, deriveRules, effectiveRules, lintSection, allowedFor, sectionsOf, pagePatterns, pagesOf, SPECIAL_PAGE, NONE, rewriteProps } from "./styleProfile.mjs";
import { conflictsOf, orphanFacts, pageText, pageStates } from "./factRegister.mjs";

/** A deviation the app fixes itself: a prop of a component the book writes one way (not another component, not another outer one). */
export const fixable = (d) => !String(d.id).startsWith("family:") && d.id !== "outer" && String(d.id).includes(":");
const editOf = (d) => { const i = String(d.id).lastIndexOf(":"); return { key: d.id.slice(0, i), prop: d.id.slice(i + 1), value: d.expected === NONE ? null : d.expected }; };

/** The look of every section against the book: [{ page, section, key, deviations }] (special pages left out). */
export function lookIssues(model, lang, profile = { rules: {} }) {
  const stats = bookStats(model, lang);
  const rules = effectiveRules(deriveRules(stats), profile);
  const names = new Map(pagesOf(model, lang).map((p) => [p.code, p.name]));
  const out = [];
  for (const s of sectionsOf(model, lang)) {
    if (SPECIAL_PAGE.test(names.get(s.page) ?? "")) continue;
    const ds = lintSection(s.text, stats, rules, { allowed: allowedFor(profile, s.key) });
    if (ds.length) out.push({ page: s.page, section: s.code, key: s.key, deviations: ds });
  }
  return out;
}

/** The fixable deviations of the book by rule: [{ id, rule, expected, sections, values }] (what "Sjednotit vzhled" offers to change). */
export function fixableRules(items) {
  const by = new Map();
  for (const it of items) for (const d of it.deviations.filter((x) => x.fixable)) {
    const e = by.get(d.id) ?? { id: d.id, rule: d.rule, expected: d.expected, book: d.book, sections: 0, values: {} };
    e.sections++; e.values[d.found] = (e.values[d.found] ?? 0) + 1;
    by.set(d.id, e);
  }
  return [...by.values()].sort((a, b) => b.sections - a.sections);
}

/**
 * The new contents of the sections whose fixable deviations the app unifies: [{ page, code, content }] (only those that changed);
 * `ids` = the rules the author picked (all fixable ones when not given).
 */
export function unifyLook(model, lang, profile = { rules: {} }, ids = null) {
  const out = [], pick = ids ? new Set(ids) : null;
  for (const it of lookIssues(model, lang, profile)) {
    const edits = it.deviations.filter((d) => fixable(d) && (!pick || pick.has(d.id))).map(editOf);
    if (!edits.length) continue;
    const before = model.section[it.key]?.content ?? "";
    const content = rewriteProps(before, edits);
    if (content !== before) out.push({ page: it.page, code: it.section, content });
  }
  return out;
}

// ---- terms

const WORD = /[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?/gu;
const fold = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const firstLow = (w) => w.charAt(0).toLowerCase() + w.slice(1);
// a part with a capital inside it (LoRaWAN, GitHub); a part in capitals or capitalised as in a title (Service-Oriented) is not
const mixedPart = (p) => /\p{Lu}/u.test(p.slice(1)) && /\p{Ll}/u.test(p);
const mixed = (w) => w.split("-").some(mixedPart);
/** The form of a word with the capitals of a heading or of the start of a sentence taken away (LoRaWAN stays, Service-Oriented is service-oriented). */
const plainForm = (w) => w.split("-").map((p) => (mixedPart(p) ? p : p.toLowerCase())).join("-");

/**
 * The forms of one term the book writes differently: the same word with another inner capital (LoRaWAN / LoRaWan) or with and without
 * a hyphen (e-mail / email, Wi-Fi / WiFi); and a term of the glossary next to its translation (brána / gateway). → [{ kind, forms:
 * [{ form, count, pages }], preferred }]
 */
export function termIssues(texts, glossary = [], lang = "cs") {
  const groups = new Map(); // lowercase without hyphens → form → { count, pages }
  for (const [page, text] of texts) {
    for (const m of String(text).matchAll(WORD)) {
      const w = m[0], before = text[m.index - 1] ?? "", after = text.slice(m.index + w.length, m.index + w.length + 2);
      if (w.length < 3 || /^\d/.test(w)) continue;
      if (/[./@_:\\]/.test(before) || /^[./@_\\]\S/.test(after) || /^:\//.test(after)) continue; // a part of an address, a file or code (github.com, src/app)
      const k = w.toLowerCase().replace(/-/g, "");
      if (!groups.has(k)) groups.set(k, new Map());
      const g = groups.get(k), f = firstLow(w);
      const e = g.get(f) ?? { form: w, count: 0, pages: new Set() };
      e.count++; e.pages.add(page); g.set(f, e);
    }
  }
  const out = [];
  for (const g of groups.values()) {
    if (g.size < 2) continue;
    // the forms after the capitals of headings are taken away: more than one = written in two ways (GitHub / github, e-mail / email)
    const byPlain = new Map();
    for (const f of g.values()) {
      const k = plainForm(f.form).replace(/-/g, mixed(f.form) ? "-" : "-");
      const e = byPlain.get(k) ?? { form: f.form, count: 0, pages: new Set() };
      if (f.count > e.count || (mixed(f.form) && !mixed(e.form))) e.form = f.form;
      e.count += f.count; for (const p of f.pages) e.pages.add(p);
      byPlain.set(k, e);
    }
    if (byPlain.size < 2) continue;
    const forms = [...byPlain.values()];
    const hyphen = new Set(forms.map((f) => f.form.includes("-"))).size > 1;
    if (!hyphen && !forms.some((f) => mixed(f.form))) continue;
    const list = forms.sort((a, b) => b.count - a.count).map((f) => ({ form: f.form, count: f.count, pages: [...f.pages] }));
    if (list.length > 1) out.push({ kind: hyphen ? "hyphen" : "case", forms: list, preferred: list[0].form });
  }
  // the glossary as a termbase: its term in the language of the book, not the term of another language next to it
  const all = texts.map(([page, t]) => [page, fold(t)]);
  const count = (term) => {
    const stem = fold(term).trim();
    if (stem.length < 3) return { count: 0, pages: [] };
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${(stem.length > 4 ? stem.slice(0, -1) : stem).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "gu");
    let n = 0; const pages = new Set();
    for (const [page, t] of all) { const k = (t.match(re) ?? []).length; if (k) { n += k; pages.add(page); } }
    return { count: n, pages: [...pages] };
  };
  for (const term of glossary) {
    const own = term.text?.[lang];
    if (!own || term.keep) continue;
    const others = Object.entries(term.text ?? {}).filter(([l, v]) => l !== lang && v && fold(v) !== fold(own));
    const mine = count(own);
    if (!mine.count) continue;
    for (const [, v] of others) {
      const foreign = count(v);
      if (foreign.count) out.push({ kind: "glossary", forms: [{ form: own, count: mine.count, pages: mine.pages }, { form: v, count: foreign.count, pages: foreign.pages }], preferred: own });
    }
  }
  return out;
}

// ---- the report

/**
 * The consistency of the book: { look: { items, deviations, fixable }, makeUp, facts: { conflicts, stale }, terms, pages: { code:
 * { look, makeUp, facts, terms } }, count }.
 */
export function consistencyReport(model, lang, { profile = { rules: {} }, settings = {}, facts = [], glossary = [] } = {}) {
  const names = new Map(pagesOf(model, lang).map((p) => [p.code, p.name]));
  const pages = {};
  const bump = (code, what, n = 1) => { (pages[code] ??= { look: 0, makeUp: 0, facts: 0, terms: 0 })[what] += n; };
  const look = lookIssues(model, lang, profile).map((it) => ({ ...it, name: names.get(it.page) ?? it.page, deviations: it.deviations.map((d) => ({ id: d.id, rule: d.rule, expected: d.expected, found: d.found, book: d.book, times: d.times, confirmed: d.confirmed, fixable: fixable(d) })) }));
  for (const it of look) bump(it.page, "look", it.deviations.length);
  const makeUp = pagePatterns(model, lang, settings).flatMap((pat) => pat ? pat.pages.map((p) => ({ ...p, level: pat.level, model: pat.modelName })) : []);
  for (const m of makeUp) bump(m.code, "makeUp");
  const conflicts = conflictsOf(facts);
  for (const c of conflicts) for (const v of c.values) for (const p of v.pages) bump(p, "facts");
  const gone = new Set(orphanFacts(facts, model).map((f) => f.id)), texts = new Map();
  const textOf = (c) => { if (!texts.has(c)) texts.set(c, pageText(model, c, lang)); return texts.get(c); };
  const stale = facts.filter((f) => !gone.has(f.id) && !pageStates(textOf(f.page), f)).map((f) => ({ id: f.id, subject: f.subject, value: f.value, page: f.page, name: names.get(f.page) ?? f.page }));
  for (const f of stale) bump(f.page, "facts");
  const terms = termIssues((model.structure ?? []).filter((s) => !SPECIAL_PAGE.test(names.get(s.code) ?? "")).map((s) => [s.code, textOf(s.code)]), glossary, lang);
  for (const t of terms) for (const f of t.forms.slice(t.forms[0].form === t.preferred ? 1 : 0)) for (const p of f.pages) bump(p, "terms");
  const deviations = look.reduce((n, it) => n + it.deviations.length, 0);
  return {
    look: { items: look, deviations, fixable: look.reduce((n, it) => n + it.deviations.filter((d) => d.fixable).length, 0), rules: fixableRules(look) },
    makeUp: makeUp.map((m) => ({ page: m.code, name: m.name, level: m.level, missing: m.missing, model: m.model })),
    facts: { conflicts, stale }, terms, pages,
    count: deviations + makeUp.length + conflicts.length + stale.length + terms.length,
  };
}
