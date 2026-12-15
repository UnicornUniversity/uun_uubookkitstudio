import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { oneLanguage, propsOf, analyzeLook, spread, sampleFromBook, saveLook, readLook, listLooks } from "../src/main/bookLook.mjs";
import { createBookTools } from "../src/main/bookMcp.mjs";

const lsi = (cs, en) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">${cs}</UU5.Bricks.Lsi.Item><UU5.Bricks.Lsi.Item language="en">${en}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
const SECTION = (h) => `<Uu5Bricks.Section header="${h}" headerSeparator><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Text <strong>tučně</strong>.</p><ul><li>a</li></ul>"/></Uu5Bricks.Section>`;
const WARN = `<Uu5Bricks.InfoBlock colorScheme="warning" header="Pozor"><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Pozor.</p>"/></Uu5Bricks.InfoBlock>`;
const CODE = `<Uu5CodeKitBricks.Code codeStyle="javascript" value="let a = 1;"/>`;

test("one language of a section", () => {
  assert.equal(oneLanguage(lsi("<p>Ahoj</p>", "<p>Hi</p>"), "en"), "<uu5string/><p>Hi</p>");
  assert.equal(oneLanguage(lsi("<p>Ahoj</p>", "<p>Hi</p>"), "de"), "<uu5string/><p>Ahoj</p>");
  assert.equal(oneLanguage("<uu5string/><p>bez Lsi</p>", "cs"), "<uu5string/><p>bez Lsi</p>");
  assert.equal(oneLanguage("", "cs"), "");
});

test("props of a tag: values kept, texts and long values left out", () => {
  assert.deepEqual(propsOf(' colorScheme="warning" header="Pozor" headerSeparator level=3 '), { colorScheme: "warning", headerSeparator: "true", level: "3" });
});

test("what a sample is made of", () => {
  const pages = [
    { code: "p1", title: "Úvod", desc: "<uu5string/><p>Perex</p>", sections: [`<uu5string/>${SECTION("A")}`, `<uu5string/>${WARN}`] },
    { code: "p2", title: "Kapitola", desc: "", sections: [`<uu5string/>${SECTION("B")}`, `<uu5string/>${CODE}`, `<uu5string/>${WARN}`] },
  ];
  const a = analyzeLook(pages);
  assert.equal(a.pages, 2);
  assert.equal(a.sections, 5);
  assert.deepEqual(a.sectionsPerPage, { min: 2, max: 3, avg: 2.5 });
  assert.equal(a.perex.pages, 1);
  const by = Object.fromEntries(a.components.map((c) => [c.tag, c]));
  assert.equal(by["Uu5Bricks.Section"].pages, 2);
  assert.deepEqual(by["Uu5Bricks.Section"].props.headerSeparator, { true: 2 });
  assert.deepEqual(by["Uu5Bricks.InfoBlock"].props.colorScheme, { warning: 2 });
  assert.equal(by["Uu5CodeKitBricks.Code"].props.codeStyle.javascript, 1);
  assert.ok(by["Uu5RichTextBricks.Block"], "components inside nested uu5strings are read too");
  assert.ok(a.html.p >= 4 && a.html.strong === 2 && a.html.ul === 2, JSON.stringify(a.html));
  assert.deepEqual(a.skeleton[1].sections, ["Uu5Bricks.Section", "Uu5CodeKitBricks.Code", "Uu5Bricks.InfoBlock"]);
  assert.ok(a.examples.some((e) => e.for.includes("Uu5Bricks.InfoBlock") && e.content.includes("colorScheme")));
  assert.ok(!Object.keys(by).some((t) => /Lsi/.test(t)));
});

test("pages spread over the book", () => {
  const codes = Array.from({ length: 100 }, (_, i) => `c${i}`);
  const s = spread(codes, 5);
  assert.deepEqual(s, ["c0", "c25", "c50", "c74", "c99"]);
  assert.deepEqual(spread(["a", "b"], 5), ["a", "b"]);
});

test("a sample from a uuBookKit book, kept in the project and read by the agent", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "look-"));
  try {
    const structure = { itemMap: { p1: { next: "p2", label: { cs: "Úvod" } }, p2: { previous: "p1", next: "p3", label: { cs: "Skrytá" }, visible: false }, p3: { previous: "p2", label: { cs: "Kód" } } } };
    const pagesOf = { p1: { name: { cs: "Úvod" }, desc: { content: lsi("<p>Perex</p>", "<p>Perex</p>") }, body: [{ content: lsi(SECTION("A"), SECTION("A")) }] }, p3: { name: { cs: "Kód" }, body: [{ content: lsi(CODE, CODE) }] } };
    const get = async (cmd, params) => (cmd === "loadBook" ? { name: { cs: "Vzor" }, primaryLanguage: "cs" } : cmd === "getBookStructure" ? structure : pagesOf[params.code]);
    const sample = await sampleFromBook(get);
    assert.deepEqual(sample.pages.map((p) => p.code), ["p1", "p3"]);
    assert.equal(sample.pages[0].sections[0], `<uu5string/>${SECTION("A")}`);
    const saved = await saveLook(dir, { ...sample, url: "https://x/uu-bookkit-maing01/abc" });
    assert.equal(saved.pages, 2);
    assert.equal((await listLooks(dir))[0].id, saved.id);
    assert.equal((await readLook(dir, saved.id)).title, "Vzor");

    const tools = createBookTools({ dir, mutate: async () => {} });
    const call = async (name, args) => { const t = tools.tools.find((x) => x.name === name); const r = await t.handler(args, {}); return { ...r, json: r.isError ? null : JSON.parse(r.content[0].text) }; };
    const got = await call("look_get", { id: saved.id });
    assert.equal(got.json.title, "Vzor");
    assert.ok(got.json.components.some((c) => c.tag === "Uu5CodeKitBricks.Code"));
    const page = await call("look_page", { id: saved.id, page: "p3" });
    assert.equal(page.json.title, "Kód");
    assert.ok((await call("look_page", { id: saved.id, page: "nope" })).isError);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("the agent prompt: with several sample books only the shared style becomes rules, the differences a question", async () => {
  const { RULES_MODE: p } = await import("../src/main/agentPrompt.mjs");
  assert.match(p, /SEVERAL sample books/);
  assert.match(p, /a question for the author instead of a rule/);
});
