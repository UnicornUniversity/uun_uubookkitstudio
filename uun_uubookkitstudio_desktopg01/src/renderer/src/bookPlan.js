// The plan of the agent in Plan mode as data (after coursePlan.js of uuCourseKit Studio): the pages of the book it proposes
// (```book-plan: a tree of pages, each with the outline of its sections and the materials it is written from) and its questions to
// the author (```book-questions), cut out of the answer; editing the tree; and the messages that answer the questions, approve the
// (edited) plan or ask for a revision. Pure functions: the window, the main process and the tests use them.
import { t } from "@uun/uustudio-ui/i18n.js";
import { settlePlans } from "@uun/uustudio-core/planState";

export const CHANGES = ["add", "modify", "keep", "remove", "move"];
export const FENCE = { plan: "book-plan", questions: "book-questions" };

const fence = (lang) => new RegExp("```" + lang + "[^\\n]*\\n([\\s\\S]*?)```");
function cut(text, lang) {
  const m = fence(lang).exec(text);
  if (!m) return { text, json: undefined };
  let json;
  try { json = JSON.parse(m[1]); } catch { return { text, json: undefined }; }
  return { text: (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/\n{3,}/g, "\n\n").trim(), json };
}
const str = (v) => (v == null ? "" : String(v)).trim();
const change = (v) => (CHANGES.includes(v) ? v : undefined);

/** A page of the plan: { name, code?, change?, goal?, sections: [{ title, note?, comment? }], sources?: [ids], children: [page] }. */
function normalizePage(p, depth = 0) {
  return {
    name: str(p?.name), ...(p?.code ? { code: String(p.code) } : {}), ...(change(p?.change) ? { change: p.change } : {}),
    ...(str(p?.goal) ? { goal: str(p.goal) } : {}),
    sections: (Array.isArray(p?.sections) ? p.sections : []).slice(0, 40).map((s) => (typeof s === "string" ? { title: s.trim() } : { title: str(s?.title ?? s?.name), ...(str(s?.note) ? { note: str(s.note) } : {}), ...(str(s?.comment) ? { comment: str(s.comment) } : {}) })).filter((s) => s.title),
    ...(Array.isArray(p?.sources) && p.sources.length ? { sources: p.sources.map(String).slice(0, 20) } : {}),
    ...(str(p?.comment) ? { comment: str(p.comment) } : {}),
    children: depth < 5 ? (Array.isArray(p?.children) ? p.children : Array.isArray(p?.pages) ? p.pages : []).map((c) => normalizePage(c, depth + 1)) : [],
  };
}
export function normalizePlan(p) {
  const pages = Array.isArray(p?.pages) ? p.pages : Array.isArray(p) ? p : [];
  return { pages: pages.map((x) => normalizePage(x)) };
}

/** Questions: [{ id, header, question, multiSelect, options: [{ label, description }] }]. */
export function normalizeQuestions(q) {
  const list = Array.isArray(q?.questions) ? q.questions : Array.isArray(q) ? q : [];
  return list.slice(0, 6).map((x, i) => ({
    id: str(x?.id) || `q${i + 1}`, header: str(x?.header).slice(0, 30), question: str(x?.question), multiSelect: Boolean(x?.multiSelect),
    options: (Array.isArray(x?.options) ? x.options : []).slice(0, 6).map((o) => (typeof o === "string" ? { label: o.trim() } : { label: str(o?.label), ...(str(o?.description) ? { description: str(o.description) } : {}) })).filter((o) => o.label),
  })).filter((x) => x.question);
}

/** { title, text, plan, questions } of an answer; plan null when the answer has none. */
export function extractPlan(answer) {
  let { text, json } = cut(String(answer ?? ""), FENCE.plan);
  const q = cut(text, FENCE.questions); text = q.text;
  const title = /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? null;
  return { title, text: text.replace(/^#\s+.+\n?/m, "").trim(), plan: json !== undefined ? normalizePlan(json) : null, questions: q.json !== undefined ? normalizeQuestions(q.json) : [] };
}
export const isPlanAnswer = (answer) => /```book-(plan|questions)/.test(answer) || /^#\s+\S/m.test(answer);

export function countPlan(plan) {
  const c = { pages: 0, add: 0, modify: 0, remove: 0, sections: 0 };
  const walk = (list) => list.forEach((p) => { c.pages++; if (p.change && c[p.change] != null) c[p.change]++; c.sections += p.sections.length; walk(p.children); });
  walk(plan?.pages ?? []);
  return c;
}

// ---- editing: a page is addressed by its path [index, childIndex, …]
const clone = (p) => JSON.parse(JSON.stringify(p));
function listAt(plan, path) {
  let list = plan.pages;
  for (let d = 0; d < path.length - 1; d++) list = list[path[d]].children;
  return list;
}
export const nodeAt = (plan, path) => listAt(plan, path)[path.at(-1)];
export function updateNode(plan, path, patch) { const p = clone(plan); Object.assign(listAt(p, path)[path.at(-1)], patch); return p; }
export function removeNode(plan, path) { const p = clone(plan); listAt(p, path).splice(path.at(-1), 1); return p; }
export function moveNode(plan, path, delta) {
  const p = clone(plan), list = listAt(p, path), i = path.at(-1), j = i + delta;
  if (j < 0 || j >= list.length) return plan;
  [list[i], list[j]] = [list[j], list[i]];
  return p;
}
export const newPage = () => ({ name: t("Nová stránka", "New page"), change: "add", sections: [], children: [] });
/** A subpage at the end of the page at `path` (path [] = a page at the end of the book). */
export function addChild(plan, path, node = newPage()) {
  const p = clone(plan);
  (path.length ? nodeAt(p, path).children : p.pages).push(node);
  return p;
}
/** Indent (make it the last subpage of the page before it) or outdent (after its parent). */
export function indentNode(plan, path, delta) {
  const p = clone(plan), i = path.at(-1);
  if (delta > 0) {
    if (i === 0) return plan;
    const list = listAt(p, path), [n] = list.splice(i, 1);
    list[i - 1].children.push(n);
    return p;
  }
  if (path.length < 2) return plan;
  const list = listAt(p, path), [n] = list.splice(i, 1);
  listAt(p, path.slice(0, -1)).splice(path.at(-2) + 1, 0, n);
  return p;
}
/** Moves the page at `from` before / after the page at `to` (any level), or "into" it as its last subpage. */
export function moveTo(plan, from, to, where = "before") {
  if (to.length >= from.length && from.every((x, i) => to[i] === x)) return plan; // into itself
  const p = clone(plan);
  const node = nodeAt(p, from);
  const mark = nodeAt(p, to);
  listAt(p, from).splice(from.at(-1), 1);
  // find the target again by identity (its path may have shifted)
  const find = (list, path = []) => { for (let i = 0; i < list.length; i++) { if (list[i] === mark) return [...path, i]; const r = find(list[i].children, [...path, i]); if (r) return r; } return null; };
  const at = find(p.pages);
  if (!at) return plan;
  if (where === "into") nodeAt(p, at).children.push(node);
  else listAt(p, at).splice(at.at(-1) + (where === "after" ? 1 : 0), 0, node);
  return p;
}

// ---- messages back to the agent
export function answersText(questions, answers) {
  return questions.map((q) => {
    const a = answers?.[q.id];
    const parts = [...(a?.choices ?? []), ...(str(a?.other) ? [t(`jiné: ${str(a.other)}`, `other: ${str(a.other)}`)] : [])];
    return parts.length ? `- ${q.header ? `${q.header}: ` : ""}${q.question} → ${parts.join("; ")}` : null;
  }).filter(Boolean).join("\n");
}
const stripComments = (plan) => JSON.parse(JSON.stringify(plan, (k, v) => (k === "comment" ? undefined : v)));
const planBlock = (plan) => "```book-plan\n" + JSON.stringify(stripComments(plan), null, 2) + "\n```";
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function answerMessage(entry) {
  const answers = answersText(entry.questions, entry.answers) || t("(žádné)", "(none)");
  const current = entry.plan ? t(`\nToto je aktuální plán včetně mých úprav; zachovej je, pokud odpovědi nevedou jinam:\n${planBlock(entry.plan)}`, `\nThis is the current plan including my edits; keep them unless the answers lead elsewhere:\n${planBlock(entry.plan)}`) : "";
  return t(
    `Moje odpovědi na tvé otázky:\n${answers}\n\nUprav podle nich plán a pošli ho celý znovu s úplným blokem \`\`\`book-plan. Rozhodnutí, která jsou pravidly knihy (čtenáři, styl, terminologie…), ulož nástrojem rules_add.${current}`,
    `My answers to your questions:\n${answers}\n\nUpdate the plan accordingly and send the whole plan again with a complete \`\`\`book-plan block. Save the decisions that are rules of the book (readers, style, terminology…) with rules_add.${current}`,
  );
}

export function approvalMessage(entry) {
  const edited = entry.plan && entry.original?.plan && !sameJson(stripComments(entry.plan), entry.original.plan);
  const textEdited = entry.original && entry.text !== entry.original.text;
  const unanswered = (entry.questions ?? []).filter((q) => !(entry.answers?.[q.id]?.choices?.length || str(entry.answers?.[q.id]?.other)));
  const answered = answersText(entry.questions ?? [], entry.answers);
  const parts = [edited || textEdited ? t("Plán schválen. Autor plán upravil, proveď přesně tuto upravenou verzi, ne původní návrh.", "Plan approved. The author edited the plan; carry out exactly this edited version, not the original proposal.") : t("Plán schválen: proveď ho přesně tak, jak je navržený.", "Plan approved: carry it out exactly as proposed.")];
  if (textEdited) parts.push(t(`Text plánu:\n${entry.text}`, `Plan text:\n${entry.text}`));
  if (edited) parts.push(t(`Plán (JSON):\n${planBlock(entry.plan)}`, `Plan (JSON):\n${planBlock(entry.plan)}`));
  if (answered) parts.push(t(`Odpovědi autora na tvé otázky:\n${answered}`, `The author's answers to your questions:\n${answered}`));
  if (unanswered.length) parts.push(t(`Nezodpovězeno (rozhodni sám a napiš, co jsi zvolil): ${unanswered.map((q) => q.header || q.question).join(", ")}`, `Unanswered (decide yourself and say what you chose): ${unanswered.map((q) => q.header || q.question).join(", ")}`));
  return parts.join("\n\n");
}

/** A change of one section of a page (its comment): `updateNode` for the sections of the page at `path`. */
export function updateSection(plan, path, k, patch) {
  const p = clone(plan), s = nodeAt(p, path).sections;
  s[k] = { ...s[k], ...patch };
  for (const key of Object.keys(patch)) if (s[k][key] === undefined) delete s[k][key];
  return p;
}

/** [{ path, label, comment }] of every commented page and section (a section: `section` = its index). */
export function planComments(plan) {
  const out = [];
  const walk = (list, path) => list.forEach((n, i) => {
    const pth = [...path, i], page = n.name || t("(bez názvu)", "(untitled)");
    if (str(n.comment)) out.push({ path: pth, label: t(`Stránka „${page}“`, `Page “${page}”`), comment: str(n.comment) });
    (n.sections ?? []).forEach((s, k) => { if (str(s.comment)) out.push({ path: pth, section: k, label: t(`Sekce „${s.title}“ (stránka „${page}“)`, `Section “${s.title}” (page “${page}”)`), comment: str(s.comment) }); });
    walk(n.children, pth);
  });
  walk(plan?.pages ?? [], []);
  return out;
}

export function revisionMessage(entry, note) {
  const list = planComments(entry.plan).map((c) => `- ${c.label}: ${c.comment}`);
  return [
    t("Přepracuj plán podle mých komentářů a pošli ho celý znovu, vždy s úplným blokem ```book-plan (všechny stránky plánu).", "Revise the plan according to my comments and send the whole plan again, always with a complete ```book-plan block (all pages of the plan)."),
    list.length ? t(`Komentáře:\n${list.join("\n")}`, `Comments:\n${list.join("\n")}`) : "",
    str(note) ? t(`Obecně: ${str(note)}`, `In general: ${str(note)}`) : "",
    entry.plan ? t(`Aktuální plán (včetně mých úprav):\n${planBlock(entry.plan)}`, `Current plan (including my edits):\n${planBlock(entry.plan)}`) : "",
  ].filter(Boolean).join("\n\n");
}

/** A revision sent without the block keeps the structure of the plan before it. */
export const inheritStructure = (text, prevPlan) => (prevPlan ? clone(prevPlan) : null);

// a plan carried out is approved, then done or unfinished: settlePlans of @uun/uustudio-core (the same in every studio)
/** Answers of Plan mode in the history of a chat that look like plans become plan entries. */
export function plansFromHistory(entries) {
  let lastUser = null, changed = false;
  const list = entries.map((e) => {
    if (e.kind === "user") { lastUser = e; return e; }
    if (e.kind !== "ai" || !lastUser?.plan || !isPlanAnswer(e.text ?? "")) return e;
    const r = extractPlan(String(e.text).replace(/\n?<next-step>[\s\S]*?<\/next-step>\s*$/, ""));
    if (!r.plan && !r.questions.length && !r.title) return e;
    changed = true;
    return { kind: "plan", title: r.title, text: r.text, plan: r.plan, questions: r.questions, answers: {}, original: { text: r.text, plan: r.plan }, state: "superseded" };
  });
  if (!changed) return settlePlans(entries);
  const last = list.map((e, i) => (e.kind === "plan" ? i : -1)).filter((i) => i >= 0).at(-1);
  if (last != null && !list.slice(last + 1).some((e) => e.kind === "user" && !e.plan)) list[last] = { ...list[last], state: "proposed" };
  return settlePlans(list.filter((e) => e.kind !== "planAction"));
}
