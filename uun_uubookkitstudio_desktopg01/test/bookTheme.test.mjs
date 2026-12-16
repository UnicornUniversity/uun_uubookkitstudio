import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseColor, toHsla, toHex, fontColorFor, cleanTheme, themeFromDesign, dominantColor } from "../src/renderer/src/bookTheme.js";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { preparePublish, publish } from "../src/main/sync/publish.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";
import { readModel } from "../src/main/bookStore.mjs";
import { fakeBookKit } from "./fixtures/fakeBookKit.mjs";

test("colours: read, written as uuBookKit keeps them, text that reads on them", () => {
  assert.deepEqual(parseColor("#0060a8"), [0, 96, 168]);
  assert.deepEqual(parseColor("#fff"), [255, 255, 255]);
  assert.deepEqual(parseColor("rgb(10, 20, 30)"), [10, 20, 30]);
  assert.deepEqual(parseColor("hsla(207,100%,33%,1)"), [0, 93, 168]);
  assert.equal(parseColor("blue"), null);
  assert.equal(toHsla("#0060a8"), "hsla(206,100%,33%,1)");
  assert.equal(toHex("hsla(207,100%,33%,1)"), "#005da8");
  assert.equal(fontColorFor("#0060a8"), "light");
  assert.equal(fontColorFor("#ffd54f"), "dark");
  assert.deepEqual(cleanTheme({ main: "hsla(207, 100%, 33%, 1)", fontColor: "light" }), { main: "hsla(207,100%,33%,1)", fontColor: "light" });
  assert.deepEqual(cleanTheme({ main: "#00B3C8" }), { main: toHsla("#00b3c8"), fontColor: fontColorFor("#00b3c8") });
  assert.throws(() => cleanTheme({ main: "nope" }));
  assert.throws(() => cleanTheme({ main: "#000", fontColor: "grey" }));
});

test("the colour of a logo: its design, or the colour covering most of its picture", () => {
  assert.equal(themeFromDesign({ style: "book", colors: { dark: "#006279", light: "#00B3C8" } }).main, toHsla("#00b3c8"));
  assert.equal(themeFromDesign({ style: "plus4u", colors: { dark: "#00216B", light: "#025BB8" } }).main, toHsla("#00216b"));
  assert.deepEqual(themeFromDesign({ style: "book", colors: { dark: "#006279", light: "#00B3C8" }, textColor: "#ffffff" }), { main: toHsla("#00b3c8"), fontColor: "light" });
  assert.equal(themeFromDesign({ style: "book", colors: { light: "#ffd54f" }, textColor: "#1d1f24" }).fontColor, "dark");
  assert.equal(themeFromDesign(null), null);
  // a picture: mostly blue, white title, a bit of orange and transparent corners
  const px = [];
  const put = (rgba, n) => { for (let i = 0; i < n; i++) px.push(...rgba); };
  put([0, 96, 168, 255], 600); put([255, 255, 255, 255], 300); put([228, 118, 0, 255], 80); put([0, 0, 0, 0], 100);
  assert.deepEqual(dominantColor(new Uint8ClampedArray(px), { step: 1 }), [0, 96, 168]);
  assert.equal(dominantColor(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]), { step: 1 }), null);
});

test("publish: the colours of the book go to uuBookKit with updateBook (the fields with the revision of the book, as uuBookKit sends them)", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-theme-"));
  try {
    const p = await createProject({ root, name: "Backend", bookUrl: "https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c/" });
    const server = fakeBookKit();
    await pull({ dir: p.dir, client: server });
    const changes = createBookChanges({ log: { warn() {} } });
    await changes.mutate(p.dir, "setBookTheme", { main: "#0060a8" });
    assert.deepEqual((await readModel(p.dir)).book.theme, { main: "hsla(206,100%,33%,1)", fontColor: "light" });
    const { plan } = await preparePublish({ dir: p.dir, client: server });
    assert.deepEqual(plan.items.map((i) => i.op), ["book"]);
    const r = await publish({ dir: p.dir, client: server, plan });
    assert.deepEqual(r.failed, []);
    const call = server.calls.find((c) => c.cmd === "updateBook");
    assert.deepEqual(call.dto.theme, { main: "hsla(206,100%,33%,1)", fontColor: "light" });
    assert.equal(typeof call.dto.sys?.rev, "number");
    assert.deepEqual((await preparePublish({ dir: p.dir, client: server })).plan.items, []);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("publish: colours uuBookKit does not take are a failure, and stay here as a change", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-theme-"));
  try {
    const p = await createProject({ root, name: "Backend", bookUrl: "https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c/" });
    const server = fakeBookKit();
    await pull({ dir: p.dir, client: server });
    const changes = createBookChanges({ log: { warn() {} } });
    await changes.mutate(p.dir, "setBookTheme", { main: "#0060a8" });
    server.updateBook = async () => ({ uuAppErrorMap: { "uu-bookkit-main/updateBook/unsupportedKeys": { type: "warning", message: "DtoIn contains unsupported keys.", paramMap: { unsupportedKeyList: ["$.theme"] } } } });
    const { plan } = await preparePublish({ dir: p.dir, client: server });
    const r = await publish({ dir: p.dir, client: server, plan });
    assert.equal(r.failed.length, 1);
    assert.match(r.failed[0].error.message, /nepřevzal \(barvy\): DtoIn contains unsupported keys/);
    assert.deepEqual((await readModel(p.dir)).book.theme, { main: "hsla(206,100%,33%,1)", fontColor: "light" });
    assert.deepEqual((await preparePublish({ dir: p.dir, client: server })).plan.items.map((i) => i.op), ["book"]);
  } finally { await rm(root, { recursive: true, force: true }); }
});
