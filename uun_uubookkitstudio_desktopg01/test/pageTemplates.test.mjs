import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createTemplates, pageCodeOf, componentsOf, slotsOf } from "../src/main/pageTemplates.mjs";
import { createBookTools } from "../src/main/bookMcp.mjs";

// the sections of the model page 00046692 of "Backend Systems" (shortened): three cards and the contents of its subpages
const CARDS = `<uu5string/>\n<UU5.Bricks.Lsi>\n<UU5.Bricks.Lsi.Item language="en"><UU5.Bricks.Row>
  <UU5.Bricks.Column colWidth="xs12 s6 m4" className="center"><UU5.Bricks.Card style="padding:8px" elevation=0 elevationHover=0><UU5.Bricks.Section contentEditable>
    <UU5.Bricks.Header level="5" content="Difficulty" style="marginTop:8px" contentEditable=false/><UU5.Bricks.Rating count="5" value=2/>
  </UU5.Bricks.Section></UU5.Bricks.Card></UU5.Bricks.Column>
  <UU5.Bricks.Column colWidth="xs12 s6 m4" className="center"><UU5.Bricks.Card style="padding:8px" elevation=0 elevationHover=0><UU5.Bricks.Section contentEditable>
    <UU5.Bricks.Header level="5" style="marginTop:8px"><UU5.Bricks.Icon icon="mdi-timer" size="xl"/></UU5.Bricks.Header>
    <UU5.RichText.Block uu5string="<uu5string/><UU5.Bricks.Div><UU5.Bricks.Span style=\\"<uu5json/>{\\n  \\\\\\"color\\\\\\": \\\\\\"#2196F3\\\\\\"\\n}\\">120 min</UU5.Bricks.Span></UU5.Bricks.Div>"/>
  </UU5.Bricks.Section></UU5.Bricks.Card></UU5.Bricks.Column>
</UU5.Bricks.Row></UU5.Bricks.Lsi.Item>\n</UU5.Bricks.Lsi>`;
const CONTENTS = `<uu5string/>\n<UU5.Bricks.Lsi>\n<UU5.Bricks.Lsi.Item language='en'>\n<UuContentKit.Bricks.BlockDefault contentEditable icon="mdi-book-open-page-variant"><UuBookKit.Bricks.Contents subtree/></UuContentKit.Bricks.BlockDefault>\n</UU5.Bricks.Lsi.Item>\n</UU5.Bricks.Lsi>`;
const PAGE = { code: "00046692", name: { en: "Source Code Management and Code Quality" }, desc: { content: "<uu5string/>Perex" }, body: [{ content: CARDS }, { content: CONTENTS }] };

test("the code of a page in a link of a book", () => {
  assert.equal(pageCodeOf("https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c/book/page?code=00046692"), "00046692");
  assert.equal(pageCodeOf("https://uuapp.plus4u.net/uu-bookkit-maing01/x/book"), null);
});

test("components and the texts to replace of a model section", () => {
  assert.deepEqual(componentsOf(CARDS), ["UU5.Bricks.Row", "UU5.Bricks.Column", "UU5.Bricks.Card", "UU5.Bricks.Section", "UU5.Bricks.Header", "UU5.Bricks.Rating", "UU5.Bricks.Icon", "UU5.RichText.Block", "UU5.Bricks.Div", "UU5.Bricks.Span"]);
  const slots = slotsOf(CARDS);
  assert.ok(slots.includes("Difficulty") && slots.includes("120 min"), slots.join(" | "));
  assert.ok(componentsOf(CONTENTS).includes("UuBookKit.Bricks.Contents"));
});

test("a template from a page of a book keeps its sections exactly, and the agent gets them in the language of the book", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "tpl-"));
  try {
    const store = createTemplates(root);
    const calls = [];
    const t = await store.fromBookPage(async (cmd, params) => { calls.push([cmd, params]); return PAGE; }, { url: "https://x/book/page?code=00046692", code: "00046692" });
    assert.deepEqual(calls, [["loadPage", { code: "00046692" }]]);
    assert.equal(t.name, "Source Code Management and Code Quality");
    assert.equal(t.sections, 2);
    const full = await store.get(t.id);
    assert.equal(full.sections[0].content, CARDS);
    assert.equal((await store.list()).length, 1);

    const { tools } = createBookTools({ dir: path.join(root, "book"), mutate: async () => ({}), lang: () => "cs", templates: { list: () => store.list(), get: (id) => store.get(id), fromLink: async () => t, fromPage: async () => t } });
    const get = tools.find((x) => x.name === "template_get");
    const r = JSON.parse((await get.handler({ id: t.id })).content[0].text);
    assert.match(r.sections[0].content, /^<uu5string\/><UU5\.Bricks\.Row>/);
    assert.ok(!/Lsi/.test(r.sections[0].content));
    assert.match(r.sections[1].content, /UuBookKit\.Bricks\.Contents subtree/);
    await store.remove(t.id);
    assert.equal((await store.list()).length, 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("the author's instructions on a template reach the agent", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "tpl-"));
  try {
    const store = createTemplates(root);
    const t = await store.save({ name: "Karty", sections: [CARDS] });
    await store.setNote(t.id, "Počet lekcí = počet podstránek.");
    assert.equal((await store.list())[0].note, "Počet lekcí = počet podstránek.");
    const { tools } = createBookTools({ dir: path.join(root, "book"), mutate: async () => ({}), lang: () => "cs", templates: { list: () => store.list(), get: (id) => store.get(id), fromLink: async () => t, fromPage: async () => t } });
    const r = JSON.parse((await tools.find((x) => x.name === "template_get").handler({ id: t.id })).content[0].text);
    assert.match(r.instructions, /počet podstránek/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("the agent defines a template and updates it; a broken uu5string is refused", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "tpl-"));
  try {
    const store = createTemplates(root);
    const api = { list: () => store.list(), get: (id) => store.get(id), create: (f) => store.save(f), update: (id, f) => store.update(id, f), refreshFromPage: async () => null };
    const { tools } = createBookTools({ dir: path.join(root, "book"), mutate: async () => ({}), lang: () => "cs", templates: api });
    const call = async (name, args) => JSON.parse((await tools.find((x) => x.name === name).handler(args)).content[0].text);
    const made = await call("template_create", { name: "Přehled kapitoly", sections: ['<uu5string/><UU5.Bricks.Row><UU5.Bricks.Column colWidth="xs12 m4"><UU5.Bricks.Rating count="5" value=2/></UU5.Bricks.Column></UU5.Bricks.Row>'], note: "value = náročnost 1–5" });
    assert.equal(made.name, "Přehled kapitoly");
    assert.equal(made.note, "value = náročnost 1–5");
    const upd = await call("template_update", { id: made.id, name: "Přehled", note: "Hodnocení = náročnost." });
    assert.equal(upd.name, "Přehled");
    assert.equal((await store.get(made.id)).note, "Hodnocení = náročnost.");
    const bad = await tools.find((x) => x.name === "template_update").handler({ id: made.id, sections: ["<uu5string/><UU5.Bricks.Row><UU5.Bricks.Column></UU5.Bricks.Row>"] });
    assert.ok(bad.isError, "a broken section is refused");
    assert.equal((await store.get(made.id)).sections.length, 1);
  } finally { await rm(root, { recursive: true, force: true }); }
});
