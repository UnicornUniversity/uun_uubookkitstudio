// Annotations of a book (plan, section Anotace): comments, colour highlights, suggested edits and tasks over a piece of the text of a
// section, with threads of replies. They live in the studio (annotations.json of the project); the uu5string of the book does not change
// because of them. Comment threads of uuBookKit are imported at a pull (each becomes a comment anchored at the sentence of its
// CommentPoint); sending comments back to uuBookKit is a separate step (phase 6).
//
// When a section changes (the author, the agent, undo, a pull) its annotations are anchored again over the new text (anchors.js): an
// annotation whose text is gone keeps its last quote and is "orphaned" (anchor null).
import { randomBytes } from "node:crypto";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { writeJson } from "@uun/uustudio-core/store";
import { annotationSchema } from "./bookModel/schemas.mjs";
import { readModel } from "./bookStore.mjs";
import { projectUu5, reanchor, makeAnchor, sentenceAround, fingerprint, locate } from "../renderer/src/anchors.js";
import { sectionObjects, findObject, targetOf, objectName } from "../renderer/src/sectionObjects.js";
import { normalizeAreas } from "@uun/uustudio-core/imageGen";

export const ANNOTATIONS_FILE = "annotations.json";
/** The colours of highlights: highlighters with no meaning of their own (the reviewer picks any; what it is about is in the comment). */
export const COLORS = {
  yellow: { cs: "žlutá", en: "yellow" },
  green: { cs: "zelená", en: "green" },
  red: { cs: "červená", en: "red" },
  blue: { cs: "modrá", en: "blue" },
  purple: { cs: "fialová", en: "purple" },
};

const newId = () => randomBytes(4).toString("hex");
const now = () => new Date().toISOString();
const fileOf = (dir) => path.join(dir, ANNOTATIONS_FILE);

export async function readAnnotations(dir) {
  try {
    const d = JSON.parse(await readFile(fileOf(dir), "utf8"));
    return { version: 1, items: [], reviewed: {}, labels: {}, ...d };
  } catch (e) {
    if (e.code === "ENOENT") return { version: 1, items: [], reviewed: {}, labels: {} };
    throw new Error(`${ANNOTATIONS_FILE}: ${e.message}`);
  }
}

function check(a) {
  const r = annotationSchema.safeParse(a);
  if (!r.success) throw new Error(`Annotation: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  return r.data;
}

/** The text of a uu5string of a comment of uuBookKit (tags out). */
const uu5Plain = (s) => projectUu5(String(s ?? "")).text.replace(/\s+/g, " ").trim();

/** The text of a section in `lang` as the reader sees it. */
export const sectionText = (content, lang) => projectUu5(content, lang).text;
/**
 * Finds a quote in the text of a section: word for word in the language given, then in the other languages of the book (the agent reviews
 * the English text while the author edits the Czech one), only then roughly in the language given. → { text, at, lang } or null.
 */
function findQuote(content, langs, anchor) {
  const found = langs.map((lang) => { const text = sectionText(content, lang); return { text, lang, at: locate(text, anchor) }; }).filter((x) => x.at);
  return found.find((x) => x.at.how !== "fuzzy") ?? found.find((x) => x.lang === langs[0]) ?? null;
}
const noSection = (model, page, section) => new Error(model.page[page]
  ? `The section ${page}/${section} does not exist. Only a section can be annotated (its code is in page_get); the name and the perex of a page cannot be annotated: write what you propose for them in the chat.`
  : `The page ${page} does not exist.`);
/** The fingerprint of the text of a page (its sections in order, in the primary language): a mark of the review grows stale when it changes. */
export function pageFingerprint(model, page) {
  const lang = model.book?.primaryLanguage ?? null;
  return fingerprint((model.page[page]?.sectionOrderList ?? []).map((c) => sectionText(model.section[`${page}/${c}`]?.content ?? "", lang)).join("\n"));
}

/** The state of a review mark (of an author or the agent) against the page now: "checked", "changed" (the text changed since) or null. */
export const markState = (mark, fp) => (!mark ? null : !mark.fingerprint || mark.fingerprint === fp ? "checked" : "changed");

/**
 * The annotations of a book; every change is written at once and announced by `onChanged({ dir, pages })`.
 * `whoAmI()` → { name, uuIdentity } of the author.
 */
export function createAnnotations({ onChanged = () => {}, whoAmI = async () => ({ name: null, uuIdentity: null }) } = {}) {
  const queue = new Map(); // dir → the last write: changes of one book run one after another
  function change(dir, fn) {
    const run = (queue.get(dir) ?? Promise.resolve()).catch(() => {}).then(async () => {
      const data = await readAnnotations(dir);
      const r = await fn(data);
      if (r?.write !== false) await writeJson(fileOf(dir), data);
      if (r?.pages?.length) onChanged({ dir, pages: r.pages });
      return r?.result;
    });
    queue.set(dir, run);
    return run;
  }
  const find = (data, id) => { const a = data.items.find((x) => x.id === id); if (!a) throw new Error(`The annotation ${id} does not exist.`); return a; };

  return {
    readAnnotations,
    /** The annotations (of a page), the reviewed pages and the labels of colours. */
    async list(dir, { page = null } = {}) {
      const d = await readAnnotations(dir);
      return { items: page ? d.items.filter((a) => a.page === page) : d.items, reviewed: d.reviewed, agentChecked: d.agentChecked ?? {}, labels: { ...COLORS } }; // the names of the colours only: a colour means nothing (old meanings in d.labels are not shown)
    },
    /**
     * A new annotation: { kind, page, section, lang, anchor | quote, color?, label?, replacement?, body?, visibility?, agent? }.
     * `quote` (the agent): the text of the section is searched for it (with an optional `prefix` / `suffix`), in `lang` first, then in
     * the other languages of the book; the annotation keeps the language it was found in.
     */
    add(dir, input) {
      return change(dir, async (data) => {
        const me = input.by ?? await whoAmI();
        let anchor = input.anchor ?? null, target = null, lang = input.lang ?? null;
        // an object of the section (a picture, a diagram, a table…) instead of a piece of its text: { type, n, key? }
        if (!anchor && input.target?.type) {
          if (input.kind === "suggestion") throw new Error("A suggested edit needs a piece of text; for a picture or a diagram write a comment.");
          const model = await readModel(dir);
          const s = model.section[`${input.page}/${input.section}`];
          if (!s) throw noSection(model, input.page, input.section);
          const list = sectionObjects(s.content, input.lang, model.book?.primaryLanguage ?? null);
          const o = (input.target.key && findObject(list, { count: null, ...input.target })) || list.find((x) => x.type === input.target.type && x.n === Number(input.target.n));
          if (!o) throw new Error(`The section ${input.section} has no ${input.target.type} ${input.target.n ?? ""} (objects: ${list.map((x) => `${x.type} ${x.n}`).join(", ") || "none"}).`);
          target = targetOf(o);
        }
        if (!anchor && !target && input.quote) {
          const model = await readModel(dir);
          const s = model.section[`${input.page}/${input.section}`];
          if (!s) throw noSection(model, input.page, input.section);
          const langs = [...new Set([lang, ...(model.book?.languages ?? [])])];
          const hit = findQuote(s.content, langs, { exact: input.quote, prefix: input.prefix ?? "", suffix: input.suffix ?? "" });
          if (!hit) throw new Error(`The text „${String(input.quote).slice(0, 80)}“ is not in the section ${input.section} (searched in the languages: ${langs.filter(Boolean).join(", ")}). Quote it exactly as it is in the section.`);
          anchor = makeAnchor(hit.text, hit.at.start, hit.at.end);
          lang = hit.lang;
        }
        if (!anchor && !target) throw new Error("An annotation needs a piece of text (anchor or quote) or an object of the section (target).");
        const at = now();
        const a = check({
          id: newId(), kind: input.kind ?? "comment", page: input.page, section: input.section, lang, anchor, ...(target ? { target } : {}),
          ...(target?.type === "image" && input.area?.rects?.length ? { area: { src: typeof input.area.src === "string" ? input.area.src : null, rects: normalizeAreas(input.area.rects) } } : {}),
          color: input.color ?? (input.kind === "highlight" ? "yellow" : null), label: input.label ?? null, replacement: input.replacement ?? null,
          thread: input.body ? [{ id: newId(), author: me.uuIdentity, authorName: input.agent ? "Agent" : me.name, agent: Boolean(input.agent), body: String(input.body), at }] : [],
          status: "open", visibility: input.visibility ?? "team", createdAt: at, updatedAt: at,
          ...(input.agent ? { byAgent: true } : {}),
        });
        data.items.push(a);
        return { result: a, pages: [a.page] };
      });
    },
    /** Changes the colour, label, kind, replacement, visibility or status. */
    update(dir, id, patch = {}) {
      return change(dir, (data) => {
        const a = find(data, id);
        // sentAt: when the comment went to the agent with a chat message (the chat no longer offers it as waiting)
        if ("sentAt" in patch && Object.keys(patch).length === 1) { a.sentAt = patch.sentAt ? String(patch.sentAt) : undefined; return { result: a, pages: [a.page] }; }
        for (const k of ["color", "label", "kind", "replacement", "visibility", "status", "anchor"]) if (k in patch) a[k] = patch[k];
        a.updatedAt = now();
        Object.assign(a, check(a));
        return { result: a, pages: [a.page] };
      });
    },
    /** A reply in the thread; `agent` marks a reply of the agent. */
    reply(dir, id, body, { agent = false, by = null } = {}) {
      return change(dir, async (data) => {
        const a = find(data, id);
        const me = by ?? await whoAmI();
        a.thread.push({ id: newId(), author: me.uuIdentity, authorName: agent ? "Agent" : me.name, agent, body: String(body), at: now() });
        if (a.status !== "open" && !agent) a.status = "open";
        a.updatedAt = now();
        return { result: a, pages: [a.page] };
      });
    },
    /** Edits one's own message of a thread. */
    editMessage(dir, id, messageId, body) {
      return change(dir, (data) => {
        const a = find(data, id), m = a.thread.find((x) => x.id === messageId);
        if (!m) throw new Error("The message does not exist.");
        m.body = String(body); m.edited = now(); a.updatedAt = now();
        return { result: a, pages: [a.page] };
      });
    },
    remove(dir, id) {
      return change(dir, (data) => {
        const a = find(data, id);
        data.items = data.items.filter((x) => x.id !== id);
        return { result: true, pages: [a.page] };
      });
    },
    /** Marks a page reviewed (with the fingerprint of its text, so the mark grows stale when the page changes) or not. */
    setReviewed(dir, page, on, fp = null) {
      return change(dir, async (data) => {
        if (on) { const me = await whoAmI(); data.reviewed[page] = { at: now(), by: me.name, fingerprint: fp }; } else delete data.reviewed[page];
        return { result: data.reviewed[page] ?? null, pages: [page] };
      });
    },
    /**
     * A page checked by the agent (a check of the review: language, citation, fact, persona), as "lessons checked by the agent" in
     * uuCourseKit Studio: when and which checks, with the fingerprint of its text, so the mark grows stale when the page changes.
     */
    setAgentChecked(dir, page, check, fp = null) {
      return change(dir, async (data) => {
        const at = now(), was = data.agentChecked?.[page];
        data.agentChecked = { ...(data.agentChecked ?? {}), [page]: { at, fingerprint: fp, checks: { ...(was?.checks ?? {}), [check]: at } } };
        return { result: data.agentChecked[page], pages: [page] };
      });
    },
    setLabel(dir, color, label) {
      return change(dir, (data) => { data.labels[color] = String(label ?? "").slice(0, 64); return { result: data.labels, pages: ["*"] }; });
    },
    /** Anchors the annotations of changed sections (keys "section/<page>/<code>") again over their current text. */
    reanchor(dir, keys) {
      const sections = new Set(keys.filter((k) => k.startsWith("section/")).map((k) => k.slice(8)));
      if (!sections.size) return Promise.resolve(0);
      return change(dir, async (data) => {
        const hit = data.items.filter((a) => sections.has(`${a.page}/${a.section}`) && (a.anchor || a.lastAnchor || a.target));
        if (!hit.length) return { write: false, result: 0 };
        const model = await readModel(dir);
        const pages = new Set();
        let n = 0;
        for (const a of hit) {
          const s = model.section[`${a.page}/${a.section}`];
          if (a.target) {
            // an object: found again by its key (or its number), else marked gone (shown with its last name)
            const o = s ? findObject(sectionObjects(s.content, a.lang, model.book?.primaryLanguage ?? null), a.target) : null;
            const next = o ? targetOf(o) : { ...a.target, gone: true };
            if (JSON.stringify(next) === JSON.stringify(a.target)) continue;
            a.target = next; a.updatedAt = now(); pages.add(a.page); n++;
            continue;
          }
          const old = a.anchor ?? a.lastAnchor;
          const next = s ? reanchor(sectionText(s.content, a.lang), old) : null;
          const same = next && a.anchor && next.exact === a.anchor.exact && next.start === a.anchor.start && next.prefix === a.anchor.prefix;
          if (same) continue;
          if (next) { a.anchor = next; delete a.lastAnchor; } else if (a.anchor) { a.lastAnchor = a.anchor; a.anchor = null; }
          a.updatedAt = now(); pages.add(a.page); n++;
        }
        return { result: n, pages: [...pages], write: n > 0 };
      });
    },
    /**
     * Records what "Odeslat do uuBookKit" made of an annotation: { bookThreadId?, commentPoint?, messages: { oldId: commentId }, closed? }.
     * Sent messages take the id of their comment ("bk-<id>"), so the next pull does not import them twice.
     */
    markSent(dir, id, { bookThreadId, commentPoint, messages = {}, closed = false } = {}) {
      return change(dir, (data) => {
        const a = find(data, id);
        a.origin = { ...(a.origin ?? {}), ...(bookThreadId ? { bookThreadId } : {}), ...(commentPoint ? { commentPoint } : {}), ...(closed ? { closed: true } : {}), sentAt: now() };
        for (const m of a.thread) if (messages[m.id]) m.id = `bk-${messages[m.id]}`;
        a.updatedAt = now();
        return { result: a, pages: [a.page] };
      });
    },
    /** Rewrites local page / section codes (after a publish gave them codes in uuBookKit). */
    remap(dir, map) {
      const m = map instanceof Map ? map : new Map(Object.entries(map ?? {}));
      if (!m.size) return Promise.resolve(0);
      return change(dir, (data) => {
        let n = 0;
        const pages = new Set();
        for (const a of data.items) {
          const p = m.get(a.page) ?? a.page, s = m.get(a.section) ?? a.section;
          if (p !== a.page || s !== a.section) { a.page = p; a.section = s; n++; pages.add(p); }
        }
        for (const [from, to] of m) if (data.reviewed[from]) { data.reviewed[to] = data.reviewed[from]; delete data.reviewed[from]; }
        for (const [from, to] of m) if (data.agentChecked?.[from]) { data.agentChecked[to] = data.agentChecked[from]; delete data.agentChecked[from]; }
        return { result: n, pages: [...pages], write: n > 0 };
      });
    },
    /** Imports comment threads of uuBookKit (a pull) into annotations; replies already imported are not repeated. → counts. */
    importThreads(dir, threads) {
      return change(dir, async (data) => {
        const model = await readModel(dir);
        const lang = model.book?.primaryLanguage ?? null;
        let added = 0, updated = 0;
        const pages = new Set();
        for (const t of threads ?? []) {
          if (!t?.id || !t.page) continue;
          const messages = (t.commentList ?? []).filter((c) => c.active !== false).map((c) => ({ id: `bk-${c.id}`, author: c.author ?? null, authorName: c.authorName ?? null, body: uu5Plain(c.content), at: c.cts ?? c.sys?.cts ?? t.sys?.cts ?? now() }));
          const status = t.active === false ? "resolved" : "open";
          const have = data.items.find((a) => a.origin?.bookThreadId === t.id);
          if (have) {
            const known = new Set(have.thread.map((m) => m.id));
            const fresh = messages.filter((m) => !known.has(m.id));
            if (fresh.length || (status === "resolved" && have.status === "open")) {
              have.thread.push(...fresh);
              have.thread.sort((x, y) => String(x.at).localeCompare(String(y.at)));
              if (status === "resolved") have.status = "resolved";
              have.updatedAt = now(); updated++; pages.add(have.page);
            }
            continue;
          }
          const place = placeOfPoint(model, t.page, t.commentPoint, lang);
          const at = now();
          const a = {
            id: newId(), kind: t.type === "todo" ? "task" : "comment", page: t.page, section: place.section, lang, anchor: place.anchor,
            ...(place.anchor ? {} : { lastAnchor: { exact: t.name || "(komentář uuBookKit)", prefix: "", suffix: "", start: 0, end: 0 }, pageLevel: true }),
            color: null, label: t.name ? String(t.name).slice(0, 64) : null, replacement: null, thread: messages, status,
            visibility: t.personal ? "me" : "team", origin: { bookThreadId: t.id, commentPoint: t.commentPoint ?? null }, createdAt: t.sys?.cts ?? messages[0]?.at ?? at, updatedAt: at,
          };
          if (!a.section) continue; // the page has no sections
          data.items.push(check(a)); added++; pages.add(a.page);
        }
        return { result: { added, updated }, pages: [...pages], write: added + updated > 0 };
      });
    },
  };
}

/**
 * Where a CommentPoint of uuBookKit sits: the section and the sentence around it. A point alone in its section (often a section of its
 * own at the top of the page) anchors to the first sentence of the next section with text. → { section, anchor | null }.
 */
export function placeOfPoint(model, page, point, lang) {
  const order = model.page[page]?.sectionOrderList ?? [];
  const at = order.findIndex((c) => String(model.section[`${page}/${c}`]?.content ?? "").includes(point ?? "\u0000"));
  if (at < 0) return { section: order[0] ?? null, anchor: null };
  const p = projectUu5(model.section[`${page}/${order[at]}`].content, lang);
  const mark = p.points.find((x) => x.code === point);
  const s = mark ? sentenceAround(p.text, mark.at) : null;
  if (s) return { section: order[at], anchor: makeAnchor(p.text, s.start, s.end) };
  for (const c of order.slice(at + 1)) {
    const text = projectUu5(model.section[`${page}/${c}`]?.content ?? "", lang).text;
    const first = sentenceAround(text, text.search(/\S/));
    if (text.trim() && first) return { section: c, anchor: makeAnchor(text, first.start, first.end) };
  }
  return { section: order[at], anchor: null };
}

export { fingerprint, objectName };
