import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { normalizeRemote } from "../src/main/bookModel/normalize.mjs";
import { readModel, writeModel } from "../src/main/bookStore.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";
import { createAnnotations } from "../src/main/annotations.mjs";
import { createBookTools } from "../src/main/bookMcp.mjs";
import { replaceAnchored } from "../src/renderer/src/anchors.js";
import { workspace, structure, pages } from "./fixtures/book.mjs";

const POINT = "0123456789abcdef0123456789abcdef";

async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkann-"));
  await writeModel(dir, normalizeRemote({ workspace, structure, pages: Object.values(pages) }).model);
  const ann = createAnnotations({ whoAmI: async () => ({ name: "Autor", uuIdentity: "1-1" }) });
  const changes = createBookChanges({ onChanged: (e) => ann.reanchor(e.dir, e.keys) });
  const m = await readModel(dir);
  const page = m.structure[1].code, section = m.page[page].sectionOrderList[0];
  const content = `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs"><Uu5Bricks.Section header="Limity"><Uu5RichTextBricks.Block uu5String="<uu5string/>Token bucket se plní konstantní rychlostí. Klient, který limit překročí, dostane 429.<UuBookKit.Review.CommentPoint code=\\"${POINT}\\"/> Další věta."/></Uu5Bricks.Section></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
  await changes.mutate(dir, "updateSection", page, section, content);
  return { dir, ann, changes, page, section, content, // the annotations are anchored again in the background after a change: a write still running may put a file back while the folder goes
    done: () => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }) };
}
const settle = () => new Promise((r) => setTimeout(r, 50));

test("annotations: add by quote, survive an edit before them, orphaned when the text goes, back when it returns", async () => {
  const { dir, ann, changes, page, section, content, done } = await setup();
  try {
    const a = await ann.add(dir, { kind: "comment", page, section, lang: "cs", quote: "konstantní rychlostí", body: "Jak rychle?" });
    assert.equal(a.anchor.exact, "konstantní rychlostí");
    assert.equal(a.thread[0].authorName, "Autor");
    await assert.rejects(ann.add(dir, { kind: "comment", page, section, lang: "cs", quote: "neexistuje", body: "x" }), /is not in the section/);
    await changes.mutate(dir, "updateSection", page, section, content.replace("Token bucket", "Úvod. Token bucket"));
    await settle();
    let [x] = (await ann.list(dir)).items;
    assert.equal(x.anchor.exact, "konstantní rychlostí");
    assert.ok(x.anchor.prefix.includes("Úvod"), JSON.stringify(x.anchor));
    await changes.mutate(dir, "updateSection", page, section, content.replace("Token bucket se plní konstantní rychlostí.", "Jiný text."));
    await settle();
    [x] = (await ann.list(dir)).items;
    assert.equal(x.anchor, null);
    assert.equal(x.lastAnchor.exact, "konstantní rychlostí");
    await changes.mutate(dir, "updateSection", page, section, content); // the text comes back
    await settle();
    [x] = (await ann.list(dir)).items;
    assert.equal(x.anchor?.exact, "konstantní rychlostí");
    // replies, resolve
    await ann.reply(dir, x.id, "Odpověď", { agent: true });
    await ann.update(dir, x.id, { status: "resolved" });
    [x] = (await ann.list(dir)).items;
    assert.equal(x.thread.length, 2);
    assert.equal(x.thread[1].agent, true);
    assert.equal(x.status, "resolved");
  } finally { await done(); }
});

test("annotations: a suggestion accepted changes the section; threads of uuBookKit anchor at their CommentPoint", async () => {
  const { dir, ann, page, section, done } = await setup();
  try {
    const s = await ann.add(dir, { kind: "suggestion", page, section, lang: "cs", quote: "dostane 429", replacement: "dostane odpověď 429", body: "srozumitelnost" });
    const content = (await readModel(dir)).section[`${page}/${section}`].content;
    const r = replaceAnchored(content, "cs", s.anchor, s.replacement);
    assert.ok(r.content.includes("dostane odpověď 429."), r.content);
    const threads = [{ id: "t1", page, commentPoint: POINT, name: "K limitu", type: "todo", active: true, commentList: [{ id: "c1", content: "<uu5string/>Doplnit <b>příklad</b>", authorName: "Kolega", cts: "2026-12-01T10:00:00Z" }] }];
    assert.deepEqual(await ann.importThreads(dir, threads), { added: 1, updated: 0 });
    let t = (await ann.list(dir)).items.find((a) => a.origin?.bookThreadId === "t1");
    assert.equal(t.kind, "task");
    assert.equal(t.anchor.exact, "Klient, který limit překročí, dostane 429.");
    assert.equal(t.thread[0].body, "Doplnit příklad");
    threads[0].commentList.push({ id: "c2", content: "<uu5string/>Hotovo", authorName: "Autor", cts: "2026-12-02T10:00:00Z" });
    threads[0].active = false;
    assert.deepEqual(await ann.importThreads(dir, threads), { added: 0, updated: 1 });
    t = (await ann.list(dir)).items.find((a) => a.origin?.bookThreadId === "t1");
    assert.equal(t.thread.length, 2);
    assert.equal(t.status, "resolved");
    assert.deepEqual(await ann.importThreads(dir, threads), { added: 0, updated: 0 });
  } finally { await done(); }
});

test("annotations: the agent tools", async () => {
  const { dir, ann, page, section, done } = await setup();
  try {
    const { tools } = createBookTools({ dir, lang: () => "cs", mutate: async () => ({}), annotations: ann });
    const call = async (name, args = {}) => { const r = await tools.find((x) => x.name === name).handler(args, {}); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };
    const a = await call("annotation_add", { page, section, kind: "suggestion", quote: "Další věta.", replacement: "Poslední věta.", body: "styl" });
    assert.ok(a.id, JSON.stringify(a));
    assert.match((await call("annotation_add", { page, section, kind: "suggestion", quote: "Další věta." })).error, /replacement/);
    const l = await call("annotations_list", { page });
    assert.equal(l.length, 1);
    assert.equal(l[0].quote.includes("[[Další věta.]]"), true);
    await call("annotation_reply", { id: a.id, body: "Upraveno." });
    assert.equal((await ann.list(dir)).items[0].thread.at(-1).agent, true);
  } finally { await done(); }
});

test("annotations: a comment on a picture or a diagram follows it when the section changes, gone when it goes; the agent names it", async () => {
  const { dir, ann, changes, page, section, done } = await setup();
  try {
    const img = (code) => `<Uu5ImagingBricks.Image src=\\"https://x/getBinaryData?code=${code}\\" alt=\\"Schéma ${code}\\"/>`;
    const body = (inner) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs"><Uu5RichTextBricks.Block uu5String="<uu5string/>Text.${inner}"/><UuBml.Draw.Diagram code="d1" data="x"/></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
    await changes.mutate(dir, "updateSection", page, section, body(img("a") + img("b")));
    const a = await ann.add(dir, { kind: "comment", page, section, lang: "cs", target: { type: "image", n: 2 }, body: "Chybí zdroj" });
    assert.deepEqual([a.anchor, a.target.type, a.target.n, a.target.key, a.target.label], [null, "image", 2, "src:b", "Schéma b"]);
    await assert.rejects(ann.add(dir, { kind: "comment", page, section, lang: "cs", target: { type: "image", n: 3 }, body: "x" }), /has no image 3/);
    await assert.rejects(ann.add(dir, { kind: "suggestion", page, section, lang: "cs", target: { type: "diagram", n: 1 }, replacement: "x" }), /needs a piece of text/);
    // the first picture goes: the comment follows its picture (now the first one)
    await changes.mutate(dir, "updateSection", page, section, body(img("b")));
    await settle();
    let [x] = (await ann.list(dir)).items;
    assert.equal(x.target.n, 1);
    assert.equal(x.target.gone, undefined);
    await changes.mutate(dir, "updateSection", page, section, body(img("c") + img("d")));
    await settle();
    [x] = (await ann.list(dir)).items;
    assert.equal(x.target.gone, true);
    // the agent: page_get lists the objects, annotation_add comments on one
    const tools = createBookTools({ dir, lang: () => "cs", mutate: () => {}, annotations: ann });
    const run = async (name, args) => JSON.parse((await tools.tools.find((t) => t.name === name).handler(args)).content[0].text);
    const p = await run("page_get", { code: page, text: true });
    assert.deepEqual(p.sections.find((s) => s.code === section).objects.map((o) => o.object), ["image 1", "image 2", "diagram 1"]);
    const r = await run("annotation_add", { page, section, object: "diagram 1", kind: "comment", body: "© Převzatý diagram" });
    assert.equal(r.object, "diagram 1");
    const listed = await run("annotations_list", { page });
    assert.match(listed.find((y) => y.id === r.id).object, /^diagram 1/);
  } finally { await done(); }
});

test("annotations: the agent marks a page checked (page_checked); the mark records its checks and grows stale when the text changes", async () => {
  const { dir, ann, changes, page, section, content, done } = await setup();
  try {
    const { pageFingerprint } = await import("../src/main/annotations.mjs");
    const tools = createBookTools({ dir, lang: () => "cs", mutate: () => {}, annotations: ann });
    const run = async (name, args) => tools.tools.find((t) => t.name === name).handler(args);
    const r = JSON.parse((await run("page_checked", { page, check: "fact" })).content[0].text);
    assert.deepEqual(r.checks, ["fact"]);
    await run("page_checked", { page, check: "language" });
    let d = await ann.list(dir);
    assert.deepEqual(Object.keys(d.agentChecked[page].checks).sort(), ["fact", "language"]);
    assert.equal(d.agentChecked[page].fingerprint, pageFingerprint(await readModel(dir), page));
    assert.ok((await run("page_checked", { page: "nope", check: "fact" })).isError);
    await changes.mutate(dir, "updateSection", page, section, content.replace("Token bucket", "Leaky bucket"));
    await settle();
    d = await ann.list(dir);
    assert.notEqual(d.agentChecked[page].fingerprint, pageFingerprint(await readModel(dir), page));
  } finally { await done(); }
});

test("annotations: a page marked reviewed by the author shows as changed after an edit (as an item in uuCourseKit Studio), until marked again", async () => {
  const { dir, ann, changes, page, section, content, done } = await setup();
  try {
    const { pageFingerprint, markState } = await import("../src/main/annotations.mjs");
    const fp = async () => pageFingerprint(await readModel(dir), page);
    await ann.setReviewed(dir, page, true, await fp());
    assert.equal(markState((await ann.list(dir)).reviewed[page], await fp()), "checked");
    await changes.mutate(dir, "updateSection", page, section, content.replace("Token bucket", "Leaky bucket"));
    await settle();
    assert.equal(markState((await ann.list(dir)).reviewed[page], await fp()), "changed");
    await ann.setReviewed(dir, page, true, await fp());
    assert.equal(markState((await ann.list(dir)).reviewed[page], await fp()), "checked");
    assert.equal(markState({ at: "x" }, await fp()), "checked"); // an old mark without a fingerprint stays reviewed
    assert.equal(markState(undefined, await fp()), null);
  } finally { await done(); }
});

test("a part of a picture: the areas marked on a comment go with it; image_edit_area puts the new picture in place of the old one", async () => {
  const { dir, ann, changes, page, section, done } = await setup();
  try {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { assetUrl } = await import("../src/main/bookAssets.mjs");
    await mkdir(path.join(dir, "assets"), { recursive: true });
    await writeFile(path.join(dir, "assets", "old.png"), Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"));
    const old = assetUrl(dir, "old.png");
    const body = `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs"><Uu5ImagingBricks.Image src=\\"${old}\\" alt=\\"Sestava\\"/></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
    await changes.mutate(dir, "updateSection", page, section, body.replaceAll('\\"', '"'));
    const a = await ann.add(dir, { kind: "comment", page, section, lang: "cs", target: { type: "image", n: 1 }, area: { src: old, rects: [{ x: 0.6, y: -0.1, w: 0.5, h: 0.4 }] }, body: "Kabel do switche" });
    assert.deepEqual(a.area.rects, [{ x: 0.6, y: 0, w: 0.4, h: 0.4 }]);
    const asked = [];
    const images = { canEdit: true, edit: async (d, x) => { asked.push(x); await writeFile(path.join(d, "assets", "new.png"), x.base.buf); return { file: "assets/new.png" }; } };
    const { tools } = createBookTools({ dir, lang: () => "cs", mutate: (op, ...args) => changes.mutate(dir, op, ...args), annotations: ann, images });
    const r = JSON.parse((await tools.find((x) => x.name === "image_edit_area").handler({ page, picture: old, areas: a.area.rects, prompt: "a cable" })).content[0].text);
    assert.deepEqual([r.picture, r.sections], ["assets/new.png", [section]]);
    assert.equal(asked[0].base.mime, "image/png");
    const m = await readModel(dir);
    assert.ok(m.section[`${page}/${section}`].content.includes(assetUrl(dir, "new.png")));
    assert.ok(!m.section[`${page}/${section}`].content.includes(old));
    // without the pixels of the app the tool is not offered
    assert.equal(createBookTools({ dir, lang: () => "cs", mutate: () => {}, images: { generate: async () => ({}) } }).tools.some((x) => x.name === "image_edit_area"), false);
    await settle();
  } finally { await done(); }
});

test("annotations: the agent annotates a text of another language of the book than the editing one", async () => {
  const { dir, ann, changes, page, section, done } = await setup();
  try {
    const item = (l, s) => `<UU5.Bricks.Lsi.Item language="${l}"><Uu5RichTextBricks.Block uu5String="<uu5string/>${s}"/></UU5.Bricks.Lsi.Item>`;
    await changes.mutate(dir, "updateSection", page, section, `<uu5string/><UU5.Bricks.Lsi>${item("cs", "Zcela nečekané události.")}${item("en", "Completely unprecidented events.")}</UU5.Bricks.Lsi>`);
    const { tools } = createBookTools({ dir, lang: () => "cs", mutate: async () => ({}), annotations: ann });
    const call = async (args) => { const r = await tools.find((x) => x.name === "annotation_add").handler({ page, section, kind: "suggestion", replacement: "x", ...args }, {}); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };
    const stored = async (id) => (await ann.list(dir)).items.find((a) => a.id === id);
    // found without naming the language, and with it
    for (const args of [{ quote: "unprecidented events" }, { quote: "unprecidented events", lang: "en" }]) {
      const r = await call(args);
      assert.equal(r.error, undefined);
      assert.equal(r.lang, "en");
      const a = await stored(r.id);
      assert.equal(a.lang, "en");
      const content = (await readModel(dir)).section[`${page}/${section}`].content;
      const out = replaceAnchored(content, a.lang, a.anchor, "unprecedented events").content;
      assert.ok(out.includes("Completely unprecedented events.") && out.includes("Zcela nečekané události."), out);
    }
    assert.equal((await call({ quote: "nečekané události" })).lang, "cs");
    // a refusal says where it looked
    assert.match((await call({ quote: "nowhere at all" })).error, /is not in the section .*cs, en/);
    assert.match((await call({ quote: "unprecidented events", lang: "de" })).error, /no language de.*cs, en/);
  } finally { await done(); }
});

test("annotations: an annotation of a perex says it cannot be annotated and what to do", async () => {
  const { dir, ann, page, done } = await setup();
  try {
    await assert.rejects(ann.add(dir, { kind: "comment", page, section: "desc", lang: "cs", quote: "x", body: "x" }), /perex.*cannot be annotated.*in the chat/);
  } finally { await done(); }
});
