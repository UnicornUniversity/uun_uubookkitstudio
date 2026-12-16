import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { changedPages, turnFindings, findingsPrompt, findingsNote, addUsage } from "../src/main/turnCheck.mjs";
import { writeModel, readModel } from "../src/main/bookStore.mjs";
import { createAgentSessions } from "../src/main/agentSession.mjs";

const lsi = (c) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">${c}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
const sec = (h, sep = false) => `<uu5string/><Uu5Bricks.Section header="${h}"${sep ? " headerSeparator" : ""}><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Text</p>"/></Uu5Bricks.Section>`;
const row = `<uu5string/><UU5.Bricks.Row><UU5.Bricks.Column><UU5.Bricks.Card><UU5.Bricks.Rating value="3"/></UU5.Bricks.Card></UU5.Bricks.Column></UU5.Bricks.Row>`;
const toc = `<uu5string/><UuContentKit.Bricks.BlockDefault><UuBookKit.Bricks.Contents subtree/></UuContentKit.Bricks.BlockDefault>`;

/** Three full chapters (cards, text, contents, a perex) and a fourth page `add` lets a test write. */
function book() {
  const model = { book: { primaryLanguage: "cs", languages: ["cs"], name: { cs: "K" } }, structure: [], page: {}, section: {} };
  const add = (code, list, desc = "<uu5string/><p>Perex</p>") => {
    model.structure.push({ code, indent: 0, visible: true });
    model.page[code] = { code, name: { cs: code }, state: "active", desc, sectionOrderList: list.map((_, j) => `s${j}`) };
    list.forEach((c, j) => { model.section[`${code}/s${j}`] = { page: code, code: `s${j}`, content: lsi(c) }; });
  };
  for (const c of ["c1", "c2", "c3", "c4", "c5"]) add(c, [row, sec(`Text ${c}`), sec(`Více ${c}`), toc]);
  return { model, add };
}
const clone = (x) => JSON.parse(JSON.stringify(x));

test("check after a request: the changed pages, deviations from the look and missing parts of the make-up", () => {
  const { model: before } = book();
  const { model: after, add } = book();
  add("new", [sec("Nová"), sec("Druhá", true)], "<uu5string/>");
  after.section["c2/s1"].content = lsi(sec("Text c2 upravený"));
  assert.deepEqual(changedPages(before, after), ["c2", "new"]);
  const f = turnFindings({ before, after, lang: "cs" });
  assert.deepEqual(f.makeUp.map((m) => [m.page, m.missing]), [["new", ["perex", "Row+Card+Rating", "BlockDefault+Contents"]]]);
  assert.equal(f.style.length, 1);
  assert.equal(f.style[0].page, "new");
  assert.match(f.style[0].lines[0], /headerSeparator/);
  assert.equal(f.count, 2);
  assert.match(findingsPrompt(f), /page new "new" \(chapter[^)]*\)\): perex, Row\+Card\+Rating, BlockDefault\+Contents — as on "c5"/);
  // a page where the agent gave a styleException is not held to the look (it said why), the make-up still counts
  assert.equal(turnFindings({ before, after, lang: "cs", excepted: new Set(["new"]) }).style.length, 0);
  // a page the author set apart is not held to the make-up
  assert.equal(turnFindings({ before, after, lang: "cs", settings: { pageSkip: ["new"] } }).makeUp.length, 0);
  assert.match(findingsNote(f, { fixing: true }), /1 odchylka|1 deviation/);
  assert.deepEqual(changedPages(after, clone(after)), []);
  assert.deepEqual(addUsage({ in: 1, out: 2, cacheRead: 0, cacheWrite: 0, models: { m: { in: 1, out: 2 } }, perRequest: true }, { in: 3, out: 4, cacheRead: 1, cacheWrite: 0, models: { m: { in: 3, out: 4 } }, perRequest: true }), { in: 4, out: 6, cacheRead: 1, cacheWrite: 0, models: { m: { in: 4, out: 6 } }, perRequest: true });
});

test("agent session: what the check finds goes back to the agent once; the chat gets the note and one result at the end", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkturn-"));
  try {
    const { model } = book();
    await writeModel(dir, model);
    const events = [], prompts = [];
    let round = 0;
    const makeClaude = ({ onEvent }) => ({
      async send(text) {
        prompts.push(text); round++;
        const m = await readModel(dir);
        if (round === 1) { // a new chapter of text only
          m.structure.push({ code: "new", indent: 0, visible: true });
          m.page.new = { code: "new", name: { cs: "Nová" }, state: "active", desc: "<uu5string/>", sectionOrderList: ["s0"] };
          m.section["new/s0"] = { page: "new", code: "s0", content: lsi(sec("Nová")) };
        } else { // the fix: cards and the contents, but no perex
          m.page.new.sectionOrderList = ["s1", "s0", "s2"];
          m.section["new/s1"] = { page: "new", code: "s1", content: lsi(row) };
          m.section["new/s2"] = { page: "new", code: "s2", content: lsi(toc) };
        }
        await writeModel(dir, m);
        await onEvent({ type: "text_delta", text: `kolo ${round}` });
        await onEvent({ type: "result", isError: false, text: "", usage: null });
      },
      stop() {},
    });
    const sessions = createAgentSessions({ changes: {}, root: os.tmpdir(), emit: (ch, p) => ch === "agent:event" && events.push(p.ev), makeClaude });
    await sessions.send(dir, { prompt: "Napiš další kapitolu" });
    assert.equal(prompts.length, 2);
    assert.match(prompts[1], /Check of the app/);
    assert.match(prompts[1], /Row\+Card\+Rating/);
    const kinds = events.map((e) => e.type);
    assert.deepEqual(kinds, ["text_delta", "note", "text_delta", "note", "result"]);
    assert.match(events[1].text, /Agent je teď sjednotí|unifying them now/);
    assert.match(events[3].text, /zůstalo|Left after/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("agent session: nothing to fix, or Plan mode: one round and the result as it came", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkturn-"));
  try {
    await writeModel(dir, book().model);
    const events = [];
    let rounds = 0;
    const makeClaude = ({ onEvent }) => ({ async send() { rounds++; await onEvent({ type: "result", isError: false, text: "", usage: null }); }, stop() {} });
    const sessions = createAgentSessions({ changes: {}, root: os.tmpdir(), emit: (ch, p) => ch === "agent:event" && events.push(p.ev), makeClaude });
    await sessions.send(dir, { prompt: "Jen se zeptám" });
    await sessions.send(dir, { prompt: "Plán", plan: true });
    assert.equal(rounds, 2);
    assert.deepEqual(events.map((e) => e.type), ["result", "result"]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
