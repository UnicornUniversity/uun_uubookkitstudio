// Pull: loads the linked book from uuBookKit into the working state of the project (as in uuCourseKit Studio).
// A pull does not merge local changes: when the working state differs from the last pull, a "before-pull" version keeps it, so nothing
// is lost. The "pull" version is the base of the local changes (remote.json baseSnapshot) for the three-way publish.
import { createSnapshot } from "@uun/uustudio-core/snapshots";
import { normalizeRemote, entityMap, hashOf, keyOf, baseEntry } from "../bookModel/normalize.mjs";
import { validateEntity } from "../bookModel/schemas.mjs";
import { readModel, writeModel, readProject, readRemote, writeRemote, CONTENT_PARTS } from "../bookStore.mjs";

/** Entities whose working copy differs from the last pull: [key]. All of them when there was no pull. */
export function localChanges(model, remote) {
  const ents = entityMap(model), known = remote?.entities ?? {};
  const changed = Object.entries(ents).filter(([k, e]) => known[k]?.hash !== hashOf(e)).map(([k]) => k);
  const removed = Object.keys(known).filter((k) => !(k in ents));
  return [...changed, ...removed].sort();
}

export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

/**
 * The current state of the book in uuBookKit, normalized to the local model: { model, meta, failed }. Writes nothing.
 * Pages load `parallel` at a time; a page that fails is tried once more, and if it still fails the pull stops (a page missing from the
 * model would look deleted to the publish).
 */
export async function fetchRemote(client, { onProgress = () => {}, parallel = 6 } = {}) {
  onProgress({ step: "book" });
  const workspace = await client.loadWorkspace();
  // the authors (page About the book); a book that cannot give them keeps what the studio has (the publish leaves them)
  const about = await client.getAboutBook?.().catch(() => null) ?? null;
  // the types of captions (…/book/captionManager); a book that cannot give them keeps what the studio has
  const typeMap = (await client.getCaptionTypeMap?.().catch(() => null))?.typeMap ?? null;
  onProgress({ step: "structure" });
  const structure = await client.getBookStructure();
  const codes = Object.keys(structure?.itemMap ?? {});
  let done = 0;
  onProgress({ step: "pages", done, total: codes.length });
  const pages = await mapLimit(codes, parallel, async (code) => {
    const p = await client.loadPage(code).catch(() => client.loadPage(code));
    onProgress({ step: "pages", done: ++done, total: codes.length });
    return p;
  });
  return normalizeRemote({ workspace, about, typeMap, structure, pages });
}

/** The entities that do not pass the schemas: [{ key, issues }] (shown after the pull; uuBookKit does not validate uu5string). */
export function modelIssues(model) {
  const out = [];
  const check = (key, kind, value) => { const r = validateEntity(kind, value); if (!r.ok) out.push({ key, issues: r.issues.slice(0, 5) }); };
  if (model.book) check("book", "book", model.book);
  check("structure", "structure", model.structure);
  for (const p of Object.values(model.page)) check(keyOf.page(p.code), "page", p);
  for (const s of Object.values(model.section)) check(keyOf.section(s.page, s.code), "section", s);
  return out;
}

const counts = (model) => ({ pages: Object.keys(model.page).length, sections: Object.keys(model.section).length });

export async function pull({ dir, client, onProgress = () => {}, now = () => new Date() }) {
  const project = await readProject(dir);
  if (!project?.book?.baseUri) throw new Error("The project is not linked to a uuBookKit book.");

  const working = await readModel(dir);
  const remoteBefore = await readRemote(dir);
  const changed = remoteBefore ? localChanges(working, remoteBefore) : [];

  const { model, meta } = await fetchRemote(client, { onProgress });
  let beforeSnapshot = null;
  if (changed.length) beforeSnapshot = (await createSnapshot(dir, { kind: "before-pull", label: `local changes before pull (${changed.length})`, now: now(), parts: CONTENT_PARTS })).id;

  onProgress({ step: "write" });
  await writeModel(dir, model);
  const pulledAt = now().toISOString();
  const entities = Object.fromEntries(Object.entries(entityMap(model)).map(([k, e]) => [k, baseEntry(k, e, meta[k] ?? {})]));
  const snapshot = await createSnapshot(dir, { kind: "pull", label: "pull", now: now(), parts: CONTENT_PARTS, counts: async () => counts(model) });
  await writeRemote(dir, { baseUri: project.book.baseUri, awid: project.book.awid, pulledAt, bookName: model.book?.name ?? null, book: meta.book, structure: meta.structure, entities, baseSnapshot: snapshot.id });
  onProgress({ step: "done" });
  return { ok: true, pulledAt, counts: counts(model), issues: modelIssues(model), localChangesKept: changed.length, beforeSnapshot, snapshot: snapshot.id };
}
