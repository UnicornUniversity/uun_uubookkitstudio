import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readModel, writeModel } from "../src/main/bookStore.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { preparePublish, publish } from "../src/main/sync/publish.mjs";
import { copyToBook } from "../src/main/sync/copyToBook.mjs";
import { addAssetFile, assetUrl, imageTag, downloadImages, bookImageCodes, saveAsset } from "../src/main/bookAssets.mjs";
import { bookImage } from "../src/main/bookImages.mjs";
import { textParts, setPart } from "../src/renderer/src/textBlocks.js";
import { fakeBookKit } from "./fixtures/fakeBookKit.mjs";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a5bd0000000049454e44ae426082", "hex");
const URL1 = `https://uuapp.plus4u.net/uu-bookkit-maing01/${"1".repeat(32)}/`;

async function project(root, name = "Book", server = fakeBookKit(), url = URL1) {
  const p = await createProject({ root, name, bookUrl: url });
  await pull({ dir: p.dir, client: server });
  return { ...p, server };
}

test("text of components: plain texts in UU5.Bricks.Text are editable, with entities", () => {
  const c = `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en"><UU5.Bricks.Row><UU5.Bricks.Column><UU5.Bricks.Icon icon="mdi-clock"/><UU5.Bricks.Text className="l">14 hours</UU5.Bricks.Text></UU5.Bricks.Column><UU5.Bricks.Text>A &lt; B</UU5.Bricks.Text></UU5.Bricks.Row></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
  const parts = textParts(c);
  assert.deepEqual(parts.map((p) => [p.kind, p.lang, p.value]), [["plain", "en", "14 hours"], ["plain", "en", "A < B"]]);
  const next = setPart(c, parts[1], "A < B & C");
  assert.match(next, /<UU5\.Bricks\.Text>A &lt; B &amp; C<\/UU5\.Bricks\.Text>/);
});

test("pictures: a new picture is uploaded when published, the perex and a text of the book are published too", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "bkasset-"));
  try {
    const { dir, server } = await project(root);
    const f = path.join(root, "pic.png");
    await writeFile(f, PNG);
    const file = await addAssetFile(dir, f);
    assert.match(file, /^[0-9a-f]{16}\.png$/);
    const m = await readModel(dir);
    const S = "a0000000000000000000000000000003";
    m.section[`56486211/${S}`].content += imageTag(assetUrl(dir, file), "A diagram");
    m.page["56486211"].desc = m.page["56486211"].desc.replace("A perex.", "A better perex.");
    m.book.intro = m.book.intro.replace("What Is This Book About?", "What is this book about?");
    await writeModel(dir, m);
    const { plan } = await preparePublish({ dir, client: server });
    assert.deepEqual(plan.blocked, []);
    assert.deepEqual(Object.keys(plan.summary).sort(), ["bookText", "pageDesc", "updateSection"]);
    const r = await publish({ dir, client: server, plan });
    assert.deepEqual(r.failed, []);
    const code = Object.keys(server.binaries)[0];
    assert.ok(code, "the picture was uploaded");
    const sec = server.pages["56486211"].body.find((x) => x.code === S).content;
    assert.match(sec, new RegExp(`getBinaryData\\?code=${code}`));
    assert.doesNotMatch(sec, /app:\/\/studio/);
    assert.match(server.pages["56486211"].desc.content, /A better perex\./);
    assert.match(server.workspace.data.intro.content, /What is this book about\?/);
    // the project has the address of uuBookKit, the file stays as the cached binary, nothing is left to publish
    assert.match((await readModel(dir)).section[`56486211/${S}`].content, new RegExp(code));
    assert.deepEqual(await readFile(path.join(dir, ".studio/images", code)), PNG);
    const again = await preparePublish({ dir, client: server });
    assert.deepEqual(again.plan.items, []);
    // a download of the book: every picture into the project
    const base = `https://uuapp.plus4u.net/uu-bookkit-maing01/${"1".repeat(32)}`;
    await rm(path.join(dir, ".studio/images"), { recursive: true });
    const d = await downloadImages({ dir, baseUri: base, download: server.getBinaryData });
    assert.deepEqual([d.total, d.downloaded, d.failed], [1, 1, 0]);
    assert.deepEqual(bookImageCodes(await readModel(dir), base), [code]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("copy into a new book: the pictures of the source become pictures of the copy and are uploaded to the target book", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "bkcopyimg-"));
  try {
    const src = await project(root, "Source");
    const srcBase = `https://uuapp.plus4u.net/uu-bookkit-maing01/${"1".repeat(32)}`;
    // a picture of the source book, already in its cache
    const m = await readModel(src.dir);
    const S = "a0000000000000000000000000000004";
    m.section[`49289762/${S}`].content += `<Uu5ImagingBricks.Image src="${srcBase}/getBinaryData?code=img1" thumbnailSrc="${srcBase}/getBinaryData?code=img1&contentDisposition=attachment"/>`;
    await writeModel(src.dir, m);
    await bookImage(src.dir, "img1", async () => ({ type: "image/png", data: PNG }));
    const empty = { workspace: { data: { name: { en: "Copy" }, languages: ["en"], primaryLanguage: "en", sys: { rev: 1 } } }, structure: { itemMap: { home: { previous: "", next: "", label: { en: "Home" }, state: "active", visible: true, indent: 0 } }, sys: { rev: 1 } }, pages: { home: { code: "home", name: { en: "Home" }, state: "active", sys: { rev: 0 }, body: [] } } };
    const target = fakeBookKit({ data: empty });
    const dst = await project(root, "Copy", target, `https://uuapp.plus4u.net/uu-bookkit-maing01/${"2".repeat(32)}/`);
    const r = await copyToBook({ fromDir: src.dir, toDir: dst.dir, lang: "en", fromBase: srcBase, readImage: (c) => bookImage(src.dir, c, () => { throw new Error("not cached"); }) });
    const copied = (await readModel(dst.dir)).section;
    const withPic = Object.values(copied).find((s) => /project-asset/.test(s.content));
    assert.match(withPic.content, /app:\/\/studio\/project-asset\/[^/]+\/[0-9a-f]{16}\.png/);
    assert.doesNotMatch(withPic.content, /1{32}/);
    assert.equal((await readdir(path.join(dst.dir, "assets"))).length, 1);
    const { plan } = await preparePublish({ dir: dst.dir, client: target });
    const done = await publish({ dir: dst.dir, client: target, plan });
    assert.deepEqual(done.failed, []);
    const code = Object.keys(target.binaries)[0];
    const re = new RegExp(`2{32}/getBinaryData\\?code=${code}`);
    assert.ok(Object.values(target.pages).some((p) => p.body.some((b) => re.test(b.content))), "the copy points at the picture in the target book");
    assert.ok(r.pages > 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("pictures: only pictures, one file per content", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "bkasset2-"));
  try {
    const a = await saveAsset(root, PNG, "image/png"), b = await saveAsset(root, PNG, "image/png");
    assert.equal(a, b);
    await assert.rejects(saveAsset(root, Buffer.from("x"), "application/pdf"), /Only pictures/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("pictures given only by the code of their binary (older components of uuBookKit) are downloaded and copied with the book too", async () => {
  const base = "https://uuapp.plus4u.net/uu-bookkit-maing01/00000000000000000000000000000001";
  const model = { section: { "p/s": { content: '<uu5string/><UuContentKit.Images.Image src="64c9e1"/><UuBookKit.Bricks.Image data="ukol1"/>' } }, page: {}, book: null };
  assert.deepEqual(bookImageCodes(model, base), ["64c9e1", "ukol1"]);
  const { localizeImages } = await import("../src/main/bookAssets.mjs");
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkimg-"));
  try {
    const out = await localizeImages('<UuBookKit.Bricks.Image data="ukol1" width="5px"/>', { dir, fromBase: base, read: async () => ({ type: "image/png", data: Buffer.from("x") }) });
    assert.match(out, /^<UU5\.Bricks\.Image src="app:\/\/studio\/project-asset\/[^"]+" width="5px"\/>$/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
