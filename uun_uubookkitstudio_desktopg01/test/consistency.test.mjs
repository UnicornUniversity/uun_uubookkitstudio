import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { rewriteProps, usesOf } from "../src/main/styleProfile.mjs";
import { consistencyReport, unifyLook, termIssues, lookIssues } from "../src/main/consistency.mjs";
import { writeModel, readModel } from "../src/main/bookStore.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";

const lsi = (c) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">${c}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
const sec = (h, extra = "", txt = "Text") => `<uu5string/><Uu5Bricks.Section header="${h}"${extra}><Uu5RichTextBricks.Block uu5String="<uu5string/><p>${txt}</p>"/></Uu5Bricks.Section>`;
function bookOf(pages) {
  const model = { book: { primaryLanguage: "cs", languages: ["cs"], name: { cs: "K" } }, structure: [], page: {}, section: {} };
  pages.forEach(([name, list], i) => {
    const code = `p${i}`;
    model.structure.push({ code, indent: 0, visible: true });
    model.page[code] = { code, name: { cs: name }, state: "active", sectionOrderList: list.map((_, j) => `s${j}`) };
    list.forEach((c, j) => { model.section[`${code}/s${j}`] = { page: code, code: `s${j}`, content: lsi(c) }; });
  });
  return model;
}

test("rewriteProps: a prop set, changed or taken away, in nested uu5strings too; nothing else changes", () => {
  const t = lsi(`<Uu5Bricks.Section header="A" headerSeparator><Uu5RichTextBricks.Block uu5String="<uu5string/><Uu5Bricks.Section header=\\"B\\" level=\\"3\\"><p>x</p></Uu5Bricks.Section>"/><Uu5Bricks.InfoBlock colorScheme="red"/></Uu5Bricks.Section>`);
  const out = rewriteProps(t, [
    { key: "Uu5Bricks.Section", prop: "headerSeparator", value: null },
    { key: "Uu5Bricks.Section@1", prop: "level", value: "4" },
    { key: "Uu5Bricks.Section@1", prop: "card", value: "true" },
    { key: "Uu5Bricks.InfoBlock", prop: "colorScheme", value: "warning" },
  ]);
  assert.deepEqual(usesOf(out).map((u) => [u.tag, u.depth, u.props]), [
    ["Uu5Bricks.Section", 0, {}], ["Uu5RichTextBricks.Block", 0, {}], ["Uu5Bricks.Section", 1, { level: "4", card: "true" }], ["Uu5Bricks.InfoBlock", 0, { colorScheme: "warning" }],
  ]);
  assert.match(out, /header="A">/);
  assert.equal(rewriteProps(t, []), t);
  assert.equal(rewriteProps(t, [{ key: "Uu5Bricks.InfoBlock", prop: "colorScheme", value: "red" }]), t);
});

test("the look of the book: deviations found over the whole book, the props unified in code with one step of undo", async () => {
  const pages = [];
  for (let i = 0; i < 6; i++) pages.push([`Kapitola ${i}`, [sec(`A${i}`), sec(`B${i}`)]]);
  pages.push(["Odlišná", [sec("X", " headerSeparator"), sec("Y")]]);
  pages.push(["Zdroje", [sec("Z", " headerSeparator")]]); // the sources: a page of its own kind
  const model = bookOf(pages);
  const issues = lookIssues(model, "cs");
  assert.deepEqual(issues.map((x) => [x.page, x.section]), [["p6", "s0"]]);
  const list = unifyLook(model, "cs");
  assert.equal(list.length, 1);
  assert.doesNotMatch(list[0].content, /headerSeparator/);
  assert.deepEqual(unifyLook(model, "cs", undefined, ["nothing"]), []);
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkcons-"));
  try {
    await writeModel(dir, model);
    const changes = createBookChanges();
    await changes.mutate(dir, "updateSections", list);
    assert.doesNotMatch((await readModel(dir)).section["p6/s0"].content, /headerSeparator/);
    assert.match((await readModel(dir)).section["p7/s0"].content, /headerSeparator/);
    await changes.history.undo?.(dir);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("terms: an inner capital or a hyphen written two ways, the glossary term next to its translation; headings and addresses are fine", () => {
  const texts = [
    ["a", "Kód je na GitHub. Repozitář GitHub. Další GitHub."],
    ["b", "Otevřete github a e-mail. Podívejte se na github.com/x a soubor src/github."],
    ["c", "Pošlete email. Service-Oriented architektura a service-oriented přístup. LORAWAN v nadpisu a LoRaWAN v textu."],
    ["d", "Brána přijímá rámce; gateway je jiné slovo pro bránu. Brány jsou dvě."],
  ];
  const found = termIssues(texts, [{ id: "g1", text: { cs: "brána", en: "gateway" } }], "cs");
  const show = found.map((x) => `${x.kind}:${x.forms.map((f) => `${f.form}${f.count}`).join("/")}`);
  assert.ok(show.includes("case:GitHub3/github1"), show.join(" "));
  assert.ok(show.includes("hyphen:e-mail1/email1"), show.join(" "));
  assert.ok(show.some((s) => s.startsWith("glossary:brána")), show.join(" "));
  assert.ok(!show.some((s) => /service-oriented/i.test(s)), show.join(" "));
  assert.equal(found.find((x) => x.forms[0].form === "GitHub").preferred, "GitHub");
});

test("the report: counts by page for the marks in the tree, facts and make-up included", () => {
  const pages = [];
  for (let i = 0; i < 6; i++) pages.push([`Kapitola ${i}`, [sec(`A${i}`, "", "Používáme GitHub."), sec(`B${i}`)]]);
  pages.push(["Odlišná", [sec("X", " headerSeparator", "Používáme github.")]]);
  const model = bookOf(pages);
  const facts = [{ id: "f1", subject: "interval", value: "30 min", page: "p0" }, { id: "f2", subject: "Interval", value: "15 min", page: "p1" }];
  const r = consistencyReport(model, "cs", { facts });
  assert.equal(r.look.deviations, 1);
  assert.equal(r.look.fixable, 1);
  assert.equal(r.look.rules[0].sections, 1);
  assert.equal(r.facts.conflicts.length, 1);
  assert.equal(r.facts.stale.length, 2); // neither page says its interval
  assert.equal(r.terms.length, 1);
  assert.deepEqual(r.pages.p6, { look: 1, makeUp: 0, facts: 0, terms: 1 });
  assert.equal(r.pages.p0.facts, 2);
  assert.equal(r.count, 1 + 0 + 1 + 2 + 1);
});
