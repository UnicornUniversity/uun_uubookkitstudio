import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { sniff, saveBookLogo, readBookLogo } from "../src/main/bookLogo.mjs";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

test("sniff tells a picture from its bytes", () => {
  assert.equal(sniff(PNG), "png");
  assert.equal(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0])), "jpg");
  assert.equal(sniff(Buffer.from("GIF89a....")), "gif");
  assert.equal(sniff(Buffer.from("RIFF\0\0\0\0WEBPVP8 ")), "webp");
  assert.equal(sniff(Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>')), "svg");
  assert.equal(sniff(Buffer.from("{\"uuAppErrorMap\":{}}")), undefined);
});

test("a logo served as application/octet-stream is kept by its bytes", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "logo-"));
  const client = {
    loadWorkspace: async () => ({ data: { primaryLanguage: "en", logos: { "16x9": { en: "c16", cs: null }, "3x2": { en: "c32" } } } }),
    getBookLogo: async (type, lang) => { assert.deepEqual([type, lang], ["16x9", "en"]); return { type: "application/octet-stream", data: PNG }; },
  };
  assert.deepEqual(await saveBookLogo(dir, client), { type: "16x9", code: "c16" });
  assert.deepEqual(await readdir(path.join(dir, ".studio")), ["logo.png"]);
  assert.match(await readBookLogo(dir), /^data:image\/png;base64,/);
});
