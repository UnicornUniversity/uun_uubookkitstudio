import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setBookText, setBookInfo, setBookFeedback } from "../src/main/bookModel/edit.mjs";
import { feedbackOf } from "../src/renderer/src/feedbackButton.js";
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

test("authors: pulled from getAboutBook, edited here, published with setAboutBook (whole lists, as uuBookKit keeps them)", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const os = (await import("node:os")).default, path = (await import("node:path")).default;
  const { createProject } = await import("../src/main/projects.mjs");
  const { pull } = await import("../src/main/sync/pull.mjs");
  const { preparePublish, publish } = await import("../src/main/sync/publish.mjs");
  const { createBookChanges } = await import("../src/main/bookChanges.mjs");
  const { readModel } = await import("../src/main/bookStore.mjs");
  const { fakeBookKit } = await import("./fixtures/fakeBookKit.mjs");
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-authors-"));
  try {
    const p = await createProject({ root, name: "Backend", bookUrl: "https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c/" });
    const server = fakeBookKit();
    await pull({ dir: p.dir, client: server });
    const before = (await readModel(p.dir)).book;
    assert.deepEqual(before.leadingAuthorList, [{ name: "Jana Autorka", role: { cs: "Autorka", en: "Author" }, desc: "<uu5string/>O autorce", uuIdentity: "1-2345-1" }]);
    assert.deepEqual(before.otherAuthorList, []);
    assert.deepEqual((await preparePublish({ dir: p.dir, client: server })).plan.items, []);
    const changes = createBookChanges({ log: { warn() {} } });
    await changes.mutate(p.dir, "setBookAuthors", { otherAuthorList: [{ name: "Petr Recenzent", role: { cs: "Recenzent" }, uuIdentity: "9-8-1" }, { name: "Host bez Plus4U", role: "Ilustrace" }] });
    const { plan } = await preparePublish({ dir: p.dir, client: server });
    assert.deepEqual(plan.items.map((i) => i.op), ["aboutBook"]);
    const r = await publish({ dir: p.dir, client: server, plan });
    assert.deepEqual(r.failed, []);
    const call = server.calls.find((c) => c.cmd === "setAboutBook");
    assert.deepEqual(Object.keys(call.dto), ["otherAuthorList"]);
    assert.equal(call.dto.otherAuthorList[0].uuIdentity, "9-8-1");
    assert.match(call.dto.otherAuthorList[1].code, /^[0-9a-f]{8}$/);
    assert.equal(server.about.leadingAuthorList[0].name, "Jana Autorka"); // the main authors are left as they were
    assert.deepEqual((await preparePublish({ dir: p.dir, client: server })).plan.items, []);
    await assert.rejects(changes.mutate(p.dir, "setBookAuthors", { leadingAuthorList: [{ name: "X", uuIdentity: "nobody" }] }), /uuIdentity/);
    await assert.rejects(changes.mutate(p.dir, "setBookAuthors", { leadingAuthorList: [{ name: " " }] }), /name/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("the text of About the book: getAboutBook desc as aboutDesc, a book of one language keeps it without Lsi, published as setAboutBook desc", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const os = (await import("node:os")).default, path = (await import("node:path")).default;
  const { createProject } = await import("../src/main/projects.mjs");
  const { pull } = await import("../src/main/sync/pull.mjs");
  const { preparePublish, publish } = await import("../src/main/sync/publish.mjs");
  const { createBookChanges } = await import("../src/main/bookChanges.mjs");
  const { readModel } = await import("../src/main/bookStore.mjs");
  const { fakeBookKit } = await import("./fixtures/fakeBookKit.mjs");
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-aboutdesc-"));
  try {
    const p = await createProject({ root, name: "Backend", bookUrl: "https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c/" });
    const server = fakeBookKit();
    await pull({ dir: p.dir, client: server });
    const b = (await readModel(p.dir)).book;
    assert.match(b.aboutDesc, /Nahlásit požadavek/);
    assert.notEqual(b.aboutDesc, b.desc);
    const changes = createBookChanges({ log: { warn() {} } });
    const text = "<uu5string/><Uu5Bricks.P>Kniha o backendu.</Uu5Bricks.P>";
    await changes.mutate(p.dir, "setBookText", "aboutDesc", b.languages[0], text);
    if ((b.languages ?? []).length <= 1) assert.equal((await readModel(p.dir)).book.aboutDesc, text);
    const { plan } = await preparePublish({ dir: p.dir, client: server });
    assert.deepEqual(plan.items.map((i) => i.op), ["aboutBook"]);
    assert.deepEqual((await publish({ dir: p.dir, client: server, plan })).failed, []);
    const call = server.calls.find((c) => c.cmd === "setAboutBook");
    assert.deepEqual(Object.keys(call.dto), ["desc"]);
    assert.equal(server.about.desc, (await readModel(p.dir)).book.aboutDesc);
    assert.deepEqual((await preparePublish({ dir: p.dir, client: server })).plan.items, []);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("authors written here in a book pulled before the studio knew them: published to uuBookKit (no conflict)", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const os = (await import("node:os")).default, path = (await import("node:path")).default;
  const { createProject } = await import("../src/main/projects.mjs");
  const { pull } = await import("../src/main/sync/pull.mjs");
  const { preparePublish, publish } = await import("../src/main/sync/publish.mjs");
  const { createBookChanges } = await import("../src/main/bookChanges.mjs");
  const { readModel } = await import("../src/main/bookStore.mjs");
  const { fakeBookKit } = await import("./fixtures/fakeBookKit.mjs");
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-authors-old-"));
  try {
    const p = await createProject({ root, name: "Backend", bookUrl: "https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c/" });
    const server = fakeBookKit();
    server.about.leadingAuthorList = [];
    const getAbout = server.getAboutBook;
    server.getAboutBook = undefined; // the pull of an older studio
    await pull({ dir: p.dir, client: server });
    assert.equal((await readModel(p.dir)).book.leadingAuthorList, undefined);
    server.getAboutBook = getAbout;
    const changes = createBookChanges({ log: { warn() {} } });
    await changes.mutate(p.dir, "setBookAuthors", { leadingAuthorList: [{ name: "Marek Autor", role: { cs: "Autor" }, uuIdentity: "1-1-1" }] });
    const { plan } = await preparePublish({ dir: p.dir, client: server });
    assert.deepEqual(plan.conflicts ?? [], []);
    assert.deepEqual(plan.items.map((i) => i.op), ["aboutBook"]);
    assert.deepEqual((await publish({ dir: p.dir, client: server, plan })).failed, []);
    assert.equal(server.about.leadingAuthorList[0].name, "Marek Autor");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("authors written here before the pull read them: uuBookKit with its own authors is a conflict, not overwritten", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const os = (await import("node:os")).default, path = (await import("node:path")).default;
  const { createProject } = await import("../src/main/projects.mjs");
  const { pull } = await import("../src/main/sync/pull.mjs");
  const { preparePublish } = await import("../src/main/sync/publish.mjs");
  const { createBookChanges } = await import("../src/main/bookChanges.mjs");
  const { fakeBookKit } = await import("./fixtures/fakeBookKit.mjs");
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-authors-c-"));
  try {
    const p = await createProject({ root, name: "Backend", bookUrl: "https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c/" });
    const server = fakeBookKit();
    const getAbout = server.getAboutBook;
    server.getAboutBook = undefined;
    await pull({ dir: p.dir, client: server });
    server.getAboutBook = getAbout;
    await createBookChanges({ log: { warn() {} } }).mutate(p.dir, "setBookAuthors", { leadingAuthorList: [{ name: "Marek Autor", uuIdentity: "1-1-1" }] });
    const { plan } = await preparePublish({ dir: p.dir, client: server });
    assert.ok(!plan.items.some((i) => i.op === "aboutBook"));
    assert.ok(plan.conflicts.some((c) => c.key === "book#leadingAuthorList"));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("the colophon (Tiráž): pulled from getAboutBook, edited here, published with setAboutBook publisher / yearOfPublishing / edition / isbn", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const os = (await import("node:os")).default, path = (await import("node:path")).default;
  const { createProject } = await import("../src/main/projects.mjs");
  const { pull } = await import("../src/main/sync/pull.mjs");
  const { preparePublish, publish } = await import("../src/main/sync/publish.mjs");
  const { createBookChanges } = await import("../src/main/bookChanges.mjs");
  const { readModel } = await import("../src/main/bookStore.mjs");
  const { fakeBookKit } = await import("./fixtures/fakeBookKit.mjs");
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-colophon-"));
  try {
    const p = await createProject({ root, name: "Backend", bookUrl: "https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c/" });
    const server = fakeBookKit();
    await pull({ dir: p.dir, client: server });
    assert.deepEqual((await readModel(p.dir)).book.colophon, { publisher: "", yearOfPublishing: null, edition: {}, isbn: {} });
    const changes = createBookChanges({ log: { warn() {} } });
    await changes.mutate(p.dir, "setBookColophon", { publisher: "Unicorn Publishing s.r.o.", yearOfPublishing: 2026, edition: { cs: "1. vydání" }, isbn: { cs: "978-0-306-40615-7" } });
    await assert.rejects(changes.mutate(p.dir, "setBookColophon", { isbn: { cs: "123" } }), /ISBN/);
    await assert.rejects(changes.mutate(p.dir, "setBookColophon", { yearOfPublishing: 26 }), /year/);
    // the settings follow the colophon: one copyright and one ISBN to write
    const bk = (await readModel(p.dir)).book;
    assert.deepEqual(bk.copyright, Object.fromEntries(bk.languages.map((l) => [l, "© 2026 Unicorn Publishing s.r.o."])));
    assert.equal(bk.isbn, "978-0-306-40615-7");
    const { plan } = await preparePublish({ dir: p.dir, client: server });
    assert.ok(plan.items.some((i) => i.op === "aboutBook"), JSON.stringify(plan.items.map((i) => i.op)));
    assert.deepEqual((await publish({ dir: p.dir, client: server, plan })).failed, []);
    const call = server.calls.find((c) => c.cmd === "setAboutBook");
    // edition and isbn as uuBookKit sends them from its colophon form (_jsonToLsi): an Lsi uu5string
    assert.deepEqual(call.dto, { publisher: "Unicorn Publishing s.r.o.", yearOfPublishing: 2026, edition: '<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">1. vydání</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>', isbn: '<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">978-0-306-40615-7</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>' });
    // read back the same way: the next pull has the same colophon, nothing to publish
    assert.deepEqual((await preparePublish({ dir: p.dir, client: server })).plan.items, []);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("the button for feedback (uuFls): the address and the product set in every language, a text without one gets one, checked", () => {
  const fls = "https://uuapp.plus4u.net/uu-flsg01-main/d47941b081bd466c82e3f16959eb13d4";
  // a book of one language, the button inside a Div as uuBookKit writes it
  const one = { book: { languages: ["cs"], primaryLanguage: "cs", aboutDesc: `<uu5string/><Uu5Bricks.Div className="center"><UuFls.Bricks.CreateIssueButton buttonName="Nahlásit požadavek" borderRadius="25px" productCode="support/old" flsBaseUri="${fls}"/></Uu5Bricks.Div>` } };
  assert.deepEqual(feedbackOf(one.book.aboutDesc), { flsBaseUri: fls, productCode: "support/old" });
  setBookFeedback(one, { flsBaseUri: "https://uuapp.plus4u.net/uu-flsg01-main/1c6a4089cbf7439996b7c97ad6ccc899/userGate/welcome", productCode: "support/bkwiotnp" });
  assert.deepEqual(feedbackOf(one.book.aboutDesc), { flsBaseUri: "https://uuapp.plus4u.net/uu-flsg01-main/1c6a4089cbf7439996b7c97ad6ccc899", productCode: "support/bkwiotnp" });
  assert.match(one.book.aboutDesc, /buttonName="Nahlásit požadavek"/);
  assert.match(one.book.aboutDesc, /^<uu5string\/><Uu5Bricks\.Div/);
  // two languages, no button yet: one per language, named in that language
  const two = book({ aboutDesc: '<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en">Text.</UU5.Bricks.Lsi.Item><UU5.Bricks.Lsi.Item language="cs">Text.</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>' });
  setBookFeedback(two, { flsBaseUri: fls, productCode: "support/bkbacsys" });
  assert.match(lsiGet(two.book.aboutDesc, "en"), /Text\.<UuFls\.Bricks\.CreateIssueButton buttonName="Send Feedback"[^>]*productCode="support\/bkbacsys"/);
  assert.match(lsiGet(two.book.aboutDesc, "cs"), /buttonName="Nahlásit požadavek"/);
  // checked: an address that is not uuFls, a product without its group; not downloaded yet
  assert.throws(() => setBookFeedback(two, { flsBaseUri: "https://example.com/x", productCode: "support/x" }), /uuFls is not valid/);
  assert.throws(() => setBookFeedback(two, { flsBaseUri: fls, productCode: "bkbacsys" }), /product/);
  assert.throws(() => setBookFeedback(book(), { flsBaseUri: fls, productCode: "support/x" }), /not downloaded/);
  // both empty: the button goes (with the Div that held only it)
  setBookFeedback(one, { flsBaseUri: "", productCode: "" });
  assert.equal(one.book.aboutDesc, "<uu5string/>");
});
