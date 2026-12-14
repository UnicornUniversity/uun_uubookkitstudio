import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createLogoModels, courseLogos, bookLogos, paletteOf, courseLogoSvg } from "../src/main/logoModels.mjs";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("model logos: a picture, a course logo of uuCourseKit Studio, notes and removing", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "lm-"));
  try {
    const courses = path.join(root, "courses"), course = path.join(courses, "lorawan");
    await mkdir(path.join(course, ".studio"), { recursive: true });
    await writeFile(path.join(course, ".studio", "logo.json"), JSON.stringify({ title: { en: "Wireless IoT Networks in Practice: LoRaWAN" }, background: { from: "#083da8", to: "#0094dd", direction: "bottomRight" }, image: "logo.svg" }));
    await writeFile(path.join(course, ".studio", "logo.svg"), '<svg width="77" height="77" viewBox="0 0 77 77" xmlns="http://www.w3.org/2000/svg"><path d="M1 1h10v10z" fill="#C9E3FB"/></svg>');
    await writeFile(path.join(course, ".studio", "project.json"), JSON.stringify({ name: "Wireless IoT Networks" }));
    assert.deepEqual((await courseLogos(courses)).map((c) => c.course), ["lorawan"]);

    const store = createLogoModels(root, { palette: async () => ["#112233"] });
    const pic = await store.addPicture(PNG, { name: "Kurz Zephyr" });
    assert.deepEqual(pic.colors, ["#112233"]);
    const c = await store.addCourse(course);
    assert.equal(c.name, "Wireless IoT Networks in Practice: LoRaWAN");
    assert.deepEqual(c.design, { style: "plus4u", color: "#0094dd", color2: "#083da8" });
    assert.match(await readFile(c.path, "utf8"), /linearGradient[\s\S]*#083da8[\s\S]*Wireless IoT/);
    const d = await store.forDesign(c.id);
    assert.equal(d.patch.color2, "#083da8");
    assert.ok(d.icon.endsWith("-icon.svg"));
    await store.update(pic.id, { note: "jen barvy" });
    assert.equal((await store.list()).find((m) => m.id === pic.id).note, "jen barvy");
    await assert.rejects(store.addFile("/etc/hosts", { allowed: [root] }), /folder of the book/);
    await store.remove(pic.id);
    assert.equal((await store.list()).length, 1);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("the main colours of a picture, white and black left out", () => {
  const px = (r, g, b, n) => Array.from({ length: n }, () => [b, g, r, 255]).flat();
  const bitmap = Buffer.from([...px(255, 255, 255, 50), ...px(8, 61, 168, 30), ...px(0, 148, 221, 15), ...px(0, 0, 0, 5)]);
  const cs = paletteOf(bitmap);
  assert.equal(cs.length, 2);
  assert.ok(cs.includes("#083da8") && cs.includes("#0094dd"), cs.join());
});

test("a course logo drawn as a picture", () => {
  const svg = courseLogoSvg({ from: "#000000", to: "#ffffff", title: "A & B <c>", icon: "" });
  assert.match(svg, /A &amp; B &lt;c&gt;/);
});

test("the logo of another book as a model, and models combined by what each gives", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "lm-"));
  try {
    const books = path.join(root, "books"), a = path.join(books, "backend"), b = path.join(books, "iot"), here = path.join(books, "this");
    await mkdir(path.join(a, ".studio"), { recursive: true });
    await writeFile(path.join(a, ".studio", "logo.png"), PNG);
    await writeFile(path.join(a, ".studio", "project.json"), JSON.stringify({ name: "Backend Systems" }));
    await mkdir(path.join(b, ".studio", "logo"), { recursive: true });
    await writeFile(path.join(b, ".studio", "logo", "design.json"), JSON.stringify({ style: "book", color: "#00b3c8", color2: "#006279", motif: "hexagons", badge: "BOOK", picture: "picture.svg" }));
    await writeFile(path.join(b, ".studio", "logo", "picture.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h5v5z"/></svg>');
    await mkdir(path.join(here, ".studio"), { recursive: true });
    await writeFile(path.join(here, ".studio", "logo.png"), PNG);
    const found = await bookLogos(books, { except: here });
    assert.deepEqual(found.map((x) => x.book).sort(), ["backend", "iot"]);

    const store = createLogoModels(root, { palette: async () => ["#123456", "#abcdef"] });
    const mA = await store.addBook(found.find((x) => x.book === "backend"));
    assert.equal(mA.name, "Backend Systems");
    assert.deepEqual(mA.take, ["colors", "style", "icon", "motif"]);
    const mB = await store.addBook(found.find((x) => x.book === "iot"));
    assert.ok(mB.icon && mB.design.motif === "hexagons");
    // the colours of the first, the style, motif and picture of the second
    await store.update(mA.id, { take: ["colors"] });
    await store.update(mB.id, { take: ["style", "motif", "icon"] });
    const { patch, icon } = await store.forDesign([mA.id, mB.id]);
    assert.deepEqual({ color: patch.color, color2: patch.color2, style: patch.style, motif: patch.motif }, { color: "#123456", color2: "#abcdef", style: "book", motif: "hexagons" });
    assert.ok(icon.endsWith(".svg"));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("a course logo with edits not published yet: the picture edited in uuCourseKit Studio", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "lm-"));
  try {
    const course = path.join(root, "courses", "wireless");
    await mkdir(path.join(course, ".studio"), { recursive: true });
    await writeFile(path.join(course, ".studio", "logo.json"), JSON.stringify({ title: { en: "Wireless" }, background: { from: "#083da8", to: "#0094dd" }, image: "logo.svg" }));
    await writeFile(path.join(course, ".studio", "logo.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 77 77"><path d="OLD"/></svg>');
    const edited = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="NEW"/></svg>';
    await writeFile(path.join(course, ".studio", "logo.local.json"), JSON.stringify({ imageUri: `data:image/svg+xml;base64,${Buffer.from(edited).toString("base64")}`, background: { from: "#111111", to: "#222222" } }));
    const store = createLogoModels(root);
    const m = await store.addCourse(course);
    assert.deepEqual(m.colors, ["#111111", "#222222"]);
    const pic = await readFile(m.path, "utf8"), icon = await readFile(path.join(path.dirname(m.path), m.icon), "utf8");
    assert.match(pic, /NEW/); assert.doesNotMatch(pic, /OLD/);
    assert.match(icon, /NEW/);
    const r = await store.forDesign([m.id]);
    assert.deepEqual(r.from, { colors: m.name, style: m.name, icon: m.name });
  } finally { await rm(root, { recursive: true, force: true }); }
});
