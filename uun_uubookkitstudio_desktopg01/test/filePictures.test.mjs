import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApi } from "../src/main/api.mjs";
import { picturesOf, filePictures } from "../src/main/filePictures.mjs";
import { pagesDir } from "@uun/uustudio-core/materialPages";

const box = { x: 10, y: 10, width: 50, height: 50 };

test("a page with a scheme is one picture, other pages give their pictures, a Word document its drawings", () => {
  const pages = [
    { page: 1, title: "Úvod", shapes: 0, pictures: [] },
    { page: 2, title: "Brána", shapes: 1, pictures: [{ box, name: "Foto" }, { box }] },
    { page: 3, title: "Ekosystém", shapes: 28, pictures: [{ box }, { box }] },
    { page: 4, title: "Koláž", shapes: 0, pictures: [{ box }, { box }, { box }] },
  ];
  assert.deepEqual(picturesOf({ unit: "slide", pages }), [
    { id: "p2.1", page: "snímek 2", label: "Foto" }, { id: "p2.2", page: "snímek 2", label: "Brána" },
    { id: "p3", page: "snímek 3", label: "Ekosystém" }, { id: "p4", page: "snímek 4", label: "Koláž" },
  ]);
  assert.deepEqual(picturesOf({ unit: "picture", figures: [{ n: 1, heading: "Měření", name: "" }] }), [{ id: "d1", page: "Měření", label: "" }]);
});

test("pictures drawn before are taken from the cache, one that cannot be drawn does not stop the others", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "filepics-"));
  try {
    await mkdir(pagesDir(dir, "s1"), { recursive: true });
    await writeFile(path.join(pagesDir(dir, "s1"), "p1.1.jpg"), "cached");
    const drawn = [], seen = [];
    const materialPages = {
      index: async () => ({ unit: "page", pages: [1, 2, 3].map((page) => ({ page, title: "", shapes: 0, pictures: [{ box }] })) }),
      look: async (_d, _id, figure) => { drawn.push(figure); if (figure === "p2.1") throw new Error("broken"); return { file: "x.jpg", data: Buffer.from("new") }; },
    };
    const r = await filePictures(materialPages, dir, "s1", { onProgress: (p) => seen.push(p.done) });
    assert.deepEqual(drawn, ["p2.1", "p3.1"]);
    assert.deepEqual(r.map((x) => x.error ?? String(x.data)), ["cached", "broken", "new"]);
    assert.deepEqual(seen, [0, 1, 2, 3]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("a file of the materials is loaded again from its copy; a missing copy is said and the text stays", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "books-"));
  try {
    const dir = path.join(root, "kniha"), events = [];
    await mkdir(path.join(dir, ".studio"), { recursive: true });
    await writeFile(path.join(root, "a.md"), "Původní text");
    const api = createApi({ root, auth: {}, emit: (ch) => events.push(ch), agents: {}, agentList: async () => [] });
    const { added: [s] } = await api["sources:addPaths"](dir, [path.join(root, "a.md")]);
    await writeFile(path.join(dir, "sources", s.text), "");
    const r = await api["sources:refresh"](dir, s.id);
    assert.equal(r.chars, "Původní text".length);
    assert.equal(r.title, "a.md");
    assert.equal(await readFile(path.join(dir, "sources", s.text), "utf8"), "Původní text");
    assert.ok(events.includes("sources:changed"));
    await rm(path.join(dir, "sources", s.file));
    await assert.rejects(api["sources:refresh"](dir, s.id), /chybí|missing/);
    assert.equal(await readFile(path.join(dir, "sources", s.text), "utf8"), "Původní text");
  } finally { await rm(root, { recursive: true, force: true }); }
});
