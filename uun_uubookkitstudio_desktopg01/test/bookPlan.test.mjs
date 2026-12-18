import { test } from "node:test";
import assert from "node:assert/strict";
import { extractPlan, countPlan, indentNode, moveTo, addChild, removeNode, approvalMessage, planComments, updateNode, plansFromHistory } from "../src/renderer/src/bookPlan.js";

const ANSWER = `# Kapitola o API

Navrhuji tři stránky.

\`\`\`book-plan
{ "pages": [ { "name": "API", "change": "add", "sections": ["Úvod", { "title": "REST", "note": "z prezentace" }], "sources": ["src_1"],
  "children": [ { "name": "REST", "change": "add" }, { "name": "GraphQL", "change": "add" } ] },
  { "name": "Interface", "code": "82655612", "change": "modify" } ] }
\`\`\`

\`\`\`book-questions
{ "questions": [ { "header": "Čtenáři", "question": "Kdo knihu čte?", "options": ["Studenti (Doporučeno)", "Vývojáři"] } ] }
\`\`\`

Mám plán provést?`;

test("bookPlan: extract, counts, editing the tree", () => {
  const r = extractPlan(ANSWER);
  assert.equal(r.title, "Kapitola o API");
  assert.doesNotMatch(r.text, /book-plan/);
  assert.equal(r.plan.pages[0].children.length, 2);
  assert.deepEqual(r.plan.pages[0].sections, [{ title: "Úvod" }, { title: "REST", note: "z prezentace" }]);
  assert.equal(r.questions[0].options[0].label, "Studenti (Doporučeno)");
  assert.deepEqual(countPlan(r.plan), { pages: 4, add: 3, modify: 1, remove: 0, sections: 2 });
  // outdent GraphQL → after API at the top level
  let p = indentNode(r.plan, [0, 1], -1);
  assert.deepEqual(p.pages.map((x) => x.name), ["API", "GraphQL", "Interface"]);
  // indent it back under API
  p = indentNode(p, [1], 1);
  assert.deepEqual(p.pages[0].children.map((x) => x.name), ["REST", "GraphQL"]);
  // move Interface into REST
  p = moveTo(p, [1], [0, 0], "into");
  assert.equal(p.pages[0].children[0].children[0].name, "Interface");
  assert.equal(moveTo(p, [0], [0, 0], "into"), p); // into itself
  p = addChild(removeNode(p, [0, 1]), []);
  assert.equal(p.pages.length, 2);
});

test("bookPlan: approval of an edited plan, comments, history", () => {
  const r = extractPlan(ANSWER);
  const entry = { ...r, original: { text: r.text, plan: r.plan }, answers: { q1: { choices: ["Vývojáři"] } } };
  assert.match(approvalMessage(entry), /proveď ho přesně|carry it out exactly/);
  const edited = { ...entry, plan: updateNode(r.plan, [0, 0], { name: "REST API", comment: "kratší" }) };
  assert.match(approvalMessage(edited), /REST API/);
  assert.doesNotMatch(approvalMessage(edited), /kratší/);
  assert.equal(planComments(edited.plan)[0].comment, "kratší");
  const h = plansFromHistory([{ kind: "user", plan: true, text: "navrhni" }, { kind: "ai", text: ANSWER }]);
  assert.equal(h[1].kind, "plan");
  assert.equal(h[1].state, "proposed");
});

test("a comment on a section of a page goes to the revision and not to the approval", async () => {
  const { updateSection, revisionMessage, normalizePlan } = await import("../src/renderer/src/bookPlan.js");
  const plan = normalizePlan({ pages: [{ name: "Úvod", sections: [{ title: "Cíl" }, { title: "Postup", note: "kroky" }], children: [] }] });
  const c = updateSection(plan, [0], 1, { comment: "přidej příklad" });
  assert.deepEqual(c.pages[0].sections[1], { title: "Postup", note: "kroky", comment: "přidej příklad" });
  assert.equal(plan.pages[0].sections[1].comment, undefined, "the plan itself is not changed");
  assert.deepEqual(planComments(c).map((x) => [x.section, x.comment]), [[1, "přidej příklad"]]);
  assert.match(revisionMessage({ plan: c }, ""), /Sekce „Postup“ \(stránka „Úvod“\): přidej příklad/);
  assert.equal(updateSection(c, [0], 1, { comment: undefined }).pages[0].sections[1].comment, undefined);
  assert.equal(normalizePlan(c).pages[0].sections[1].comment, "přidej příklad");
  assert.doesNotMatch(approvalMessage({ plan: c, original: { plan }, text: "", questions: [] }), /přidej příklad/);
});
