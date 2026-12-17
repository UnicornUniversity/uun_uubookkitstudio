import { test } from "node:test";
import assert from "node:assert/strict";
import { listDropTarget, shownRows } from "../src/renderer/src/bookStructure.js";
import { movePage } from "../src/main/bookModel/edit.mjs";

// A 1, A.1 a1, A.1.1 a11, B 2, B.1 b1, C 3
const pages = [["A", 0], ["a1", 1], ["a11", 2], ["B", 0], ["b1", 1], ["C", 0]];
const rowsOf = (ps) => ps.map(([code, indent], i) => { let n = 1; while (i + n < ps.length && ps[i + n][1] > indent) n++; return { code, indent, i, n }; });
const rows = rowsOf(pages);
const at = (code) => rows.find((r) => r.code === code).i;
/** The order after the drop, as movePage of the model does it. */
const apply = (t) => { const model = { structure: pages.map(([code, indent]) => ({ code, indent })) }; movePage(model, t.code, t.to); return model.structure.map((s) => `${s.code}:${s.indent}`).join(" "); };

test("shownRows leaves out the pages under a closed page", () => {
  assert.deepEqual(shownRows(rows, new Set()).map((r) => r.code), ["A", "B", "C"]);
  assert.deepEqual(shownRows(rows, new Set(["A"])).map((r) => r.code), ["A", "a1", "B", "C"]);
  assert.deepEqual(shownRows(rows, new Set(["A", "a1", "B"])).map((r) => r.code), ["A", "a1", "a11", "B", "b1", "C"]);
});

test("a chapter dropped before or after a closed chapter moves with its pages", () => {
  assert.equal(apply(listDropTarget(rows, at("C"), at("A"), "before")), "C:0 A:0 a1:1 a11:2 B:0 b1:1");
  assert.equal(apply(listDropTarget(rows, at("A"), at("B"), "after")), "B:0 b1:1 A:0 a1:1 a11:2 C:0");
  assert.equal(apply(listDropTarget(rows, at("A"), at("C"), "after")), "B:0 b1:1 C:0 A:0 a1:1 a11:2");
});

test("into a page makes it its last subpage; after an open page its first subpage", () => {
  assert.equal(apply(listDropTarget(rows, at("C"), at("A"), "into")), "A:0 a1:1 a11:2 C:1 B:0 b1:1");
  assert.equal(apply(listDropTarget(rows, at("C"), at("B"), "after", true)), "A:0 a1:1 a11:2 B:0 C:1 b1:1");
  assert.equal(apply(listDropTarget(rows, at("b1"), at("A"), "after", false)), "A:0 a1:1 a11:2 b1:0 B:0 C:0");
});

test("no drop into itself and none that changes nothing", () => {
  assert.equal(listDropTarget(rows, at("A"), at("a11"), "after"), null);
  assert.equal(listDropTarget(rows, at("A"), at("A"), "into"), null);
  assert.equal(listDropTarget(rows, at("B"), at("C"), "before"), null);
  assert.equal(listDropTarget(rows, at("C"), at("B"), "after"), null);
});
