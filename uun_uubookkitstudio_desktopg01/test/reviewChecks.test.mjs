import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { factCheckRequest, personaCheckRequest, FACT_MARK, PERSONA_MARK } from "../src/renderer/src/reviewChecks.js";
import { readPersonas, writePersonas, DEFAULT_PERSONAS } from "../src/main/personas.mjs";

test("factCheckRequest: verifies against materials and the web, annotates only, marks findings", () => {
  const r = factCheckRequest([{ code: "lora", name: "LoRa" }]);
  assert.match(r, /the page lora „LoRa“/);
  assert.match(r, /sources_search/);
  assert.match(r, /WebSearch/);
  assert.match(r, /Zastaralé/);
  assert.match(r, /kind suggestion/);
  assert.match(r, /Do NOT change the sections/);
  assert.ok(r.includes(`"${FACT_MARK} "`));
  assert.doesNotMatch(factCheckRequest([{ code: "a" }], { web: false }), /WebSearch/);
  assert.match(factCheckRequest([{ code: "a" }, { code: "b" }]), /2 pages of the book.*After every page/s);
  assert.equal(factCheckRequest([]), "");
});

test("personaCheckRequest: plays the persona, says what is hard, easy and missing, an overall difficulty", () => {
  const p = { name: "Bc. 1", background: "Zná Python.", goal: "Přehled." };
  const r = personaCheckRequest([{ code: "x", name: "X" }], p);
  assert.match(r, /THE READER: Bc\. 1\.\nZná Python\./);
  assert.match(r, /STAY IN THE ROLE/);
  for (const k of ["Těžké", "Chybí", "Zbytečné", "Nejasné", "Celkově", "1–5"]) assert.ok(r.includes(k), k);
  assert.ok(r.includes(`${PERSONA_MARK} Bc. 1 – `));
  assert.match(r, /Do not use the web/);
  assert.match(personaCheckRequest([{ code: "x" }], null), /as the rules describe it/);
  assert.equal(personaCheckRequest([], p), "");
});

test("personas: defaults until saved, the active one kept only when it exists", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "personas-"));
  try {
    assert.deepEqual(await readPersonas(dir), { active: null, list: DEFAULT_PERSONAS });
    const v = await writePersonas(dir, { active: "a", list: [{ id: "a", name: " Laik ", background: "Nic.", goal: "" }, { name: "" }] });
    assert.deepEqual(v, { active: "a", list: [{ id: "a", name: "Laik", background: "Nic.", goal: "" }] });
    assert.deepEqual(await readPersonas(dir), v);
    assert.equal((await writePersonas(dir, { active: "zzz", list: v.list })).active, null);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
