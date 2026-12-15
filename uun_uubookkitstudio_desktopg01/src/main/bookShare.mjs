// Sharing the studio data of a book with the other authors, as uuCourseKit Studio shares a course through the attachments of its
// branch (branchShare.mjs there). The content of the book is in uuBookKit already; what only the studio has travels as one binary of
// the book (code bkstudiodata): the rules, the materials (sources/), the review comments (annotations.json), the comments for the agent
// (.studio/notes.json), the personas of the review, the translations and the glossary. A gzipped JSON { version, by, at, files: { rel: base64 } }.
// The binary changed since the last sync of this project (another author uploaded) is a conflict: reported, replaced only with `force`.
// A download first keeps the current shared data in .studio/backups/; the comments merge with the local ones (both authors' threads
// and marks stay), the rest is replaced.
import { readdir, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import { STUDIO_DIR, RULES_FILE } from "./bookStore.mjs";

// letters only: createBinary of uuBookKit refuses a code with "-" (getBinary takes it)
export const SHARE_CODE = "bkstudiodata";
export const SHARE_FILE = path.join(STUDIO_DIR, "share.json");
export const BACKUP_DIR = path.join(STUDIO_DIR, "backups");
const MAX = 100 * 1024 * 1024;
/** What is shared: single files and whole folders (relative, with /). */
export const SHARED_FILES = [RULES_FILE, "annotations.json", "translations.json", "glossary.json", ".studio/notes.json", ".studio/personas.json"];
const SHARED_DIRS = ["sources"];

const time = (x) => String(x ?? "");
const later = (a, b, stamp) => (time(stamp(b)) > time(stamp(a)) ? b : a);
function byId(local = [], remote = [], pick) {
  const out = new Map(local.map((x) => [x.id, x]));
  for (const r of remote) out.set(r.id, out.has(r.id) ? pick(out.get(r.id), r) : r);
  return [...out.values()];
}
function byKey(local = {}, remote = {}, stamp = (v) => v?.at) {
  const out = { ...local };
  for (const [k, v] of Object.entries(remote ?? {})) out[k] = k in out ? later(out[k], v, stamp) : v;
  return out;
}

/**
 * Two versions of annotations.json → the merged one: the annotations of both authors; the same annotation takes the state of the side
 * changed later (status, colour, kind…) and the messages of both threads; the marks "reviewed" by the later time.
 */
export function mergeAnnotations(local, remote) {
  const l = local ?? {}, r = remote ?? {};
  const items = byId(l.items, r.items, (a, b) => {
    const win = later(a, b, (x) => x.updatedAt ?? x.createdAt);
    const thread = byId(a.thread, b.thread, (x, y) => later(x, y, (m) => m.edited ?? m.at)).sort((x, y) => time(x.at).localeCompare(time(y.at)));
    return { ...win, thread };
  });
  return { ...l, ...r, items, reviewed: byKey(l.reviewed, r.reviewed), agentChecked: byKey(l.agentChecked, r.agentChecked), labels: { ...(l.labels ?? {}), ...(r.labels ?? {}) } };
}

/** Two versions of .studio/notes.json: per part of the book the later comment or removal wins. */
export function mergeNotes(local, remote) {
  const l = local ?? {}, r = remote ?? {}, notes = {}, removed = {};
  for (const k of new Set([...Object.keys(l.notes ?? {}), ...Object.keys(r.notes ?? {}), ...Object.keys(l.removed ?? {}), ...Object.keys(r.removed ?? {})])) {
    const n = [l.notes?.[k], r.notes?.[k]].filter(Boolean).sort((a, b) => time(a.at).localeCompare(time(b.at))).at(-1);
    const gone = [l.removed?.[k], r.removed?.[k]].filter(Boolean).map(time).sort().at(-1);
    if (n && (!gone || time(n.at) > gone)) notes[k] = n; else if (gone) removed[k] = gone;
  }
  return { notes, removed };
}

/** The files merged instead of replaced, by their path in the project. */
export const MERGED = { "annotations.json": mergeAnnotations, ".studio/notes.json": mergeNotes };

const posix = (p) => p.split(path.sep).join("/");
async function walk(dir, rel) {
  const out = [];
  let entries = [];
  try { entries = await readdir(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.name === ".DS_Store") continue;
    const r = `${rel}/${e.name}`;
    if (e.isDirectory()) out.push(...await walk(dir, r)); else if (e.isFile()) out.push(r);
  }
  return out;
}

/** The shared files of the project: [rel] (sorted). */
export async function sharedFiles(dir) {
  const out = [];
  for (const f of SHARED_FILES) { try { await readFile(path.join(dir, f)); out.push(posix(f)); } catch { /* not there */ } }
  for (const d of SHARED_DIRS) out.push(...await walk(dir, d));
  return out.sort();
}

/** A path inside the shared data that belongs to it (and cannot leave the project folder), else null. */
export function sharedRel(name) {
  const p = String(name).replace(/\\/g, "/");
  if (!p || p.endsWith("/") || p.startsWith("/") || /^[a-zA-Z]:/.test(p) || p.split("/").some((s) => s === ".." || s === "" || s === ".")) return null;
  return SHARED_FILES.includes(p) || SHARED_DIRS.some((d) => p.startsWith(`${d}/`)) ? p : null;
}

export const hash = (buf) => createHash("sha1").update(buf).digest("hex");
/** The files as they are now, { rel: Buffer }, and their hash (the same files give the same hash, whoever packs them). */
async function current(dir) {
  const files = {};
  for (const rel of await sharedFiles(dir)) files[rel] = await readFile(path.join(dir, rel));
  // personal notes (visibility "me") stay with their author: a download keeps the local ones (the comments merge)
  if (files["annotations.json"]) {
    try { const a = JSON.parse(files["annotations.json"].toString("utf8")); files["annotations.json"] = Buffer.from(JSON.stringify({ ...a, items: (a.items ?? []).filter((x) => x.visibility !== "me") }, null, 2)); } catch { /* kept as it is */ }
  }
  const h = createHash("sha1");
  for (const [rel, b] of Object.entries(files)) h.update(rel).update("\0").update(b).update("\0");
  return { files, hash: h.digest("hex") };
}
/** The hash of what a download replaces (not the merged comments): what the author would lose. */
async function plainHash(dir) {
  const h = createHash("sha1");
  for (const rel of (await sharedFiles(dir)).filter((r) => !MERGED[r])) h.update(rel).update("\0").update(await readFile(path.join(dir, rel))).update("\0");
  return h.digest("hex");
}

/** The package of the shared data: a gzipped JSON. */
export async function packShared(dir, by = null) {
  const { files } = await current(dir);
  const buf = gzipSync(Buffer.from(JSON.stringify({ version: 1, by, at: new Date().toISOString(), files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.toString("base64")])) })));
  if (buf.length > MAX) throw new Error(`The shared data has ${Math.round(buf.length / 1048576)} MB, more than ${MAX / 1048576} MB.`);
  return buf;
}
export function unpackShared(buf) {
  const v = JSON.parse(gunzipSync(buf).toString("utf8"));
  if (!v || typeof v.files !== "object") throw new Error("The shared data of the book is not readable.");
  return { by: v.by ?? null, at: v.at ?? null, files: Object.fromEntries(Object.entries(v.files).map(([k, x]) => [k, Buffer.from(String(x), "base64")])) };
}

/**
 * Writes downloaded shared data over the project: its files replace the local ones, except the comments, which merge (MERGED); shared
 * files it does not have are removed (the merged ones stay). → { files: [rel], merged: [rel] } (merged: the local side added something).
 */
export async function applyShared(dir, files) {
  const wanted = new Set(), merged = [];
  for (const [name, buf] of Object.entries(files)) {
    const rel = sharedRel(name);
    if (!rel) continue;
    wanted.add(rel);
    const file = path.join(dir, rel);
    let data = buf;
    if (MERGED[rel]) {
      const local = await readFile(file, "utf8").then(JSON.parse, () => null);
      let remote = null;
      try { remote = JSON.parse(buf.toString("utf8")); } catch { /* a broken file: the local one stays */ }
      if (local && !remote) continue;
      if (local && remote) { const m = MERGED[rel](local, remote); if (!isDeepStrictEqual(m, remote)) { data = Buffer.from(JSON.stringify(m, null, 2)); merged.push(rel); } }
    }
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  }
  for (const rel of await sharedFiles(dir)) if (!wanted.has(rel) && !MERGED[rel]) await rm(path.join(dir, rel), { force: true });
  return { files: [...wanted], merged };
}

export async function readShare(dir) { try { return JSON.parse(await readFile(path.join(dir, SHARE_FILE), "utf8")); } catch { return {}; } }
async function writeShare(dir, s) { await mkdir(path.join(dir, STUDIO_DIR), { recursive: true }); await writeFile(path.join(dir, SHARE_FILE), JSON.stringify(s, null, 2)); }

/** What identifies one upload of the binary: its revision, time and size (uuBookKit gives a new revision with every upload). */
export const versionOf = (meta) => (meta ? [meta.sys?.rev ?? "", meta.sys?.mts ?? meta.mts ?? "", meta.size ?? meta.data?.size ?? ""].join("|") : null);
/** Who uploaded and when, as the binary says (its description carries the name of the author). */
const who = (meta) => (meta ? { name: /·\s*([^·]+?)\s*·/.exec(meta.description ?? "")?.[1] ?? null, mts: meta.sys?.mts ?? null, size: meta.size ?? null } : null);
const slug = (s) => String(s || "kniha").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 50) || "kniha";

/**
 * Where the shared data stands: { remote: { name, mts, size } | null, local: { files, changed }, synced, newer, dismissed }.
 * `newer`: the book has data this project has not taken (someone else uploaded) and the author has not dismissed it.
 */
export async function shareState(dir, client) {
  const [meta, kept, now] = await Promise.all([client.getBinary(SHARE_CODE), readShare(dir), current(dir)]);
  const v = versionOf(meta), synced = Boolean(meta && kept.remote === v), newer = Boolean(meta && !synced);
  return { remote: who(meta), local: { files: Object.keys(now.files).length, changed: kept.local !== now.hash }, synced, newer, dismissed: Boolean(newer && kept.dismissed === v) };
}

/**
 * Uploads the shared data (only when it changed). → { ok, unchanged } or { conflict: { name, mts } } when the binary in the book changed
 * since the last sync of this project (another author) and `force` is not set.
 */
export async function uploadShared(dir, client, { bookName = "", by = null, force = false } = {}) {
  const [meta, kept, now] = await Promise.all([client.getBinary(SHARE_CODE), readShare(dir), current(dir)]);
  if (!force && meta && kept.remote !== versionOf(meta)) return { conflict: who(meta) };
  if (meta && kept.remote === versionOf(meta) && kept.local === now.hash) return { ok: true, unchanged: true };
  if (!meta && !Object.keys(now.files).length) return { ok: true, unchanged: true }; // nothing to share yet
  const data = await packShared(dir, by), filename = `${slug(bookName)}.bkstudio.json.gz`, contentType = "application/gzip";
  const description = `Sdílená data uuBookKit Studio (pravidla, materiály, komentáře) · ${by?.name ?? "autor"} · ${new Date().toISOString().slice(0, 16).replace("T", " ")}`;
  if (meta) await client.updateBinaryData({ code: SHARE_CODE, filename, contentType, data, description });
  else await client.createBinary({ code: SHARE_CODE, name: "uuBookKit Studio – sdílená data", description, filename, contentType, data });
  const after = await client.getBinary(SHARE_CODE).catch(() => null);
  const { dismissed, ...rest } = kept; void dismissed;
  await writeShare(dir, { ...rest, remote: versionOf(after), local: now.hash, plain: await plainHash(dir), syncedAt: new Date().toISOString() });
  return { ok: true, unchanged: false };
}

/** Downloads the shared data of the book over the project (after a backup). → { ok, files, merged, backup, from } | { missing } | { conflict }. */
export async function downloadShared(dir, client, { force = false } = {}) {
  const [meta, kept] = await Promise.all([client.getBinary(SHARE_CODE), readShare(dir)]);
  if (!meta) return { missing: true };
  const before = await current(dir);
  // the local data changed since the last sync and the book has the same data as then: a download would only lose local work
  if (!force && kept.remote === versionOf(meta) && kept.local && kept.local !== before.hash) return { conflict: { localChanged: true, ...who(meta) } };
  const { data } = await client.getBinaryData(SHARE_CODE);
  const pack = unpackShared(data);
  let backup = null;
  if (Object.keys(before.files).length) {
    await mkdir(path.join(dir, BACKUP_DIR), { recursive: true });
    backup = posix(path.join(BACKUP_DIR, `before-share-download-${new Date().toISOString().replace(/[:.]/g, "-")}.json.gz`));
    await writeFile(path.join(dir, backup), await packShared(dir));
  }
  const written = await applyShared(dir, pack.files);
  const after = await current(dir);
  // what was merged in from this project is not in the book yet: the project then shows local changes to upload
  const { dismissed, ...rest } = kept; void dismissed;
  await writeShare(dir, { ...rest, remote: versionOf(meta), local: written.merged.length ? "merged" : after.hash, plain: await plainHash(dir), syncedAt: new Date().toISOString() });
  return { ok: true, files: written.files.length, merged: written.merged, backup, from: { ...who(meta), name: pack.by?.name ?? who(meta)?.name ?? null, at: pack.at } };
}

/**
 * After a download of the book: takes the shared data when that loses nothing here (the book has data this project has not taken and
 * the rules and materials did not change here since the last sync; the comments merge). → { taken } | { ask } | { none }.
 */
export async function autoTakeShared(dir, client) {
  const st = await shareState(dir, client);
  if (!st.newer) return { none: true };
  const kept = await readShare(dir);
  const lose = kept.plain ? kept.plain !== (await plainHash(dir)) : Boolean(st.local.files && (await sharedFiles(dir)).some((r) => !MERGED[r]));
  if (lose) return { ask: true };
  const r = await downloadShared(dir, client);
  return r.ok ? { taken: { files: r.files, merged: r.merged, from: r.from } } : r.conflict ? { ask: true } : { none: true };
}

/** The author does not want the shared data the book has now (the offer comes back when someone uploads again). */
export async function dismissShared(dir, client) {
  const meta = await client.getBinary(SHARE_CODE);
  if (meta) await writeShare(dir, { ...(await readShare(dir)), dismissed: versionOf(meta) });
  return true;
}
