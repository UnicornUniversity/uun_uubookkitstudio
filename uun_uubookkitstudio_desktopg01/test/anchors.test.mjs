import test from "node:test";
import assert from "node:assert/strict";
import { makeAnchor, locate, reanchor, projectUu5, replaceAnchored, sentenceAround, squash } from "../src/renderer/src/anchors.js";

const T = "Rate limiting protects the API. A token bucket refills at a fixed rate. Clients that exceed it get 429.";
const at = (text, q) => { const i = text.indexOf(q); return makeAnchor(text, i, i + q.length); };

test("anchor: same place, after an edit before it, duplicates by context", () => {
  const a = at(T, "token bucket");
  assert.equal(a.exact, "token bucket");
  assert.deepEqual(locate(T, a), { start: T.indexOf("token bucket"), end: T.indexOf("token bucket") + 12, how: "position" });
  const t2 = "Intro sentence added. " + T;
  const l = locate(t2, a);
  assert.equal(t2.slice(l.start, l.end), "token bucket");
  assert.equal(l.how, "quote");
  const t3 = "The token bucket is old. " + T; // two occurrences: the context picks the right one
  const l3 = locate(t3, a);
  assert.equal(l3.start, t3.lastIndexOf("token bucket"));
});

test("anchor: whitespace does not matter (source vs DOM)", () => {
  const a = at("Hello   world,\n  how are you", "world,\n  how");
  const l = locate("Helloworld,how are you", a);
  assert.equal("Helloworld,how are you".slice(l.start, l.end), "world,how");
});

test("anchor: fuzzy after a small change inside, orphaned when gone", () => {
  const a = at(T, "A token bucket refills at a fixed rate.");
  const t2 = T.replace("refills at a fixed rate", "refills at a steady rate");
  const l = locate(t2, a);
  assert.equal(l.how, "fuzzy");
  assert.equal(t2.slice(l.start, l.end), "A token bucket refills at a steady rate.");
  assert.equal(locate("Something completely different here.", a), null);
  const r = reanchor(t2, a);
  assert.equal(r.exact, "A token bucket refills at a steady rate.");
});

test("projectUu5: Lsi, rich-text blocks, headers, entities, comment points", () => {
  const c = `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en"><Uu5Bricks.Section header="Limits"><Uu5RichTextBricks.Block uu5String="<uu5string/>Use a <strong>token</strong> bucket &amp; \\"quotas\\".<UuBookKit.Review.CommentPoint code=\\"abc\\"/> Next."/></Uu5Bricks.Section></UU5.Bricks.Lsi.Item><UU5.Bricks.Lsi.Item language="cs">Česky</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;
  const p = projectUu5(c, "en");
  assert.equal(squash(p.text).s, squash(`LimitsUse a token bucket & "quotas". Next.`).s);
  assert.equal(p.points.length, 1);
  assert.equal(p.points[0].code, "abc");
  assert.equal(p.text.slice(0, p.points[0].at).trim().endsWith('"quotas".'), true);
  assert.ok(!p.text.includes("Česky"));
  assert.ok(projectUu5(c, "cs").text.includes("Česky"));
  // every char maps back to its source
  const i = p.text.indexOf("token");
  assert.equal(c.slice(p.chars[i].at, p.chars[i].at + 5), "token");
});

test("replaceAnchored: inside an escaped attribute, across a tag", () => {
  const c = `<uu5string/><Uu5RichTextBricks.Block uu5String="<uu5string/>Use a <strong>token</strong> bucket and \\"quotas\\"."/>`;
  const p = projectUu5(c);
  const a = makeAnchor(p.text, p.text.indexOf("quotas"), p.text.indexOf("quotas") + 6);
  const r = replaceAnchored(c, null, a, 'limits "per user"');
  assert.ok(r.content.includes('and \\"limits \\"per user\\"\\".'), r.content);
  const b = makeAnchor(p.text, p.text.indexOf("a token"), p.text.indexOf("bucket") + 6);
  const r2 = replaceAnchored(c, null, b, "the leaky bucket");
  assert.ok(r2.content.includes("Use the leaky bucket<strong></strong> and") || r2.content.includes("Use the leaky bucket<strong></strong>"), r2.content);
  assert.equal(replaceAnchored(c, null, { exact: "nothing like it", prefix: "", suffix: "", start: 0, end: 3 }, "x"), null);
});

test("sentenceAround", () => {
  const t = "First one. Second sentence here! Third.";
  const s = sentenceAround(t, t.indexOf("sentence"));
  assert.equal(t.slice(s.start, s.end), "Second sentence here!");
  const e = sentenceAround(t, t.indexOf("!") + 1);
  assert.equal(t.slice(e.start, e.end), "Second sentence here!");
});
