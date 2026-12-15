import { test } from "node:test";
import assert from "node:assert/strict";
import { attrs, captionsOf, bookRefs, contentsOf, quotationCodes, topLevelTags } from "../src/renderer/src/bookRefs.js";
import { SOURCES_RULE, bookAgentPrompt } from "../src/main/agentPrompt.mjs";

const lsi = (lang, inner) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="${lang}">${inner}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
const cap = (type, content, code) => `<UuBookKit.References.Caption type=\\"${type}\\" content=\\"${content}\\" code=\\"${code}\\"/>`;

function model() {
  return {
    book: { languages: ["cs", "en"], primaryLanguage: "cs" },
    structure: [{ code: "p1", indent: 0 }, { code: "p2", indent: 1 }, { code: "p3", indent: 2 }, { code: "p4", indent: 0 }],
    page: { p1: { sectionOrderList: ["a"] }, p2: { sectionOrderList: ["b", "c"] }, p3: { sectionOrderList: [] }, p4: { sectionOrderList: ["d"] } },
    section: {
      "p1/a": { content: lsi("cs", `<UU5.RichText.Block uu5string="<uu5string/>${cap("figure", "Řízení", "c1")}${cap("table", "Vrstvy", "c2")}"/>`) },
      "p2/b": { content: lsi("cs", `<UU5.RichText.Block uu5string="${cap("figure", "Tok", "c3")}"/>`) + lsi("en", "") },
      "p2/c": { content: '<uu5string/><UuBookKit.References.Quotation code="q1"/><UuBookKit.References.Quotation code="q2" baseUri="https://x"/>' },
      "p4/d": { content: lsi("cs", `<UuBookKit.References.Caption type="diagram" content="Plán" code="c4"/><UuBookKit.References.Quotation code="q1"/>`) },
    },
  };
}

test("captionsOf: numbered by type in the reading order of the book", () => {
  const c = captionsOf(model(), "cs");
  assert.deepEqual(c.map((x) => [x.code, x.type, x.n, x.page, x.content]), [["c1", "figure", 1, "p1", "Řízení"], ["c2", "table", 1, "p1", "Vrstvy"], ["c3", "figure", 2, "p2", "Tok"], ["c4", "diagram", 1, "p4", "Plán"]]);
});

test("bookRefs: captions of every language (the primary one where a section lacks it) and the quoted entries of this book", () => {
  const r = bookRefs(model());
  assert.deepEqual(Object.keys(r.captions), ["cs", "en"]);
  assert.equal(r.captions.en.length, 4);
  assert.deepEqual(quotationCodes(model()), ["q1"]);
  assert.deepEqual(r.quotations, ["q1"]);
});

test("contentsOf: the whole book, or the subtree of a page", () => {
  const pages = model().structure.map((s) => ({ ...s, visible: s.code !== "p3", name: { cs: s.code } }));
  assert.deepEqual(contentsOf(pages).map((r) => [r.code, r.depth, r.visible]), [["p1", 0, true], ["p2", 1, true], ["p3", 2, false], ["p4", 0, true]]);
  assert.deepEqual(contentsOf(pages, { subtree: true, page: "p1" }).map((r) => [r.code, r.depth]), [["p2", 0], ["p3", 1]]);
  assert.deepEqual(contentsOf(pages, { subtree: true, page: "p4" }), []);
  assert.deepEqual(contentsOf(pages, { subtree: true, page: "nope" }), []);
});

test("attrs: values at any escaping level, a space before =, flags without a value", () => {
  assert.deepEqual(attrs('<UuBookKit.Bricks.GoToPageLink page ="33376648">'), { page: "33376648" });
  assert.deepEqual(attrs('<UuBookKit.Bricks.Contents subtree page="59871216"/>'), { page: "59871216", subtree: true });
  assert.deepEqual(attrs('<X type=\\"table\\"/>'), { type: "table" });
});

test("topLevelTags: tags written inside an attribute are not on the level of the section", () => {
  const s = '<uu5string/><A x="<B/>"/><C/>';
  const top = topLevelTags(s);
  assert.ok(top.has(s.indexOf("<A")) && top.has(s.indexOf("<C")));
  assert.ok(!top.has(s.indexOf("<B")));
});

test("the agent prompt: sources by chapters in ISO 690 and the credit of the AI model", () => {
  assert.match(SOURCES_RULE, /\[online\]\. \[cit\. YYYY-MM-DD\]/);
  assert.match(SOURCES_RULE, /NEVER invent a source/);
  assert.match(bookAgentPrompt({ bookName: "B" }), /SOURCES AND THE AI CREDIT/);
});

test("codeCaptions: a caption without a code gets one, with the quotes of its level; one with a code stays", async () => {
  const { codeCaptions } = await import("../src/renderer/src/bookRefs.js");
  let n = 0; const next = () => `k${++n}`;
  assert.equal(codeCaptions('<uu5string/><UuBookKit.References.Caption type="diagram" content="Tok"/>', next), '<uu5string/><UuBookKit.References.Caption type="diagram" content="Tok" code="k1"/>');
  assert.equal(codeCaptions(`<UU5.RichText.Block uu5string="<uu5string/><UuBookKit.References.Caption type=\\"figure\\" content=\\"A\\" />"/>`, next), `<UU5.RichText.Block uu5string="<uu5string/><UuBookKit.References.Caption type=\\"figure\\" content=\\"A\\" code=\\"k2\\"/>"/>`);
  assert.equal(codeCaptions('<UuBookKit.References.Caption type="table" content="T" code=""/>', next), '<UuBookKit.References.Caption type="table" content="T" code="k3"/>');
  const kept = '<UuBookKit.References.Caption type="table" content="T" code="c9"/>';
  assert.equal(codeCaptions(kept, next), kept);
});

test("the window may call book:refs and book:dictionary (preload), and every channel it calls", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const pre = readFileSync(new URL("../src/main/preload.cjs", import.meta.url), "utf8").split("const EVENTS")[0];
  const allowed = new Set([...pre.matchAll(/"(\w+:\w+)"/g)].map((m) => m[1]));
  const dir = new URL("../src/renderer/src/", import.meta.url);
  const used = new Set(readdirSync(dir).filter((f) => /\.jsx?$/.test(f)).flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/call\(\s*"(\w+:\w+)"/g)].map((m) => m[1])));
  assert.deepEqual([...used].filter((c) => !allowed.has(c)), []);
});

test("captionWithoutCode: a caption lacking a code (or with an empty one)", async () => {
  const { captionWithoutCode } = await import("../src/renderer/src/bookRefs.js");
  assert.equal(captionWithoutCode('<UuBookKit.References.Caption type="table" content="T"/>'), true);
  assert.equal(captionWithoutCode('<UuBookKit.References.Caption type="table" content="T" code=""/>'), true);
  assert.equal(captionWithoutCode('<UuBookKit.References.Caption type="table" content="T" code="c1"/>'), false);
  assert.equal(captionWithoutCode("<uu5string/>text"), false);
});
