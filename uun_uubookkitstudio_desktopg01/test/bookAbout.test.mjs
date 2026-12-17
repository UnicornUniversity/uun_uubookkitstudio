import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setBookText, setBookInfo } from "../src/main/bookModel/edit.mjs";
import { lsiGet, languagesOf } from "../src/renderer/src/lsi.js";
import { missingTexts, setPicture, removePicture, startDesign, designForWindow, cleanDesign, patchDesign } from "../src/main/bookLogoDesign.mjs";
import { languageFindings } from "../src/main/turnCheck.mjs";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const book = (o = {}) => ({ book: { name: { en: "Backend Systems" }, languages: ["en", "cs"], primaryLanguage: "en", ...o } });

test("setBookText writes one language of the description and keeps the others", () => {
  const m = book({ desc: '<uu5string/>\n<UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en"><UU5.RichText.Block uu5string="Old."/></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>' });
  setBookText(m, "desc", "cs", '<uu5string/><UU5.RichText.Block uu5string="Česky."/>');
  assert.deepEqual(languagesOf(m.book.desc), ["en", "cs"]);
  assert.match(lsiGet(m.book.desc, "cs"), /Česky/);
  assert.match(lsiGet(m.book.desc, "en"), /Old/);
  setBookText(m, "desc", "en", '<UU5.RichText.Block uu5string="New."/>');
  assert.match(lsiGet(m.book.desc, "en"), /New/);
  assert.doesNotMatch(m.book.desc, /Old/);
  assert.match(lsiGet(m.book.desc, "cs"), /Česky/);
});

test("setBookText: an intro without Lsi keeps its text as the primary language; checks the key and the language", () => {
  const m = book({ intro: "<uu5string/>Hello" });
  setBookText(m, "intro", "cs", "Ahoj");
  assert.equal(lsiGet(m.book.intro, "en"), "<uu5string/>Hello");
  assert.equal(lsiGet(m.book.intro, "cs"), "<uu5string/>Ahoj");
  assert.throws(() => setBookText(m, "intro", "de", "Hallo"), /no language de/);
  assert.throws(() => setBookText(m, "textPageClosed", "en", "x"), /Unknown text/);
  assert.throws(() => setBookText(m, "intro", "en", '<UU5.Bricks.Lsi.Item language="en">x</UU5.Bricks.Lsi.Item>'), /one language/);
});

test("setBookInfo merges the name and the copyright per language and checks the ISBN", () => {
  const m = book({ copyright: { en: "© 2025" } });
  assert.deepEqual(setBookInfo(m, { name: { cs: "Backendové systémy" }, copyright: { cs: "© 2026", en: "" }, isbn: "978-0-306-40615-7" }), ["name", "copyright", "isbn"]);
  assert.deepEqual(m.book.name, { en: "Backend Systems", cs: "Backendové systémy" });
  assert.deepEqual(m.book.copyright, { cs: "© 2026" });
  assert.throws(() => setBookInfo(m, { isbn: "978-0-306-40615-8" }), /ISBN/);
  assert.throws(() => setBookInfo(m, { name: { en: "", cs: "" } }), /name/);
  setBookInfo(m, { isbn: "" });
  assert.equal(m.book.isbn, undefined);
});

test("one logo per language: missingTexts and the badge per language", () => {
  const d = cleanDesign({ title: { en: "Backend" }, badge: { en: "BOOK", cs: "KNIHA" } });
  assert.deepEqual(d.badge, { en: "BOOK", cs: "KNIHA" });
  assert.deepEqual(missingTexts(d, ["en", "cs"]), { cs: ["title"] });
  assert.deepEqual(missingTexts(cleanDesign({ title: { en: "A", cs: "B" }, badge: { en: "BOOK" } }), ["en", "cs"]), { cs: ["badge"] });
  assert.deepEqual(missingTexts(cleanDesign({ title: { en: "A", cs: "B" }, badge: "BOOK" }), ["en", "cs"]), {});
});

test("a badge for all languages becomes one per language when one language changes", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "logo-badge-"));
  await startDesign(dir, { name: { en: "X" } });
  const d = await patchDesign(dir, { badge: { cs: "KNIHA" } }, { languages: ["en", "cs"] });
  assert.deepEqual(d.badge, { en: "BOOK", cs: "KNIHA" });
});

test("a picture of one language over the common one", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "logo-lang-"));
  await startDesign(dir, { name: { en: "X" } });
  let d = await setPicture(dir, "picture", PNG, { lang: "cs" });
  assert.deepEqual(d.pictures, { cs: "picture-cs.png" });
  const w = await designForWindow(dir);
  assert.match(w.pictureUrls.cs, /^data:image\/png;base64,/);
  assert.equal(w.pictureUrl, null);
  d = await removePicture(dir, "picture", { lang: "cs" });
  assert.deepEqual(d.pictures, {});
  assert.deepEqual(cleanDesign({ pictures: { cs: "../evil.png", en: "picture-en.png", de: "picture-cs.png" } }).pictures, { en: "picture-en.png" });
});

test("the check after a request: the texts of the book and the logo in every language", () => {
  const before = book({ desc: "<uu5string/>" });
  const after = book({ desc: '<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en">About</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>' });
  const f = languageFindings({ before, after, logoBefore: null, logoAfter: cleanDesign({ title: { en: "Backend" } }) });
  assert.equal(f.length, 2);
  assert.match(f[0].line, /description.*cs/);
  assert.match(f[1].line, /logo in cs.*title/);
  assert.deepEqual(languageFindings({ before, after: { ...after, book: { ...after.book, languages: ["en"] } } }), []);
});
