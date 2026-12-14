import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { downloadMkDocument, uu5ToText, figureCollector } from "@uun/uustudio-core/bookDownload";
import { diagramsIn, readDiagrams } from "@uun/uustudio-core/uubmlDiagram";
import { saveFigures, readFigures, figureOf, figuresForAgent, diagramTag } from "../src/main/sourceFigures.mjs";

const VALUE = { id: "d1", size: { width: 512, height: 256 }, elementMap: { a: { type: "block", content: '<p style="{\\"textAlign\\":\\"center\\"}">Brána</p>' } }, elementZOrderList: ["a"] };
const esc = (v) => JSON.stringify(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
const DIAGRAM = `<UuBml.Draw.Diagram value="<uu5json/>${esc(VALUE)}"/>`;
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

test("the text of a material keeps a marker for each picture and diagram, the collector keeps them as they were", () => {
  const f = figureCollector();
  const src = `<uu5string/><Uu5Bricks.Section header="Sítě"><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Úvod</p><Uu5ImagingBricks.Image src=\\"https://x.plus4u.net/a/getBinaryData?code=p1\\" alt=\\"Brána\\"/>"/>${DIAGRAM}</Uu5Bricks.Section>`;
  const text = uu5ToText(src, 0, null, f);
  assert.match(text, /\[F1 picture: Brána\]/);
  assert.match(text, /\[F2 diagram: Brána\]/);
  assert.deepEqual(f.list.map((x) => [x.id, x.kind]), [["F1", "image"], ["F2", "diagram"]]);
  assert.equal(f.list[0].src, "https://x.plus4u.net/a/getBinaryData?code=p1");
  assert.deepEqual(f.list[1].value, VALUE);
  // without a collector the text is as before
  assert.doesNotMatch(uu5ToText(src), /\[F\d/);
});

test("a uuManagementKit document gives its figures with the page they are on", async () => {
  const get = async (cmd, p) => {
    if (cmd === "document/load") return { data: { name: "Doc", uuEccData: { documentOid: "e1" } } };
    return { pageList: [{ pageOid: "p1", name: "Kapitola" }], requestedPage: { oid: "p1", mainPanel: { sectionList: [{ content: `<uu5string/><p>Text</p>${DIAGRAM}` }] } } };
  };
  const r = await downloadMkDocument(get, { oid: "o1" });
  assert.match(r.text, /\[F1 diagram/);
  assert.equal(r.figures[0].page, "Kapitola");
});

test("figures are saved with their pictures; a diagram comes back as the same tag", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "fig-"));
  try {
    const f = figureCollector();
    uu5ToText(`<uu5string/><Uu5ImagingBricks.Image src="https://a.cz/x.png" alt="X"/><Uu5ImagingBricks.Image src="https://a.cz/broken" alt="Y"/>${DIAGRAM}`, 0, null, f);
    const r = await saveFigures(dir, "src_1", f.list, { download: async (url) => { if (url.endsWith("broken")) throw new Error("HTTP 404"); return { type: "image/png", data: PNG }; } });
    assert.deepEqual(r, { images: 2, diagrams: 1, failed: 1 });
    const pic = await figureOf(dir, "src_1", "F1");
    assert.deepEqual(await readFile(pic.file), PNG);
    assert.equal((await figureOf(dir, "src_1", "F2")).file, null);
    const d = await figureOf(dir, "src_1", "F3");
    assert.deepEqual(diagramsIn(d.tag)[0].value, VALUE);
    assert.ok(!readDiagrams(d.tag)[0].error);
    const agent = await figuresForAgent(dir, "src_1");
    assert.equal(agent.length, 3);
    assert.ok(agent[0].file && !agent[1].file && agent[1].src);
    assert.equal(diagramTag(VALUE, { simpleMode: false }), DIAGRAM);
    await saveFigures(dir, "src_1", [], {});
    assert.deepEqual(await readFigures(dir, "src_1"), []);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
