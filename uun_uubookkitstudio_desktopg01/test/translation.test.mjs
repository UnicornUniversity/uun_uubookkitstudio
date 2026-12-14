import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { normalizeRemote } from "../src/main/bookModel/normalize.mjs";
import { readModel, writeModel } from "../src/main/bookStore.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";
import { createBookTools } from "../src/main/bookMcp.mjs";
import { readTranslations, readGlossary, setGlossaryTerm, remapTranslations } from "../src/main/translations.mjs";
import { sectionStatus, setTranslation, onlyLanguage, coverage, pageStatus, sectionLangText, sourceFingerprint } from "../src/renderer/src/translation.js";
import { lsiGet, languagesOf } from "../src/renderer/src/lsi.js";
import { copyToBook, copyContent } from "../src/main/sync/copyToBook.mjs";
import { createProject } from "../src/main/projects.mjs";
import { pull } from "../src/main/sync/pull.mjs";
import { workspace, structure, pages } from "./fixtures/book.mjs";
import { fakeBookKit } from "./fixtures/fakeBookKit.mjs";

const lsi = (items) => `<uu5string/><UU5.Bricks.Lsi>${Object.entries(items).map(([l, t]) => `<UU5.Bricks.Lsi.Item language="${l}">${t}</UU5.Bricks.Lsi.Item>`).join("")}</UU5.Bricks.Lsi>`;
const block = (t) => `<Uu5RichTextBricks.Block uu5String="<uu5string/><p>${t}</p>"/>`;

test("translation: section states, write a language, stale after a source change, only one language", () => {
  const en = lsi({ en: block("Hello world.") });
  assert.equal(sectionStatus(en, "en", "en"), "source");
  assert.equal(sectionStatus(en, "cs", "en"), "missing");
  assert.equal(sectionStatus("<uu5string/><p>plain</p>", "cs", "en"), "neutral");
  const both = setTranslation(en, "cs", `<uu5string/>${block("Ahoj světe.")}`);
  assert.deepEqual(languagesOf(both), ["en", "cs"]);
  assert.equal(lsiGet(both, "en"), lsiGet(en, "en"));
  assert.equal(sectionLangText(both, "cs"), "Ahoj světe.");
  const rec = { from: "en", fp: sourceFingerprint(both, "en") };
  assert.equal(sectionStatus(both, "cs", "en", rec), "done");
  const changed = setTranslation(both, "en", `<uu5string/>${block("Hello, new world.")}`);
  assert.equal(sectionStatus(changed, "cs", "en", rec), "stale");
  // an empty item counts as missing
  assert.equal(sectionStatus(lsi({ en: block("Hi"), cs: block("") }), "cs", "en"), "missing");
  // one language of two blocks; a block without the language takes the fallback
  const two = lsi({ en: block("One"), cs: block("Jedna") }) + lsi({ en: block("Two") });
  const cs = onlyLanguage(two, "cs", "en");
  assert.deepEqual(languagesOf(cs.slice(0, cs.indexOf("</UU5.Bricks.Lsi>") + 17)), ["cs"]);
  assert.equal(sectionLangText(cs, "cs"), "Jedna\nTwo");
  assert.equal(sectionLangText(cs, "en"), "");
});

test("translation: matrix of a book", () => {
  const { model } = normalizeRemote({ workspace, structure, pages: Object.values(pages) });
  const rows = coverage(model, ["en", "cs"], "en", {});
  const content = rows.find((r) => r.code === "56486211");
  assert.equal(content.langs.en.done, 2);
  // the section with only a picture has no text to translate
  assert.deepEqual(content.langs.cs.sections.map((x) => x.status), ["missing", "done"]);
  assert.equal(pageStatus(content.langs.cs, "cs", "en"), "partial");
  assert.equal(pageStatus(content.langs.en, "en", "en"), "source");
  const sources = rows.find((r) => r.code === "18037430"); // no sections, no cs name
  assert.equal(pageStatus(sources.langs.cs, "cs", "en"), "missing");
});

test("translation: agent tools — status, get, set block by block, page name, glossary; a language the book lacks is refused", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bktr-"));
  try {
    await writeModel(dir, normalizeRemote({ workspace, structure, pages: Object.values(pages) }).model);
    const changes = createBookChanges();
    const { tools } = createBookTools({ dir, lang: () => "en", mutate: (op, ...a) => changes.agentMutate(dir, { group: "g" }, op, ...a) });
    const call = async (name, args = {}) => { const r = await tools.find((t) => t.name === name).handler(args, {}); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };
    const S4 = "a0000000000000000000000000000004";
    assert.match((await call("translation_set", { page: "49289762", code: S4, lang: "cs", content: "<p>x</p>" })).error, /no language cs/);
    assert.equal((await call("book_languages_set", { languages: ["en", "cs"] })).ok, true);
    let st = await call("translation_status", { lang: "cs" });
    assert.equal(st.from, "en");
    assert.ok(st.pages.some((p) => p.code === "49289762" && p.status === "missing"));
    const g = await call("translation_get", { page: "49289762", code: S4, lang: "cs" });
    assert.equal(g.blocks.length, 2);
    assert.equal(g.blocks[0].source, "<uu5string/>Part one.");
    assert.equal(g.blocks[0].current, null);
    await call("translation_set", { page: "49289762", code: S4, lang: "cs", content: "Část první.", block: 0 });
    let r = await call("translation_set", { page: "49289762", code: S4, lang: "cs", content: "Část druhá.", block: 1 });
    assert.equal(r.status, "done");
    assert.equal((await call("page_name_set", { code: "49289762", lang: "cs", name: "Architektura" })).ok, true);
    // the perex of a page (56486211 has one in Lsi)
    assert.equal((await call("translation_get", { page: "56486211", code: "desc", lang: "cs" })).blocks[0].source, "<uu5string/>A perex.");
    await call("translation_set", { page: "56486211", code: "desc", lang: "cs", content: "Perex." });
    assert.equal(lsiGet((await readModel(dir)).page["56486211"].desc, "cs"), "<uu5string/>Perex.");
    st = await call("translation_status", { lang: "cs", page: "49289762" });
    assert.deepEqual([st.nameMissing, st.sections[0].status], [false, "done"]);
    const recs = await readTranslations(dir);
    assert.equal(recs[`49289762/${S4}`].cs.from, "en");
    // a broken translation is refused
    assert.match((await call("translation_set", { page: "49289762", code: S4, lang: "cs", content: "<p>broken", block: 0 })).error, /breaks the uu5string/);
    // glossary
    await call("glossary_set", { text: { en: "uuApp", cs: "uuApp" }, keep: true });
    await call("glossary_set", { text: { en: "section", cs: "sekce" } });
    await call("glossary_set", { text: { cs: "Sekce" }, note: "not 'oddíl'" }); // the same term, changed
    const terms = await call("glossary_get");
    assert.equal(terms.length, 2);
    assert.equal(terms.find((t) => t.text.en === "section").note, "not 'oddíl'");
    await remapTranslations(dir, new Map([["49289762", "77777777"]]));
    assert.ok((await readTranslations(dir))[`77777777/${S4}`]);
    await setGlossaryTerm(dir, { id: terms[0].id, remove: true });
    assert.equal((await readGlossary(dir)).length, 1);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("copy into a new book: one language, links to the copied pages, no comment marks, then publishable", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "bkcopy-"));
  try {
    assert.equal(copyContent(`<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en">See <Link src='49289762'>x</Link><UuBookKit.Review.CommentPoint code="${"a".repeat(32)}"/> <Link src='99999999'/></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`, "en", "en", new Map([["49289762", "local:aaaaaaaaaaaa"]])),
      `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en">See <Link src='local:aaaaaaaaaaaa'>x</Link> <Link src='99999999'/></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`);
    const src = await createProject({ root, name: "Source", bookUrl: `https://uuapp.plus4u.net/uu-bookkit-maing01/${"1".repeat(32)}/` });
    await pull({ dir: src.dir, client: fakeBookKit() });
    await writeFile(path.join(src.dir, "glossary.json"), JSON.stringify({ terms: [{ id: "t", text: { en: "API" } }] }));
    // the target book: a new one with only its home page
    const empty = { workspace: { data: { name: { cs: "Kopie" }, languages: ["cs"], primaryLanguage: "cs", sys: { rev: 1 } } }, structure: { itemMap: { home: { previous: "", next: "", label: { cs: "Úvod" }, state: "active", visible: true, indent: 0 } }, sys: { rev: 1 } }, pages: { home: { code: "home", name: { cs: "Úvod" }, state: "active", sys: { rev: 0 }, body: [] } } };
    const server = fakeBookKit({ data: empty });
    const dst = await createProject({ root, name: "Copy", bookUrl: `https://uuapp.plus4u.net/uu-bookkit-maing01/${"2".repeat(32)}/` });
    await pull({ dir: dst.dir, client: server });
    const r = await copyToBook({ fromDir: src.dir, toDir: dst.dir, lang: "en" });
    assert.deepEqual([r.pages, r.sections], [4, 4]);
    const m = await readModel(dst.dir);
    assert.equal(m.structure.length, 5);
    assert.equal(m.book.primaryLanguage, "en");
    const content = m.page[r.codes["56486211"]];
    const first = m.section[`${content.code}/${content.sectionOrderList[0]}`].content;
    assert.match(first, new RegExp(`src=\\\\?'${r.codes["49289762"]}'`));
    assert.deepEqual((await readGlossary(dst.dir)).map((t) => t.text.en), ["API"]);
    // and it publishes as new pages
    const { preparePublish, publish } = await import("../src/main/sync/publish.mjs");
    const { plan } = await preparePublish({ dir: dst.dir, client: server });
    assert.equal(plan.summary.addPage, 4);
    assert.ok(plan.items.some((i) => i.op === "book"));
    const done = await publish({ dir: dst.dir, client: server, plan });
    assert.deepEqual(done.failed, []);
    const copied = Object.values(server.pages).find((p) => p.name.en === "Content");
    assert.match(copied.body[0].content, /src='\d+'/); // the link points at the code the copy got in the target book
    assert.equal(server.order.length, 5);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("inLanguage: an item with only videos (no text) is shown in its language", async () => {
  const { inLanguage } = await import("../src/renderer/src/translation.js");
  const s = `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en"><UU5.Bricks.Row><UuContentKit.Multimedia.Vimeo height="400px" src="https://player.vimeo.com/video/1"/></UU5.Bricks.Row></UU5.Bricks.Lsi.Item><UU5.Bricks.Lsi.Item language="cs"><UU5.Bricks.Div>Česky</UU5.Bricks.Div></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
  assert.match(inLanguage(s, "en", "cs"), /Vimeo/);
  assert.match(inLanguage(s, "cs", "en"), /Česky/);
  const empty = s.replace(/<UU5\.Bricks\.Row>.*?<\/UU5\.Bricks\.Row>/, "<UU5.Bricks.P><br/></UU5.Bricks.P>");
  assert.match(inLanguage(empty, "en", "cs"), /Česky/);
});
