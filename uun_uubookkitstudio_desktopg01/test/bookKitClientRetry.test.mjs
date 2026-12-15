import { test } from "node:test";
import assert from "node:assert/strict";
import { createBookKitClient, dtoInDetail } from "../src/main/bookKitClient.mjs";
import { planPublish } from "../src/main/sync/publish.mjs";
import { baseEntry } from "../src/main/bookModel/normalize.mjs";

const BASE = "https://uuapp.plus4u.net/uu-bookkit-maing01/37b2a32bf4b2737b28065950f76cd0c1";
const broken = () => Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
const ok = (body) => ({ ok: true, status: 200, json: async () => ({ ...body, uuAppErrorMap: {} }) });

test("bookKitClient: a broken connection is tried again for commands that can repeat, not for creating ones; the cause is in the message", async () => {
  let n = 0;
  const c = createBookKitClient({ baseUri: BASE, token: async () => "T", retryDelay: 1, fetch: async () => { if (++n < 3) throw broken(); return ok({ x: 1 }); } });
  assert.equal((await c.updatePage({ code: "p" })).x, 1);
  assert.equal(n, 3);
  n = 0;
  const d = createBookKitClient({ baseUri: BASE, token: async () => "T", retryDelay: 1, fetch: async () => { n++; throw broken(); } });
  await assert.rejects(d.addPageSection("p", "<uu5string/>", 0), /addPageSection: spojení s uuBookKit se přerušilo \(ECONNRESET\)/);
  assert.equal(n, 1);
});

test("bookKitClient: invalidDtoIn names the keys; createBinary does not send contentDisposition", async () => {
  assert.equal(dtoInDetail({ "x/invalidDtoIn": { type: "error", paramMap: { invalidValueKeyMap: { "$.code": {} }, unsupportedKeyList: ["$.contentDisposition"] } } }), " [code, contentDisposition (nepodporovaný)]");
  let body = "";
  const c = createBookKitClient({ baseUri: BASE, token: async () => "T", fetch: async (url, init) => { body = init.body.toString(); return ok({ code: "bkstudiodata" }); } });
  await c.createBinary({ code: "bkstudiodata", name: "n", filename: "f.gz", contentType: "application/gzip", contentDisposition: "attachment", data: Buffer.from("x") });
  assert.ok(!body.includes("contentDisposition") && body.includes('name="code"'));
});

test("publish: a field of the book the stored base lacks (uuBookKit filled in its default colours later) goes out as a change, not a conflict", () => {
  const remoteBook = { name: { cs: "K" }, theme: { main: "hsla(207,100%,33%,1)", fontColor: "light" } };
  const localBook = { name: { cs: "K" }, theme: { main: "hsla(185,100%,39%,1)", fontColor: "light" } };
  const empty = { structure: [], page: {}, section: {} };
  const r = planPublish({ local: { ...empty, book: localBook }, remote: { model: { ...empty, book: remoteBook } }, base: { book: baseEntry("book", { name: { cs: "K" } }) } });
  assert.deepEqual(r.conflicts, []);
  assert.deepEqual(r.items.map((i) => [i.op, i.fields]), [["book", { theme: localBook.theme }]]);
});

test("publish: a decided conflict stays listed with its choice; Moje is published, Z uuBookKit is not written and does not block", () => {
  const empty = { structure: [], page: {}, section: {} };
  const base = { book: baseEntry("book", { name: { cs: "A" } }) };
  const args = (resolutions) => ({ local: { ...empty, book: { name: { cs: "B" } } }, remote: { model: { ...empty, book: { name: { cs: "C" } } } }, base, resolutions });
  const open = planPublish(args({}));
  assert.deepEqual(open.conflicts.map((c) => c.key), ["book#name"]);
  const mine = planPublish(args({ "book#name": "mine" }));
  assert.deepEqual([mine.conflicts.length, mine.decided.map((c) => c.choice), mine.items.map((i) => i.op)], [0, ["mine"], ["book"]]);
  const theirs = planPublish(args({ "book#name": "theirs" }));
  assert.deepEqual([theirs.conflicts.length, theirs.decided.map((c) => c.choice), theirs.items.length], [0, ["theirs"], 0]);
});
