import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { normalizeRemote } from "../src/main/bookModel/normalize.mjs";
import { readModel, writeModel } from "../src/main/bookStore.mjs";
import { createBookTools } from "../src/main/bookMcp.mjs";
import { screensOf } from "../src/main/pageView.mjs";
import { workspace, structure, pages } from "./fixtures/book.mjs";

test("page_view: a page cut into screens, the last one ending at the bottom", () => {
  assert.deepEqual(screensOf(500, { screen: 900 }), { tops: [0], total: 1 });
  assert.deepEqual(screensOf(2000, { screen: 900 }), { tops: [0, 900, 1100], total: 3 });
  assert.deepEqual(screensOf(9000, { screen: 900, max: 4 }), { tops: [0, 900, 1800, 2700], total: 10 });
  assert.deepEqual(screensOf(9000, { screen: 900, from: 8, max: 4 }), { tops: [7200, 8100], total: 10 });
});

test("page_view: the agent gets the screenshots of the page as pictures, kept in .studio/shots", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkshot-"));
  try {
    await writeModel(dir, normalizeRemote({ workspace, structure, pages: Object.values(pages) }).model);
    const code = (await readModel(dir)).structure[1].code;
    const asked = [];
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    const pageView = async (pg, opts) => { asked.push({ pg, ...opts }); return { screens: [{ index: 0, top: 0, jpeg }, { index: 1, top: 900, jpeg }], total: 3, height: 2400, width: 1280 }; };
    const { tools } = createBookTools({ dir, lang: () => "cs", mutate: async () => ({}), pageView });
    const run = (args) => tools.find((t) => t.name === "page_view").handler(args, {});
    const r = await run({ page: code });
    assert.ok(!r.isError, r.content?.[0]?.text);
    assert.deepEqual(asked, [{ pg: code, lang: "cs", from: 0, max: 4 }]);
    assert.deepEqual(r.content.slice(1).map((c) => [c.type, c.mimeType, c.data]), [["image", "image/jpeg", jpeg.toString("base64")], ["image", "image/jpeg", jpeg.toString("base64")]]);
    const info = JSON.parse(r.content[0].text);
    assert.equal(info.screens, "1–2 of 3");
    assert.match(info.more, /from: 2/);
    assert.deepEqual(await readFile(path.join(dir, ".studio", "shots", `${code}-2.jpg`)), jpeg);
    assert.ok((await run({ page: "nope" })).isError);
    // without the window (tests, no app) the tool is not offered
    assert.equal(createBookTools({ dir, mutate: async () => ({}) }).tools.some((t) => t.name === "page_view"), false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("image_insert: a generated picture made from model pictures (an attached file, a picture of the project)", async () => {
  const { writeFile: wf, mkdir: md } = await import("node:fs/promises");
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkref-"));
  try {
    await writeModel(dir, normalizeRemote({ workspace, structure, pages: Object.values(pages) }).model);
    const code = (await readModel(dir)).structure[1].code;
    const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
    await md(path.join(dir, ".studio", "attachments"), { recursive: true });
    await wf(path.join(dir, ".studio", "attachments", "a1.png"), PNG);
    await md(path.join(dir, "assets"), { recursive: true });
    await wf(path.join(dir, "assets", "ember.png"), PNG);
    await md(path.join(dir, ".studio", "images"), { recursive: true });
    await wf(path.join(dir, ".studio", "images", "abc123"), PNG);
    let got = null;
    const images = { generate: async (d, a) => { got = a; await wf(path.join(d, "assets", "gen.png"), PNG); return { file: "assets/gen.png" }; } };
    const { tools } = createBookTools({ dir, lang: () => "cs", mutate: async () => ({ result: "s1" }), images });
    const run = (args) => tools.find((t) => t.name === "image_insert").handler(args, {});
    const r = await run({ page: code, prompt: "the same devices on a desk", from: [path.join(dir, ".studio/attachments/a1.png"), "app://studio/project-asset/x/ember.png", "https://uuapp.plus4u.net/uu-bookkit-maing01/0123456789abcdef0123456789abcdef/getBinaryData?code=abc123"] });
    assert.ok(!r.isError, r.content?.[0]?.text);
    assert.deepEqual(got.images.map((i) => i.mime), ["image/png", "image/png", "image/png"]);
    assert.equal(got.prompt, "the same devices on a desk");
    assert.ok((await run({ page: code, prompt: "x", from: ["nope.png"] })).isError);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
