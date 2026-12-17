import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApi } from "../src/main/api.mjs";
import { buildMenuTemplate } from "../src/main/menu.mjs";
import { bookAgentPrompt } from "../src/main/agentPrompt.mjs";
import { KIND } from "../src/main/rulesShare.mjs";

async function setup() {
  const root = await mkdtemp(path.join(tmpdir(), "books-"));
  const dir = path.join(root, "kniha");
  await mkdir(path.join(dir, ".studio"), { recursive: true });
  const events = [], saved = { file: null };
  const api = createApi({ root, auth: {}, emit: (ch, p) => events.push([ch, p]), agents: {}, agentList: async () => [], saveFile: async () => saved.file, pickRulesFile: async () => saved.pick ?? null });
  return { root, dir, api, events, saved };
}

test("rules of a book and of all books start from the book templates", async () => {
  const { dir, api } = await setup();
  assert.match(await api["rules:get"](dir, "book"), /^# Pravidla knihy/);
  assert.match(await api["rules:get"](dir, "global"), /^# Pravidla pro všechny knihy/);
  const r = await api["rules:add"](dir, "global", "Píšeme česky.", "Jazyk a styl");
  assert.equal(r.id, "G-001");
  assert.match(await api["rules:get"](dir, "global"), /## Jazyk a styl\n+- G-001 Píšeme česky\./);
});

test("rules are exported into a zip of uuBookKit Studio and imported back into the book or all books", async () => {
  const { root, dir, api, saved, events } = await setup();
  await api["rules:add"](dir, "book", "Čtenáři jsou začátečníci.", null);
  await api["rules:add"](dir, "book", "Stránka má nejvýš 1500 slov.", "Stránky");
  saved.file = path.join(root, "out.zip");
  const ex = await api["rules:export"](dir, "book", "Moje kniha");
  assert.deepEqual(ex, { path: saved.file, count: 2 });
  const pkg = await api["rules:importRead"](saved.file);
  assert.equal(pkg.scope, "book");
  assert.equal(pkg.count, 2);
  assert.equal(pkg.title, "Moje kniha");
  // into all books: both are new; again: both skipped
  assert.deepEqual(await api["rules:importApply"](dir, { text: pkg.text, target: "global", mode: "merge" }), { added: 2, skipped: 0 });
  assert.deepEqual(await api["rules:importApply"](dir, { text: pkg.text, target: "global", mode: "merge" }), { added: 0, skipped: 2 });
  const global = await readFile(path.join(root, "GLOBAL_RULES.md"), "utf8");
  assert.match(global, /- G-001 Čtenáři jsou začátečníci\./);
  assert.match(global, /## Stránky\n+- G-002 Stránka má nejvýš 1500 slov\./);
  assert.ok(events.some(([ch]) => ch === "rules:changed"));
  // replace the rules of the book by a plain .md
  const md = path.join(root, "rules.md");
  await writeFile(md, "# Pravidla\n\n## Obecné\n\n- Jen jedno pravidlo.\n");
  saved.pick = md;
  const p2 = await api["rules:importRead"]();
  assert.equal(p2.count, 1);
  assert.deepEqual(await api["rules:importApply"](dir, { text: p2.text, target: "book", mode: "replace" }), { added: 1, skipped: 0 });
  assert.match(await api["rules:get"](dir, "book"), /- R-001 Jen jedno pravidlo\./);
  // nothing to export
  await writeFile(path.join(root, "GLOBAL_RULES.md"), "# x\n");
  await assert.rejects(api["rules:export"](dir, "global", ""), /pravidla|rules/i);
});

test("a zip of another app is refused", async () => {
  const { root, api } = await setup();
  const { packRules, configureRulesShare } = await import("@uun/uustudio-core/rulesShare");
  configureRulesShare({ kind: "uucoursekit-rules" });
  const buf = await packRules({ scope: "course", text: "# R\n\n- R-001 A\n" });
  configureRulesShare({ kind: KIND });
  const f = path.join(root, "course.zip");
  await writeFile(f, buf);
  await assert.rejects(api["rules:importRead"](f), /uuBookKit Studio/);
});

test("the Book menu opens the rules of the book and of all books", () => {
  const items = buildMenuTemplate({ current: "/x", send: () => {} }).flatMap((m) => m.submenu ?? []);
  assert.ok(items.some((i) => i.label === "Pravidla knihy…"));
  const sent = [];
  const all = buildMenuTemplate({ current: null, send: (id) => sent.push(id) }).flatMap((m) => m.submenu ?? []).find((i) => i.label === "Pravidla pro všechny knihy…");
  all.click();
  assert.deepEqual(sent, ["rules:global"]);
});

test("rules mode: the agent only reads the guide and answers with a course-rules block", () => {
  const p = bookAgentPrompt({ bookName: "K", rulesOnly: true, globalRules: "## Obecné\n\n- G-001 Česky.\n" });
  assert.match(p, /RULES MODE/);
  assert.match(p, /```course-rules/);
  assert.match(p, /RULES FOR ALL BOOKS[^\n]*\n<global-rules>[\s\S]*G-001 Česky/);
});

test("the agent fixes what a check finds instead of taking its work out (whole instructions and the brief of a resumed conversation)", async () => {
  const { bookAgentPrompt, bookAgentBrief } = await import("../src/main/agentPrompt.mjs");
  for (const p of [bookAgentPrompt({ bookName: "K" }), bookAgentBrief({ bookName: "K" })]) {
    assert.match(p, /FIX WHAT A CHECK FINDS, DO NOT GIVE UP/);
    assert.match(p, /image_edit_area/);
  }
  assert.doesNotMatch(bookAgentPrompt({ bookName: "K", rulesOnly: true }), /DO NOT GIVE UP/);
});
