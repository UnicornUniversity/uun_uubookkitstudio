// Help: the menu items of the user guide and the welcome tour (as in uuCourseKit Studio), and the guide itself (docs/user/<cs|en>):
// the same chapters in both languages, every link between chapters and to a heading leads somewhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildMenuTemplate } from "../src/main/menu.mjs";
import { parseChapters, headingSlug } from "@uun/uustudio-core/helpDocs";

const find = (t, label) => t.flatMap((m) => m.submenu ?? []).find((i) => i.label === label);
const DOCS = path.join(import.meta.dirname, "..", "docs", "user");
const read = (lang) => fs.readdirSync(path.join(DOCS, lang)).filter((n) => /^[\w.-]+\.md$/.test(n)).sort().map((file) => ({ file, text: fs.readFileSync(path.join(DOCS, lang, file), "utf8") }));

test("Help has the user guide (⇧⌘/) and the welcome tour", () => {
  for (const lang of ["cs", "en"]) {
    const sent = [];
    const t = buildMenuTemplate({ platform: "darwin", lang, current: "/x", send: (id) => sent.push(id) });
    const help = t.find((m) => m.role === "help");
    const [guide, tour] = help.submenu;
    assert.equal(guide.accelerator, "CmdOrCtrl+Shift+/");
    guide.click(); tour.click();
    assert.deepEqual(sent, ["app:help", "app:tour"]);
  }
  const en = buildMenuTemplate({ platform: "darwin", lang: "en", send: () => {} });
  assert.ok(find(en, "User Guide…") && find(en, "Welcome Tour…"));
});

test("Agent has New Chat, Show / Hide Agent and Agent Plans, as in uuCourseKit Studio; plans stay readable without an agent", () => {
  const sent = [];
  const items = (agents) => buildMenuTemplate({ platform: "darwin", lang: "en", current: "/x", agents, send: (id) => sent.push(id) }).find((m) => m.label === "Agent").submenu;
  const on = items(true);
  assert.deepEqual(on.map((i) => [i.label, i.accelerator, i.enabled]), [["New Chat", "Shift+CmdOrCtrl+N", true], ["Show / Hide Agent", "Shift+CmdOrCtrl+L", true], ["Agent Plans…", "Alt+CmdOrCtrl+P", true]]);
  on.forEach((i) => i.click());
  assert.deepEqual(sent, ["chat:new", "chat:toggle", "agent:plans"]);
  assert.deepEqual(items(false).map((i) => i.enabled), [false, false, true]);
});

test("the guide has the same chapters in Czech and English, each with a title", () => {
  const cs = read("cs"), en = read("en");
  assert.ok(cs.length > 5, "the guide has chapters");
  assert.deepEqual(cs.map((f) => f.file), en.map((f) => f.file));
  for (const f of [...cs, ...en]) assert.match(f.text, /^# \S/m, `${f.file} has a title`);
  assert.equal(parseChapters(cs, "Přehled").length, cs.length);
});

test("every link of the guide leads to a chapter and a heading that exist", () => {
  for (const lang of ["cs", "en"]) {
    const files = read(lang);
    const anchors = new Map(files.map(({ file, text }) => [file, new Set([...text.matchAll(/^#{1,4} (.+)$/gm)].map((m) => headingSlug(m[1])))]));
    for (const { file, text } of files) {
      const body = text.replace(/```[\s\S]*?```/g, "");
      for (const [, target, anchor] of body.matchAll(/\]\(([\w.-]+\.md)?(?:#([^)\s]+))?\)/g)) {
        if (!target && !anchor) continue;
        const to = target ?? file;
        assert.ok(anchors.has(to), `${lang}/${file}: link to a missing chapter ${to}`);
        if (anchor) {
          assert.match(anchor, /^[\w-]+$/, `${lang}/${file}: the anchor #${anchor} cannot be followed (only ASCII letters, digits, - and _)`);
          assert.ok(anchors.get(to).has(anchor), `${lang}/${file}: no heading #${anchor} in ${to}`);
        }
      }
    }
  }
});
