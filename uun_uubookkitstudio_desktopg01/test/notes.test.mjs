import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { readNotesFile, setNoteFile, clearNotesFile } from "../src/main/notes.mjs";
import { itemAttachment, ITEM_MIME } from "../src/renderer/src/dragItem.js";

test("comments for the agent on pages and sections are kept and cleared once sent", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "notes-"));
  try {
    await setNoteFile(dir, "page/p1", "Rozšířit výklad", { label: "Úvod" }, { name: "A" });
    await setNoteFile(dir, "section/p1/s2", "Chybí diagram", { label: "LoRa", where: "Úvod" });
    let n = (await readNotesFile(dir)).notes;
    assert.equal(n["page/p1"].note, "Rozšířit výklad");
    assert.equal(n["section/p1/s2"].where, "Úvod");
    await clearNotesFile(dir, ["page/p1"]);
    n = (await readNotesFile(dir)).notes;
    assert.deepEqual(Object.keys(n), ["section/p1/s2"]);
    await setNoteFile(dir, "section/p1/s2", "");
    assert.deepEqual((await readNotesFile(dir)).notes, {});
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("a page or a section dropped into the chat becomes an attachment with its codes", () => {
  const ev = (item) => ({ dataTransfer: { getData: (t) => (t === ITEM_MIME ? JSON.stringify(item) : "") } });
  const page = itemAttachment(ev({ kind: "page", page: "p1", name: "Úvod" }));
  assert.ok(page.item && /\[p1\]/.test(page.text) && /page_get/.test(page.text));
  const sec = itemAttachment(ev({ kind: "section", page: "p1", section: "s2", name: "LoRa…", where: "Úvod" }));
  assert.ok(/s2/.test(sec.text) && /section_get/.test(sec.text));
  assert.equal(itemAttachment({ dataTransfer: { getData: () => "x" } }), null);
});
