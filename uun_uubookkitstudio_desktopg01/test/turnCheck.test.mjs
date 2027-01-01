import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { changedPages, turnFindings, findingsPrompt, findingsNote, addUsage, ruleAsking } from "../src/main/turnCheck.mjs";
import { writeModel, readModel } from "../src/main/bookStore.mjs";
import { createAgentSessions } from "../src/main/agentSession.mjs";

const lsi = (c) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">${c}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
const sec = (h, sep = false) => `<uu5string/><Uu5Bricks.Section header="${h}"${sep ? " headerSeparator" : ""}><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Text</p>"/></Uu5Bricks.Section>`;
const row = `<uu5string/><UU5.Bricks.Row><UU5.Bricks.Column><UU5.Bricks.Card><UU5.Bricks.Rating value="3"/></UU5.Bricks.Card></UU5.Bricks.Column></UU5.Bricks.Row>`;
const toc = `<uu5string/><UuContentKit.Bricks.BlockDefault><UuBookKit.Bricks.Contents subtree/></UuContentKit.Bricks.BlockDefault>`;

/** Three full chapters (cards, text, contents, a perex) and a fourth page `add` lets a test write. */
function book() {
  const model = { book: { primaryLanguage: "cs", languages: ["cs"], name: { cs: "K" } }, structure: [], page: {}, section: {} };
  const add = (code, list, desc = "<uu5string/><p>Perex</p>") => {
    model.structure.push({ code, indent: 0, visible: true });
    model.page[code] = { code, name: { cs: code }, state: "active", desc, sectionOrderList: list.map((_, j) => `s${j}`) };
    list.forEach((c, j) => { model.section[`${code}/s${j}`] = { page: code, code: `s${j}`, content: lsi(c) }; });
  };
  for (const c of ["c1", "c2", "c3", "c4", "c5"]) add(c, [row, sec(`Text ${c}`), sec(`Více ${c}`), toc]);
  return { model, add };
}
const clone = (x) => JSON.parse(JSON.stringify(x));

test("check after a request: the changed pages, deviations from the look and missing parts of the make-up", () => {
  const { model: before } = book();
  const { model: after, add } = book();
  add("new", [sec("Nová"), sec("Druhá", true)], "<uu5string/>");
  after.section["c2/s1"].content = lsi(sec("Text c2 upravený"));
  assert.deepEqual(changedPages(before, after), ["c2", "new"]);
  const f = turnFindings({ before, after, lang: "cs" });
  assert.deepEqual(f.makeUp.map((m) => [m.page, m.missing]), [["new", ["perex", "Row+Card+Rating", "BlockDefault+Contents"]]]);
  assert.equal(f.style.length, 1);
  assert.equal(f.style[0].page, "new");
  assert.match(f.style[0].lines[0], /headerSeparator/);
  assert.equal(f.count, 2);
  assert.match(findingsPrompt(f), /page new "new" \(chapter[^)]*\)\): perex, Row\+Card\+Rating, BlockDefault\+Contents — as on "c5"/);
  // a page where the agent gave a styleException is not held to the look (it said why), the make-up still counts
  assert.equal(turnFindings({ before, after, lang: "cs", excepted: new Set(["new"]) }).style.length, 0);
  // a page the author set apart is not held to the make-up
  assert.equal(turnFindings({ before, after, lang: "cs", settings: { pageSkip: ["new"] } }).makeUp.length, 0);
  assert.match(findingsNote(f, { fixing: true }), /1 odchylka|1 deviation/);
  assert.deepEqual(changedPages(after, clone(after)), []);
  assert.deepEqual(addUsage({ in: 1, out: 2, cacheRead: 0, cacheWrite: 0, models: { m: { in: 1, out: 2 } }, perRequest: true }, { in: 3, out: 4, cacheRead: 1, cacheWrite: 0, models: { m: { in: 3, out: 4 } }, perRequest: true }), { in: 4, out: 6, cacheRead: 1, cacheWrite: 0, models: { m: { in: 4, out: 6 } }, perRequest: true });
});

test("agent session: what the check finds goes back to the agent once; the chat gets the note and one result at the end", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkturn-"));
  try {
    const { model } = book();
    await writeModel(dir, model);
    const events = [], prompts = [];
    let round = 0;
    const makeClaude = ({ onEvent }) => ({
      async send(text) {
        prompts.push(text); round++;
        const m = await readModel(dir);
        if (round === 1) { // a new chapter of text only
          m.structure.push({ code: "new", indent: 0, visible: true });
          m.page.new = { code: "new", name: { cs: "Nová" }, state: "active", desc: "<uu5string/>", sectionOrderList: ["s0"] };
          m.section["new/s0"] = { page: "new", code: "s0", content: lsi(sec("Nová")) };
        } else { // the fix: cards and the contents, but no perex
          m.page.new.sectionOrderList = ["s1", "s0", "s2"];
          m.section["new/s1"] = { page: "new", code: "s1", content: lsi(row) };
          m.section["new/s2"] = { page: "new", code: "s2", content: lsi(toc) };
        }
        await writeModel(dir, m);
        await onEvent({ type: "text_delta", text: `kolo ${round}` });
        await onEvent({ type: "result", isError: false, text: "", usage: null });
      },
      stop() {},
    });
    const sessions = createAgentSessions({ changes: {}, root: os.tmpdir(), emit: (ch, p) => ch === "agent:event" && events.push(p.ev), makeClaude });
    await sessions.send(dir, { prompt: "Napiš další kapitolu" });
    assert.equal(prompts.length, 2);
    assert.match(prompts[1], /Check of the app/);
    assert.match(prompts[1], /Row\+Card\+Rating/);
    const kinds = events.map((e) => e.type);
    assert.deepEqual(kinds, ["text_delta", "note", "text_delta", "note", "result"]);
    assert.match(events[1].text, /Agent je teď sjednotí|unifying them now/);
    assert.match(events[3].text, /zůstalo|Left after/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("agent session: nothing to fix, or Plan mode: one round and the result as it came", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkturn-"));
  try {
    await writeModel(dir, book().model);
    const events = [];
    let rounds = 0;
    const makeClaude = ({ onEvent }) => ({ async send() { rounds++; await onEvent({ type: "result", isError: false, text: "", usage: null }); }, stop() {} });
    const sessions = createAgentSessions({ changes: {}, root: os.tmpdir(), emit: (ch, p) => ch === "agent:event" && events.push(p.ev), makeClaude });
    await sessions.send(dir, { prompt: "Jen se zeptám" });
    await sessions.send(dir, { prompt: "Plán", plan: true });
    assert.equal(rounds, 2);
    assert.deepEqual(events.map((e) => e.type), ["result", "result"]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("agent session: events with the session id, not awaited (as ClaudeAgent sends them), still end the request with one result", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkturn-"));
  try {
    await writeModel(dir, book().model);
    const events = [];
    const makeClaude = ({ onEvent }) => ({
      async send() {
        for (let i = 0; i < 200; i++) onEvent({ type: "text_delta", text: "x", sessionId: "s-1" });
        onEvent({ type: "result", isError: false, text: "", usage: null, sessionId: "s-1" });
      },
      stop() {},
    });
    const sessions = createAgentSessions({ changes: {}, root: os.tmpdir(), emit: (ch, p) => ch === "agent:event" && events.push(p.ev), makeClaude });
    await sessions.send(dir, { prompt: "Odpověz" });
    assert.equal(events.filter((e) => e.type === "text_delta").length, 200);
    assert.equal(events.at(-1).type, "result");
    assert.equal((await sessions.chats(dir)).current.sessionId, "s-1");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("check after a request: the pictures it put in or moved keep the rules of the book — a caption, where they come from, a reference by number", () => {
  const img = (file) => `<Uu5ImagingBricks.Image src=\\"app://studio/project-asset/k/${file}\\" alt=\\"x\\"/>`;
  const cap = (text, code) => `<UuBookKit.References.Caption type=\\"figure\\" content=\\"${text}\\" code=\\"${code}\\"/>`;
  const block = (inner) => `<uu5string/><Uu5Bricks.Section header="S" headerSeparator><Uu5RichTextBricks.Block uu5String="<uu5string/>${inner}"/></Uu5Bricks.Section>`;
  const { model: before, add: addBefore } = book();
  // the rest of the book: every picture has a caption with its origin, and the text refers to it by its number
  addBefore("p1", [block(`<p>Jak ukazuje obrázek 1, brána…</p>${img("a.png")}${cap("Brána. Zdroj: HARDWARIO.", "k1")}`)]);
  addBefore("p2", [block(`<p>Obrázek 2 ukazuje server.</p>${img("b.png")}${cap("Server. Zdroj: HARDWARIO.", "k2")}`)]);
  addBefore("p3", [block("<p>Text bez obrázku.</p>")]);
  const after = clone(before);
  // the request: a generated picture with a caption without its origin, not referred to; a downloaded one with no caption at all
  after.section["p3/s0"].content = lsi(block(`<p>Text bez obrázku.</p>${img("gen.png")}${cap("Hierarchie dashboardu", "k3")}<p>Další text.</p>${img("web.png")}`));
  const f = turnFindings({ before, after, lang: "cs", generated: new Set(["gen.png"]) });
  assert.equal(f.pictures.length, 1);
  const lines = f.pictures[0].lines.join("\n");
  assert.match(lines, /figure 3 "Hierarchie dashboardu".*generated.*caption/s);
  assert.match(lines, /figure 3.*not referred to by its number/s);
  assert.match(lines, /picture web\.png.*no caption/s);
  assert.match(findingsPrompt(f), /rules of the book/i);
  assert.match(findingsNote(f, { fixing: true }), /obrázk|picture/);
  // all of it right: nothing to fix
  after.section["p3/s0"].content = lsi(block(`<p>Text, obrázek 3 a obrázek 4.</p>${img("gen.png")}${cap("Hierarchie dashboardu. Zdroj: obrázek vytvořený umělou inteligencí.", "k3")}${img("web.png")}${cap("Stránka. Zdroj: HARDWARIO.", "k4")}`));
  assert.equal(turnFindings({ before, after, lang: "cs", generated: new Set(["gen.png"]) }).pictures.length, 0);
  // a book that does not caption its pictures is not held to it
  const plain = book(), plainAfter = book();
  plain.add("p3", [block("<p>Text.</p>")]); plainAfter.add("p3", [block(`<p>Text.</p>${img("web.png")}`)]);
  assert.equal(turnFindings({ before: plain.model, after: plainAfter.model, lang: "cs" }).pictures.length, 0);
});

test("check after a request: a rule of the book about pictures holds even where the rest of the book breaks it", () => {
  const img = (file) => `<Uu5ImagingBricks.Image src=\\"app://studio/project-asset/k/${file}\\" alt=\\"x\\"/>`;
  const cap = (text, code) => `<UuBookKit.References.Caption type=\\"figure\\" content=\\"${text}\\" code=\\"${code}\\"/>`;
  const block = (inner) => `<uu5string/><Uu5Bricks.Section header="S" headerSeparator><Uu5RichTextBricks.Block uu5String="<uu5string/>${inner}"/></Uu5Bricks.Section>`;
  const rules = "## Vzhled\n\n- G-001 Každý obrázek opatři číslovaným titulkem a v textu na něj odkazuj jeho číslem.\n- G-002 U každého obrázku uveď v titulku jeho původ ve tvaru „Zdroj: …“.\n";
  assert.equal(ruleAsking(rules, "caption"), "G-001");
  assert.equal(ruleAsking(rules, "reference"), "G-001");
  assert.equal(ruleAsking(rules, "source"), "G-002");
  assert.equal(ruleAsking("- R-001 Kniha je pro studenty.", "source"), null);
  const { model: before, add } = book();
  add("p1", [block(`<p>Text.</p>${img("a.png")}${cap("Brána", "k1")}`)]); // the book itself keeps neither
  const after = clone(before);
  after.section["p1/s0"].content = lsi(block(`<p>Jiný text.</p>${img("a.png")}${cap("Brána", "k1")}${img("new.png")}${cap("Nový", "k2")}`));
  const lines = turnFindings({ before, after, lang: "cs", rules }).pictures.flatMap((p) => p.lines).join("\n");
  assert.match(lines, /figure 2 "Nový" does not say where it comes from \(rule G-002\)/);
  assert.match(lines, /figure 1 "Brána" is not referred to by its number.*\(rule G-001\)/);
  assert.match(lines, /figure 2 "Nový" is not referred to/);
  assert.doesNotMatch(lines, /figure 1 "Brána" does not say where/); // not new: its origin is not guessed
  assert.equal(turnFindings({ before, after, lang: "cs" }).pictures.length, 0); // no rule, no practice: nothing
});

test("agent session: a request that changed content is followed by the review of the rules (when the book has rules; not in Economy)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkturn-"));
  const root = await mkdtemp(path.join(os.tmpdir(), "bkroot-"));
  try {
    await writeModel(dir, book().model);
    const run = async ({ economy = false, rules = true } = {}) => {
      const { writeFile } = await import("node:fs/promises");
      await writeFile(path.join(dir, "rules.md"), rules ? "# Pravidla knihy\n\n## Vzhled\n\n- R-001 Cvičení odliš neutrálním informačním blokem.\n" : "# Pravidla knihy\n");
      const prompts = [], events = [], efforts = [];
      let round = 0;
      const makeClaude = ({ onEvent }) => ({
        async send(text, model, o) {
          prompts.push(text); efforts.push(o.effort);
          if (++round === 1) { const m = await readModel(dir); m.section["c2/s1"].content = lsi(sec(`Text c2 ${Math.random()}`)); await writeModel(dir, m); }
          await onEvent({ type: "result", isError: false, text: "", usage: null });
        },
        stop() {},
      });
      const sessions = createAgentSessions({ changes: {}, root, emit: (ch, p) => ch === "agent:event" && events.push(p.ev), makeClaude });
      await sessions.send(dir, { prompt: "Uprav text", economy, effort: "high" });
      return { prompts, events, efforts };
    };
    const a = await run();
    assert.equal(a.prompts.length, 2);
    assert.deepEqual(a.efforts, ["high", "high"]); // the round of the check thinks as hard as the request
    assert.match(a.prompts[1], /the rules of the book/);
    assert.match(a.prompts[1], /page c2 "c2": s1/);
    assert.deepEqual(a.events.map((e) => e.type), ["note", "result"]);
    assert.match(a.events[0].text, /Kontrola pravidel|Rules check/);
    assert.equal((await run({ economy: true })).prompts.length, 1);
    assert.equal((await run({ rules: false })).prompts.length, 1);
  } finally { await rm(dir, { recursive: true, force: true }); await rm(root, { recursive: true, force: true }); }
});

test("prompt: the brief for a resumed Codex conversation keeps the rules, the mode and what is open, and is much shorter", async () => {
  const { bookAgentPrompt, bookAgentBrief } = await import("../src/main/agentPrompt.mjs");
  const a = { bookName: "K", rules: "## Vzhled\n\n- R-001 Pravidlo knihy.", globalRules: "- G-001 Pravidlo všech knih.", context: "stránka X", plan: false };
  const full = bookAgentPrompt(a), brief = bookAgentBrief(a);
  for (const x of ["R-001 Pravidlo knihy", "G-001 Pravidlo všech knih", "stránka X", "MODE NOW: Agent", "APPLYING THE RULES", "RECORDING RULES"]) { assert.ok(full.includes(x), x); assert.ok(brief.includes(x), x); }
  assert.ok(brief.length * 4 < full.length);
  assert.match(bookAgentBrief({ ...a, plan: true }), /book-plan/);
});

test("check after a request: captions of a type the book does not have, numbers written by hand, code samples the book captions", () => {
  const code = (v) => `<Uu5CodeKitBricks.Code codeStyle=\\"js\\" value=\\"${v}\\"/>`;
  const cap = (type, text, k) => `<UuBookKit.References.Caption type=\\"${type}\\" content=\\"${text}\\" code=\\"${k}\\"/>`;
  const block = (inner) => `<uu5string/><Uu5RichTextBricks.Block uu5String="<uu5string/>${inner}"/>`;
  const { model: before, add } = book();
  before.book.captionTypes = { figure: { cs: "Obrázek" }, code: { cs: "Ukázka kódu" } };
  add("p1", [block(`<p>Text</p>${code("a")}${cap("code", "Server", "k1")}`)]);
  add("p2", [block(`<p>Text</p>${code("b")}${cap("code", "Klient", "k2")}`)]);
  add("p3", [block("<p>Text.</p>")]);
  const after = clone(before);
  after.section["p3/s0"].content = lsi(block(`<p>Ukázka 3: Konfigurace</p>${code("c")}<p>Dál.</p>${code("d")}${cap("listing", "Ukázka kódu 4: Klient", "k4")}`));
  const lines = turnFindings({ before, after, lang: "cs" }).pictures.flatMap((p) => p.lines).join("\n");
  assert.match(lines, /type "listing", which the book does not have.*caption_type_set/);
  assert.match(lines, /"Ukázka 3:…" is a number written by hand/);
  assert.match(lines, /caption "Ukázka kódu 4:…" has its number written by hand/);
  assert.match(lines, /code sample 1.*no caption.*type="code"/s);
  // right: captions of the type of the book, no hand numbers
  after.section["p3/s0"].content = lsi(block(`<p>Konfigurace:</p>${code("c")}${cap("code", "Konfigurace", "k3")}<p>Dál.</p>${code("d")}${cap("code", "Klient", "k4")}`));
  assert.equal(turnFindings({ before, after, lang: "cs" }).pictures.length, 0);
});

test("check after a request: the first captions of a new type need their list in an index that lists the types one by one", () => {
  const code = `<Uu5CodeKitBricks.Code codeStyle=\\"js\\" value=\\"a\\"/>`;
  const capCode = `<UuBookKit.References.Caption type=\\"code\\" content=\\"Server\\" code=\\"k1\\"/>`;
  const block = (inner) => `<uu5string/><Uu5RichTextBricks.Block uu5String="<uu5string/>${inner}"/>`;
  const { model: before, add } = book();
  add("p1", [block("<p>Text.</p>")]);
  add("idx", ['<uu5string/><UuBookKit.References.CaptionIndex type="figure"/>', '<uu5string/><UuBookKit.References.CaptionIndex type="table"/>']);
  const after = clone(before);
  after.book.captionTypes = { figure: { cs: "Obrázek" }, table: { cs: "Tabulka" }, code: { cs: "Ukázka kódu" } };
  after.section["p1/s0"].content = lsi(block(`<p>Text.</p>${code}${capCode}`));
  const f = turnFindings({ before, after, lang: "cs" }).pictures.find((p) => p.page === "idx");
  assert.equal(f?.section, "s1");
  assert.match(f.lines.join("\n"), /no list of "code" \(Ukázka kódu, 1 caption\).*CaptionIndex type="code"/);
  // with the list of the type, or an index of all types: nothing
  after.page.idx.sectionOrderList.push("s2");
  after.section["idx/s2"] = { page: "idx", code: "s2", content: lsi('<uu5string/><UuBookKit.References.CaptionIndex type="code"/>') };
  assert.equal(turnFindings({ before, after, lang: "cs" }).pictures.filter((p) => p.page === "idx").length, 0);
});

test("check after a request: a deprecated Uu5Bricks.InfoBlock or a header on a HighlightedBox it added, even on a page with a styleException", () => {
  const text = `<Uu5RichTextBricks.Block uu5String="<uu5string/><p>Text.</p>"/>`;
  const box = (tag, extra = "") => `<${tag} colorScheme="important"${extra}><Uu5RichTextBricks.Block uu5String="<uu5string/><p><strong>Pozor:</strong> x</p>"/></${tag}>`;
  const { model: before, add } = book();
  add("p1", [`<uu5string/>${text}${box("Uu5Bricks.InfoBlock")}`]); // the book has one already: left as it is
  const after = clone(before);
  after.section["p1/s0"].content = lsi(`${text}${box("Uu5Bricks.InfoBlock")}<p>x</p>${box("Uu5Bricks.InfoBlock", ' header="Pozor"')}`);
  const f = turnFindings({ before, after, lang: "cs", excepted: new Set(["p1"]) });
  assert.equal(f.style.length, 1);
  assert.match(f.style[0].lines.join("\n"), /Uu5Bricks\.InfoBlock is deprecated.*Uu5Bricks\.HighlightedBox/);
  assert.match(findingsPrompt(f), /deprecated/);
  after.section["p1/s0"].content = lsi(`${text}${box("Uu5Bricks.InfoBlock")}${box("Uu5Bricks.HighlightedBox", ' header="Pozor"')}`);
  assert.match(turnFindings({ before, after, lang: "cs" }).style.flatMap((s) => s.lines).join("\n"), /HighlightedBox has no header/);
  after.section["p1/s0"].content = lsi(`${text}${box("Uu5Bricks.InfoBlock")}${box("Uu5Bricks.HighlightedBox")}`);
  assert.equal(turnFindings({ before, after, lang: "cs" }).style.length, 0);
});
