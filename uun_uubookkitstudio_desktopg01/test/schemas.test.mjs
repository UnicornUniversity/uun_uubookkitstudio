import { test } from "node:test";
import assert from "node:assert/strict";
import { validateEntity, createCommentThreadDtoIn, PAGE_STATES } from "../src/main/bookModel/schemas.mjs";

const SEC = "a51a44924178001034a7a3ba4777ad65";
const ok = (kind, v) => {
  const r = validateEntity(kind, v);
  assert.ok(r.ok, JSON.stringify(r.issues));
  return r.data;
};
const bad = (kind, v, pathPart) => {
  const r = validateEntity(kind, v);
  assert.equal(r.ok, false, "expected invalid");
  if (pathPart) assert.ok(r.issues.some((i) => i.path.includes(pathPart)), JSON.stringify(r.issues));
};

test("book: languages and primaryLanguage", () => {
  ok("book", { name: { cs: "Kniha" }, languages: ["cs", "en"], primaryLanguage: "cs", someNewField: 1 });
  bad("book", { name: { cs: "Kniha" }, languages: ["cs"], primaryLanguage: "en" }, "primaryLanguage");
  bad("book", { name: {} }, "name");
  bad("book", { name: { cs: "x" }, languages: ["cz-CZE"] }, "languages");
});

test("structure: indent may grow by one level, codes are unique", () => {
  const item = (code, indent) => ({ code, indent, label: { cs: code }, visible: true, state: "active" });
  ok("structure", [item("home", 0), item("a", 1), item("b", 2), item("c", 0)]);
  bad("structure", [item("home", 0), item("a", 2)], "1.indent");
  bad("structure", [item("home", 0), item("home", 1)], "1.code");
  bad("structure", [{ ...item("x", 0), state: "published" }], "state");
});

test("page: state default, local code, section order", () => {
  const p = ok("page", { code: "local:0123456789ab", name: { en: "New" } });
  assert.equal(p.state, "underConstruction");
  assert.deepEqual(p.sectionOrderList, []);
  ok("page", { code: "33413618", name: { en: "Page states" }, state: "active", sectionOrderList: [SEC, "local:aaaaaaaaaaaa"] });
  bad("page", { code: "bad code!", name: { en: "x" } }, "code");
  assert.deepEqual(PAGE_STATES, ["active", "test", "underConstruction", "closed"]);
});

test("section: uu5string prefix and size limit", () => {
  ok("section", { page: "p1", code: SEC, content: "<uu5string/><Uu5RichTextBricks.Block uu5String='<uu5string/>Text'/>" });
  bad("section", { page: "p1", code: SEC, content: "<p>no prefix</p>" }, "content");
  bad("section", { page: "p1", code: SEC, content: "<uu5string/>" + "x".repeat(256001) }, "content");
  bad("section", { page: "p1", code: "123", content: "<uu5string/>" }, "code");
});

test("comment thread and createCommentThread dtoIn", () => {
  ok("commentThread", { id: "t1", page: "p1", commentPoint: "cp", commentList: [{ id: "c1", content: "<uu5string/>ok" }] });
  bad("commentThread", { id: "t1", page: "p1", commentPoint: "cp", type: "note" }, "type");
  assert.ok(createCommentThreadDtoIn.safeParse({ page: "p1", commentPoint: "cp", content: "<uu5string/>Hi" }).success);
  assert.equal(createCommentThreadDtoIn.safeParse({ page: "p1", commentPoint: "cp", content: "<uu5string/>" + "x".repeat(4000) }).success, false);
});

test("annotation: kinds need their fields", () => {
  const base = { id: "a1", page: "p1", section: SEC, createdAt: "2026-12-12T10:00:00Z", anchor: { exact: "text", start: 3, end: 7 } };
  const a = ok("annotation", { ...base, kind: "comment", thread: [{ id: "m1", body: "Check this", at: "2026-12-12T10:00:00Z" }] });
  assert.equal(a.status, "open");
  assert.equal(a.visibility, "team");
  ok("annotation", { ...base, kind: "highlight", color: "yellow", label: "ověřit fakta" });
  bad("annotation", { ...base, kind: "highlight" }, "color");
  bad("annotation", { ...base, kind: "suggestion" }, "replacement");
  ok("annotation", { ...base, kind: "suggestion", replacement: "texts" });
  ok("annotation", { ...base, kind: "comment", anchor: null }); // orphaned
  bad("annotation", { ...base, kind: "comment", anchor: { exact: "t", start: 5, end: 2 } }, "anchor.end");
});
