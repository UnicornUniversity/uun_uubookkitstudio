import { test } from "node:test";
import assert from "node:assert/strict";
import { courseTarget, previewCourse, downloadCourse } from "../src/main/courseSource.mjs";

const BID = "68b0367bb95a87a305483500";
const lesson = (oid, name) => ({ oid, name: { cs: name, en: `${name} EN` } });
const fake = (fail = new Set()) => {
  const calls = [];
  const get = async (cmd, p) => {
    calls.push([cmd, p]);
    if (cmd === "branch/load") return { data: { name: "Master", branchConfig: { data: { name: { cs: "Kurz IoT", en: "IoT course" }, primaryLanguage: "cs", languages: ["cs", "en"], blockList: ["b2", "b1"] } } } };
    if (cmd === "branch/loadStructure") return { blockList: [
      { oid: "b1", name: { cs: "Blok 1" }, topicList: [{ oid: "t1", name: { cs: "Téma 1" }, lessonList: [lesson("l1", "Lekce 1"), lesson("l2", "Lekce 2")] }] },
      { oid: "b2", name: { cs: "Blok 2" }, topicList: [{ oid: "t2", name: { cs: "Téma 2" }, lessonList: [lesson("l3", "Lekce 3")] }] },
    ] };
    if (cmd === "lesson/loadContentByBidAndOid") {
      if (fail.has(p.oid)) throw new Error("denied");
      return { data: { oid: p.oid, name: { cs: `Lekce ${p.oid}` }, desc: { cs: "<uu5string/>Popis lekce." }, itemList: [{ oid: "q", type: "question" }, { oid: "k", type: "knowledgeCard" }] },
        lessonContentList: [
          { oid: "k", type: "knowledgeCard", name: { cs: "Karta A" }, task: { cs: '<uu5string/><Uu5RichTextBricks.Block uu5String="<uu5string/><strong>IoT</strong> je síť věcí."/>' }, solution: { cs: "<uu5string/>Řešení." } },
          { oid: "q", type: "question", task: { cs: "<uu5string/>Co je IoT?" }, answerList: [{ cs: "<uu5string/>síť" }, { cs: "<uu5string/>pes" }], correctAnswerIndexList: [0] },
        ] };
    }
    throw new Error(`unexpected ${cmd}`);
  };
  return { get, calls };
};

test("courseTarget reads the base and the branch", () => {
  const c = courseTarget(`https://uuapp.plus4u.net/uu-coursekit-maing02/78462435-a9265f297b4c4b17a18db8a4bdb26034/home?bid=${BID}`);
  assert.deepEqual(c, { base: "https://uuapp.plus4u.net/uu-coursekit-maing02/78462435-a9265f297b4c4b17a18db8a4bdb26034", bid: BID });
  assert.equal(courseTarget("https://uuapp.plus4u.net/uu-coursekit-maing02/a9265f297b4c4b17a18db8a4bdb26034/home").bid, null);
  assert.equal(courseTarget(`https://uuapp.plus4u.net/uu-coursekit-maing02/a9265f297b4c4b17a18db8a4bdb26034/branch?id=${BID}`).bid, BID);
  assert.equal(courseTarget(`https://uuapp.plus4u.net/uu-coursekit-maing02/a9265f297b4c4b17a18db8a4bdb26034/courseMenu?id=${BID}`).bid, BID);
  assert.equal(courseTarget(`https://uuapp.plus4u.net/uu-coursekit-maing02/a9265f297b4c4b17a18db8a4bdb26034/home?id=xyz&bid=${BID}`).bid, BID);
  assert.equal(courseTarget("https://uuapp.plus4u.net/uu-bookkit-maing01/a9265f297b4c4b17a18db8a4bdb26034"), null);
});

test("previewCourse lists blocks, topics and lessons in the order of the course", async () => {
  const r = await previewCourse(fake().get, { bid: BID });
  assert.equal(r.title, "Kurz IoT");
  assert.deepEqual(r.pages.map((p) => `${p.indent}:${p.code}`), ["1:b2", "2:t2", "3:l3", "1:b1", "2:t1", "3:l1", "3:l2"]);
  await assert.rejects(previewCourse(fake().get, {}), /branch/);
});

test("downloadCourse writes the course as text with cards, questions and the right answer", async () => {
  const r = await downloadCourse(fake().get, { bid: BID, lang: "cs" });
  assert.equal(r.pages, 3); assert.equal(r.total, 3);
  assert.match(r.text, /^# Kurz IoT/);
  assert.ok(r.text.indexOf("## Blok 2") < r.text.indexOf("## Blok 1"));
  assert.match(r.text, /#### Lekce l1/);
  assert.match(r.text, /Popis lekce\./);
  assert.match(r.text, /IoT je síť věcí\./);
  assert.match(r.text, /- ✓ síť\n- pes/);
  assert.ok(r.text.indexOf("Co je IoT?") < r.text.indexOf("Karta A"), "items in the order of the lesson");
});

test("downloadCourse takes only the picked lessons and keeps a failed one as a note", async () => {
  const { get, calls } = fake(new Set(["l2"]));
  const r = await downloadCourse(get, { bid: BID, only: ["b1", "t1", "l2"] });
  assert.equal(calls.filter(([c]) => c.startsWith("lesson/")).length, 2, "l2 tried twice, l1 not at all");
  assert.equal(r.pages, 0); assert.equal(r.failed[0].code, "l2");
  assert.doesNotMatch(r.text, /Blok 2/);
  assert.match(r.text, /could not be downloaded: denied/);
  const all = await downloadCourse(fake().get, { bid: BID, only: ["t1"] });
  assert.equal(all.pages, 2, "a topic alone brings all its lessons");
});
