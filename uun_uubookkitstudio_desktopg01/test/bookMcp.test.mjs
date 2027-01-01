import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readJournal } from "@uun/uustudio-core/journal";
import { normalizeRemote } from "../src/main/bookModel/normalize.mjs";
import { readModel, writeModel } from "../src/main/bookStore.mjs";
import { createBookChanges } from "../src/main/bookChanges.mjs";
import { createBookTools, replaceOnce } from "../src/main/bookMcp.mjs";
import { readStyleProfile } from "../src/main/styleProfile.mjs";
import { lsiGet } from "../src/renderer/src/lsi.js";
import { workspace, structure, pages } from "./fixtures/book.mjs";

async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkmcp-"));
  await writeModel(dir, normalizeRemote({ workspace, structure, pages: Object.values(pages) }).model);
  const changes = createBookChanges();
  const events = [];
  const journal = { group: "agent:t1", label: "Napiš kapitolu", by: { name: "A", agent: "Claude" } };
  const { tools } = createBookTools({ dir, lang: () => "cs", mutate: (op, ...a) => changes.agentMutate(dir, journal, op, ...a) });
  const call = async (name, args = {}) => {
    const r = await tools.find((t) => t.name === name).handler(args, {});
    const body = r.content[0].text;
    if (r.isError) return { error: body };
    try { return JSON.parse(body); } catch { return body; }
  };
  return { dir, call, events, done: () => rm(dir, { recursive: true, force: true }) };
}

test("book-studio: outline, add a page with sections, edit, states, one journal entry per request", async () => {
  const { dir, call, done } = await setup();
  try {
    const o = await call("book_outline");
    assert.equal(o.book.editingLanguage, "cs");
    assert.deepEqual(o.pages.map((p) => p.code), ["home", "56486211", "49289762", "18037430"]);
    const a = await call("page_add", { name: "Vrstvy", after: "56486211", sections: ["<uu5string/><p>První</p>", "<p>Druhá</p>"] });
    assert.ok(a.code.startsWith("local:"), JSON.stringify(a));
    let m = await readModel(dir);
    // after the page and its subpage, at the same depth
    assert.deepEqual(m.structure.map((s) => `${s.code}:${s.indent}`).slice(1, 4), ["56486211:0", "49289762:1", `${a.code}:0`]);
    const secs = m.page[a.code].sectionOrderList;
    assert.equal(secs.length, 2);
    assert.equal(lsiGet(m.section[`${a.code}/${secs[1]}`].content, "cs"), "<uu5string/><p>Druhá</p>");
    // search / replace, and a broken edit is refused
    assert.equal((await call("section_update", { page: a.code, code: secs[0], search: "První", replace: "Úvodní" })).ok, true);
    assert.match((await call("section_update", { page: a.code, code: secs[0], search: "<p>", replace: "<Uu5Bricks.Section><p>" })).error, /breaks the uu5string/);
    assert.match((await call("section_update", { page: a.code, code: secs[0], search: "nic" })).error, /not found/);
    // content of one language
    await call("section_update", { page: a.code, code: secs[1], content: "<p>Nová</p>" });
    m = await readModel(dir);
    assert.equal(lsiGet(m.section[`${a.code}/${secs[1]}`].content, "cs"), "<uu5string/><p>Nová</p>");
    // states with subpages, only from a state
    const s = await call("state_set", { codes: ["56486211"], state: "closed", withSubpages: true });
    assert.equal(s.pages, 2);
    // a diagram as a new section
    const d = await call("diagram_set", { page: a.code, mermaid: "flowchart LR\n  A[Klient] --> B[(Databáze)]" });
    assert.equal(d.diagram.nodes, 2);
    assert.match((await readModel(dir)).section[`${a.code}/${d.code}`].content, /UuBml\.Draw\.Diagram/);
    const sg = await call("section_get", { page: a.code, code: secs[0] });
    assert.deepEqual(sg.texts, [{ kind: "plain", path: "p", text: "Úvodní" }]); // a text right in <p>
    assert.match(sg.content, /Úvodní/);
    const j = (await readJournal(dir)).entries;
    assert.equal(new Set(j.filter((e) => e.source === "agent").map((e) => e.group)).size, 1);
    assert.equal(replaceOnce("aXbXc", "b", "B"), "aXBXc");
    assert.throws(() => replaceOnce("aXbXc", "X", ""), /more than once/);
  } finally { await done(); }
});

test("look_add: a sample book from a link for rules of the look (only with the app's reader), url or book", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkmcp-look-"));
  try {
    const got = [];
    const { tools } = createBookTools({ dir, mutate: async () => ({}), lookFromBook: async (from) => { got.push(from); return { id: "look1", title: "Vzor", pages: 3 }; } });
    const look = tools.find((t) => t.name === "look_add");
    const r = await look.handler({ url: "https://uuapp.plus4u.net/uu-bookkit-maing01/0123456789abcdef0123456789abcdef/" }, {});
    assert.equal(JSON.parse(r.content[0].text).id, "look1");
    assert.deepEqual(got, [{ url: "https://uuapp.plus4u.net/uu-bookkit-maing01/0123456789abcdef0123456789abcdef/" }]);
    assert.ok((await look.handler({}, {})).isError);
    assert.equal(createBookTools({ dir, mutate: async () => ({}) }).tools.some((t) => t.name === "look_add"), false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("book-studio: the description, the intro and About the book, per language", async () => {
  const { dir, call, done } = await setup();
  try {
    await call("book_languages_set", { languages: ["en", "cs"], primary: "en" });
    const before = await call("book_about_get");
    assert.deepEqual(before.languages, ["en", "cs"]);
    const r = await call("book_text_set", { text: "intro", lang: "en", content: '<uu5string/><Uu5Bricks.Section header="What is this book about?"><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Backends.</p>"/></Uu5Bricks.Section>' });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.stillMissing, ["cs"]);
    assert.equal((await call("book_text_set", { text: "intro", lang: "cs", content: '<Uu5Bricks.Section header="O čem kniha je?"><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Backendy.</p>"/></Uu5Bricks.Section>' })).stillMissing, undefined);
    assert.match((await call("book_text_set", { text: "desc", content: "<div>x</div>" })).error, /HTML|uu5string/);
    assert.equal((await call("book_info_set", { copyright: { en: "© 2026 Unicorn", cs: "© 2026 Unicorn" }, isbn: "978-0-306-40615-7" })).ok, true);
    const about = await call("book_about_get");
    assert.deepEqual(about.intro.missing, []);
    assert.match(about.intro.text.cs, /Backendy/);
    assert.equal(about.isbn, "978-0-306-40615-7");
    const m = await readModel(dir);
    assert.match(lsiGet(m.book.intro, "en"), /Backends/);
  } finally { await done(); }
});

test("book-studio: the button for feedback on About the book — book_feedback_set sets its uuFls, book_text_set keeps the button", async () => {
  const { dir, call, done } = await setup();
  try {
    const fls = "https://uuapp.plus4u.net/uu-flsg01-main/d47941b081bd466c82e3f16959eb13d4";
    const m = await readModel(dir);
    m.book = { ...m.book, languages: ["cs"], primaryLanguage: "cs", aboutDesc: `<uu5string/><Uu5Bricks.Div className="center"><UuFls.Bricks.CreateIssueButton buttonName="Nahlásit požadavek" borderRadius="25px" productCode="support/old" flsBaseUri="${fls}"/></Uu5Bricks.Div>` };
    await writeModel(dir, m);
    assert.deepEqual((await call("book_about_get")).feedback, { flsBaseUri: fls, productCode: "support/old" });
    const r = await call("book_feedback_set", { flsBaseUri: fls + "/userGate/welcome", productCode: "support/bkwiotnp" });
    assert.deepEqual(r.feedback, { flsBaseUri: fls, productCode: "support/bkwiotnp" });
    assert.match((await call("book_feedback_set", { flsBaseUri: "https://example.com", productCode: "support/x" })).error, /uuFls is not valid/);
    // a text without the button, or with another uuFls in it, is not saved
    assert.match((await call("book_text_set", { text: "aboutDesc", content: '<Uu5RichTextBricks.Block uu5String="<uu5string/><p>Kniha.</p>"/>' })).error, /lost its button/);
    const btn = `<UuFls.Bricks.CreateIssueButton buttonName="Nahlásit požadavek" borderRadius="25px" productCode="support/bkwiotnp" flsBaseUri="${fls}"/>`;
    assert.match((await call("book_text_set", { text: "aboutDesc", content: `<Uu5RichTextBricks.Block uu5String="<uu5string/><p>Kniha.</p>"/>${btn.replace("bkwiotnp", "other")}` })).error, /book_feedback_set/);
    // the text around the button, as uuBookKit books have it
    assert.equal((await call("book_text_set", { text: "aboutDesc", content: `<Uu5RichTextBricks.Block uu5String="<uu5string/><p>Kniha.</p><p></p><p>Připomínky pošlete tlačítkem Nahlásit požadavek.</p>"/>${btn}` })).ok, true);
    const after = (await readModel(dir)).book.aboutDesc;
    assert.match(after, /<p>Kniha\.<\/p>/);
    assert.match(after, /productCode="support\/bkwiotnp"/);
  } finally { await done(); }
});

test("book-studio: style_exception_set records a section as an exception from a rule of the look, with the reason, and takes it away", async () => {
  const { dir, call, done } = await setup();
  try {
    const m = await readModel(dir);
    const lsi = (c) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">${c}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
    const pg = m.structure[0].code, section = m.page[pg].sectionOrderList[0], key = `${pg}/${section}`;
    // a book where every section but one is a Uu5Bricks.Section: the rule "outer" with one place that differs
    for (const k of Object.keys(m.section)) m.section[k].content = lsi(`<uu5string/><Uu5Bricks.Section header="H"><p>t</p></Uu5Bricks.Section>`);
    for (const c of ["x1", "x2", "x3", "x4"]) { m.page[pg].sectionOrderList.push(c); m.section[`${pg}/${c}`] = { page: pg, code: c, content: lsi(`<uu5string/><Uu5Bricks.Section header="${c}"><p>t</p></Uu5Bricks.Section>`) }; }
    m.section[key].content = lsi(`<uu5string/><UU5.Bricks.Row><UU5.Bricks.Column><p>a</p></UU5.Bricks.Column></UU5.Bricks.Row>`);
    await writeModel(dir, m);
    assert.match((await call("style_exception_set", { id: "no:such", page: pg, section, reason: "R-001" })).error, /No rule/);
    assert.match((await call("style_exception_set", { id: "outer", page: pg, section: "nope", reason: "R-001" })).error, /No section/);
    const rule = (await call("style_profile")).rules.find((x) => x.id === "outer");
    assert.equal(rule.differ, 1);
    const r = await call("style_exception_set", { id: rule.id, page: pg, section, reason: "R-005: řádek karet" });
    assert.equal(r.exception, "R-005: řádek karet");
    assert.deepEqual((await readStyleProfile(dir)).allowed, { [rule.id]: { [key]: "R-005: řádek karet" } });
    assert.equal((await call("style_profile")).rules.find((x) => x.id === "outer").differ, 0);
    await call("style_exception_set", { id: rule.id, page: pg, section });
    assert.deepEqual((await readStyleProfile(dir)).allowed, {});
  } finally { await done(); }
});

test("book-studio: caption_type_set adds a type of captions (one journal entry), caption_types lists it with its captions", async () => {
  const { dir, call, done } = await setup();
  try {
    assert.deepEqual((await call("caption_types")).types.map((x) => x.code), ["figure", "table", "diagram"]);
    const r = await call("caption_type_set", { code: "code", name: { en: "Code sample" } });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual((await readModel(dir)).book.captionTypes.code, { en: "Code sample" });
    assert.match((await call("caption_type_set", { code: "x", name: { en: "X" } })).error, /3 to 64/);
    const t = (await call("caption_types")).types.find((x) => x.code === "code");
    assert.deepEqual(t, { code: "code", name: { en: "Code sample" }, captions: 0 });
    assert.ok((await call("book_outline")).book.captionTypes.code);
    const j = (await readJournal(dir)).entries;
    assert.equal(j.filter((e) => e.group === "agent:t1").length, 1);
    assert.equal((await call("caption_type_set", { code: "code", remove: true })).ok, true);
  } finally { await done(); }
});

test("logo_set: a generated picture is read from the project (its path is relative to it) and becomes the picture of the logo", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bklogo-"));
  try {
    await mkdir(path.join(dir, "assets"), { recursive: true });
    await writeFile(path.join(dir, "book.json"), JSON.stringify({ name: { cs: "Kniha" }, languages: ["cs"], primaryLanguage: "cs" }));
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const images = { generate: async (d) => { await writeFile(path.join(d, "assets", "l.png"), png); return { file: "assets/l.png" }; } };
    const { tools } = createBookTools({ dir, mutate: async () => ({}), images });
    const r = await tools.find((t) => t.name === "logo_set").handler({ picture: { prompt: "an antenna" } }, {});
    assert.ok(!r.isError, r.content?.[0]?.text);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("files of the materials can be seen: source_pages, source_page_view give pictures, source_figure_insert takes one over with its origin", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkmcp-mat-"));
  try {
    await writeModel(dir, normalizeRemote({ workspace, structure, pages: Object.values(pages) }).model);
    await mkdir(path.join(dir, "sources"), { recursive: true });
    await writeFile(path.join(dir, "sources", "sources.json"), JSON.stringify([{ id: "s1", kind: "file", title: "Workshop 1.pdf", file: "files/w.pdf" }, { id: "s2", kind: "file", title: "a.md", file: "files/a.md" }]));
    const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"), asked = [];
    const materialPages = {
      index: async () => ({ title: "Workshop 1.pdf", unit: "page", pages: [{ page: 1, title: "Úvod", shapes: 0, pictures: [] }, { page: 2, title: "IoT Ekosystém", shapes: 12, pictures: [{ box: { x: 26, y: 20, width: 49, height: 59 } }] }] }),
      look: async (_d, id, figure, { crop }) => { asked.push([id, figure, crop]); if (figure === "p9") throw new Error("The material has no page 9"); return { file: `/x/${figure}.jpg`, type: "image/jpeg", data: Buffer.from("jpg"), name: "IoT Ekosystém", missing: [] }; },
      take: async (_d, id, figure, { crop }) => { asked.push([id, figure, crop]); return { data: PNG, type: "image/png", page: 2, name: "IoT Ekosystém", title: "Workshop 1.pdf", unit: "page", missing: [] }; },
    };
    const changes = createBookChanges(), journal = { group: "agent:m1", label: "Převezmi schéma", by: { name: "A", agent: "Claude" } };
    const { tools } = createBookTools({ dir, lang: () => "cs", materialPages, mutate: (op, ...a) => changes.agentMutate(dir, journal, op, ...a) });
    const run = (name, args) => tools.find((t) => t.name === name).handler(args, {});
    const list = JSON.parse((await run("sources_list", {})).content[0].text);
    assert.match(list[0].see, /source_page_view/);
    assert.equal(list[1].see, undefined);
    const index = (await run("source_pages", { id: "s1" })).content[0].text;
    assert.match(index, /p2 IoT Ekosystém \| pictures: p2\.1 \(x 26, y 20, 49 × 59 %\) \| drawn: 12 lines and shapes/);
    assert.match((await run("source_figures", { id: "s1" })).content[0].text, /source_page_view[\s\S]*p2 IoT Ekosystém/);
    // the picture itself goes to the model (Claude and Codex read the same MCP content), a wrong page does not take the others away
    const seen = await run("source_page_view", { id: "s1", figures: ["p2", "p9"] });
    assert.deepEqual(seen.content.map((c) => c.type), ["text", "image"]);
    assert.equal(seen.content[1].mimeType, "image/jpeg");
    assert.match(seen.content[0].text, /no page 9/);
    assert.ok((await run("source_page_view", { id: "s1", figures: ["p9"] })).isError);
    const crop = { x: 25, y: 19, width: 50, height: 61 };
    const r = JSON.parse((await run("source_figure_insert", { id: "s1", figure: "p2", crop, page: "56486211" })).content[0].text);
    assert.equal(r.origin, "Workshop 1.pdf, strana 2");
    assert.deepEqual(asked.at(-1), ["s1", "p2", crop]);
    const content = (await readModel(dir)).section[`56486211/${r.code}`].content;
    assert.match(content, /<Uu5ImagingBricks\.Image src="app:\/\/studio\/project-asset\/[^"]+\.png" alt="IoT Ekosystém"\/>/);
    assert.equal((await readJournal(dir)).entries.filter((e) => e.source === "agent").length, 1);
    assert.ok((await run("source_figure_insert", { id: "s1", figure: "p2", page: "56486211", code: "nic" })).isError);
    // without the window for drawing (not in the app) the tools are not offered
    assert.equal(createBookTools({ dir, mutate: async () => ({}) }).tools.some((t) => t.name === "source_page_view"), false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
