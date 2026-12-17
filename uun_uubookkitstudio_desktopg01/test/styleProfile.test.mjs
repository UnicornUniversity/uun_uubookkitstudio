import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { usesOf, rewriteProps, styleProfileOf, setStyleAllowed, bookStats, deriveRules, checkStyle, styleUsage, setStyleRule, readStyleProfile, deviationText } from "../src/main/styleProfile.mjs";
import { writeModel, readModel } from "../src/main/bookStore.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";
import { createBookTools } from "../src/main/bookMcp.mjs";

const sec = (h, sep = false, inner = "") => `<uu5string/><Uu5Bricks.Section header="${h}"${sep ? " headerSeparator" : ""}><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Text <strong>a</strong></p>"/>${inner}</Uu5Bricks.Section>`;
const box = (scheme) => `<Uu5Bricks.InfoBlock colorScheme="${scheme}" header="Pozor"><Uu5RichTextBricks.Block uu5String="<uu5string/><p>x</p>"/></Uu5Bricks.InfoBlock>`;
const lsi = (c) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">${c}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
/** A model of a book: pages of sections (uu5strings without Lsi). */
function bookOf(pages) {
  const model = { book: { primaryLanguage: "cs", languages: ["cs"], name: { cs: "Kniha" } }, structure: [], page: {}, section: {} };
  pages.forEach((list, i) => {
    const code = `p${i}`;
    model.structure.push({ code, indent: 0, visible: true });
    model.page[code] = { code, name: { cs: `Stránka ${i}` }, state: "active", sectionOrderList: list.map((_, j) => `s${j}`) };
    list.forEach((c, j) => { model.section[`${code}/s${j}`] = { page: code, code: `s${j}`, content: lsi(c) }; });
  });
  return model;
}

test("usesOf: components of nested uu5strings, the depth of a nested section, props of the look only", () => {
  const code = `<Uu5CodeKitBricks.Code codeStyle="javascript" value="async function a() { await x(\\"b\\"); }"/>`;
  const u = usesOf(sec("A", false, sec("B", true) + code));
  assert.deepEqual(u.map((x) => `${x.tag}@${x.depth}`), ["Uu5Bricks.Section@0", "Uu5RichTextBricks.Block@0", "Uu5Bricks.Section@1", "Uu5RichTextBricks.Block@0", "Uu5CodeKitBricks.Code@0"]);
  assert.deepEqual(u[2].props, { headerSeparator: "true" });
  assert.deepEqual(u[4].props, {}); // the code is not read as props
});

test("usesOf: the text of a diagram (quotes escaped once more) gives no false props, and Sjednotit never rewrites it", () => {
  const text = String.raw`<UuBml.Draw.Diagram simpleMode=true value="<uu5json/>{\"text\":\"<uu5string/><center><Uu5Elements.Text style=\\\"color: #C32B2B;background:white\\\" colorScheme=\\\"neutral\\\">A</Uu5Elements.Text></center>\"}"/>`;
  const t = usesOf(text).find((u) => u.tag === "Uu5Elements.Text");
  assert.deepEqual(t.props, { colorScheme: "neutral" }); // not { C32B2B: "true", ... }
  assert.equal(rewriteProps(text, [{ key: "Uu5Elements.Text", prop: "colorScheme", value: "red" }]), text);
});

test("exceptions: a section a book rule wants different is no longer counted to unify nor reported, and the exception can be taken away", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkstyle-ex-"));
  try {
    const row = `<uu5string/><UU5.Bricks.Row><UU5.Bricks.Column><p>a</p></UU5.Bricks.Column></UU5.Bricks.Row>`;
    const model = bookOf([[row, sec("A"), sec("B"), sec("C")], [sec("D"), sec("E"), sec("F"), sec("G")], [sec("H"), sec("I")]]);
    let outer = (await styleProfileOf(dir, model, "cs")).rules.find((r) => r.id === "outer");
    assert.equal(outer.differ, 1);
    await setStyleAllowed(dir, "outer", "p0/s0", "R-005: řádek karet na úvodní stránce kapitoly");
    outer = (await styleProfileOf(dir, model, "cs")).rules.find((r) => r.id === "outer");
    assert.equal(outer.differ, 0);
    assert.deepEqual(outer.exceptions, [{ key: "p0/s0", page: "p0", section: "s0", reason: "R-005: řádek karet na úvodní stránce kapitoly" }]);
    // the check of a change of that section does not report the rule; another section still does
    const profile = await readStyleProfile(dir);
    const confirmed = { ...profile, rules: { outer: { status: "confirmed", value: "Uu5Bricks.Section", kind: "outer", label: "the outer component of a section" } } };
    assert.equal(checkStyle({ model, lang: "cs", next: lsi(row + " "), before: lsi(sec("x")), skip: "p0/s0", profile: confirmed }).refused.length, 0);
    assert.equal(checkStyle({ model, lang: "cs", next: lsi(row), before: lsi(sec("x")), skip: "p1/s0", profile: confirmed }).refused.length, 1);
    await setStyleAllowed(dir, "outer", "p0/s0", "");
    assert.equal((await styleProfileOf(dir, model, "cs")).rules.find((r) => r.id === "outer").differ, 1);
    assert.deepEqual((await readStyleProfile(dir)).allowed, {});
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("rules where the book is consistent; a heading with headerSeparator among headings without it is a deviation", () => {
  const model = bookOf(Array.from({ length: 5 }, (_, i) => [sec(`A${i}`), sec(`B${i}`, false, box("warning"))]));
  const rules = deriveRules(bookStats(model, "cs"));
  assert.ok(rules.some((r) => r.id === "Uu5Bricks.InfoBlock:colorScheme" && r.value === "warning"));
  assert.ok(rules.some((r) => r.id === "outer" && r.value === "Uu5Bricks.Section"));
  const r = checkStyle({ model, lang: "cs", next: lsi(sec("Nový", true, box("positive"))) });
  assert.deepEqual(r.warnings.map((d) => d.id).sort(), ["Uu5Bricks.InfoBlock:colorScheme", "Uu5Bricks.Section:headerSeparator"]);
  assert.match(deviationText(r.warnings.find((d) => d.prop === undefined && d.id.endsWith("headerSeparator"))), /without this prop \(0 of 10\)/);
  // what the section had before is not reported again
  assert.equal(checkStyle({ model, lang: "cs", next: lsi(sec("Nový", true)), before: lsi(sec("Starý", true)), skip: "p0/s0" }).warnings.length, 0);
  // another component of the same kind than the book uses; a new component instead of an old one is fine
  assert.equal(checkStyle({ model, lang: "cs", next: lsi(`<uu5string/><UU5.Bricks.Section header="x"><p>a</p></UU5.Bricks.Section>`) }).warnings.some((d) => d.id === "family:UU5.Bricks.Section"), true);
  const old = bookOf(Array.from({ length: 5 }, () => [`<uu5string/><UU5.Bricks.Section header="x"><p>a</p></UU5.Bricks.Section>`]));
  assert.equal(checkStyle({ model: old, lang: "cs", next: lsi(sec("Nový")) }).warnings.length, 0);
  // where the book uses it
  assert.deepEqual(styleUsage(model, "cs", { tag: "Uu5Bricks.Section", prop: "headerSeparator" }).values, { "(none)": 10 });
});

test("a confirmed rule stops a change in the tools unless the agent gives a reason; an automatic one comes back as a deviation", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkstyle-"));
  try {
    await writeModel(dir, bookOf(Array.from({ length: 5 }, (_, i) => [sec(`A${i}`), sec(`B${i}`)])));
    const changes = createBookChanges();
    const journal = { group: "agent:t1", label: "Styl", by: { name: "A", agent: "Claude" } };
    const { tools } = createBookTools({ dir, lang: () => "cs", mutate: (op, ...a) => changes.agentMutate(dir, journal, op, ...a) });
    const call = async (name, args) => { const r = await tools.find((t) => t.name === name).handler(args, {}); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };
    const content = sec("Nový", true).replace("<uu5string/>", "");
    const added = await call("section_add", { page: "p0", content });
    assert.match(added.style.deviations[0], /headerSeparator/);
    assert.match(added.style.todo, /Unify/);
    assert.equal((await call("style_usage", { tag: "Uu5Bricks.Section", prop: "headerSeparator" })).values.true, 1);
    // the author confirms "without headerSeparator": the same change is refused, with a reason it goes through
    assert.ok((await call("style_rule_set", { id: "Uu5Bricks.Section:headerSeparator", status: "confirmed", value: "(none)" })).ok);
    assert.equal((await readStyleProfile(dir)).rules["Uu5Bricks.Section:headerSeparator"].status, "confirmed");
    assert.match((await call("section_add", { page: "p1", content })).error, /Not saved: it breaks the look/);
    const ok = await call("section_add", { page: "p1", content, styleException: "R-012: dílčí téma má oddělovač" });
    assert.equal(ok.style.exception, "R-012: dílčí téma má oddělovač");
    // turned off: not checked
    await setStyleRule(dir, { id: "Uu5Bricks.Section:headerSeparator" }, "off");
    assert.equal((await call("section_add", { page: "p2", content })).style, undefined);
    const profile = await call("style_profile", {});
    assert.ok(profile.rules.some((r) => r.id === "Uu5Bricks.Section:headerSeparator" && r.status === "off"));
    assert.equal((await readModel(dir)).page.p1.sectionOrderList.length, 3);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("the make-up of the pages: a new chapter lacks the parts the other chapters have; page_add tells it with the model's uu5strings", async () => {
  const row = `<uu5string/><UU5.Bricks.Row><UU5.Bricks.Column><UU5.Bricks.Card><UU5.Bricks.Rating value="3"/></UU5.Bricks.Card></UU5.Bricks.Column></UU5.Bricks.Row>`;
  const toc = `<uu5string/><UuContentKit.Bricks.BlockDefault><UuBookKit.Bricks.Contents subtree/></UuContentKit.Bricks.BlockDefault>`;
  const quiz = `<uu5string/><Uu5Bricks.Section header="Otázky"><Uu5Bricks.Panel header="1"><p>a</p></Uu5Bricks.Panel></Uu5Bricks.Section>`;
  const model = { book: { primaryLanguage: "cs", languages: ["cs"], name: { cs: "K" } }, structure: [], page: {}, section: {} };
  const add = (code, indent, list, desc = "<uu5string/><p>Perex</p>") => {
    model.structure.push({ code, indent, visible: true });
    model.page[code] = { code, name: { cs: code }, state: "active", desc, sectionOrderList: list.map((_, j) => `s${j}`) };
    list.forEach((c, j) => { model.section[`${code}/s${j}`] = { page: code, code: `s${j}`, content: lsi(c) }; });
  };
  for (const c of ["c1", "c2", "c3"]) { add(c, 0, [row, sec("Text"), toc]); add(`${c}a`, 1, [sec("A"), quiz]); add(`${c}b`, 1, [sec("B"), quiz]); }
  add("index", 0, [`<uu5string/><UuBookKit.References.CaptionIndex/>`, `<uu5string/><UuBookKit.References.CaptionIndex/>`]); // another kind of page
  add("new", 0, [sec("Nová")], "<uu5string/>");
  const { pagePatterns, pageGaps } = await import("../src/main/styleProfile.mjs");
  const [chapters, subpages] = pagePatterns(model, "cs");
  assert.deepEqual(chapters.slots.map((s) => `${s.kind}@${s.at}`), ["Row+Card+Rating@start", "Section@middle", "BlockDefault+Contents@end"]);
  assert.equal(chapters.perex, true);
  assert.deepEqual(chapters.pages, [{ code: "new", name: "new", missing: ["perex", "Row+Card+Rating", "BlockDefault+Contents"] }]); // not the index
  assert.equal(chapters.model, "c3");
  assert.deepEqual(subpages.slots.map((s) => s.kind), ["Section", "Section+Panel"]);
  const g = pageGaps(model, "cs", "new");
  assert.deepEqual(g.parts.map((p) => [p.kind, p.at, p.content]), [["Row+Card+Rating", "start", row], ["BlockDefault+Contents", "end", toc]]);
  assert.equal(pageGaps(model, "cs", "c1"), null);

  const dir = await mkdtemp(path.join(os.tmpdir(), "bkmake-"));
  try {
    await writeModel(dir, model);
    const changes = createBookChanges();
    const journal = { group: "agent:t1", label: "Skladba", by: { name: "A", agent: "Claude" } };
    const { tools } = createBookTools({ dir, lang: () => "cs", mutate: (op, ...a) => changes.agentMutate(dir, journal, op, ...a) });
    const call = async (name, args) => { const r = await tools.find((t) => t.name === name).handler(args, {}); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };
    const added = await call("page_add", { name: "Další kapitola", after: "new", sections: [sec("Text").replace("<uu5string/>", "")] });
    assert.deepEqual(added.pageMakeUp.missing, ["perex", "Row+Card+Rating", "BlockDefault+Contents"]);
    assert.equal(added.pageMakeUp.parts.length, 2);
    assert.match(added.pageMakeUp.todo, /without waiting to be asked/);
    // the second time only what is missing (the uu5strings are in page_makeup)
    const again = await call("section_add", { page: added.code, content: row.replace("<uu5string/>", ""), index: 0 });
    assert.deepEqual(again.pageMakeUp.missing, ["perex", "BlockDefault+Contents"]);
    assert.equal(again.pageMakeUp.parts, undefined);
    assert.equal((await call("page_makeup", { page: added.code })).parts.length, 1);
    await call("section_add", { page: added.code, content: toc.replace("<uu5string/>", "") });
    assert.equal((await call("page_update", { code: added.code, desc: "<p>Perex kapitoly</p>" })).pageMakeUp, undefined);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
