import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { uploadShared, downloadShared, shareState, autoTakeShared, mergeAnnotations, sharedRel, SHARE_CODE } from "../src/main/bookShare.mjs";

/** The binaries of one book: create / update / get, with a new revision for every upload. */
function fakeBook() {
  const bins = {};
  let rev = 0;
  return {
    bins,
    getBinary: async (code) => (bins[code] ? { code, description: bins[code].description, size: bins[code].data.length, sys: { rev: bins[code].rev, mts: `2026-12-15T10:00:${String(bins[code].rev).padStart(2, "0")}Z` } } : null),
    getBinaryData: async (code) => ({ type: "application/gzip", data: bins[code].data }),
    createBinary: async ({ code, data, description }) => { if (bins[code]) throw new Error("duplicateCode"); bins[code] = { data, description, rev: ++rev }; return { code }; },
    updateBinaryData: async ({ code, data, description }) => { bins[code] = { data, description, rev: ++rev }; return { code }; },
  };
}
const write = async (dir, rel, v) => { await mkdir(path.dirname(path.join(dir, rel)), { recursive: true }); await writeFile(path.join(dir, rel), typeof v === "string" ? v : JSON.stringify(v)); };
const read = async (dir, rel) => readFile(path.join(dir, rel), "utf8");
const ann = (id, at, msgs, over = {}) => ({ id, kind: "comment", page: "p", section: "s", status: "open", visibility: "team", createdAt: at, updatedAt: at, thread: msgs.map(([mid, body, t]) => ({ id: mid, body, at: t })), ...over });

test("shared data: A uploads, B takes it (comments merge, rules replaced), B's change is a conflict for A until A downloads", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "bkshare-"));
  const A = path.join(root, "a"), B = path.join(root, "b"), book = fakeBook();
  try {
    await write(A, "rules.md", "# Pravidla A");
    await write(A, "sources/sources.json", "[]");
    await write(A, "annotations.json", { items: [ann("x", "2026-12-15T09:00Z", [["m1", "Opravit", "2026-12-15T09:00Z"]]), ann("me", "2026-12-15T09:00Z", [["m9", "jen moje", "2026-12-15T09:00Z"]], { visibility: "me" })], reviewed: {}, labels: {} });
    assert.deepEqual(await uploadShared(A, book, { bookName: "Kniha IoT", by: { name: "Alice" } }), { ok: true, unchanged: false });
    assert.ok(book.bins[SHARE_CODE].description.includes("· Alice ·"));
    assert.deepEqual(await uploadShared(A, book, { by: { name: "Alice" } }), { ok: true, unchanged: true });

    await write(B, "rules.md", "# Pravidla B");
    await write(B, "annotations.json", { items: [ann("y", "2026-12-15T09:10Z", [["m2", "Doplnit", "2026-12-15T09:10Z"]])], reviewed: {}, labels: {} });
    const st = await shareState(B, book);
    assert.equal(st.newer, true);
    assert.equal(st.remote.name, "Alice");
    // B's rules were never synced: taking them would lose B's rules → the author decides
    assert.deepEqual(await autoTakeShared(B, book), { ask: true });
    const d = await downloadShared(B, book);
    assert.equal(d.ok, true);
    assert.ok(d.backup);
    assert.equal(await read(B, "rules.md"), "# Pravidla A");
    const bAnn = JSON.parse(await read(B, "annotations.json"));
    assert.deepEqual(bAnn.items.map((x) => x.id).sort(), ["x", "y"]); // both authors' comments, not A's personal note
    assert.equal(await read(B, "sources/sources.json"), "[]");

    // B replies and uploads; A's upload is now a conflict until A takes B's data (no local changes: taken by itself)
    const items = bAnn.items.map((x) => (x.id === "x" ? { ...x, updatedAt: "2026-12-15T09:20Z", thread: [...x.thread, { id: "m3", body: "Hotovo", at: "2026-12-15T09:20Z" }] } : x));
    await write(B, "annotations.json", { ...bAnn, items });
    assert.equal((await uploadShared(B, book, { by: { name: "Bob" } })).ok, true);
    await write(A, "rules.md", "# Pravidla A2");
    assert.ok((await uploadShared(A, book, { by: { name: "Alice" } })).conflict);
    await write(A, "rules.md", "# Pravidla A");
    const t = await autoTakeShared(A, book);
    assert.ok(t.taken);
    const aAnn = JSON.parse(await read(A, "annotations.json"));
    assert.deepEqual(aAnn.items.find((x) => x.id === "x").thread.map((m) => m.body), ["Opravit", "Hotovo"]);
    assert.ok(aAnn.items.some((x) => x.id === "me")); // A's personal note stays with A
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("mergeAnnotations: the later state wins, both threads join; sharedRel stays inside the project", () => {
  const l = { items: [ann("x", "1", [["a", "A", "1"]], { status: "resolved", updatedAt: "3" })], reviewed: { p: { at: "1" } } };
  const r = { items: [ann("x", "1", [["a", "A", "1"], ["b", "B", "2"]], { updatedAt: "2" })], reviewed: { p: { at: "2" } } };
  const m = mergeAnnotations(l, r);
  assert.equal(m.items[0].status, "resolved");
  assert.deepEqual(m.items[0].thread.map((x) => x.id), ["a", "b"]);
  assert.equal(m.reviewed.p.at, "2");
  assert.equal(sharedRel("../x"), null);
  assert.equal(sharedRel("pages/a.json"), null);
  assert.equal(sharedRel("sources/files/a.pdf"), "sources/files/a.pdf");
  assert.equal(sharedRel(".studio/notes.json"), ".studio/notes.json");
});
