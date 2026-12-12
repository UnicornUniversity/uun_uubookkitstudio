import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { textParts, setPart, plainText } from "../src/renderer/src/textBlocks.js";

const S = `<uu5string/>
<UU5.Bricks.Lsi>
  <UU5.Bricks.Lsi.Item language="en">
    <UU5.RichText.Block uu5string="<uu5string/><UU5.Bricks.P>First \\"quoted\\" text.</UU5.Bricks.P>"/>
    <UU5.Bricks.Section contentEditable header="Stateful vs. Stateless" colorSchema=null>
      <UuContentKit.Bricks.BlockWarning contentEditable icon="mdi-server-off">
        <UU5.RichText.Block uu5string="<uu5string/><UU5.Bricks.P>Inner <Uu5RichTextBricks.Block uu5String=\\"<uu5string/>nested\\"/></UU5.Bricks.P>"/>
      </UuContentKit.Bricks.BlockWarning>
    </UU5.Bricks.Section>
  </UU5.Bricks.Lsi.Item>
  <UU5.Bricks.Lsi.Item language="cs"><Uu5RichTextBricks.Block uu5String="<uu5string/>Česky"/></UU5.Bricks.Lsi.Item>
</UU5.Bricks.Lsi>`;

test("textParts: texts and headers with language and path; nested blocks are part of their text", () => {
  const p = textParts(S);
  assert.deepEqual(p.map((x) => [x.kind, x.lang, x.path.join("/"), plainText(x.value)]), [
    ["text", "en", "", 'First "quoted" text.'],
    ["header", "en", "", "Stateful vs. Stateless"],
    ["text", "en", "Section/BlockWarning", "Inner"],
    ["text", "cs", "", "Česky"],
  ]);
  assert.match(p[2].value, /uu5String="<uu5string\/>nested"/);
});

test("setPart: replaces one value, escapes it back, keeps the rest", () => {
  const p = textParts(S);
  const out = setPart(S, p[0], '<uu5string/><UU5.Bricks.P>New "text"</UU5.Bricks.P>');
  assert.match(out, /uu5string="<uu5string\/><UU5.Bricks.P>New \\"text\\"<\/UU5.Bricks.P>"/);
  assert.equal(out.replace(/<UU5\.RichText\.Block uu5string="[^\n]*"\/>\n    <UU5\.Bricks\.Section/, ""), S.replace(/<UU5\.RichText\.Block uu5string="[^\n]*"\/>\n    <UU5\.Bricks\.Section/, ""));
  // the same value back gives the same text
  for (const x of p) assert.equal(setPart(S, x, x.value), S);
  const h = setPart(S, p[1], "New header");
  assert.equal(textParts(h)[1].value, "New header");
});

const REAL = process.env.BOOK_SECTIONS;
test("textParts: real sections — every value written back unchanged gives the same text", { skip: !REAL || !existsSync(REAL) }, () => {
  let parts = 0, empty = 0, n = 0;
  for (const d of readdirSync(REAL)) for (const f of readdirSync(path.join(REAL, d))) {
    const s = readFileSync(path.join(REAL, d, f), "utf8"); n++;
    const p = textParts(s);
    parts += p.length; if (!p.length) empty++;
    for (const x of p) assert.equal(setPart(s, x, x.value), s, `${d}/${f}`);
  }
  console.log(`# ${parts} parts in ${n} sections, ${empty} without any`);
});
