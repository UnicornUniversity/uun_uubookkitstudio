// A uuCourseKit course as a study material of a book (a book written for a course that exists): the branch of the course (?bid= in the
// address: ?bid= or ?id=) is read as text — blocks, topics and lessons with their knowledge cards and questions. Reads
// only (branch/load, branch/loadStructure, lesson/loadContentByBidAndOid), with the author's sign-in, through `get(cmd, params)`.
import { uu5ToText, figureCollector } from "@uun/uustudio-core/bookDownload";

export const COURSE_RE = /^(https:\/\/[^/]+\/uu-coursekit-maing\d+\/(?:\d+-)?[0-9a-f]{32})(?:[/?#]|$)/i;

/** { base, bid } of the address of a course, or null when it is not one. bid is null when the address has no branch. */
export function courseTarget(url) {
  const base = COURSE_RE.exec(String(url ?? "").trim())?.[1];
  if (!base) return null;
  let bid = null;
  try {
    const u = new URL(String(url).trim());
    // ?bid= on the pages of a course, ?id= on the branch page (and in addresses copied elsewhere): both are the branch
    bid = [u.searchParams.get("bid"), u.searchParams.get("id")].find((x) => x && /^[0-9a-f]{24}$/i.test(x)) ?? null;
  } catch { /* not a URL */ }
  return { base, bid: bid && /^[0-9a-f]{24}$/i.test(bid) ? bid : null };
}

export const NO_BRANCH = "The address has no branch of the course: open the course in uuCourseKit and copy the address with ?bid=… (or ?id=…)";

/** The text of an LSI value ({ cs, en } or a string) in `lang`, else in `primary`, else the first one there is. */
function lsi(v, lang, primary) {
  if (v == null) return "";
  if (typeof v !== "object") return String(v);
  for (const l of [lang, primary]) if (l && v[l]) return v[l];
  return Object.values(v).find((x) => typeof x === "string" && x.trim()) ?? "";
}

async function head(get, bid) {
  const branch = await get("branch/load", { id: bid });
  const cfg = branch?.data?.branchConfig?.data ?? branch?.branchConfig?.data ?? {};
  const structure = await get("branch/loadStructure", { id: bid });
  return { branch, cfg, structure };
}

/** Blocks in the order of the course (the config keeps it; the structure as it came otherwise). */
function blocksOf(cfg, structure) {
  const list = structure?.blockList ?? [];
  const order = cfg.blockList ?? cfg.blockOidList;
  if (!Array.isArray(order) || !order.length) return list;
  const at = (b) => { const i = order.indexOf(b.oid); return i < 0 ? order.length : i; };
  return [...list].sort((a, b) => at(a) - at(b));
}

const langsOf = (cfg, lang) => ({ lang: lang && (!cfg.languages?.length || cfg.languages.includes(lang)) ? lang : null, primary: cfg.primaryLanguage ?? cfg.languages?.[0] ?? null });
const titleOf = (branch, cfg, l) => lsi(cfg.name, l.lang, l.primary) || branch?.data?.name || "uuCourseKit";

/** The tree of the course for the preview: blocks, topics, lessons as pages (indent 1–3, code = oid). */
export async function previewCourse(get, { bid, lang = null } = {}) {
  if (!bid) throw new Error(NO_BRANCH);
  const { branch, cfg, structure } = await head(get, bid);
  const l = langsOf(cfg, lang), name = (e) => lsi(e?.name, l.lang, l.primary) || e?.oid;
  const pages = [];
  for (const b of blocksOf(cfg, structure)) {
    pages.push({ code: b.oid, title: name(b), indent: 1 });
    for (const t of b.topicList ?? []) {
      pages.push({ code: t.oid, title: name(t), indent: 2 });
      for (const le of t.lessonList ?? []) pages.push({ code: le.oid, title: name(le), indent: 3 });
    }
  }
  return { title: titleOf(branch, cfg, l), pages };
}

/** The text of a knowledge card or a question of a lesson. */
function itemText(it, txt, t) {
  if (it.type === "knowledgeCard") {
    return [`**${t("Karta", "Card")}: ${txt(it.name, true)}**`, txt(it.task), txt(it.solution), txt(it.studyMaterial)].filter(Boolean).join("\n\n");
  }
  const answers = Array.isArray(it.answerList) ? it.answerList : [];
  const right = new Set(Array.isArray(it.correctAnswerIndexList) ? it.correctAnswerIndexList : Number.isInteger(it.correctAnswer) ? [it.correctAnswer] : []);
  const lines = answers.map((a, i) => `- ${right.has(i) ? "✓ " : ""}${txt(a).replace(/\n+/g, " ")}`).filter((x) => x.trim() !== "-");
  return [`**${t("Otázka", "Question")}:** ${txt(it.task).replace(/\n+/g, " ")}`, lines.join("\n"), txt(it.studyMaterial)].filter(Boolean).join("\n\n");
}

/**
 * Downloads a course as text (markdown headings: course, block, topic, lesson). `only` = the oids picked in the preview (blocks, topics or
 * lessons); a lesson is in when it or its topic or block is picked. A lesson that fails is tried once more, then it stays as a note.
 * → { title, text, pages (lessons downloaded), total (lessons of the course), failed: [{ code, title, error }] }
 */
export async function downloadCourse(get, { bid, lang = null, only = null, parallel = 4, onProgress = () => {}, t = (cs, en) => en } = {}) {
  if (!bid) throw new Error(NO_BRANCH);
  const { branch, cfg, structure } = await head(get, bid);
  const l = langsOf(cfg, lang);
  // the pictures and diagrams of the texts (not of the one-line names) stay as they were, a marker in the text
  const figs = figureCollector();
  let atLesson = "";
  const txt = (v, inline = false) => { const s = lsi(v, l.lang, l.primary); if (!s) return ""; const from = figs.list.length; const out = uu5ToText(s, 0, l.lang ?? l.primary, inline ? null : figs); for (const x of figs.list.slice(from)) x.page = atLesson; return inline ? out.replace(/\s+/g, " ").trim() : out; };
  const pick = Array.isArray(only) && only.length ? new Set(only) : null;
  const blocks = blocksOf(cfg, structure);
  const lessons = [];
  for (const b of blocks) for (const tp of b.topicList ?? []) for (const le of tp.lessonList ?? []) {
    // the preview ticks the lessons under a ticked block or topic; a block or topic alone (from elsewhere) brings all its lessons
    const some = pick && (tp.lessonList ?? []).some((x) => pick.has(x.oid));
    if (!pick || pick.has(le.oid) || (!some && (pick.has(b.oid) || pick.has(tp.oid)))) lessons.push(le);
  }
  const total = blocks.reduce((n, b) => n + (b.topicList ?? []).reduce((m, tp) => m + (tp.lessonList ?? []).length, 0), 0);
  const content = new Map(), failed = [];
  let next = 0, done = 0;
  onProgress({ done, total: lessons.length });
  await Promise.all(Array.from({ length: Math.min(parallel, lessons.length) }, async () => {
    while (next < lessons.length) {
      const le = lessons[next++];
      const load = () => get("lesson/loadContentByBidAndOid", { bid, oid: le.oid, full: true });
      try { content.set(le.oid, await load().catch(load)); } catch (e) { failed.push({ code: le.oid, title: txt(le.name, true) || le.oid, error: e.message }); }
      onProgress({ done: ++done, total: lessons.length });
    }
  }));
  const wanted = new Set(lessons.map((x) => x.oid));
  const out = [`# ${titleOf(branch, cfg, l)}`];
  const about = txt(cfg.desc);
  if (about) out.push(about);
  for (const b of blocks) {
    const topics = (b.topicList ?? []).filter((tp) => (tp.lessonList ?? []).some((le) => wanted.has(le.oid)));
    if (!topics.length) continue;
    out.push(`## ${txt(b.name, true) || b.oid}`);
    if (txt(b.desc)) out.push(txt(b.desc));
    for (const tp of topics) {
      out.push(`### ${txt(tp.name, true) || tp.oid}`);
      if (txt(tp.desc)) out.push(txt(tp.desc));
      for (const le of tp.lessonList ?? []) {
        if (!wanted.has(le.oid)) continue;
        const c = content.get(le.oid), data = c?.data ?? le;
        out.push(`#### ${txt(data.name, true) || txt(le.name, true) || le.oid}`);
        atLesson = txt(data.name, true) || txt(le.name, true) || le.oid;
        if (!c) { out.push(`> (${t("Lekci se nepodařilo stáhnout", "The lesson could not be downloaded")}: ${failed.find((f) => f.code === le.oid)?.error ?? ""})`); continue; }
        for (const f of [data.desc, data.startDesc, data.studyMaterial]) { const s = txt(f); if (s) out.push(s); }
        const items = c.lessonContentList ?? [];
        const order = (data.itemList ?? []).map((x) => x.oid);
        const at = (it) => { const i = order.indexOf(it.oid); return i < 0 ? order.length : i; };
        for (const it of [...items].sort((a, b) => at(a) - at(b))) { const s = itemText(it, txt, t); if (s) out.push(s); }
      }
    }
  }
  failed.sort((a, b) => lessons.findIndex((x) => x.oid === a.code) - lessons.findIndex((x) => x.oid === b.code));
  return { title: titleOf(branch, cfg, l), text: out.join("\n\n"), pages: lessons.length - failed.length, total, failed, figures: figs.list };
}
