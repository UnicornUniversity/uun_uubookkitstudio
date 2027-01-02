import { test } from "node:test";
import assert from "node:assert/strict";
import { waitingAnnotations, annotationNotes, agentNotesMessage, askDisplay } from "../src/renderer/src/agentNotesText.js";

const msg = (body, at, agent = false) => ({ id: at, body, at, agent, authorName: agent ? "Agent" : "Marek" });
const a = (id, over) => ({ id, kind: "comment", page: "p1", section: "s1", status: "open", anchor: { exact: "Řešení: bez opakování" }, thread: [msg("Udělej panel", "2026-12-15T09:28:00Z")], ...over });

test("waitingAnnotations: open comments whose last word is a person's and not sent since", () => {
  const list = [
    a("new"),
    a("sent", { sentAt: "2026-12-15T09:29:00Z" }),
    a("replied", { sentAt: "2026-12-15T09:29:00Z", thread: [msg("x", "2026-12-15T09:28:00Z"), msg("Hotovo", "2026-12-15T09:30:00Z", true), msg("Ještě ne", "2026-12-15T09:31:00Z")] }),
    a("agentLast", { thread: [msg("⚑ Nepravda", "2026-12-15T09:28:00Z", true)] }),
    a("resolved", { status: "resolved" }),
    a("sugg", { kind: "suggestion", replacement: "y" }),
    a("hl", { kind: "highlight", thread: [] }),
  ];
  assert.deepEqual(waitingAnnotations(list).map((x) => x.id), ["new", "replied"]);
});

test("annotationNotes and agentNotesMessage: a chip item per comment, the agent replies and resolves", () => {
  const items = annotationNotes([a("x1")], (c) => `Stránka ${c}`);
  assert.equal(items[0].key, "annot/x1");
  assert.match(items[0].label, /„Řešení: bez opakování“ · Stránka p1/);
  assert.equal(items[0].note, "Udělej panel");
  const m = agentNotesMessage(items);
  assert.match(m, /\[x1\] comment on the page p1, section s1/);
  assert.match(m, /annotation_reply/);
  assert.match(m, /annotation_resolve/);
  assert.equal(agentNotesMessage([]), "");
});

test("askDisplay: what the chat shows for a comment handed to the agent", () => {
  // over a text: the quote, then the comment (the last word of a person)
  assert.equal(askDisplay(a("t1"), null, "cs"), "@agent · „Řešení: bez opakování“ — Udělej panel");
  // over an object there is no quote: its name, never empty quotes
  const obj = a("o1", { anchor: null, target: { type: "diagram", n: 1 }, thread: [msg("ještě zmenši rozestupy mezi ikonami", "2027-01-02T10:30:00Z")] });
  assert.equal(askDisplay(obj, null, "cs"), "@agent · Diagram 1 — ještě zmenši rozestupy mezi ikonami");
  // a question typed with the hand-over wins over the thread
  assert.equal(askDisplay(obj, "a přebarvi je", "cs"), "@agent · Diagram 1 — a přebarvi je");
  // nothing to quote and an empty thread
  assert.equal(askDisplay(a("e1", { anchor: null, thread: [] }), null, "cs"), "@agent");
  // the last word is the agent's: the last one of a person
  const th = a("t2", { thread: [msg("Zkrať to", "1"), msg("Hotovo", "2", true)] });
  assert.equal(askDisplay(th, null, "cs"), "@agent · „Řešení: bez opakování“ — Zkrať to");
});

test("annotationNotes: a comment over an object is named as in the review", () => {
  const items = annotationNotes([a("o2", { anchor: null, target: { type: "diagram", n: 1 } })], (c) => `Stránka ${c}`);
  assert.match(items[0].label, / Diagram 1 · Stránka p1$/);
});
