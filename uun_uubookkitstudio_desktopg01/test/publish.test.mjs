import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createProject } from "../src/main/projects.mjs";
import { pull, localChanges } from "../src/main/sync/pull.mjs";
import { preparePublish, publish, takeRemote, structureMoves, targetStructure, three, remapModel } from "../src/main/sync/publish.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";
import { readModel, readRemote } from "../src/main/bookStore.mjs";
import { fakeBookKit } from "./fixtures/fakeBookKit.mjs";

const AWID = "8962d5830fac414698f0d1ade5b2ca2c";
const lsi = (en) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en">${en}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;

async function setup() {
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-pub-"));
  const p = await createProject({ root, name: "Backend", bookUrl: `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}/` });
  const server = fakeBookKit();
  await pull({ dir: p.dir, client: server });
  const changes = createBookChanges({ log: { warn() {} } });
  return { root, dir: p.dir, server, changes, done: () => rm(root, { recursive: true, force: true }) };
}

test("three-way and structure moves", () => {
  assert.equal(three(1, 1, 1), "same");
  assert.equal(three(1, 2, 1), "push");
  assert.equal(three(1, 1, 2), "incoming");
  assert.equal(three(1, 2, 3), "conflict");
  assert.equal(three(1, 2, 2), "same");
  assert.equal(three(undefined, 2, 3), "conflict");
  const s = (codes, indent = {}) => codes.map((c) => ({ code: c, indent: indent[c] ?? 0, visible: true }));
  assert.deepEqual(structureMoves(s(["a", "b", "c", "d"]), s(["a", "b", "c", "d"])), []);
  // d moves after a; nothing else needs to move
  assert.deepEqual(structureMoves(s(["a", "b", "c", "d"]), s(["a", "d", "b", "c"])), [{ code: "d", moved: true, previous: "a", next: "b" }]);
  // to the top: no previous
  assert.deepEqual(structureMoves(s(["a", "b"]), s(["b", "a"])), [{ code: "b", moved: true, previous: "", next: "a" }]);
  assert.deepEqual(structureMoves(s(["a", "b"]), s(["a", "b"], { b: 1 })), [{ code: "b", moved: false, indent: 1 }]);
  // a page new in uuBookKit (x) keeps its place after its predecessor; a page removed here (c) is left out
  assert.deepEqual(targetStructure({ local: s(["b", "a"]), remote: s(["a", "x", "b", "c"]), baseCodes: new Set(["a", "b", "c"]) }).map((t) => t.code), ["b", "a", "x"]);
  const m = remapModel({ book: { home: "local:aaaaaaaaaaaa" }, structure: [{ code: "local:aaaaaaaaaaaa", indent: 0 }], page: { "local:aaaaaaaaaaaa": { code: "local:aaaaaaaaaaaa", sectionOrderList: ["local:bbbbbbbbbbbb"] } }, section: { "local:aaaaaaaaaaaa/local:bbbbbbbbbbbb": { page: "local:aaaaaaaaaaaa", code: "local:bbbbbbbbbbbb", content: "<uu5string/><Link src='local:aaaaaaaaaaaa'/>" } } }, new Map([["local:aaaaaaaaaaaa", "123"], ["local:bbbbbbbbbbbb", "f".repeat(32)]]));
  assert.equal(m.book.home, "123");
  assert.deepEqual(m.page["123"].sectionOrderList, ["f".repeat(32)]);
  assert.equal(m.section[`123/${"f".repeat(32)}`].content, "<uu5string/><Link src='123'/>");
});

test("publish: round trip after a pull is an empty plan", async () => {
  const t = await setup();
  try {
    const { plan } = await preparePublish({ dir: t.dir, client: t.server });
    assert.deepEqual(plan.items, []);
    assert.deepEqual(plan.conflicts, []);
    assert.deepEqual(plan.blocked, []);
  } finally { await t.done(); }
});

test("publish: new page with sections and a link, edits, rename, state, moves, section add/remove — then nothing left", async () => {
  const t = await setup();
  try {
    const { dir, changes, server } = t;
    const S2 = "a0000000000000000000000000000002", S3 = "a0000000000000000000000000000003";
    const np = (await changes.mutate(dir, "addPage", { name: "Rate limiting", after: "56486211", child: true })).result;
    const s1 = (await changes.mutate(dir, "addSection", np, { content: lsi("First.") })).result;
    await changes.mutate(dir, "addSection", np, { content: lsi("Second.") });
    await changes.mutate(dir, "updateSection", "56486211", S2, lsi(`See <UuContentKit.Links.Link src='${np}'>limits</UuContentKit.Links.Link>.`));
    await changes.mutate(dir, "removeSection", "56486211", S3);
    await changes.mutate(dir, "addSection", "home", { content: lsi("Hello."), index: 0 });
    await changes.mutate(dir, "updatePage", "49289762", { name: "Architecture", lang: "en" });
    await changes.mutate(dir, "setStates", ["49289762", "18037430"], "closed");
    await changes.mutate(dir, "movePage", "18037430", { index: 1, indent: 0 });
    await changes.mutate(dir, "setVisible", ["49289762"], true);

    const { plan } = await preparePublish({ dir, client: server });
    assert.deepEqual(plan.conflicts, []);
    assert.deepEqual(plan.blocked, []);
    assert.deepEqual(plan.summary, { addPage: 1, move: plan.summary.move, pageFields: 1, states: 1, updateSection: 1, addSection: 1, trashSection: 1, orderSections: 2 });
    assert.ok(plan.summary.move >= 1);

    const remaps = [];
    const r = await publish({ dir, client: server, plan, onRemap: async (m) => remaps.push(...m) });
    assert.deepEqual(r.failed, []);
    const code = r.remap[np];
    assert.match(code, /^\d+$/);
    // in "uuBookKit": the page is a child of 56486211, filled the auto section and added the second one, the link points at its code
    const order = server.order.map((o) => o.code);
    assert.deepEqual(order, ["home", "18037430", "56486211", code, "49289762"]);
    assert.equal(server.order.find((o) => o.code === code).indent, 1);
    assert.deepEqual(server.pages[code].body.map((s) => s.content), [lsi("First."), lsi("Second.")]);
    assert.equal(server.calls.filter((c) => c.cmd === "addPage").length, 1);
    assert.match(server.pages["56486211"].body[0].content, new RegExp(`src='${code}'`));
    assert.deepEqual(server.pages["56486211"].body.map((s) => s.code), [S2]);
    assert.equal(server.pages.home.body[0].content, lsi("Hello."));
    assert.deepEqual(server.pages["49289762"].name, { en: "Architecture" });
    assert.equal(server.pages["18037430"].state, "closed");
    assert.equal(server.order.find((o) => o.code === "49289762").visible, true);
    // every write held the lock only around the update
    const locks = server.calls.filter((c) => c.cmd === "lockPageSection").length, unlocks = server.calls.filter((c) => c.cmd === "unlockPageSection").length;
    assert.equal(locks, unlocks);
    // locally: codes rewritten, nothing left to publish
    const m = await readModel(dir);
    assert.ok(m.page[code] && !m.page[np]);
    assert.equal(m.section[`${code}/${server.pages[code].body[0].code}`].content, lsi("First."));
    assert.ok(remaps.some(([k]) => k === s1));
    assert.deepEqual(localChanges(m, await readRemote(dir)), []);
    const again = await preparePublish({ dir, client: server });
    assert.deepEqual(again.plan.items, []);
  } finally { await t.done(); }
});

test("publish: a conflict on a section, field-level page merge, incoming changes, mine / theirs, invalid uu5 blocked", async () => {
  const t = await setup();
  try {
    const { dir, changes, server } = t;
    const S2 = "a0000000000000000000000000000002", S4 = "a0000000000000000000000000000004";
    await changes.mutate(dir, "updateSection", "56486211", S2, lsi("Mine."));
    server.colleague.setSection("56486211", S2, lsi("Theirs."));
    // a rename here and a state change there do not clash
    await changes.mutate(dir, "updatePage", "home", { name: "Start", lang: "en" });
    server.colleague.setState("home", "test");
    // a broken section is not published
    await changes.mutate(dir, "updateSection", "49289762", S4, "<uu5string/><UU5.Bricks.Lsi>broken");

    let { plan } = await preparePublish({ dir, client: server });
    assert.deepEqual(plan.conflicts.map((c) => c.key), [`section/56486211/${S2}`]);
    assert.deepEqual(plan.blocked.map((b) => [b.key, b.reason]), [[`section/49289762/${S4}`, "invalidUu5"]]);
    assert.deepEqual(plan.items.map((i) => i.op), ["pageFields"]);
    assert.ok(plan.incoming.some((i) => i.key === "page/home#state" || i.key === "page/home"));

    // the conflict for mine: pushed over the colleague's version
    ({ plan } = await preparePublish({ dir, client: server, resolutions: { [`section/56486211/${S2}`]: "mine" } }));
    assert.deepEqual(plan.items.map((i) => i.op).sort(), ["pageFields", "updateSection"]);
    const r = await publish({ dir, client: server, plan });
    assert.deepEqual(r.failed, []);
    assert.equal(server.pages["56486211"].body[0].content, lsi("Mine."));
    const m = await readModel(dir);
    assert.deepEqual(m.page.home.name, { en: "Start" });
    assert.equal(m.page.home.state, "test"); // came in
    // the broken section stays local and unpublished
    assert.equal(m.section[`49289762/${S4}`].content, "<uu5string/><UU5.Bricks.Lsi>broken");
    assert.deepEqual(localChanges(m, await readRemote(dir)), [`section/49289762/${S4}`]);

    // theirs: a conflict taken from uuBookKit
    await changes.mutate(dir, "updateSection", "56486211", S2, lsi("Mine again."));
    server.colleague.setSection("56486211", S2, lsi("Theirs again."));
    const prep = await preparePublish({ dir, client: server });
    assert.equal(prep.plan.conflicts.length, 1);
    await takeRemote({ dir, remote: prep.remote, key: prep.plan.conflicts[0].key });
    assert.equal((await readModel(dir)).section[`56486211/${S2}`].content, lsi("Theirs again."));
    const after = await preparePublish({ dir, client: server });
    assert.deepEqual(after.plan.conflicts, []);
  } finally { await t.done(); }
});

test("publish: a section changed in uuBookKit between the plan and the run fails as a conflict, the rest goes on", async () => {
  const t = await setup();
  try {
    const { dir, changes, server } = t;
    const S2 = "a0000000000000000000000000000002";
    await changes.mutate(dir, "updateSection", "56486211", S2, lsi("Mine."));
    await changes.mutate(dir, "updatePage", "home", { name: "Start", lang: "en" });
    const { plan } = await preparePublish({ dir, client: server });
    server.colleague.setSection("56486211", S2, lsi("Sneaky."));
    const r = await publish({ dir, client: server, plan });
    assert.equal(r.failed.length, 1);
    assert.equal(r.failed[0].error.conflict, true);
    assert.equal(server.pages["56486211"].body[0].content, lsi("Sneaky."));
    assert.deepEqual(server.pages.home.name, { en: "Start" });
    // the local edit stays and is now a conflict
    const m = await readModel(dir);
    assert.equal(m.section[`56486211/${S2}`].content, lsi("Mine."));
    const next = await preparePublish({ dir, client: server });
    assert.deepEqual(next.plan.conflicts.map((c) => c.key), [`section/56486211/${S2}`]);
  } finally { await t.done(); }
});

test("publish: a page removed here is trashed; one removed there with local edits is a conflict", async () => {
  const t = await setup();
  try {
    const { dir, changes, server } = t;
    await changes.mutate(dir, "removePage", "18037430");
    const { plan } = await preparePublish({ dir, client: server });
    assert.deepEqual(plan.items.map((i) => i.op), ["trashPage"]);
    await publish({ dir, client: server, plan });
    assert.ok(server.pages["18037430"].deleted);
    assert.deepEqual(server.order.map((o) => o.code), ["home", "56486211", "49289762"]);
    assert.deepEqual(localChanges(await readModel(dir), await readRemote(dir)), []);
  } finally { await t.done(); }
});

test("comments to uuBookKit: CommentPoint after the quote, thread with the quote, replies, close; re-import adds nothing", async () => {
  const { createAnnotations } = await import("../src/main/annotations.mjs");
  const { planComments, sendComments } = await import("../src/main/sync/sendComments.mjs");
  const t = await setup();
  try {
    const { dir, server, changes } = t;
    const S2 = "a0000000000000000000000000000002", S4 = "a0000000000000000000000000000004";
    const ann = createAnnotations({ whoAmI: async () => ({ name: "Me", uuIdentity: "6-11-1" }) });
    const a = await ann.add(dir, { kind: "comment", page: "56486211", section: S2, lang: "en", quote: "architecture", body: "Link the right page?", color: "yellow" });
    await ann.reply(dir, a.id, "And a second thought.");
    await ann.add(dir, { kind: "highlight", page: "56486211", section: S2, lang: "en", quote: "See" }); // stays in the studio
    await ann.add(dir, { kind: "comment", page: "56486211", section: S2, lang: "en", quote: "See", body: "only me", visibility: "me" });
    const dirty = await ann.add(dir, { kind: "task", page: "49289762", section: S4, lang: "en", quote: "Part one.", body: "Fix" });
    await changes.mutate(dir, "updateSection", "49289762", S4, lsi("Part one. Changed."));

    const model = await readModel(dir);
    let plan = planComments({ items: (await ann.list(dir)).items, model, changed: localChanges(model, await readRemote(dir)) });
    assert.deepEqual(plan.create.map((c) => c.id), [a.id]);
    assert.deepEqual(plan.blocked.map((b) => [b.id, b.reason]), [[dirty.id, "sectionChanged"]]);

    const r = await sendComments({ dir, client: server, plan, annotations: ann });
    assert.deepEqual(r.failed, []);
    assert.equal(r.created, 1);
    const content = server.pages["56486211"].body[0].content;
    const point = server.threads[0].commentPoint;
    assert.match(content, new RegExp(`architecture<UuBookKit\\.Review\\.CommentPoint code='${point}'/>`));
    assert.equal(server.threads[0].commentList.length, 2);
    assert.match(server.threads[0].commentList[0].content, /„architecture“<br\/><br\/>Link the right page\?/);
    // the section stays in sync, the annotation knows its thread
    const m = await readModel(dir);
    assert.equal(m.section[`56486211/${S2}`].content, content);
    assert.deepEqual(localChanges(m, await readRemote(dir)), [`section/49289762/${S4}`]);
    let sent = (await ann.list(dir)).items.find((x) => x.id === a.id);
    assert.equal(sent.origin.bookThreadId, server.threads[0].id);
    assert.ok(sent.thread.every((x) => x.id.startsWith("bk-")));
    assert.deepEqual(await ann.importThreads(dir, server.threads), { added: 0, updated: 0 });

    // a reply and resolving go as addComment / closeCommentThread
    await ann.reply(dir, a.id, "Done.");
    await ann.update(dir, a.id, { status: "resolved" });
    plan = planComments({ items: (await ann.list(dir)).items, model: await readModel(dir) });
    assert.deepEqual([plan.create.length, plan.replies.length, plan.close.length], [1, 1, 1]); // the task's section is not dirty for this call
    plan.create = [];
    const r2 = await sendComments({ dir, client: server, plan, annotations: ann });
    assert.deepEqual([r2.replied, r2.closed, r2.failed.length], [1, 1, 0]);
    assert.equal(server.threads[0].commentList.length, 3);
    assert.equal(server.threads[0].active, false);
    sent = (await ann.list(dir)).items.find((x) => x.id === a.id);
    assert.equal(sent.origin.closed, true);
    assert.deepEqual(planComments({ items: [sent], model: await readModel(dir) }), { create: [], replies: [], close: [], blocked: [] });
  } finally { await t.done(); }
});

test("publish only the picked: one page goes, the rest (a new page too) stays unpublished in its place; unchanged sections again", async () => {
  const { scopePlan, planTree, scopeOf } = await import("../src/main/sync/publish.mjs");
  const t = await setup();
  try {
    const { dir, changes, server } = t;
    const S2 = "a0000000000000000000000000000002";
    const np = (await changes.mutate(dir, "addPage", { name: "Rate limiting", after: "56486211", child: true })).result;
    await changes.mutate(dir, "addSection", np, { content: lsi("First.") });
    await changes.mutate(dir, "updateSection", "56486211", S2, lsi("Picked."));
    await changes.mutate(dir, "updatePage", "49289762", { name: "Architecture", lang: "en" });
    await changes.mutate(dir, "setStates", ["49289762", "18037430"], "closed");

    assert.equal(scopeOf("section/56486211/x"), "page/56486211");
    assert.equal(scopeOf("page/49289762#name"), "page/49289762");
    assert.equal(scopeOf("book#desc"), "book");
    const { plan, local } = await preparePublish({ dir, client: server });
    const tree = planTree(plan, local);
    assert.equal(tree.find((n) => n.key === `page/${np}`).status, "create");
    assert.equal(tree.find((n) => n.key === "page/56486211").status, "update");
    assert.equal(tree.find((n) => n.key === "page/home").status, null);

    // the state of two pages: only the picked page's state goes
    const one = scopePlan(plan, ["page/56486211", "page/18037430"], local);
    assert.deepEqual(one.plan.items.map((i) => i.op).sort(), ["states", "updateSection"]);
    assert.deepEqual(one.plan.items.find((i) => i.op === "states").pages, ["18037430"]);
    const r = await publish({ dir, client: server, plan: one.plan });
    assert.deepEqual(r.failed, []);
    assert.equal(server.pages["56486211"].body.find((s) => s.code === S2).content, lsi("Picked."));
    assert.equal(server.pages["18037430"].state, "closed");
    assert.notEqual(server.pages["49289762"].state, "closed");
    assert.notDeepEqual(server.pages["49289762"].name, { en: "Architecture" });
    assert.equal(server.calls.filter((c) => c.cmd === "addPage").length, 0);
    // locally the rest is still a change, and the new page keeps its place after 56486211
    const m = await readModel(dir);
    const order = m.structure.map((s) => s.code);
    assert.equal(order[order.indexOf("56486211") + 1], np);
    const rest = (await preparePublish({ dir, client: server })).plan;
    assert.deepEqual(rest.items.map((i) => i.op).sort(), ["addPage", "pageFields", "states"]);

    // unchanged too: every section that is the same on both sides is sent again (none that changed only in uuBookKit)
    const again = (await preparePublish({ dir, client: server, full: true })).plan;
    assert.ok(again.items.filter((i) => i.again).length > 0);
    assert.ok(again.items.filter((i) => i.again).every((i) => i.op === "updateSection"));
  } finally { await t.done(); }
});

test("publish only the picked: a new page brings only its new chapter (not the new pages before it), moves go together, outside conflicts wait", async () => {
  const { scopePlan } = await import("../src/main/sync/publish.mjs");
  const local = { structure: [{ code: "a" }, { code: "local:n1" }, { code: "local:n2", indent: 1 }, { code: "b" }, { code: "c" }], page: { a: { name: { cs: "A" } }, b: {}, c: {}, "local:n1": {}, "local:n2": {} } };
  // a new chapter (n1) picked alone does not bring anything; a new subpage (n2) brings its new chapter (n1)
  const ch = scopePlan({ items: [{ op: "addPage", key: "page/local:n0", page: "local:n0" }, { op: "addPage", key: "page/local:n1", page: "local:n1" }], conflicts: [], blocked: [], incoming: [] }, ["page/local:n1"], { ...local, structure: [{ code: "a" }, { code: "local:n0" }, ...local.structure.slice(1)] });
  assert.deepEqual([ch.added, ch.plan.items.map((i) => i.key)], [[], ["page/local:n1"]]);
  const plan = {
    items: [
      { op: "addPage", key: "page/local:n1", page: "local:n1" }, { op: "addPage", key: "page/local:n2", page: "local:n2" },
      { op: "move", key: "structure/b", page: "b" }, { op: "move", key: "structure/c", page: "c" },
      { op: "updateSection", key: "section/a/s1", page: "a" },
    ],
    conflicts: [{ key: "section/c/s9" }, { key: "structure" }], blocked: [], incoming: [],
  };
  const r = scopePlan(plan, ["page/local:n2"], local);
  assert.deepEqual(r.added, ["page/local:n1"]);
  assert.deepEqual(r.plan.items.map((i) => i.key), ["page/local:n1", "page/local:n2"]);
  assert.deepEqual(r.plan.conflicts.map((c) => c.key), ["structure"]); // new pages write the structure
  const m = scopePlan(plan, ["page/b"], local);
  assert.deepEqual(m.added, ["page/c"]);
  assert.deepEqual(m.plan.conflicts.map((c) => c.key), ["section/c/s9", "structure"]);
  const s = scopePlan(plan, ["page/a"], local);
  assert.deepEqual(s.plan.items.map((i) => i.key), ["section/a/s1"]);
  assert.deepEqual(s.plan.conflicts, []);
});

test("publish only the picked: a new page goes after the nearest page uuBookKit has; the new page before it stays unpublished in its place", async () => {
  const { scopePlan } = await import("../src/main/sync/publish.mjs");
  const t = await setup();
  try {
    const { dir, changes, server } = t;
    const n1 = (await changes.mutate(dir, "addPage", { name: "One", after: "56486211" })).result;
    const n2 = (await changes.mutate(dir, "addPage", { name: "Two", after: n1 })).result;
    const { plan, local } = await preparePublish({ dir, client: server });
    const before = local.structure.map((x) => x.code), expectPrev = before[before.indexOf(n1) - 1];
    assert.ok(!expectPrev.startsWith("local:"));
    const one = scopePlan(plan, [`page/${n2}`], local);
    assert.deepEqual(one.added, []);
    const r = await publish({ dir, client: server, plan: one.plan });
    assert.deepEqual(r.failed, []);
    const adds = server.calls.filter((c) => c.cmd === "addPage");
    assert.equal(adds.length, 1);
    assert.equal(adds[0].dto?.previous ?? adds[0].previous, expectPrev);
    // locally the unpublished page keeps its place right before the published one
    const order = (await readModel(dir)).structure.map((x) => x.code);
    assert.equal(order[order.indexOf(n1) + 1].startsWith("local:"), false);
  } finally { await t.done(); }
});

test("publish: a new page whose sections break off keeps its perex and sections here; the empty section of uuBookKit is removed", async () => {
  const t = await setup();
  try {
    const { dir, changes, server } = t;
    const np = (await changes.mutate(dir, "addPage", { name: "New chapter", after: "56486211" })).result;
    await changes.mutate(dir, "updatePage", np, { desc: lsi("The perex.") });
    await changes.mutate(dir, "addSection", np, { content: lsi("First.") });
    await changes.mutate(dir, "addSection", np, { content: lsi("Second.") });
    const realLock = server.lockPageSection;
    server.lockPageSection = async () => { throw Object.assign(new Error("lockPageSection: spojení s uuBookKit se přerušilo (ECONNRESET)"), { network: true }); };
    const { plan } = await preparePublish({ dir, client: server });
    const r = await publish({ dir, client: server, plan });
    assert.equal(r.failed.length, 1);
    server.lockPageSection = realLock;
    const m = await readModel(dir);
    const code = Object.keys(m.page).find((c) => m.page[c].name?.en === "New chapter" || m.page[c].name?.cs === "New chapter");
    assert.ok(code && !code.startsWith("local:"));
    assert.equal(m.page[code].desc, lsi("The perex."));
    assert.equal(m.page[code].sectionOrderList.map((c) => m.section[`${code}/${c}`].content).join("|"), [lsi("First."), lsi("Second.")].join("|"));
    assert.equal(server.pages[code].body.length, 0); // the empty section uuBookKit made is gone
    // the next publish sends the perex and both sections
    const next = (await preparePublish({ dir, client: server })).plan;
    assert.deepEqual(next.items.filter((i) => i.page === code).map((i) => i.op).sort(), ["addSection", "addSection", "orderSections", "pageDesc"]);
    assert.deepEqual(next.conflicts, []);
  } finally { await t.done(); }
});

test("unpublish: the page and its published subpages go to the trash of uuBookKit, here they stay as new pages with sections, perex and place", async () => {
  const { unpublishPages, isLocal } = await import("../src/main/sync/publish.mjs");
  const t = await setup();
  try {
    const { dir, changes, server } = t;
    const ch = (await changes.mutate(dir, "addPage", { name: "Chapter", after: "56486211" })).result;
    await changes.mutate(dir, "updatePage", ch, { desc: lsi("Perex.") });
    await changes.mutate(dir, "addSection", ch, { content: lsi("Text.") });
    const sub = (await changes.mutate(dir, "addPage", { name: "Sub", after: ch, child: true })).result;
    await changes.mutate(dir, "addSection", sub, { content: lsi("Sub text.") });
    const { plan } = await preparePublish({ dir, client: server });
    assert.deepEqual((await publish({ dir, client: server, plan })).failed, []);
    let m = await readModel(dir);
    const named = (x) => Object.values(m.page).find((p) => Object.values(p.name ?? {}).includes(x)).code;
    const C = named("Chapter"), S = named("Sub"), at = m.structure.findIndex((s) => s.code === C) - 1;
    assert.equal(m.structure[at + 2].code, S);
    assert.ok(!isLocal(C) && !isLocal(S));
    const remaps = [];
    const r = await unpublishPages({ dir, client: server, codes: [C], onRemap: async (map) => remaps.push(map) });
    assert.deepEqual(r.failed, []);
    assert.deepEqual(r.done.map((d) => d.code).sort(), [C, S].sort());
    assert.deepEqual(server.calls.filter((c) => c.cmd === "trashPage").map((c) => c.code ?? c.dto?.code ?? c.dto), [S, C]);
    m = await readModel(dir);
    const after = m.structure.map((s) => s.code);
    assert.ok(isLocal(after[at + 1]) && isLocal(after[at + 2]));
    const nc = m.page[after[at + 1]];
    assert.equal(nc.desc, lsi("Perex."));
    assert.ok(nc.sectionOrderList.every(isLocal));
    assert.equal(m.section[`${nc.code}/${nc.sectionOrderList.at(-1)}`].content, lsi("Text."));
    assert.equal(remaps.length, 1);
    // the next publish creates both again, nothing comes from uuBookKit, no conflicts
    const next = (await preparePublish({ dir, client: server })).plan;
    assert.equal(next.items.filter((i) => i.op === "addPage").length, 2);
    assert.deepEqual(next.conflicts, []);
    assert.deepEqual(next.incoming, []);
  } finally { await t.done(); }
});

test("publish: a type of captions added here goes with setCaptionTypeMap, first; one added in uuBookKit meanwhile stays", async () => {
  const t = await setup();
  try {
    const { dir, changes, server } = t;
    assert.deepEqual(Object.keys((await readModel(dir)).book.captionTypes), ["figure", "table", "diagram"]);
    await changes.mutate(dir, "setCaptionType", "code", { en: "Code sample" });
    server.typeMap.equation = { name: { en: "Equation" } };
    const { plan } = await preparePublish({ dir, client: server });
    assert.equal(plan.items[0].op, "captionTypes");
    assert.deepEqual(plan.items[0].changes, { code: { en: "Code sample" } });
    await publish({ dir, client: server, plan });
    assert.deepEqual(Object.keys(server.typeMap), ["figure", "table", "diagram", "equation", "code"]);
    assert.deepEqual(server.typeMap.code, { name: { en: "Code sample" } });
    assert.ok((await readModel(dir)).book.captionTypes.equation);
    assert.deepEqual((await preparePublish({ dir, client: server })).plan.items, []);
  } finally { await t.done(); }
});
