// The project files of translation (phase 7): translations.json remembers, per section and language, the source text a translation was
// made from (its fingerprint), so the window can say which translations are stale; glossary.json is the terminology of the book (a term
// in each language, a note, "keep" = not translated), used by the agent when translating and in the language review.
import path from "node:path";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { writeJson } from "@uun/uustudio-core/store";
import { sourceFingerprint } from "../renderer/src/translation.js";

export const TRANSLATIONS_FILE = "translations.json";
export const GLOSSARY_FILE = "glossary.json";

async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch (e) { if (e.code === "ENOENT") return fallback; throw new Error(`${path.basename(file)}: ${e.message}`); }
}
const queue = new Map();
/** Changes of one file run one after another. */
function locked(file, fn) {
  const run = (queue.get(file) ?? Promise.resolve()).catch(() => {}).then(fn);
  queue.set(file, run);
  return run;
}

export const readTranslations = async (dir) => (await readJson(path.join(dir, TRANSLATIONS_FILE), { items: {} })).items ?? {};

/** Remembers that the section `page/code` in `lang` was translated from `from` (its current text). */
export function recordTranslation(dir, page, code, lang, from, content) {
  const file = path.join(dir, TRANSLATIONS_FILE);
  return locked(file, async () => {
    const d = await readJson(file, { items: {} });
    d.items ??= {};
    const k = `${page}/${code}`;
    d.items[k] = { ...(d.items[k] ?? {}), [lang]: { from, fp: sourceFingerprint(content, from), at: new Date().toISOString() } };
    await writeJson(file, d);
    return d.items[k][lang];
  });
}

/** Rewrites local codes of pages / sections in the records (after a publish). */
export function remapTranslations(dir, map) {
  const m = map instanceof Map ? map : new Map(Object.entries(map ?? {}));
  const file = path.join(dir, TRANSLATIONS_FILE);
  return locked(file, async () => {
    const d = await readJson(file, null);
    if (!d?.items) return 0;
    let n = 0;
    d.items = Object.fromEntries(Object.entries(d.items).map(([k, v]) => { const [p, s] = k.split("/"); const nk = `${m.get(p) ?? p}/${m.get(s) ?? s}`; if (nk !== k) n++; return [nk, v]; }));
    if (n) await writeJson(file, d);
    return n;
  });
}

export const readGlossary = async (dir) => (await readJson(path.join(dir, GLOSSARY_FILE), { terms: [] })).terms ?? [];

/**
 * Adds or changes a term: { id?, text: { <lang>: term }, note?, keep? }; `remove: true` with an id deletes it. A term with the same text
 * in any language as an existing one changes that one. → the terms.
 */
export function setGlossaryTerm(dir, { id = null, text = {}, note, keep, remove = false } = {}) {
  const file = path.join(dir, GLOSSARY_FILE);
  return locked(file, async () => {
    const d = await readJson(file, { terms: [] });
    d.terms ??= [];
    const norm = (s) => String(s ?? "").trim().toLowerCase();
    let t = id ? d.terms.find((x) => x.id === id) : d.terms.find((x) => Object.entries(text).some(([l, v]) => v && norm(x.text?.[l]) === norm(v)));
    if (remove) { if (t) d.terms = d.terms.filter((x) => x !== t); }
    else {
      const clean = Object.fromEntries(Object.entries(text).filter(([l, v]) => /^[a-z]{2}(-[a-z]{2})?$/i.test(l) && String(v ?? "").trim()).map(([l, v]) => [l, String(v).trim().slice(0, 200)]));
      if (!t) {
        if (!Object.keys(clean).length) throw new Error("A term needs its text in at least one language.");
        t = { id: randomBytes(4).toString("hex"), text: {} };
        d.terms.push(t);
      }
      t.text = { ...t.text, ...clean };
      if (note !== undefined) t.note = String(note ?? "").slice(0, 500) || undefined;
      if (keep !== undefined) t.keep = Boolean(keep) || undefined;
    }
    d.terms.sort((a, b) => String(Object.values(a.text)[0] ?? "").localeCompare(String(Object.values(b.text)[0] ?? "")));
    await writeJson(file, d);
    return d.terms;
  });
}
