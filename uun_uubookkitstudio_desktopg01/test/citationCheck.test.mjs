import { test } from "node:test";
import assert from "node:assert/strict";
import { citationCheckRequest } from "../src/renderer/src/citationCheck.js";

test("citationCheckRequest: one page — searches the web, annotates only, does not change the book", () => {
  const r = citationCheckRequest([{ code: "intro", name: "Úvod" }]);
  assert.match(r, /the page intro „Úvod“/);
  assert.match(r, /WebSearch/);
  assert.match(r, /WebFetch/);
  assert.match(r, /annotation_add \(kind comment/);
  assert.match(r, /Do NOT change the sections/);
  assert.match(r, /SOURCES OF PICTURES, TABLES AND DIAGRAMS/);
  assert.match(r, /© Chybí zdroj/);
  assert.doesNotMatch(r, /After every page/);
});

test("citationCheckRequest: more pages in order, a line after each; nothing for no pages", () => {
  const r = citationCheckRequest([{ code: "a", name: "A" }, { code: "b" }, null]);
  assert.match(r, /2 pages of the book, one page at a time, in this order: a „A“, b „b“/);
  assert.match(r, /After every page/);
  assert.equal(citationCheckRequest([]), "");
  assert.equal(citationCheckRequest(null), "");
});
