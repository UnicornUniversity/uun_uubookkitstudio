import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readJournal } from "@uun/uustudio-core/journal";
import { normalizeRemote } from "../src/main/bookModel/normalize.mjs";
import * as Edit from "../src/main/bookModel/edit.mjs";
import { validateEntity } from "../src/main/bookModel/schemas.mjs";
import { readModel, writeModel } from "../src/main/bookStore.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";
import { workspace, structure, pages } from "./fixtures/book.mjs";

const fresh = () => normalizeRemote({ workspace, structure, pages: Object.values(pages) }).model;
const order = (m) => m.structure.map((s) => `${s.code}:${s.indent}`);

test("edit: add, move with children, indent, remove keeps a valid structure", () => {
  const m = fresh();
  // home, 56486211, 49289762 (child of 56486211), 18037430
  const c = Edit.addPage(m, { name: "Layers", after: "56486211", child: true });
  assert.deepEqual(order(m), ["home:0", "56486211:0", `${c}:1`, "49289762:1", "18037430:0"]);
  assert.equal(m.page[c].state, "underConstruction");
  // a sibling goes after the whole subtree
  const s = Edit.addPage(m, { name: "Next", after: "56486211" });
  assert.equal(m.structure[5].code, "18037430");
  assert.equal(m.structure[4].code, s);
  // moving 56486211 moves its children with it
  Edit.movePage(m, "56486211", { index: 0, indent: 0 });
  assert.deepEqual(order(m).slice(0, 4), ["56486211:0", `${c}:1`, "49289762:1", "home:0"]);
  // indent of the first page is clamped to 0; indent of home under the subtree is allowed
  Edit.indentPage(m, "56486211", +1);
  assert.equal(m.structure[0].indent, 0);
  Edit.indentPage(m, "home", +1);
  assert.equal(m.structure[3].indent, 1);
  // removing a parent lifts its children
  Edit.removePage(m, "56486211");
  assert.deepEqual(order(m).slice(0, 2), [`${c}:0`, "49289762:0"]);
  assert.equal(Object.keys(m.section).some((k) => k.startsWith("56486211/")), false);
  assert.equal(validateEntity("structure", m.structure).ok, true);
});

test("removePage withSubpages removes a chapter with all pages under it and their sections", () => {
  const m = { structure: [{ code: "a", indent: 0, visible: true }, { code: "b", indent: 1, visible: true }, { code: "c", indent: 2, visible: true }, { code: "d", indent: 0, visible: true }],
    page: Object.fromEntries(["a", "b", "c", "d"].map((c) => [c, { code: c, sectionOrderList: ["s"] }])), section: Object.fromEntries(["a", "b", "c", "d"].map((c) => [`${c}/s`, { page: c, code: "s" }])) };
  assert.deepEqual(Edit.removePage(m, "a", { withSubpages: true }), ["a", "b", "c"]);
  assert.deepEqual(m.structure.map((s) => `${s.code}:${s.indent}`), ["d:0"]);
  assert.deepEqual(Object.keys(m.page), ["d"]);
  assert.deepEqual(Object.keys(m.section), ["d/s"]);
});

test("edit: states, visibility, sections", () => {
  const m = fresh();
  Edit.setStates(m, ["home", "18037430"], "closed");
  assert.equal(m.page.home.state, "closed");
  assert.throws(() => Edit.setStates(m, ["home"], "published"), /Unknown page state/);
  Edit.setVisible(m, ["49289762"], true);
  assert.equal(m.structure.find((s) => s.code === "49289762").visible, true);
  const sc = Edit.addSection(m, "56486211", { content: "<uu5string/>Hello", index: 0 });
  assert.equal(m.page["56486211"].sectionOrderList[0], sc);
  Edit.moveSection(m, "56486211", sc, 5);
  assert.equal(m.page["56486211"].sectionOrderList.at(-1), sc);
  Edit.updateSection(m, "56486211", sc, "<uu5string/>Bye");
  assert.equal(m.section[`56486211/${sc}`].content, "<uu5string/>Bye");
  Edit.removeSection(m, "56486211", sc);
  assert.equal(m.section[`56486211/${sc}`], undefined);
  assert.throws(() => Edit.updateSection(m, "home", "nope", ""), /does not exist/);
});

test("changes: only changed files, undo / redo, journal, a change elsewhere stops undo", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bookstudio-"));
  try {
    await writeModel(dir, fresh());
    const events = [];
    const ch = createBookChanges({ whoAmI: async () => ({ name: "Author", uuIdentity: "1-1-1" }), onChanged: (e) => events.push(e) });
    const r = await ch.mutate(dir, "updateSection", "home", "a0000000000000000000000000000001", "<uu5string/>Edited");
    assert.deepEqual(r.changed, ["section/home/a0000000000000000000000000000001"]);
    assert.equal(r.undo, "Úprava sekce");
    assert.equal(await readFile(path.join(dir, "sections/home/a0000000000000000000000000000001.uu5"), "utf8"), "<uu5string/>Edited");

    const add = await ch.mutate(dir, "addPage", { name: "New", after: "home" });
    assert.deepEqual(add.changed.sort(), ["page/" + add.result, "structure"].sort());
    assert.equal((await readModel(dir)).structure[1].code, add.result);

    await ch.travel(dir, "undo");
    assert.equal((await readModel(dir)).page[add.result], undefined);
    await ch.travel(dir, "redo");
    assert.ok((await readModel(dir)).page[add.result]);
    await ch.travel(dir, "undo");
    await ch.travel(dir, "undo");
    assert.match(await readFile(path.join(dir, "sections/home/a0000000000000000000000000000001.uu5"), "utf8"), /UuBookKit\.Bricks\.Contents/);

    // an invalid section is written but reported
    const bad = await ch.mutate(dir, "updateSection", "home", "a0000000000000000000000000000001", "no prefix");
    assert.ok(bad.issues["section/home/a0000000000000000000000000000001"]);

    // someone else changes the section: undo refuses instead of overwriting
    const m = await readModel(dir);
    m.section["home/a0000000000000000000000000000001"].content = "<uu5string/>by the agent";
    await writeModel(dir, m);
    await assert.rejects(ch.travel(dir, "undo"), /changed elsewhere|změnily jinde/);

    const { entries } = await readJournal(dir);
    assert.ok(entries.some((e) => e.source === "undo"));
    assert.ok(entries.some((e) => e.source === "edit" && e.by?.uuIdentity === "1-1-1"));
    assert.ok(events.length >= 5);
    await assert.rejects(ch.mutate(dir, "dropBook"), /Unknown change/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("addSection / updateSection: a caption without a code gets a hexa32 code, kept when an edit sends the text without it", () => {
  const model = { structure: [{ code: "p", indent: 0 }], page: { p: { sectionOrderList: [] } }, section: {} };
  const cap = (code) => `<uu5string/><Uu5ImagingBricks.Image src="x"/><UuBookKit.References.Caption type="diagram" content="Tok"${code ? ` code="${code}"` : ""}/>`;
  const s = Edit.addSection(model, "p", { content: cap() });
  const code = /code="([0-9a-f]{32})"/.exec(model.section[`p/${s}`].content)?.[1];
  assert.ok(code);
  Edit.updateSection(model, "p", s, cap());
  assert.equal(model.section[`p/${s}`].content, cap(code));
  Edit.updateSection(model, "p", s, "<uu5string/>text");
  assert.equal(model.section[`p/${s}`].content, "<uu5string/>text");
});

test("edit: types of captions — the defaults of uuBookKit, a new type in every language, a rename, removal refused while used", () => {
  const m = fresh();
  // a book read before the studio knew its types starts from figure, table, diagram
  assert.equal(Edit.setCaptionType(m, "code", { en: "Code sample" }), "code");
  assert.deepEqual(Object.keys(m.book.captionTypes), ["figure", "table", "diagram", "code"]);
  assert.ok(validateEntity("book", m.book).ok);
  assert.throws(() => Edit.setCaptionType(m, "c", { en: "X" }), /3 to 64/);
  assert.throws(() => Edit.setCaptionType(m, "kód", { en: "X" }), /3 to 64/);
  assert.throws(() => Edit.setCaptionType(m, "equation", { cs: "Rovnice" }), /every language.*en/);
  Edit.setCaptionType(m, "code", { en: "Listing" });
  assert.deepEqual(m.book.captionTypes.code, { en: "Listing" });
  const [page, sc] = Object.keys(m.section)[0].split("/");
  Edit.updateSection(m, page, sc, `${m.section[`${page}/${sc}`].content}<UuBookKit.References.Caption type="code" content="Config"/>`);
  assert.throws(() => Edit.removeCaptionType(m, "code"), /used in 1 section/);
  assert.equal(Edit.removeCaptionType(m, "table"), "table");
  assert.ok(!("table" in m.book.captionTypes));
  assert.throws(() => Edit.removeCaptionType(m, "nope"), /no type/);
});
