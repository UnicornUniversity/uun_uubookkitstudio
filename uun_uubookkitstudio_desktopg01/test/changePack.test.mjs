import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createProject } from "../src/main/projects.mjs";
import { pull, localChanges } from "../src/main/sync/pull.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";
import { readModel, readRemote } from "../src/main/bookStore.mjs";
import { uploadPack, packState, planPack, takePack, markPackPublished, PACK_CODE } from "../src/main/changePack.mjs";
import { fakeBookKit } from "./fixtures/fakeBookKit.mjs";

const AWID = "8962d5830fac414698f0d1ade5b2ca2c";
const lsi = (en) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en">${en}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;

/** The binaries of the book, shared by both authors (the fake book has no getBinary / updateBinaryData). */
function withBinaries(server) {
  const bins = {};
  let rev = 0;
  return Object.assign(server, {
    getBinary: async (code) => (bins[code] ? { code, size: bins[code].data.length, sys: { rev: bins[code].rev, mts: `2026-12-15T10:00:${String(bins[code].rev).padStart(2, "0")}Z` } } : null),
    getBinaryData: async (code) => ({ data: bins[code].data }),
    createBinary: async ({ code, data }) => { bins[code] = { data, rev: ++rev }; return { code }; },
    updateBinaryData: async ({ code, data }) => { bins[code] = { data, rev: ++rev }; return { code }; },
  });
}

test("hand over unpublished changes: B takes A's new page and edits, a section changed by both is a conflict B decides", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-pack-"));
  try {
    const server = withBinaries(fakeBookKit());
    const { mkdir } = await import("node:fs/promises");
    await mkdir(path.join(root, "a")); await mkdir(path.join(root, "b"));
    const A = (await createProject({ root: path.join(root, "a"), name: "A", bookUrl: `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/` })).dir;
    const B = (await createProject({ root: path.join(root, "b"), name: "B", bookUrl: `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/` })).dir;
    await pull({ dir: A, client: server });
    await pull({ dir: B, client: server });
    const changes = createBookChanges({ log: { warn() {} } });
    const page = Object.values((await readModel(A)).page).find((p) => p.sectionOrderList?.length >= 2);
    const [s1, s2] = page.sectionOrderList;

    const np = (await changes.mutate(A, "addPage", { name: "Rate limiting", after: page.code, child: true })).result;
    await changes.mutate(A, "addSection", np, { content: lsi("New page text.") });
    await changes.mutate(A, "updateSection", page.code, s1, lsi("A's edit."));
    await changes.mutate(A, "updateSection", page.code, s2, lsi("A's other edit."));
    await changes.mutate(B, "updateSection", page.code, s2, lsi("B's own edit."));

    assert.deepEqual(await packState(A, server), { remote: null, local: localChanges(await readModel(A), await readRemote(A)).length });
    const up = await uploadPack(A, server, { from: { name: "Alice" }, note: "Prosím zkontroluj a publikuj." });
    assert.ok(up.items >= 4);
    assert.equal((await packState(A, server)).mine, true);
    const st = await packState(B, server);
    assert.equal(st.mine, false);
    assert.equal(st.manifest.from.name, "Alice");
    assert.equal(st.manifest.note, "Prosím zkontroluj a publikuj.");

    const plan = await planPack(B, server);
    const by = (k) => plan.items.find((x) => x.key === k);
    assert.equal(by(`section/${page.code}/${s1}`).action, "apply");
    assert.equal(by(`section/${page.code}/${s2}`).action, "conflict");
    assert.equal(by(`page/${np}`).action, "apply");

    const r = await takePack(B, server, { [`section/${page.code}/${s2}`]: "mine" });
    assert.equal(r.kept, 1);
    const m = await readModel(B);
    assert.ok(m.page[np], "the new page is taken over");
    assert.ok(m.structure.some((s) => s.code === np), "and has its place in the structure");
    const at = m.structure.findIndex((s) => s.code === np);
    assert.equal(m.structure[at - 1].code, page.code, "right after the page it was added after");
    assert.match(m.section[`${page.code}/${s1}`].content, /A's edit/);
    assert.match(m.section[`${page.code}/${s2}`].content, /B's own edit/);
    assert.equal((await packState(B, server)).taken, true);
    assert.ok(Object.values(m.section).some((s) => s.page === np && /New page text/.test(s.content)));

    assert.equal(await markPackPublished(B, server, { by: { name: "Bob" } }), true);
    assert.equal((await packState(A, server)).manifest.publishedBy.name, "Bob");
    assert.equal((await packState(B, server)).taken, true, "the taker still knows it took the pack");
    assert.ok(PACK_CODE);
  } finally { await rm(root, { recursive: true, force: true }); }
});
