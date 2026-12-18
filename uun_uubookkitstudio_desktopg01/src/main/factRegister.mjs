// The facts of the book (.studio/facts.json): the key statements the agent wrote (numbers, defaults, versions, limits, names,
// definitions), each with its page. One subject has one value in the whole book: a new value of a subject another page states is a
// contradiction, found in code (not by the model) when the agent records it, when it writes a sentence that says otherwise, and after
// the request (turnCheck.mjs).
import path from "node:path";
import { readFile } from "node:fs/promises";
import { writeJson, STUDIO_DIR } from "@uun/uustudio-core/store";
import { textParts, plainText } from "../renderer/src/textBlocks.js";
import { oneLanguage } from "./bookLook.mjs";

const factsFile = (dir) => path.join(dir, STUDIO_DIR, "facts.json");

export async function readFacts(dir) {
  try { const j = JSON.parse(await readFile(factsFile(dir), "utf8")); return Array.isArray(j.facts) ? j.facts : []; } catch { return []; }
}
const writeFacts = (dir, facts) => writeJson(factsFile(dir), { facts });

// ---- normal forms

const fold = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** The subject as it is compared: no case, accents or punctuation. */
export const normSubject = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const STOP = new Set(["the", "of", "a", "an", "in", "on", "for", "and", "or", "to", "by", "with", "je", "se", "na", "pro", "a", "v", "ve", "z", "ze", "do", "od", "po", "pri", "u", "k", "ke", "o", "s", "so", "jako", "nebo", "ktery", "ktera", "ktere"]);
/** The words of a subject that must appear in a sentence for it to speak of it (their first five letters: Czech endings vary). */
export const subjectWords = (s) => normSubject(s).split(" ").filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => w.slice(0, 5));

// units of one dimension, to the base unit: 30 min = 1800 s, 868 MHz = 868000 kHz
const UNITS = [
  ["time", { ms: 0.001, s: 1, sec: 1, sek: 1, sekund: 1, sekundy: 1, sekunda: 1, second: 1, seconds: 1, min: 60, minut: 60, minuty: 60, minuta: 60, minute: 60, minutes: 60, h: 3600, hod: 3600, hodin: 3600, hodiny: 3600, hodina: 3600, hour: 3600, hours: 3600, den: 86400, dny: 86400, dni: 86400, dnu: 86400, day: 86400, days: 86400 }],
  ["freq", { hz: 1, khz: 1e3, mhz: 1e6, ghz: 1e9 }],
  ["length", { mm: 0.001, cm: 0.01, m: 1, km: 1000 }],
  ["data", { b: 1, bajt: 1, bajtu: 1, bajty: 1, byte: 1, bytes: 1, kb: 1e3, kib: 1024, mb: 1e6, mib: 1048576, gb: 1e9 }],
  ["rate", { "bit/s": 1, bps: 1, "kbit/s": 1e3, kbps: 1e3, "mbit/s": 1e6, mbps: 1e6 }],
  ["power", { mw: 0.001, w: 1, kw: 1000 }],
  ["dbm", { dbm: 1 }], ["db", { db: 1 }], ["percent", { "%": 1, procent: 1, percent: 1 }], ["volt", { mv: 0.001, kv: 1000 }], ["amp", { ua: 1e-6, "µa": 1e-6, ma: 0.001 }],
];
const UNIT = new Map(UNITS.flatMap(([dim, m]) => Object.entries(m).map(([u, f]) => [u, { dim, f }])));
// the Czech forms of the word units: "30 minutách", "5 sekundami", "2 hodinám"
const STEMS = [["minut", "min"], ["sekund", "s"], ["hodin", "h"], ["bajt", "b"], ["procent", "%"]];
const unitOf = (u) => { if (!u) return null; const k = u.toLowerCase(); if (UNIT.has(k)) return UNIT.get(k); const st = STEMS.find(([p]) => k.startsWith(p)); return st ? UNIT.get(st[1]) : null; };
const NUM = /([-\u2212]?\d+(?:[  ]\d{3})*(?:[.,]\d+)?)\s*(%|[a-zµ]+(?:\/s)?)?/giu;

/** The numbers with units of a text: [{ n, dim, base, raw }] (dim null for a bare number). */
export function quantitiesOf(text) {
  const out = [];
  for (const m of fold(text).matchAll(NUM)) {
    const n = Number(m[1].replace(/[  ]/g, "").replace("\u2212", "-").replace(",", "."));
    if (!Number.isFinite(n)) continue;
    const u = unitOf(m[2]);
    out.push({ n, dim: u?.dim ?? null, base: u ? n * u.f : n, raw: m[0].trim() });
  }
  return out;
}
/** A value as it is compared: a quantity (one number, with a unit or not) or the folded text. */
export function normValue(v) {
  const s = String(v ?? "").trim();
  const q = quantitiesOf(s);
  const rest = fold(s).replace(NUM, "").replace(/[^\p{L}]+/gu, "");
  if (q.length === 1 && (q[0].dim || !rest)) return { q: q[0] };
  return { text: fold(s).replace(/[^\p{L}\p{N}.]+/gu, " ").trim() };
}
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
export function sameValue(a, b) {
  const x = normValue(a), y = normValue(b);
  if (x.q && y.q) return x.q.dim === y.q.dim && near(x.q.base, y.q.base);
  if (x.q || y.q) return false;
  return x.text === y.text;
}

// ---- the register

/** Subjects with more than one value in the book: [{ subject, values: [{ value, pages, ids }] }]. */
export function conflictsOf(facts) {
  const by = new Map();
  for (const f of facts) { const k = normSubject(f.subject); if (!by.has(k)) by.set(k, []); by.get(k).push(f); }
  const out = [];
  for (const list of by.values()) {
    const values = [];
    for (const f of list) {
      const v = values.find((x) => sameValue(x.value, f.value));
      if (v) { v.pages.push(f.page); v.ids.push(f.id); } else values.push({ value: f.value, pages: [f.page], ids: [f.id] });
    }
    if (values.length > 1) out.push({ subject: list[0].subject, values });
  }
  return out;
}

const idOf = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Record the facts of a page: [{ subject, value, statement, source }]. A subject another page states with another value is a
 * contradiction and is not saved, unless `supersede` (the new value is the right one: the facts of the other pages go, and the pages
 * are returned to be fixed). The same subject on the same page is replaced. → { saved, contradictions, toFix }
 */
export async function recordFacts(dir, page, list, { supersede = false, by = "agent" } = {}) {
  const facts = await readFacts(dir);
  const saved = [], contradictions = [], toFix = new Set();
  for (const x of list) {
    const subject = String(x.subject ?? "").trim(), value = String(x.value ?? "").trim();
    if (!subject || !value) continue;
    const k = normSubject(subject);
    const others = facts.filter((f) => normSubject(f.subject) === k && f.page !== page && !sameValue(f.value, value));
    if (others.length && !supersede) { contradictions.push({ subject, value, book: others.map((f) => ({ value: f.value, page: f.page, statement: f.statement })) }); continue; }
    for (const f of others) toFix.add(f.page);
    const keep = facts.filter((f) => !(normSubject(f.subject) === k && (f.page === page || others.includes(f))));
    const fact = { id: idOf(), subject, value, statement: String(x.statement ?? "").trim(), page, ...(x.source ? { source: String(x.source) } : {}), by, at: new Date().toISOString() };
    facts.length = 0; facts.push(...keep, fact);
    saved.push(fact);
  }
  if (saved.length) await writeFacts(dir, facts);
  return { saved, contradictions, toFix: [...toFix] };
}

export async function removeFacts(dir, ids) {
  const set = new Set(ids ?? []), facts = await readFacts(dir);
  const rest = facts.filter((f) => !set.has(f.id));
  if (rest.length !== facts.length) await writeFacts(dir, rest);
  return facts.length - rest.length;
}

/** The facts of the pages that are gone from the book. */
export const orphanFacts = (facts, model) => facts.filter((f) => !model?.page?.[f.page]);

// ---- the text of the book against the register

/** The plain text of a uu5string (one language): its texts and the texts of its props. */
export function uu5Text(content, lang) {
  const c = oneLanguage(String(content ?? ""), lang);
  const tp = textParts(c).filter((x) => !x.lang || x.lang === lang).map((x) => (x.kind === "text" ? plainText(x.value) : x.value)).filter(Boolean);
  return tp.length ? tp.join("\n") : plainText(c);
}
/** The plain text of a page in one language: its perex and sections. */
export function pageText(model, code, lang) {
  const p = model?.page?.[code];
  if (!p) return "";
  const desc = typeof p.desc === "string" ? p.desc : p.desc?.[lang] ?? "";
  return [desc, ...(p.sectionOrderList ?? []).map((s) => model.section?.[`${code}/${s}`]?.content ?? "")].map((c) => uu5Text(c, lang)).join("\n");
}
const sentencesOf = (text) => String(text).split(/(?<=[.!?;:])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const speaksOf = (sentence, words) => { const f = fold(sentence); return words.length > 0 && words.every((w) => f.includes(w)); };

/** The facts that matter for a page: its own and those of other pages whose subject the page speaks of (at most `max`). */
export function factsForText(facts, text, page, { max = 30 } = {}) {
  const f = fold(text);
  const mine = facts.filter((x) => x.page === page);
  const others = facts.filter((x) => x.page !== page && (() => { const w = subjectWords(x.subject); return w.length && w.every((y) => f.includes(y)); })());
  return [...mine, ...others].slice(0, max);
}

/**
 * Sentences of `text` that speak of a fact of another page with another number: a sentence with all the words of the subject and a
 * quantity of the same dimension, none of them equal to the fact's. → [{ subject, expected, found, sentence, page }]
 */
export function contradictionsIn(text, facts, page) {
  const out = [];
  const sentences = sentencesOf(text);
  for (const fact of facts) {
    if (fact.page === page) continue;
    const v = normValue(fact.value);
    if (!v.q?.dim) continue;
    const words = subjectWords(fact.subject);
    for (const s of sentences) {
      if (!speaksOf(s, words)) continue;
      const qs = quantitiesOf(s).filter((q) => q.dim === v.q.dim);
      if (!qs.length || qs.some((q) => near(q.base, v.q.base))) continue;
      out.push({ subject: fact.subject, expected: fact.value, found: qs.map((q) => q.raw).join(", "), sentence: s.length > 220 ? `${s.slice(0, 219)}…` : s, page: fact.page });
      break;
    }
  }
  return out;
}

// small counts written as words ("pět kontrolních bodů", "five checkpoints"): their Czech and English forms, matched as whole words
const COUNT_WORDS = [
  [1, "jeden jedna jedno jednoho jednomu jednom jedne jedni jednu jednim one"], [2, "dva dve dvou dvema two"], [3, "tri trech trem tremi three"],
  [4, "ctyri ctyr ctyrech ctyrem ctyrmi four"], [5, "pet peti five"], [6, "sest sesti six"], [7, "sedm sedmi seven"], [8, "osm osmi eight"],
  [9, "devet deviti nine"], [10, "deset deseti ten"], [11, "jedenact jedenacti eleven"], [12, "dvanact dvanacti twelve"],
].map(([n, w]) => [n, w.split(" ")]);
const countsIn = (text) => {
  const words = new Set(fold(text).split(/[^\p{L}]+/u).filter(Boolean));
  return new Set(COUNT_WORDS.filter(([, forms]) => forms.some((w) => words.has(w))).map(([n]) => n));
};
/** The part of a word compared in an inflected text: Czech endings vary (doba / doby, zpráv / zprávy). */
const stemOf = (w) => (w.length >= 6 ? w.slice(0, 5) : w.length >= 4 ? w.slice(0, w.length - 1) : w);
const squash = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Whether a page still says its fact: the recorded sentence is on the page, or its value is (the number, also written as a word for a
 * small count; or the words, by their stems).
 */
export function pageStates(text, fact) {
  const st = squash(fact.statement);
  if (st.length >= 12 && squash(text).includes(st)) return true;
  const v = normValue(fact.value);
  if (v.q) return quantitiesOf(text).some((q) => q.dim === v.q.dim && near(q.base, v.q.base)) || (!v.q.dim && Number.isInteger(v.q.n) && countsIn(text).has(v.q.n));
  const f = fold(text).replace(/[^\p{L}\p{N}.]+/gu, " ");
  return v.text.split(" ").filter((w) => w.length >= 2).every((w) => f.includes(stemOf(w)));
}

/** A contradiction as one line for the agent. */
export const contradictionText = (c, names = new Map()) => `"${c.subject}" is ${c.expected} on page ${c.page}${names.get(c.page) ? ` "${names.get(c.page)}"` : ""}, here ${c.found}: «${c.sentence}»`;
