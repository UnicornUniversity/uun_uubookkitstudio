import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { bookAgentPrompt, bookAgentBrief } from "../src/main/agentPrompt.mjs";
import { writtenPages, templatesReviewPrompt } from "../src/main/turnCheck.mjs";
import { writeModel, readModel } from "../src/main/bookStore.mjs";
import { createAgentSessions } from "../src/main/agentSession.mjs";

const templates = [
  { id: "t1", name: "Page", note: "šablona pro stránku úvod / welcome" },
  { id: "t2", name: "Bez pokynů", note: "" },
];
const long = "Internet věcí propojuje fyzická zařízení sítí. ".repeat(10);
const text = (x) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs"><Uu5Bricks.Section header="S"><Uu5RichTextBricks.Block uu5String="<uu5string/><p>${x}</p>"/></Uu5Bricks.Section></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
const book = (pages) => {
  const m = { book: { primaryLanguage: "cs", languages: ["cs"], name: { cs: "K" } }, structure: [], page: {}, section: {} };
  for (const [code, x] of Object.entries(pages)) {
    m.structure.push({ code, indent: 0, visible: true });
    m.page[code] = { code, name: { cs: code }, state: "active", desc: "<uu5string/>", sectionOrderList: ["s0"] };
    m.section[`${code}/s0`] = { page: code, code: "s0", content: text(x) };
  }
  return m;
};

test("the agent knows the templates and what they are for, in the full instructions and in the brief", () => {
  for (const make of [bookAgentPrompt, bookAgentBrief]) {
    const p = make({ bookName: "K", templates });
    assert.match(p, /Page \[t1\]: šablona pro stránku úvod \/ welcome/);
    assert.match(p, /Bez pokynů \[t2\]: \(no instructions/);
    assert.match(p, /WITHOUT being asked/);
    assert.doesNotMatch(make({ bookName: "K", templates: [] }), /WITHOUT being asked/);
    assert.doesNotMatch(make({ bookName: "K", templates, rulesOnly: true }), /WITHOUT being asked/);
  }
});

test("pages written for the first time: new or so far (nearly) empty ones; not outlines, finished pages or the sources", () => {
  const before = book({ home: "Kontakt", done: long, outline: "Nadpis" });
  const after = book({ home: long, done: `${long} Oprava.`, outline: "Nadpis 2", fresh: long, stub: "Nadpis", Zdroje: long });
  assert.deepEqual(writtenPages(before, after, "cs").map((p) => p.page), ["home", "fresh"]);
});

test("the review of the templates: only for a page just written and templates with instructions", () => {
  const p = templatesReviewPrompt([{ page: "home", name: "Úvod" }], templates);
  assert.match(p, /page home "Úvod"/);
  assert.match(p, /Page \[t1\]/);
  assert.doesNotMatch(p, /t2/);
  assert.equal(templatesReviewPrompt([], templates), "");
  assert.equal(templatesReviewPrompt([{ page: "home", name: "Úvod" }], [templates[1]]), "");
});

test("agent session: a page written gets one check of the templates; a small edit gets none", async () => {
  const run = async (start, write) => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "bktpl-"));
    try {
      await writeModel(dir, book({ home: start }));
      const prompts = [];
      const makeClaude = ({ onEvent }) => ({
        async send(prompt) {
          prompts.push(prompt);
          if (prompts.length === 1) { const m = await readModel(dir); m.section["home/s0"].content = text(write); await writeModel(dir, m); }
          await onEvent({ type: "result", isError: false, text: "", usage: null });
        },
        stop() {},
      });
      const sessions = createAgentSessions({ changes: {}, root: dir, templates: { list: async () => templates }, makeClaude });
      await sessions.send(dir, { prompt: "Napiš úvod" });
      return prompts;
    } finally { await rm(dir, { recursive: true, force: true }); }
  };
  const written = await run("Kontakt", long);
  assert.equal(written.length, 2);
  assert.match(written[1], /Check of the app — the templates/);
  assert.ok(!(await run(long, `${long} Oprava.`)).some((p) => /the templates/.test(p)));
});
