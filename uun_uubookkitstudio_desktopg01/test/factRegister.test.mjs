import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { sameValue, quantitiesOf, conflictsOf, recordFacts, readFacts, removeFacts, contradictionsIn, pageStates, factsForText, subjectWords } from "../src/main/factRegister.mjs";
import { turnFindings } from "../src/main/turnCheck.mjs";
import { writeModel } from "../src/main/bookStore.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";
import { createBookTools } from "../src/main/bookMcp.mjs";

const lsi = (c) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">${c}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
const para = (txt) => `<uu5string/><Uu5Bricks.Section header="Text"><Uu5RichTextBricks.Block uu5String="<uu5string/><p>${txt}</p>"/></Uu5Bricks.Section>`;
function bookOf(pages) {
  const model = { book: { primaryLanguage: "cs", languages: ["cs"], name: { cs: "K" } }, structure: [], page: {}, section: {} };
  for (const [code, texts] of Object.entries(pages)) {
    model.structure.push({ code, indent: 0, visible: true });
    model.page[code] = { code, name: { cs: `Stránka ${code}` }, state: "active", sectionOrderList: texts.map((_, j) => `s${j}`) };
    texts.forEach((x, j) => { model.section[`${code}/s${j}`] = { page: code, code: `s${j}`, content: lsi(para(x)) }; });
  }
  return model;
}

test("facts: values with units compared as quantities, Czech forms of the units, words of a subject", () => {
  assert.ok(sameValue("30 minut", "30 min"));
  assert.ok(sameValue("30 min", "1800 s"));
  assert.ok(sameValue("868 MHz", "868 000 kHz"));
  assert.ok(sameValue("LoRaWAN 1.0.4", "lorawan 1.0.4"));
  assert.ok(!sameValue("30 min", "15 min"));
  assert.ok(!sameValue("14 dBm", "14 dB"));
  assert.deepEqual(quantitiesOf("po 30 minutách, 5 a 6 zařízení").map((q) => [q.n, q.dim]), [[30, "time"], [5, null], [6, null]]);
  assert.deepEqual(subjectWords("Výchozí interval odesílání"), ["vycho", "inter", "odesi"]);
});

test("facts: the register refuses a second value of a subject, supersede replaces it and says which pages to fix", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkfacts-"));
  try {
    let r = await recordFacts(dir, "A", [{ subject: "Výchozí interval odesílání", value: "30 min", statement: "Výchozí interval je 30 minut." }, { subject: "verze LoRaWAN", value: "1.0.4" }]);
    assert.equal(r.saved.length, 2);
    r = await recordFacts(dir, "B", [{ subject: "výchozí interval odesílání", value: "15 min" }, { subject: "Výchozí interval odesílání!", value: "1800 s" }]);
    assert.equal(r.contradictions.length, 1);
    assert.equal(r.contradictions[0].book[0].page, "A");
    assert.equal(r.saved.length, 1); // the same value in seconds is no contradiction
    r = await recordFacts(dir, "C", [{ subject: "výchozí interval odesílání", value: "15 min" }], { supersede: true });
    assert.deepEqual(r.toFix.sort(), ["A", "B"]);
    const facts = await readFacts(dir);
    assert.deepEqual(facts.filter((f) => /interval/i.test(f.subject)).map((f) => [f.page, f.value]), [["C", "15 min"]]);
    // the same subject on the same page is replaced, not doubled
    await recordFacts(dir, "A", [{ subject: "verze LoRaWAN", value: "1.1" }]);
    assert.deepEqual((await readFacts(dir)).filter((f) => f.subject === "verze LoRaWAN").map((f) => f.value), ["1.1"]);
    assert.equal(await removeFacts(dir, [(await readFacts(dir))[0].id]), 1);
    assert.deepEqual(conflictsOf([{ id: 1, subject: "x", value: "1 m", page: "A" }, { id: 2, subject: "X", value: "2 m", page: "B" }]).map((c) => c.values.length), [2]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("facts: a sentence that gives a fact of another page another number; a fact its page no longer states", () => {
  const facts = [{ id: "f1", subject: "výchozí interval odesílání", value: "30 min", page: "A" }, { id: "f2", subject: "výrobce čipu", value: "Semtech", page: "A" }];
  const found = contradictionsIn("Výchozí interval odesílání zpráv je 15 minut. Jinde 30 minut.", facts, "B");
  assert.deepEqual(found.map((c) => [c.subject, c.found]), [["výchozí interval odesílání", "15 minut"]]);
  assert.deepEqual(contradictionsIn("Výchozí interval odesílání je půl hodiny, tj. 1800 s.", facts, "B"), []);
  assert.deepEqual(contradictionsIn("Výchozí interval odesílání je 15 minut.", facts, "A"), []); // its own page: that is the stale check
  assert.ok(pageStates("Čip vyrábí Semtech.", facts[1]));
  assert.ok(!pageStates("Interval je 15 minut.", facts[0]));
  assert.deepEqual(factsForText(facts, "Výchozí interval odesílání nastavíte…", "B").map((f) => f.id), ["f1"]);
});

test("facts: the write tools say a contradiction, page_get gives the facts of the page, the check after a request finds them", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkfacts-"));
  try {
    const model = bookOf({ A: ["Výchozí interval odesílání zpráv je 30 minut."], B: ["Úvod."] });
    await writeModel(dir, model);
    const changes = createBookChanges();
    const journal = { group: "agent:t1", label: "Fakta", by: { name: "A", agent: "Claude" } };
    let changed = 0;
    const { tools } = createBookTools({ dir, lang: () => "cs", mutate: (op, ...a) => changes.agentMutate(dir, journal, op, ...a), onFacts: () => { changed++; } });
    const call = async (name, args) => { const r = await tools.find((t) => t.name === name).handler(args, {}); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };
    assert.equal((await call("facts_list", {})).count, 0);
    assert.equal((await call("fact_record", { page: "A", facts: [{ subject: "výchozí interval odesílání", value: "30 min", statement: "Výchozí interval odesílání zpráv je 30 minut." }] })).saved, 1);
    assert.equal(changed, 1);
    const refused = await call("fact_record", { page: "B", facts: [{ subject: "Výchozí interval odesílání", value: "10 min" }] });
    assert.equal(refused.saved, 0);
    assert.equal(refused.contradictions.length, 1);
    const added = await call("section_add", { page: "B", content: para("Výchozí interval odesílání je 10 minut.").replace("<uu5string/>", "") });
    assert.match(added.facts.contradictions[0], /30 min on page A "Stránka A", here 10 minut/);
    assert.deepEqual((await call("page_get", { code: "B" })).bookFacts.map((f) => f.page), ["A"]);
    // the check after the request: the contradiction on B; and A changed so that it no longer says its fact
    const before = bookOf({ A: ["Výchozí interval odesílání zpráv je 30 minut."], B: ["Úvod."] });
    const after = bookOf({ A: ["Interval je nastavitelný."], B: ["Úvod.", "Výchozí interval odesílání je 10 minut."] });
    const facts = await readFacts(dir);
    const f = turnFindings({ before, after, lang: "cs", facts });
    assert.deepEqual(f.facts.map((x) => [x.page, x.kind]), [["A", "stale"], ["B", "contradiction"]]);
    // a new page of text with no fact recorded
    const longer = bookOf({ A: ["Výchozí interval odesílání zpráv je 30 minut."], B: ["Úvod."], C: ["Dlouhý text. ".repeat(60)] });
    assert.deepEqual(turnFindings({ before, after: longer, lang: "cs", facts }).facts.map((x) => [x.page, x.kind]), [["C", "unrecorded"]]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("facts: a page still states its fact in its recorded sentence, as a count in words, or in other word forms", () => {
  const count = { subject: "kontrolní body uplinku", value: "5", statement: "Tabulka 12 uvádí pět kontrolních bodů datové cesty.", page: "A" };
  assert.ok(pageStates("Úvod. Tabulka 12 uvádí pět kontrolních bodů datové cesty. Další text.", count), "the recorded sentence");
  assert.ok(pageStates("Cestu ověříte v pěti kontrolních bodech.", { ...count, statement: "" }), "a count written as a word");
  assert.ok(!pageStates("Cestu ověříte ve čtyřech kontrolních bodech.", { ...count, statement: "" }), "another count");
  assert.ok(!pageStates("Petr ověří cestu.", { ...count, statement: "" }), "a word that only starts like a count");
  const words = { subject: "odhad využití rádiového času", value: "doba vysílání a četnost zpráv", statement: "", page: "A" };
  assert.ok(pageStates("Z doby vysílání a četnosti zpráv odhadněte zatížení.", words), "other forms of the words");
  assert.ok(!pageStates("Zatížení odhadněte z výkonu vysílače.", words));
  assert.ok(!pageStates("Interval je 15 minut.", { subject: "interval", value: "30 min", statement: "Interval je 30 minut.", page: "A" }), "the sentence changed");
});
