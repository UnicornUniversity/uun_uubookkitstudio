import { test } from "node:test";
import assert from "node:assert/strict";
import { checkUu5, checkEdit } from "../src/main/uu5String.mjs";

test("checkUu5: valid, empty, unclosed, no prefix, invalid uu5json", () => {
  assert.equal(checkUu5('<uu5string/><Uu5Bricks.Section header="T"><Uu5RichTextBricks.Block uu5String="<uu5string/><p>Hi</p>"/></Uu5Bricks.Section>').ok, true);
  assert.equal(checkUu5("").ok, true);
  assert.equal(checkUu5("<uu5string/>").ok, true);
  assert.equal(checkUu5('<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en">Text</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>').ok, true);
  const bad = checkUu5('<uu5string/><Uu5Bricks.Section header="T"><p>open');
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0].message, /not closed/);
  assert.equal(checkUu5("<p>x</p>").errors[0].code, "uu5/noPrefix");
  assert.equal(checkUu5('<uu5string/><Uu5TilesBricks.Table data="<uu5json/>[[1,2]"/>').ok, false);
});

test("checkEdit: only what the edit broke stops the save", () => {
  const broken = '<uu5string/><Uu5TilesBricks.Table data="<uu5json/>[[1,2]"/>';
  // the section had the same problem when it came from uuBookKit: an edit of its text passes
  const r = checkEdit(broken, `${broken}<p>new text</p>`);
  assert.equal(r.ok, true);
  assert.equal(r.known.length, 1);
  // a new problem stops it
  const r2 = checkEdit(broken, `${broken}<Uu5Bricks.Section>`);
  assert.equal(r2.ok, false);
  assert.match(r2.errors[0].message, /not closed/);
  assert.equal(checkEdit("<uu5string/>", "<uu5string/><p>ok</p>").ok, true);
});
