import { test } from "node:test";
import assert from "node:assert/strict";
import { wordDiff, compactDiff, sectionDiff } from "../src/renderer/src/textDiff.js";

const join = (parts, op) => parts.filter((p) => p.op === op).map((p) => p.text).join("|");

test("wordDiff marks the changed words and keeps the rest", () => {
  const d = wordDiff("brána EMBER stojí na RBM33G", "brána EMBER stojí na RBM40G");
  assert.equal(join(d, "-"), "RBM33G");
  assert.equal(join(d, "+"), "RBM40G");
  assert.equal(d.map((p) => (p.op === "+" ? "" : p.text)).join(""), "brána EMBER stojí na RBM33G");
});

test("a conflict whose text is the same but its uu5 differs shows the changed place of the source", () => {
  const diagram = (mode) => `<uu5string/><Uu5Bricks.Text>Sestava</Uu5Bricks.Text><UuBml.Draw.Diagram simpleMode=${mode} value="<uu5json/>{&quot;shapes&quot;:[${"{&quot;x&quot;:1},".repeat(200)}]}"/>`;
  const d = sectionDiff("Sestava", "Sestava", diagram("true"), diagram("false"));
  assert.equal(d.mode, "source");
  assert.equal(join(d.parts, "-"), "true");
  assert.equal(join(d.parts, "+"), "false");
  assert.ok(d.parts.map((p) => p.text).join("").length < 600, "long unchanged source is shortened");
  assert.ok(d.parts.some((p) => p.op === "=" && p.text.includes("…")));
});

test("sectionDiff prefers the text, and says when both versions are the same", () => {
  assert.equal(sectionDiff("a b", "a c", "<uu5string/>a b", "<uu5string/>a c").mode, "text");
  assert.equal(sectionDiff("a", "a", "<uu5string/>a", "<uu5string/>a").mode, "same");
});

test("compactDiff keeps short unchanged runs whole", () => {
  const parts = [{ op: "=", text: "short " }, { op: "+", text: "x" }];
  assert.deepEqual(compactDiff(parts), parts);
});
