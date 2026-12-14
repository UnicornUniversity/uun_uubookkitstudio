import { test } from "node:test";
import assert from "node:assert/strict";
import { protectTexts, restoreTexts, eccToUu5String } from "../src/renderer/src/eccContent.js";

// a stand-in for Uu5String.toString of uu5stringg01: texts as they are, props as name="value"
const toString = (n) => typeof n === "string" ? n : Array.isArray(n) ? n.map(toString).join("")
  : `<${n.uu5Tag}${Object.entries(n.props ?? {}).map(([k, v]) => ` ${k}="${v}"`).join("")}${n.children == null ? "/>" : `>${toString(n.children)}</${n.uu5Tag}>`}`;

test("a text with < goes back inside uu5string.pre, the rest as it is", () => {
  const obj = ["\n", { uu5Tag: "UU5.Bricks.Code", props: {}, children: ["a  <b>\n  c"] }, { uu5Tag: "UU5.Bricks.P", props: { className: "x" }, children: ["plain"] }];
  assert.equal(eccToUu5String(obj, toString), '<uu5string/>\n<UU5.Bricks.Code><uu5string.pre>a  <b>\n  c</uu5string.pre></UU5.Bricks.Code><UU5.Bricks.P className="x">plain</UU5.Bricks.P>');
});

test("nested children and self-closing tags", () => {
  const texts = [];
  const p = protectTexts([{ uu5Tag: "A", props: {}, children: [{ uu5Tag: "B", props: {}, children: ["x > y"] }, { uu5Tag: "C", props: {} }] }], texts);
  assert.deepEqual(texts, ["x > y"]);
  assert.equal(restoreTexts(toString(p), texts), "<A><B><uu5string.pre>x > y</uu5string.pre></B><C/></A>");
});

test("a uu5string given as a string keeps its header", () => {
  assert.equal(eccToUu5String("<uu5string/><P>a</P>", toString), "<uu5string/><P>a</P>");
  assert.equal(eccToUu5String("<P>a</P>", toString), "<uu5string/><P>a</P>");
});
