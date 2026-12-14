import { test } from "node:test";
import assert from "node:assert/strict";
import { sectionObjects, objectsOf, markObjects, findObject, targetOf, parseObjectRef, objectName } from "../src/renderer/src/sectionObjects.js";
import { checkUu5 } from "../src/main/uu5String.mjs";

const S = `<uu5string/>
<UU5.Bricks.Lsi>
  <UU5.Bricks.Lsi.Item language="cs">
    <UU5.Bricks.Section header="Proces">
      <UU5.RichText.Block uu5string="<uu5string/><UU5.Bricks.P>Text s <UU5.Bricks.Code>kódem</UU5.Bricks.Code>.</UU5.Bricks.P><Uu5ImagingBricks.Image src=\\"https://x/getBinaryData?code=pic01\\" alt=\\"Schéma\\"/>"/>
      <UuBml.Draw.Diagram code="d1" data="<uu5json/>{\\"a\\":\\"<b>\\"}"/>
      <Uu5TilesBricks.Table data="<uu5json/>[[\\"a\\"]]"/>
      <UU5.Bricks.Table><UU5.Bricks.Table.Tr><UU5.Bricks.Table.Td>x</UU5.Bricks.Table.Td></UU5.Bricks.Table.Tr></UU5.Bricks.Table>
    </UU5.Bricks.Section>
  </UU5.Bricks.Lsi.Item>
  <UU5.Bricks.Lsi.Item language="en"><UU5.Bricks.P>Text</UU5.Bricks.P><Uu5ImagingBricks.Image src="https://x/getBinaryData?code=pic02"/></UU5.Bricks.Lsi.Item>
</UU5.Bricks.Lsi>`;

test("sectionObjects: pictures in rich text, diagrams, tables — in the order of the document, of one language; inline code is text", () => {
  const list = sectionObjects(S, "cs");
  assert.deepEqual(list.map((o) => [o.type, o.n, o.count, o.key, o.label]), [
    ["image", 1, 1, "src:pic01", "Schéma"],
    ["diagram", 1, 1, "code:d1", ""],
    ["table", 1, 2, list[2].key, ""],
    ["table", 2, 2, list[3].key, ""],
  ]);
  assert.deepEqual(sectionObjects(S, "en").map((o) => o.key), ["src:pic02"]);
});

test("markObjects: each object wrapped (also inside a rich-text block), the uu5string stays valid", () => {
  const cs = `<uu5string/>${S.split('<UU5.Bricks.Lsi.Item language="cs">')[1].split("</UU5.Bricks.Lsi.Item>")[0]}`;
  const m = markObjects(cs);
  assert.equal((m.match(/data-annot-object=/g) ?? []).length, 4);
  assert.match(m, /<span class=\\"bk-obj\\" data-annot-object=\\"image\|1\|src:pic01\\"><Uu5ImagingBricks\.Image/);
  assert.match(m, /<span class="bk-obj" data-annot-object="table\|2\|h:\w+"><UU5\.Bricks\.Table>[\s\S]*<\/UU5\.Bricks\.Table><\/span>/);
  assert.equal(checkUu5(m).ok, true, JSON.stringify(checkUu5(m).errors));
  assert.equal(objectsOf(cs).length, 4);
});

test("findObject: by key (it moved), else by its number while the count of its type is the same", () => {
  const before = targetOf(objectsOf(`<uu5string/><UuBml.Draw.Diagram data="a"/><UuBml.Draw.Diagram data="b"/>`)[1]);
  const moved = objectsOf(`<uu5string/><UuBml.Draw.Diagram data="b"/><UuBml.Draw.Diagram data="a"/>`);
  assert.equal(findObject(moved, before).n, 1);
  const edited = objectsOf(`<uu5string/><UuBml.Draw.Diagram data="a"/><UuBml.Draw.Diagram data="b2"/>`);
  assert.equal(findObject(edited, before).n, 2);
  const gone = objectsOf(`<uu5string/><UuBml.Draw.Diagram data="a"/>`);
  assert.equal(findObject(gone, before), null);
});

test("parseObjectRef and objectName", () => {
  assert.deepEqual(parseObjectRef("image 2"), { type: "image", n: 2 });
  assert.deepEqual(parseObjectRef("Diagram #1"), { type: "diagram", n: 1 });
  assert.equal(parseObjectRef("paragraph 1"), null);
  assert.equal(objectName({ type: "image", n: 2, label: "Schéma" }, "cs"), "Obrázek 2 · Schéma");
  assert.equal(objectName({ type: "diagram", n: 1 }, "en"), "Diagram 1");
});

test("objectsOf: the source of an object — a line under it, a licence in its attributes; a caption is not a source; 'resource' is not one either", () => {
  const list = objectsOf(`<uu5string/>
<Uu5ImagingBricks.Image src="a.png"/><UU5.Bricks.P><i>Zdroj: Kotler, P. Marketing Management. 2016.</i></UU5.Bricks.P>
<UU5.Bricks.P>Text o resource managementu a open-source.</UU5.Bricks.P>
<Uu5TilesBricks.Table data="x"/><UuBookKit.References.Caption type="table" content="Srovnání modelů" code="c1"/>
<UU5.Bricks.P>Další odstavec bez uvedení původu.</UU5.Bricks.P>
<Uu5ImagingBricks.Image src="b.png" alt="Mapa, CC BY-SA 4.0, Wikimedia Commons"/>
<UuBml.Draw.Diagram data="y"/><UU5.Bricks.P>Vlastní zpracování autora.</UU5.Bricks.P>`);
  assert.deepEqual(list.map((o) => [o.type, o.n, Boolean(o.source), o.caption]), [
    ["image", 1, true, null],
    ["table", 1, false, "Srovnání modelů"],
    ["image", 2, true, null],
    ["diagram", 1, true, null],
  ]);
  assert.match(list[0].source, /^Zdroj: Kotler/);
  assert.match(list[3].source, /Vlastní zpracování/);
});
