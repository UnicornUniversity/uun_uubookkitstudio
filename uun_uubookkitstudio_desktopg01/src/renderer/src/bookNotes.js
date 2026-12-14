// Comments of the authors for the agent on the book as it is (a page, a section): what should change where. Written in the page view,
// kept in the project (.studio/notes.json, main/notes.mjs) and sent to the agent with the next message of the chat, then cleared
// (as the comments on the structure in uuCourseKit Studio). The window keeps a copy per book, so reading them is immediate.
import { useState, useEffect } from "uu5g05";
import { t as tr } from "@uun/uustudio-ui/i18n.js";
import { call, on } from "./api.js";

const nameOf = (dir) => String(dir ?? "").split(/[\\/]/).pop();
const cache = new Map(); // book folder name → { [key]: note }
const loaded = new Set();
const subs = new Set();
const tell = (dir) => { for (const fn of subs) fn(dir); };

async function load(dir) {
  try {
    const notes = await call("notes:get", dir);
    cache.set(nameOf(dir), notes ?? {});
  } catch { cache.set(nameOf(dir), cache.get(nameOf(dir)) ?? {}); }
  loaded.add(nameOf(dir));
  tell(dir);
}
try { on("notes:changed", (p) => { if (p?.dir) load(p.dir); }); } catch { /* outside the app (tests) */ }

/** { [key]: { note, label, where, at, by } } — key "page/<code>" or "section/<page>/<code>". */
export function readNotes(dir) {
  if (!loaded.has(nameOf(dir))) { loaded.add(nameOf(dir)); load(dir); }
  return cache.get(nameOf(dir)) ?? {};
}
/** Sets (or, with an empty note, removes) the comment of a page or a section. */
export function setNote(dir, key, note, meta = {}) {
  const notes = { ...readNotes(dir) }, t = String(note ?? "").trim();
  if (t) notes[key] = { ...notes[key], ...meta, note: t }; else delete notes[key];
  cache.set(nameOf(dir), notes); tell(dir); // at once in the window; the file follows
  call("notes:set", dir, key, t, meta).catch(() => load(dir));
}
/** The comments were sent to the agent: removed (only those sent, when `keys` is given). */
export const clearNotes = (dir, keys) => {
  const notes = { ...readNotes(dir) };
  for (const k of keys ?? Object.keys(notes)) delete notes[k];
  cache.set(nameOf(dir), notes); tell(dir);
  call("notes:clear", dir, keys ?? null).catch(() => load(dir));
};

/** The comments of the book, kept in step with every change (any component of the window, a download of the shared data). */
export function useNotes(dir) {
  const [notes, setNotes] = useState(() => readNotes(dir));
  useEffect(() => {
    setNotes(readNotes(dir));
    const fn = (d) => { if (nameOf(d) === nameOf(dir)) setNotes(cache.get(nameOf(dir)) ?? {}); };
    subs.add(fn);
    return () => subs.delete(fn);
  }, [dir]);
  return notes;
}

const KIND = { page: tr("Stránka", "Page"), section: tr("Sekce", "Section") };

/** The list for the agent and for the chat: [{ key, label, note }]. */
export function notesList(notes) {
  return Object.entries(notes ?? {}).map(([key, v]) => ({ key, label: `${KIND[key.split("/")[0]] ?? tr("Položka", "Item")} ${tr("„", "“")}${v.label || tr("(bez názvu)", "(untitled)")}“${v.where ? ` (${v.where})` : ""}`, note: v.note }));
}

/** What the agent reads: each page or section with its key and the comment on it. */
export function notesMessage(list) {
  if (!list?.length) return "";
  const lines = list.map((n) => `- ${n.label} [${n.key}]: ${n.note}`).join("\n");
  return tr(
    `Moje komentáře ke knize (co se kde má změnit; klíč „page/<kód stránky>“ nebo „section/<kód stránky>/<kód sekce>“ — stránku přečti nástrojem page_get, sekci section_get):\n${lines}`,
    `My comments on the book (what should change where; the key "page/<page code>" or "section/<page code>/<section code>" — read the page with page_get, the section with section_get):\n${lines}`,
  );
}
