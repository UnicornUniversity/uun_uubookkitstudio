import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { splitLsi, joinLsi, lsiGet, lsiSet, languagesOf, emptySection, splitBlocks, setBlock } from "../src/renderer/src/lsi.js";

const S = '<uu5string/>\n<UU5.Bricks.Lsi>\n<UU5.Bricks.Lsi.Item language="en"><UU5.RichText.Block uu5string="Hello"/></UU5.Bricks.Lsi.Item>\n</UU5.Bricks.Lsi>';

test("lsi: split and join give the same text", () => {
  const p = splitLsi(S);
  assert.deepEqual(p.items.map((i) => i.lang), ["en"]);
  assert.equal(joinLsi(p), S);
  assert.equal(splitLsi("<uu5string/><p>no wrapper</p>"), null);
  // several blocks one after another: edited whole
  assert.equal(splitLsi(S + S), null);
});

test("lsi: get, set, add a language, keep the rest exactly", () => {
  assert.equal(lsiGet(S, "en"), '<uu5string/><UU5.RichText.Block uu5string="Hello"/>');
  assert.equal(lsiGet(S, "cs"), null);
  const edited = lsiSet(S, "en", "<uu5string/><p>Hi</p>");
  assert.equal(edited, S.replace('<UU5.RichText.Block uu5string="Hello"/>', "<p>Hi</p>"));
  const two = lsiSet(S, "cs", "<uu5string/><p>Ahoj</p>");
  assert.deepEqual(languagesOf(two), ["en", "cs"]);
  assert.equal(lsiGet(two, "cs"), "<uu5string/><p>Ahoj</p>");
  assert.equal(lsiGet(two, "en"), lsiGet(S, "en"));
  assert.deepEqual(languagesOf(emptySection("cs")), ["cs"]);
  assert.throws(() => lsiSet("<uu5string/><p/>", "en", ""), /not one Lsi/);
});

test("lsi: a section of several blocks", () => {
  const two = S + "\n" + S.replace("Hello", "World");
  const b = splitBlocks(two);
  assert.equal(b.length, 2);
  assert.ok(b.every((x) => x.lsi));
  assert.equal(b.map((x) => x.text).join(""), two);
  const edited = setBlock(two, 1, lsiSet(b[1].text, "en", "<uu5string/><p>X</p>"));
  assert.equal(splitBlocks(edited)[0].text, b[0].text);
  assert.equal(lsiGet(splitBlocks(edited)[1].text, "en"), "<uu5string/><p>X</p>");
  assert.equal(splitBlocks("<uu5string/><p>plain</p>")[0].lsi, null);
});

// the real sections of the reference book, when it was downloaded into the scratch folder: split → join is lossless
const REAL = process.env.BOOK_SECTIONS;
test("lsi: real sections round-trip", { skip: !REAL || !existsSync(REAL) }, () => {
  let n = 0, split = 0, blocks = 0;
  for (const d of readdirSync(REAL)) for (const f of readdirSync(path.join(REAL, d))) {
    const s = readFileSync(path.join(REAL, d, f), "utf8"); n++;
    const b = splitBlocks(s);
    assert.equal(b.map((x) => x.text).join(""), s);
    blocks += b.length;
    if (b.every((x) => x.lsi)) { split++; for (const x of b) assert.equal(joinLsi(x.lsi), x.text); }
  }
  assert.ok(split / n > 0.95, `${split}/${n} sections split (${blocks} blocks)`);
});
