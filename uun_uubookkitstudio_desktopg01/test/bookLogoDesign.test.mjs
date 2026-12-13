import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { cleanDesign, colorsOf, importPlus4uSettings, startDesign, setPicture, removePicture, patchDesign, designForWindow, saveRendered } from "../src/main/bookLogoDesign.mjs";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>');
const tmp = (p) => mkdtemp(path.join(tmpdir(), p));

test("cleanDesign keeps what is valid and falls back for the rest", () => {
  const d = cleanDesign({ style: "evil", color: "javascript:x", motif: "stars", generation: "123", badge: "B".repeat(40), picture: "../x.png", sizes: { "16x9": { titleFontSize: 20, padding: "9px 16px", onclick: "x", bad: Infinity }, "7x7": { a: 1 } } });
  assert.equal(d.style, "book");
  assert.equal(d.color, "green");
  assert.equal(d.motif, "hexagons");
  assert.equal(d.generation, "");
  assert.equal(d.badge.length, 16);
  assert.equal(d.picture, null);
  assert.deepEqual(d.sizes, { "16x9": { titleFontSize: 20, padding: "9px 16px" } });
});

test("colorsOf: a type colour of Plus4U, or a custom colour with its darker shade", () => {
  assert.deepEqual(colorsOf({ color: "orange" }), { dark: "#B85400", light: "#E47600" });
  const c = colorsOf(cleanDesign({ color: "#80c0ff" }));
  assert.equal(c.light, "#80c0ff");
  assert.match(c.dark, /^#[0-9a-f]{6}$/i);
  assert.notEqual(c.dark.toLowerCase(), "#80c0ff");
});

test("the settings file of the Plus4U editor becomes a plus4u design", () => {
  const p = importPlus4uSettings(JSON.stringify({ baseProps: { title: "uuBookKit Studio", subTitle: "Unicorn", color: "purple", generation: "g02", author: "Team" }, props: { "16x9": { width: 256, height: 144, titleFontSize: 25 } } }), "cs");
  assert.equal(p.style, "plus4u");
  assert.deepEqual(p.title, { cs: "uuBookKit Studio" });
  assert.equal(p.generation, "02");
  assert.equal(p.color, "purple");
  assert.deepEqual(p.sizes["16x9"], { titleFontSize: 25 });
  assert.throws(() => importPlus4uSettings("{\"x\":1}"), /settings file/);
});

test("a new design takes the book name and the company logo the app remembers", async () => {
  const dir = await tmp("logo-d-"), app = await tmp("logo-app-"), other = await tmp("logo-d2-");
  const d = await startDesign(dir, { name: { en: "Backend Systems", cs: "Backendové systémy" } }, { appDir: app });
  assert.deepEqual(d.title, { en: "Backend Systems", cs: "Backendové systémy" });
  assert.equal(d.company, null);
  await setPicture(dir, "company", SVG, { appDir: app });
  assert.deepEqual((await readdir(app)).filter((n) => n.startsWith("logo-company")), ["logo-company.svg"]);
  const d2 = await startDesign(other, { name: { en: "Other" } }, { appDir: app });
  assert.equal(d2.company, "company.svg");
  // a started design stays as it is
  await patchDesign(other, { title: { cs: "Jiná" } });
  const again = await startDesign(other, { name: { en: "Changed" } }, { appDir: app });
  assert.deepEqual(again.title, { en: "Other", cs: "Jiná" });
});

test("pictures of the logo: replaced, shown as data URLs, removed", async () => {
  const dir = await tmp("logo-p-");
  await startDesign(dir, {});
  await setPicture(dir, "picture", SVG);
  await setPicture(dir, "picture", PNG);
  assert.deepEqual((await readdir(path.join(dir, ".studio", "logo"))).filter((n) => n.startsWith("picture")), ["picture.png"]);
  const w = await designForWindow(dir);
  assert.match(w.pictureUrl, /^data:image\/png;base64,/);
  assert.ok(w.colors.dark && w.colors.light);
  await assert.rejects(setPicture(dir, "picture", Buffer.from("hello")), /SVG, PNG/);
  await assert.rejects(setPicture(dir, "evil", PNG), /Unknown/);
  const d = await removePicture(dir, "picture");
  assert.equal(d.picture, null);
});

test("saveRendered writes logo/<lang>/<type>.jpg and skips what is not a logo", async () => {
  const dir = await tmp("logo-s-");
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]).toString("base64");
  const out = await saveRendered(dir, { en: { "16x9": jpg, "../x": jpg }, "../../etc": { "16x9": jpg } });
  assert.equal(out, path.join(dir, "logo"));
  assert.deepEqual(await readdir(out), ["en"]);
  assert.deepEqual(await readdir(path.join(out, "en")), ["16x9.jpg"]);
  assert.equal((await readFile(path.join(out, "en", "16x9.jpg")))[0], 0xff);
});

test("setBookLogo sends the picture as the multipart field type<format> with the language", async () => {
  const { createBookKitClient } = await import("../src/main/bookKitClient.mjs");
  const seen = [];
  const fetch = async (url, init) => { seen.push({ url, init }); return new Response(JSON.stringify({ uuAppErrorMap: {} }), { status: 200, headers: { "content-type": "application/json" } }); };
  const base = "https://uuapp.plus4u.net/uu-bookkit-maing01/0123456789abcdef0123456789abcdef";
  const c = createBookKitClient({ baseUri: base, token: async () => "T", fetch });
  await c.setBookLogo("cs", "16x9", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 7]));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, `${base}/setBookLogo`);
  assert.match(seen[0].init.headers["Content-Type"], /^multipart\/form-data; boundary=/);
  const body = Buffer.from(seen[0].init.body instanceof Uint8Array ? seen[0].init.body : await new Response(seen[0].init.body).arrayBuffer()).toString("latin1");
  assert.match(body, /name="type16x9"; filename="logo-16x9\.jpg"/);
  assert.match(body, /Content-Type: image\/jpeg/);
  assert.match(body, /name="language"\r\n\r\ncs/);
});
