// The check after a request of the agent (agentSession.mjs): the pages the request changed checked against the look of the book
// (styleProfile.mjs, as the write tools check one section), against the make-up of their level and against the facts of the book
// (factRegister.mjs), all at once at the end. What it
// finds goes back to the agent once, in the same conversation, to fix before it finishes; what stays is said to the author.
import { L } from "@uun/uustudio-core/uiLang";
import { checkStyle, deviationText, pageGaps, pagesOf, SPECIAL_PAGE } from "./styleProfile.mjs";
import { contradictionsIn, contradictionText, conflictsOf, pageText, pageStates } from "./factRegister.mjs";

/** A new page with this much text and no fact recorded: the agent is asked to record its facts. */
export const FACTS_FROM = 600;

const contentOf = (model, key) => model?.section?.[key]?.content ?? null;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The pages `after` has new or changed against `before` (name, perex, sections added, changed or removed), in the order of the book. */
export function changedPages(before, after) {
  const touched = new Set();
  for (const [code, p] of Object.entries(after?.page ?? {})) {
    const was = before?.page?.[code];
    if (!was || !same(was.name, p.name) || !same(was.desc, p.desc) || !same(was.sectionOrderList, p.sectionOrderList)) touched.add(code);
  }
  for (const [key, s] of Object.entries(after?.section ?? {})) if (!same(contentOf(before, key), s.content)) touched.add(s.page ?? key.split("/")[0]);
  const order = (after?.structure ?? []).map((s) => s.code);
  return [...touched].filter((c) => after?.page?.[c]).sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/**
 * What the request left inconsistent on the pages it changed: { style: [{ page, name, section, lines }], makeUp: [{ page, name,
 * level, missing, model }], facts: [{ page, name, kind, line }], count }. `excepted` = pages where the agent gave a styleException
 * (it said why they differ). `facts` = the register: a changed page that gives a fact of another page another number, a fact of the
 * page it no longer states, a subject with two values, a new page of text with no fact recorded.
 */
export function turnFindings({ before, after, lang, profile = { rules: {} }, settings = {}, excepted = new Set(), facts = [] }) {
  const pages = changedPages(before, after);
  const names = new Map(pagesOf(after, lang).map((p) => [p.code, p.name]));
  const style = [], makeUp = [], factFindings = [];
  const fact = (code, kind, line) => factFindings.push({ page: code, name: names.get(code) ?? code, kind, line });
  for (const code of pages) {
    const text = pageText(after, code, lang);
    for (const c of contradictionsIn(text, facts, code)) fact(code, "contradiction", contradictionText(c, names));
    for (const f of facts.filter((x) => x.page === code && !pageStates(text, x))) fact(code, "stale", `the register has "${f.subject}" = ${f.value} for this page, the page no longer says it: fact_record its new value (supersede when other pages have the old one) or fact_remove ${f.id}`);
    if (!before?.page?.[code] && !SPECIAL_PAGE.test(names.get(code) ?? "") && text.length >= FACTS_FROM && !facts.some((x) => x.page === code)) fact(code, "unrecorded", "a new page with no fact recorded: fact_record its key facts (numbers, defaults, versions, limits, names)");
    if (SPECIAL_PAGE.test(names.get(code) ?? "")) continue; // the sources, the index…: pages of their own kind
    if (!excepted.has(code)) {
      for (const sc of after.page[code]?.sectionOrderList ?? []) {
        const key = `${code}/${sc}`, next = contentOf(after, key);
        if (next == null || same(next, contentOf(before, key))) continue;
        const r = checkStyle({ model: after, lang, next, before: contentOf(before, key), skip: key, profile });
        const found = [...r.refused, ...r.warnings];
        if (found.length) style.push({ page: code, name: names.get(code) ?? code, section: sc, lines: found.map(deviationText) });
      }
    }
    const g = pageGaps(after, lang, code, { ...settings, withModel: false, isNew: !before?.page?.[code] });
    if (g?.missing?.length) makeUp.push({ page: code, name: names.get(code) ?? code, level: g.level, missing: g.missing, model: g.model?.name ?? null });
  }
  const changed = new Set(pages);
  for (const c of conflictsOf(facts).filter((x) => x.values.some((v) => v.pages.some((p) => changed.has(p))))) {
    const code = c.values.flatMap((v) => v.pages).find((p) => changed.has(p));
    fact(code, "conflict", `"${c.subject}" has ${c.values.length} values in the register: ${c.values.map((v) => `${v.value} (${v.pages.map((p) => names.get(p) ?? p).join(", ")})`).join(" vs ")}: settle on one, fix the pages and fact_record it with supersede`);
  }
  return { style, makeUp, facts: factFindings, count: style.reduce((n, s) => n + s.lines.length, 0) + makeUp.length + factFindings.length };
}

/** The message to the agent: what to fix now, in this request. */
export function findingsPrompt(f) {
  const out = ["[Check of the app — the pages you changed in this request, against the rest of the book. Fix this now with the book-studio tools before you finish.]"];
  if (f.style.length) {
    out.push("", "Looks other than the rest of the book (style_usage shows how the book writes it):");
    for (const s of f.style) out.push(`- page ${s.page} "${s.name}", section ${s.section}: ${s.lines.join("; ")}`);
  }
  if (f.makeUp.length) {
    out.push("", "Lacks parts every page of its level has (page_makeup with the page gives the uu5strings of the model page):");
    for (const m of f.makeUp) out.push(`- page ${m.page} "${m.name}" (${m.level}): ${m.missing.join(", ")}${m.model ? ` — as on "${m.model}"` : ""}`);
  }
  if (f.facts?.length) {
    out.push("", "The facts of the book (facts_list; one value of every fact in the whole book):");
    for (const x of f.facts) out.push(`- page ${x.page} "${x.name}": ${x.line}`);
  }
  out.push("", "Change nothing else. Where a place must stay different because the author asked for it, save it with styleException = the reason, or for a page the author wants without these parts leave it. Then tell the author in one or two sentences what you unified.");
  return out.join("\n");
}

const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);

/** One line for the author: what the check found (`fixing` = the agent was asked to fix it) or what stayed after the fix. */
export function findingsNote(f, { fixing }) {
  const nStyle = f.style.reduce((n, s) => n + s.lines.length, 0), nMake = f.makeUp.length;
  const bad = (f.facts ?? []).filter((x) => x.kind === "contradiction" || x.kind === "conflict").length, stale = (f.facts ?? []).filter((x) => x.kind === "stale").length, unrec = (f.facts ?? []).filter((x) => x.kind === "unrecorded").length;
  const cs = [
    nStyle ? `${nStyle} ${plural(nStyle, "odchylka", "odchylky", "odchylek")} od vzhledu knihy` : "",
    nMake ? `${nMake} ${plural(nMake, "stránce chybí", "stránkám chybí", "stránkám chybí")} části, které mají ostatní stránky stejné úrovně` : "",
    bad ? `${bad} ${plural(bad, "rozpor", "rozpory", "rozporů")} ve faktech` : "",
    stale ? `${stale} ${plural(stale, "fakt neodpovídá", "fakta neodpovídají", "faktů neodpovídá")} textu stránky` : "",
    unrec ? `${unrec} ${plural(unrec, "nová stránka nemá", "nové stránky nemají", "nových stránek nemá")} zapsaná fakta` : "",
  ].filter(Boolean).join(", ");
  const en = [nStyle ? `${nStyle} deviation${nStyle === 1 ? "" : "s"} from the look of the book` : "", nMake ? `${nMake} page${nMake === 1 ? "" : "s"} lacking parts the other pages of their level have` : "",
    bad ? `${bad} contradiction${bad === 1 ? "" : "s"} in the facts` : "", stale ? `${stale} fact${stale === 1 ? "" : "s"} the page no longer states` : "", unrec ? `${unrec} new page${unrec === 1 ? "" : "s"} without recorded facts` : ""].filter(Boolean).join(", ");
  const where = [...new Set([...f.style.map((s) => s.name), ...f.makeUp.map((m) => m.name), ...(f.facts ?? []).map((x) => x.name)])].slice(0, 4).join(", ");
  return fixing
    ? L(`Kontrola konzistence: ${cs} (${where}). Agent je teď sjednotí.`, `Consistency check: ${en} (${where}). The agent is unifying them now.`)
    : L(`Po kontrole zůstalo: ${cs} (${where}). ${bad || stale ? " Fakta najdete v Revizi → Fakta." : " Najdete to ve Vzhledu → Jednotný vzhled knihy."}`, `Left after the check: ${en} (${where}).${bad || stale ? " See the facts in Review → Facts." : " See Look → One look for the whole book."}`);
}

/** Two usages of one request in one (the usage of Codex is per request: the check adds its own). */
export function addUsage(a, b) {
  if (!a?.perRequest || !b?.perRequest) return b ?? a ?? null;
  const models = { ...a.models };
  for (const [m, u] of Object.entries(b.models ?? {})) models[m] = { in: (models[m]?.in ?? 0) + (u.in ?? 0), out: (models[m]?.out ?? 0) + (u.out ?? 0) };
  return { ...b, in: a.in + b.in, out: a.out + b.out, cacheRead: (a.cacheRead ?? 0) + (b.cacheRead ?? 0), cacheWrite: (a.cacheWrite ?? 0) + (b.cacheWrite ?? 0), models };
}
