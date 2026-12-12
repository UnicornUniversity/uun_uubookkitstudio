import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseBookUri, formatBookUri, binaryUri } from "../src/main/bookUri.mjs";
import { firstError, createBookKitClient, BookKitError } from "../src/main/bookKitClient.mjs";
import { readingOrder, normalizeRemote, entityMap, keyOf } from "../src/main/bookModel/normalize.mjs";
import { readModel, writeModel, readRemote } from "../src/main/bookStore.mjs";
import { pull, localChanges, fetchRemote } from "../src/main/sync/pull.mjs";
import { createProject, listProjects, slugOf } from "../src/main/projects.mjs";
import { workspace, structure, pages, fakeClient } from "./fixtures/book.mjs";

const AWID = "8962d5830fac414698f0d1ade5b2ca2c";
const tmp = () => mkdtemp(path.join(os.tmpdir(), "bookstudio-"));

test("bookUri: home, page, territory awid, errors", () => {
  const home = parseBookUri(`https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/`);
  assert.deepEqual(home, { gateway: "https://uuapp.plus4u.net", awid: AWID, baseUri: `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}`, route: null, page: null });
  const page = parseBookUri(`https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/book/page?code=52541361`);
  assert.equal(page.route, "book/page");
  assert.equal(page.page, "52541361");
  assert.equal(formatBookUri(page), `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/book/page?code=52541361`);
  assert.equal(formatBookUri(home), `${home.baseUri}/`);
  assert.equal(parseBookUri(`https://uuapp.plus4u.net/uu-bookkit-maing01/78462435-${AWID}`).awid, `78462435-${AWID}`);
  assert.equal(binaryUri(home.baseUri, "diagram01"), `${home.baseUri}/getBinaryData?code=diagram01`);
  assert.throws(() => parseBookUri("nonsense"), /valid URL/);
  assert.throws(() => parseBookUri(`https://uuapp.plus4u.net/uu-coursekit-maing02/${AWID}/`), /not a uuBookKit/);
  assert.throws(() => parseBookUri("https://uuapp.plus4u.net/uu-bookkit-maing01/123/"), /awid/);
});

test("client: errors of uuAppErrorMap, conflict and GET/POST shape", async () => {
  assert.equal(firstError({ "x/unsupportedKeys": { type: "warning", message: "w" } }, { ok: true }), null);
  assert.deepEqual(firstError({ "uu-bookkit-main/updatePageSection/invalidRevision": { type: "error", message: "Revision attribute is not valid." } }), { code: "uu-bookkit-main/updatePageSection/invalidRevision", message: "Revision attribute is not valid." });
  const seen = [];
  const fetch = async (url, init) => {
    seen.push({ url, method: init.method, body: init.body, auth: init.headers.Authorization });
    if (url.includes("updatePageSection")) return new Response(JSON.stringify({ uuAppErrorMap: { "uu-bookkit-main/updatePageSection/invalidRevision": { type: "error", message: "Revision attribute is not valid." } } }), { status: 400 });
    return new Response(JSON.stringify({ code: "home", uuAppErrorMap: {} }), { status: 200 });
  };
  const c = createBookKitClient({ baseUri: `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}`, token: async () => "T", fetch });
  assert.equal((await c.loadPage("home")).code, "home");
  assert.equal(seen[0].url, `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/loadPage?code=home`);
  assert.equal(seen[0].method, "GET");
  assert.equal(seen[0].auth, "Bearer T");
  const err = await c.updatePageSection("home", "a0000000000000000000000000000001", "<uu5string/>x", 0).catch((e) => e);
  assert.ok(err instanceof BookKitError);
  assert.equal(err.isConflict, true);
  assert.deepEqual(JSON.parse(seen[1].body), { page: "home", code: "a0000000000000000000000000000001", content: "<uu5string/>x", sys: { rev: 0 } });
  assert.throws(() => createBookKitClient({ baseUri: "https://x/y", token: async () => "" }), /Not a uuBookKit/);
});

test("normalize: reading order from previous/next, pages, sections, meta", () => {
  assert.deepEqual(readingOrder(structure), ["home", "56486211", "49289762", "18037430"]);
  // a broken link: the pages it does not reach follow in pageOrderList order
  const broken = structuredClone(structure);
  broken.itemMap["56486211"].next = "nope";
  assert.deepEqual(readingOrder(broken), ["home", "56486211", "18037430", "49289762"]);

  const { model, meta } = normalizeRemote({ workspace, structure, pages: Object.values(pages) });
  assert.deepEqual(model.structure.map((s) => [s.code, s.indent, s.visible]), [["home", 0, true], ["56486211", 0, true], ["49289762", 1, false], ["18037430", 0, true]]);
  assert.equal(model.book.name.en, "Backend Systems");
  assert.match(model.book.intro, /What Is This Book About/);
  assert.equal(meta.book.texts.intro.rev, 19);
  assert.equal(meta.book.stateList.length, 2);
  assert.deepEqual(meta.book.profiles, ["Executives", "Reviewers"]);
  assert.equal(meta.structure.rev, 216);

  const p = model.page["56486211"];
  assert.deepEqual(p.sectionOrderList, ["a0000000000000000000000000000002", "a0000000000000000000000000000003"]);
  assert.match(p.desc, /A perex/);
  assert.equal(model.page["49289762"].state, "test");
  assert.equal(meta[keyOf.page("56486211")].rev, 7);
  assert.equal(meta[keyOf.page("56486211")].desc.rev, 2);
  const sk = keyOf.section("49289762", "a0000000000000000000000000000004");
  assert.equal(meta[sk].rev, 23);
  assert.equal(meta[sk].locked.by, "Author Two");
  assert.equal(meta[sk].uuIdentityName, "Author One");
  // two <uu5string/> blocks in one section stay as they are
  assert.equal((model.section["49289762/a0000000000000000000000000000004"].content.match(/<uu5string\/>/g) ?? []).length, 2);
  assert.deepEqual(Object.keys(entityMap(model)).sort().slice(0, 3), ["book", "page/18037430", "page/49289762"]);
});

test("store: write and read back the same model; removed pages and sections go away", async () => {
  const dir = await tmp();
  try {
    const { model } = normalizeRemote({ workspace, structure, pages: Object.values(pages) });
    await writeModel(dir, model);
    assert.deepEqual(await readModel(dir), model);
    const uu5 = await readFile(path.join(dir, "sections", "56486211", "a0000000000000000000000000000003.uu5"), "utf8");
    assert.match(uu5, /^<uu5string\/><UU5\.Bricks\.Lsi>/);
    // a local page with a local section (local:… ids become local-… file names)
    model.page["local:0123456789ab"] = { code: "local:0123456789ab", name: { en: "New" }, state: "underConstruction", desc: "<uu5string/>", sectionOrderList: ["local:aaaaaaaaaaaa"] };
    model.section["local:0123456789ab/local:aaaaaaaaaaaa"] = { page: "local:0123456789ab", code: "local:aaaaaaaaaaaa", content: "<uu5string/>new" };
    delete model.page["18037430"];
    delete model.section["56486211/a0000000000000000000000000000003"];
    await writeModel(dir, model);
    assert.ok((await readdir(path.join(dir, "pages"))).includes("local-0123456789ab.json"));
    assert.deepEqual(await readModel(dir), model);
    assert.ok(!(await readdir(path.join(dir, "pages"))).includes("18037430.json"));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("pull: project → files, remote.json with revs, versions; a second pull keeps local changes in a version", async () => {
  const root = await tmp();
  try {
    const p = await createProject({ root, name: "Backend Systems", bookUrl: `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/book/page?code=home` });
    assert.equal(path.basename(p.dir), "backend-systems");
    await assert.rejects(createProject({ root, name: "Again", bookUrl: `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/` }), /already linked/);

    const client = fakeClient({ failOnce: ["49289762"] });
    const steps = [];
    const r = await pull({ dir: p.dir, client, onProgress: (s) => steps.push(s.step) });
    assert.equal(r.ok, true);
    assert.deepEqual(r.counts, { pages: 4, sections: 4 });
    assert.deepEqual(r.issues, []);
    assert.equal(r.beforeSnapshot, null);
    assert.equal(client.calls.filter((c) => c === "page:49289762").length, 2, "a failed page is tried once more");
    assert.ok(steps.includes("pages") && steps.at(-1) === "done");

    const remote = await readRemote(p.dir);
    assert.equal(remote.structure.rev, 216);
    assert.equal(remote.entities[keyOf.section("49289762", "a0000000000000000000000000000004")].rev, 23);
    assert.equal(localChanges(await readModel(p.dir), remote).length, 0);

    const list = await listProjects(root);
    assert.equal(list.length, 1);
    assert.equal(list[0].bookName.en, "Backend Systems");

    // a local edit, then a pull: uuBookKit wins in the working state, the edit is in the "before-pull" version
    const f = path.join(p.dir, "sections", "home", "a0000000000000000000000000000001.uu5");
    await writeFile(f, "<uu5string/>local edit");
    assert.deepEqual(localChanges(await readModel(p.dir), remote), [keyOf.section("home", "a0000000000000000000000000000001")]);
    const r2 = await pull({ dir: p.dir, client: fakeClient() });
    assert.equal(r2.localChangesKept, 1);
    assert.ok(r2.beforeSnapshot);
    const kept = await readFile(path.join(p.dir, ".studio", "snapshots", r2.beforeSnapshot, "sections", "home", "a0000000000000000000000000000001.uu5"), "utf8");
    assert.equal(kept, "<uu5string/>local edit");
    assert.doesNotMatch(await readFile(f, "utf8"), /local edit/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("pull: a page that fails twice stops the pull before anything is written", async () => {
  const root = await tmp();
  try {
    const p = await createProject({ root, name: "B", bookUrl: `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/` });
    await assert.rejects(pull({ dir: p.dir, client: fakeClient({ failAlways: ["18037430"] }) }), /loadPage 18037430/);
    assert.equal(await readRemote(p.dir), null);
    await assert.rejects(fetchRemote(fakeClient({ failAlways: ["home"] })), /HTTP 500/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("projects: slug", () => {
  assert.equal(slugOf("Příručka – Backend Systems!"), "prirucka-backend-systems");
  assert.equal(slugOf(""), "book");
});
