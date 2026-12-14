// "Odeslat do uuBookKit" (plan, section Anotace): the optional step that turns annotations of the studio into comment threads of uuBookKit.
// Nothing goes there without it, and publishing content never adds comment marks.
//
//   new      an open comment or task for the team (visibility "team"), anchored, on a published section that has no unpublished change:
//            a <UuBookKit.Review.CommentPoint code="…"/> goes right after the anchored text (lock → updatePageSection → unlock), then
//            createCommentThread with the first message (with the quote and the colour, which uuBookKit cannot keep), then addComment for
//            the other messages
//   replies  messages of a thread from uuBookKit written here → addComment
//   close    a thread from uuBookKit resolved here → closeCommentThread
// Highlights without a comment, suggestions and personal notes stay in the studio.
import { randomBytes } from "node:crypto";
import { hashOf, keyOf, baseEntry } from "../bookModel/normalize.mjs";
import { readModel, readRemote, writeRemote, writeEntity } from "../bookStore.mjs";
import { checkEdit } from "../uu5String.mjs";
import { insertCommentPoint, textToUu5 } from "../../renderer/src/anchors.js";
import { objectName } from "../../renderer/src/sectionObjects.js";
import { COLORS } from "../annotations.mjs";

const isLocal = (c) => String(c ?? "").startsWith("local:");
const SENDABLE = new Set(["comment", "task"]);
const isSent = (m) => String(m.id).startsWith("bk-");
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** The first comment of a new thread: the quote, the colour and its meaning, the message. */
export function firstComment(a, labels = {}) {
  const head = [`„${short(a.anchor?.exact ?? "", 300)}“`];
  if (a.color) head.push(`[${labels[a.color]?.cs ?? labels[a.color] ?? COLORS[a.color]?.cs ?? a.color}]`);
  const m = a.thread[0];
  return textToUu5(`${head.join(" ")}\n\n${m.agent ? "Agent: " : ""}${m.body}`);
}
const messageContent = (m) => textToUu5(`${m.agent ? "Agent: " : ""}${m.body}`);

/**
 * What would be sent: { create: [{ id, page, label, messages }], replies: [{ id, label, messages }], close: [{ id, label }],
 * blocked: [{ id, label, reason }] }. `changed` = keys with unpublished local changes (localChanges of pull.mjs).
 */
export function planComments({ items, model, changed = [] }) {
  const create = [], replies = [], close = [], blocked = [];
  const dirty = new Set(changed);
  const pageName = (p) => Object.values(model.page[p]?.name ?? {})[0] ?? p;
  for (const a of items) {
    const label = `${pageName(a.page)}: ${a.target ? objectName(a.target) : `„${short(a.anchor?.exact ?? a.lastAnchor?.exact ?? "", 60)}“`}`;
    const thread = a.origin?.bookThreadId;
    if (thread) {
      const fresh = a.thread.filter((m) => !isSent(m));
      if (fresh.length) replies.push({ id: a.id, label, messages: fresh.length });
      if (a.status !== "open" && !a.origin?.closed) close.push({ id: a.id, label });
      continue;
    }
    if (!SENDABLE.has(a.kind) || a.status !== "open" || a.visibility !== "team") continue;
    const block = (reason) => blocked.push({ id: a.id, label, reason });
    if (!a.thread.length) { block("empty"); continue; }
    if (a.target) { block("object"); continue; } // a comment on a picture / diagram: uuBookKit anchors comments in the text only
    if (!a.anchor) { block("orphaned"); continue; }
    if (isLocal(a.page) || isLocal(a.section) || !model.section[`${a.page}/${a.section}`]) { block("notPublished"); continue; }
    if (dirty.has(keyOf.section(a.page, a.section))) { block("sectionChanged"); continue; }
    create.push({ id: a.id, page: a.page, label, messages: a.thread.length });
  }
  return { create, replies, close, blocked };
}

/**
 * Sends a plan of planComments. → { created, replied, closed, failed: [{ id, label, error }] }. Each annotation on its own: a failure
 * of one does not stop the others. The section with a new CommentPoint is written to the working copy and the base, so it stays in sync.
 */
export async function sendComments({ dir, client, plan, annotations, onProgress = () => {} }) {
  const out = { created: 0, replied: 0, closed: 0, failed: [] };
  const { items, labels } = await annotations.list(dir);
  const byId = new Map(items.map((a) => [a.id, a]));
  const total = plan.create.length + plan.replies.length + plan.close.length;
  let n = 0;
  const step = (label) => onProgress({ step: "comments", done: n++, total, label });

  for (const c of plan.create) {
    step(c.label);
    const a = byId.get(c.id);
    try {
      const model = await readModel(dir), s = model.section[`${a.page}/${a.section}`];
      const p = await client.loadPage(a.page);
      const rs = (p.body ?? []).find((x) => x.code === a.section);
      if (!rs) throw new Error("Sekce v uuBookKit není.");
      if (hashOf({ page: a.page, code: a.section, content: rs.content }) !== hashOf(s)) throw new Error("Sekce se v uuBookKit liší od studia: nejdřív knihu aktualizujte nebo publikujte.");
      const point = randomBytes(16).toString("hex");
      const ins = insertCommentPoint(s.content, a.lang, a.anchor, point);
      if (!ins) throw new Error("Označený text se v sekci nenašel.");
      if (!checkEdit(s.content, ins.content).ok) throw new Error("Značku komentáře nelze do sekce vložit bez porušení uu5stringu.");
      await client.lockPageSection(a.page, a.section);
      try { await client.updatePageSection(a.page, a.section, ins.content, rs.sys?.rev ?? 0); } finally { await client.unlockPageSection(a.page, a.section).catch(() => {}); }
      const key = keyOf.section(a.page, a.section), next = { ...s, content: ins.content };
      await writeEntity(dir, key, next);
      const remote = await readRemote(dir);
      if (remote) { remote.entities[key] = baseEntry(key, next, { ...(remote.entities[key] ?? {}), rev: (rs.sys?.rev ?? 0) + 1 }); await writeRemote(dir, remote); }
      const t = await client.createCommentThread({ page: a.page, commentPoint: point, content: firstComment(a, labels), name: short(a.anchor.exact.replace(/\s+/g, " "), 250), type: a.kind === "task" ? "todo" : "comment", personal: false });
      const threadId = t.id ?? t.commentThread?.id;
      const messages = {};
      const firstId = t.commentList?.[0]?.id;
      if (firstId) messages[a.thread[0].id] = firstId;
      for (const m of a.thread.slice(1)) {
        const r = await client.addComment(threadId, messageContent(m));
        const id = r.comment?.id ?? r.commentList?.at(-1)?.id;
        if (id) messages[m.id] = id;
      }
      await annotations.markSent(dir, a.id, { bookThreadId: threadId, commentPoint: point, messages });
      out.created++;
    } catch (e) { out.failed.push({ id: c.id, label: c.label, error: e.message }); }
  }
  for (const c of plan.replies) {
    step(c.label);
    const a = byId.get(c.id);
    const messages = {};
    try {
      for (const m of a.thread.filter((x) => !isSent(x))) {
        const r = await client.addComment(a.origin.bookThreadId, messageContent(m));
        const id = r.comment?.id ?? r.commentList?.at(-1)?.id;
        if (id) messages[m.id] = id;
        out.replied++;
      }
    } catch (e) { out.failed.push({ id: c.id, label: c.label, error: e.message }); }
    if (Object.keys(messages).length) await annotations.markSent(dir, a.id, { messages });
  }
  for (const c of plan.close) {
    step(c.label);
    const a = byId.get(c.id);
    try { await client.closeCommentThread(a.origin.bookThreadId); await annotations.markSent(dir, a.id, { closed: true }); out.closed++; } catch (e) { out.failed.push({ id: c.id, label: c.label, error: e.message }); }
  }
  onProgress({ step: "done" });
  return out;
}
