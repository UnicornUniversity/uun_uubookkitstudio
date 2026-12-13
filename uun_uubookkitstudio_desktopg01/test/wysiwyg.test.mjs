import { test } from "node:test";
import assert from "node:assert/strict";
import { textSegments, align, applyTexts } from "../src/renderer/src/wysiwyg.js";

const CARDS = `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en"><UU5.Bricks.Row>
  <UU5.Bricks.Column colWidth="xs12 s6 m4"><UU5.Bricks.Header level="5" content="Difficulty"/><UU5.Bricks.Rating count="5" value=2/></UU5.Bricks.Column>
  <UU5.Bricks.Column colWidth="xs12 s6 m4"><UU5.RichText.Block uu5string="<uu5string /><UU5.Bricks.Span style=\\"<uu5json/>{
  \\\\\\"color\\\\\\": \\\\\\"#2196F3\\\\\\"
}\\">120 min</UU5.Bricks.Span>"/></UU5.Bricks.Column>
</UU5.Bricks.Row></UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;

test("the texts of a layout: an attribute, a text inside a rich-text block, not the JSON of a style", () => {
  const segs = textSegments(CARDS);
  assert.deepEqual(segs.map((s) => s.text), ["Difficulty", "120 min"]);
  assert.equal(CARDS.slice(segs[1].start, segs[1].end), "120 min");
});

test("a text typed in place is written back escaped for its level; the rest stays as it was", () => {
  const segs = textSegments(CARDS);
  const out = applyTexts(CARDS, segs, new Map([[1, 'pět "min" & víc'], [0, "Obtížnost"]]));
  assert.ok(out.includes('content="Obtížnost"'));
  assert.ok(out.includes('}\\">pět \\"min\\" &amp; víc</UU5.Bricks.Span>"/>'));
  assert.equal(out.replace("Obtížnost", "Difficulty").replace('pět \\"min\\" &amp; víc', "120 min"), CARDS);
  // nothing changed → the same text
  assert.equal(applyTexts(CARDS, segs, new Map([[0, " Difficulty "]])), CARDS);
});

test("the texts shown are paired in order; a text the source does not have stays unpaired", () => {
  const segs = textSegments("<uu5string/><UU5.Bricks.P>One</UU5.Bricks.P><UU5.Bricks.P>Two &amp; three</UU5.Bricks.P>");
  assert.deepEqual(align(["Figure 1", "One", "Two & three", "One"], segs), [-1, 0, 1, -1]);
});

test("code and diagrams are not texts to type into", () => {
  const segs = textSegments('<uu5string/><UU5.Bricks.Code>let a = 1;</UU5.Bricks.Code><UU5.Bricks.P>Text</UU5.Bricks.P><UuBml.Draw.Diagram data="{}"/>');
  assert.deepEqual(segs.map((s) => s.text), ["Text"]);
});
