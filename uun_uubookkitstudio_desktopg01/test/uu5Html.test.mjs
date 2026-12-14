import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlAdded, HTML_INSTEAD } from "../src/main/uu5String.mjs";

test("HTML for structure added by an edit is found; rich text and what a section had already are not", () => {
  const details = '<uu5string/><Uu5RichTextBricks.Block uu5String="<uu5string/><p>x</p><details><summary>Odpovědi</summary><ol><li>a</li></ol></details>"/>';
  assert.deepEqual(htmlAdded("", details), ["details", "summary"]);
  assert.match(HTML_INSTEAD.details, /Uu5Bricks\.Panel/);
  assert.deepEqual(htmlAdded("", '<uu5string/><Uu5RichTextBricks.Block uu5String="<uu5string/><p><strong>a</strong></p><ul><li>b</li></ul>"/>'), []);
  assert.deepEqual(htmlAdded("<uu5string/><div>old</div>", "<uu5string/><div>old</div><p>new</p>"), []);
  assert.deepEqual(htmlAdded("<uu5string/><div>old</div>", "<uu5string/><div>old</div><div>new</div>"), ["div"]);
});
