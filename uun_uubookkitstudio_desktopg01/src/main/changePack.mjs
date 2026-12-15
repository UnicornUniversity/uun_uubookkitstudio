// Handing unpublished changes of a book to another author, who reviews and publishes them, as in uuCourseKit Studio (changePack.mjs
// there): a "change pack" as a binary of the book in uuBookKit (code bkstudio-changes). The pack holds the changed entities (removed
// ones by their key), the hash each had in the base of the sender (the state of the last download, .studio/remote.json) and the new
// pictures (assets/) they use. Taking it over is a three-way decision per item, as a publish compares: the receiver's item still as in
// the sender's base → the sender's version is written; already the same → nothing; changed on both sides → a conflict the receiver
// decides (mine | theirs). Only the items of the pack are written, after a snapshot. A gzipped JSON { manifest, entities, assets }.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import path from "node:path";
import { createSnapshot } from "@uun/uustudio-core/snapshots";
import { entityMap, hashOf, parseKey } from "./bookModel/normalize.mjs";
import { readModel, writeModel, readRemote, STUDIO_DIR, CONTENT_PARTS } from "./bookStore.mjs";
import { localChanges } from "./sync/pull.mjs";
import { ASSETS_DIR } from "./bookAssets.mjs";
import { versionOf } from "./bookShare.mjs";

export const PACK_CODE = "bkstudio-changes";
export const PACKS_FILE = path.join(STUDIO_DIR, "packs.json"); // { uploaded, taken, dismissed: version of the pack in the book, cache }
const MAX = 100 * 1024 * 1024;
const ASSET_URL = /app:\/\/studio\/project-asset\/[^/"'\\\s]+\/([\w.-]+)/g;

/** The new pictures an entity uses (files in assets/). */
const assetsOf = (e) => [...new Set([...JSON.stringify(e ?? null).matchAll(ASSET_URL)].map((m) => m[1]))];
const nameOf = (key, e, model) => {
  const p = parseKey(key);
  const lsi = (v) => (v && typeof v === "object" ? Object.values(v).find(Boolean) ?? null : v ?? null);
  if (p.kind === "page") return lsi(e?.name) ?? p.code;
  if (p.kind === "section") return `${lsi(model.page[p.page]?.name) ?? p.page} — sekce`;
  if (p.kind === "structure") return "Struktura knihy";
  return "Kniha";
};

/** The pack of the unpublished changes of `dir`: { buf, manifest } — or null when there are none. */
export async function packChanges(dir, { from = null, note = "", now = new Date() } = {}) {
  const [model, remote] = await Promise.all([readModel(dir), readRemote(dir)]);
  if (!remote) throw new Error("The book has not been downloaded yet: download it from uuBookKit first.");
  const keys = localChanges(model, remote);
  if (!keys.length) return null;
  const ents = entityMap(model), entities = {}, assets = {};
  for (const k of keys) if (k in ents) { entities[k] = ents[k]; for (const a of assetsOf(ents[k])) assets[a] ??= (await readFile(path.join(dir, ASSETS_DIR, a)).catch(() => null))?.toString("base64"); }
  const manifest = {
    kind: "uubookkit-changes", version: 1, at: now.toISOString(), from, note: String(note ?? "").slice(0, 4000), basePulledAt: remote.pulledAt ?? null,
    items: keys.map((k) => ({ key: k, change: !(k in ents) ? "removed" : remote.entities?.[k] ? "changed" : "added", name: nameOf(k, ents[k] ?? null, model), base: remote.entities?.[k]?.hash ?? null })),
  };
  const buf = gzipSync(Buffer.from(JSON.stringify({ manifest, entities, assets: Object.fromEntries(Object.entries(assets).filter(([, v]) => v)) })));
  if (buf.length > MAX) throw new Error(`The changes have ${Math.round(buf.length / 1048576)} MB, more than ${MAX / 1048576} MB.`);
  return { buf, manifest };
}

/** A pack read back: { manifest, entities: { key: entity }, assets: { file: Buffer } }. */
export function readPack(buf) {
  const v = JSON.parse(gunzipSync(buf).toString("utf8"));
  if (v?.manifest?.kind !== "uubookkit-changes") throw new Error("This is not a pack of book changes.");
  for (const it of v.manifest.items ?? []) if (!["book", "structure", "page", "section"].includes(parseKey(it.key).kind)) throw new Error(`Unknown entity in the pack: ${it.key}`);
  const assets = {};
  for (const [f, b] of Object.entries(v.assets ?? {})) if (/^[\w.-]+$/.test(f)) assets[f] = Buffer.from(String(b), "base64");
  return { manifest: v.manifest, entities: v.entities ?? {}, assets };
}

/** The pictures of the sender's project point at its folder: in the receiver's project at the receiver's folder. */
const toFolder = (e, dir) => (e == null ? e : JSON.parse(JSON.stringify(e).replace(/app:\/\/studio\/project-asset\/[^/"'\\\s]+\//g, `app://studio/project-asset/${encodeURIComponent(path.basename(dir))}/`)));

/** What taking the pack over would do, per item: { key, kind, name, change, action: "apply" | "same" | "conflict", mine, theirs }. */
export async function planTake(dir, pack) {
  const ents = entityMap(await readModel(dir));
  return (pack.manifest.items ?? []).map((it) => {
    const mine = ents[it.key] ?? null, theirs = toFolder(pack.entities[it.key] ?? null, dir);
    const mh = mine ? hashOf(mine) : null, th = theirs ? hashOf(theirs) : null;
    const action = mh === th ? "same" : mh === (it.base ?? null) ? "apply" : "conflict";
    return { key: it.key, kind: parseKey(it.key).kind, name: it.name, change: it.change, action, mine, theirs };
  });
}

/**
 * Takes the pack over: a snapshot first, then the items to apply and the conflicts resolved as "theirs" (resolutions { key: "mine" |
 * "theirs" }; an unresolved conflict stays mine), then the pictures. The structure lists every page (a page taken over without the
 * sender's structure keeps the place it had there). → { applied, kept, same, snapshot }.
 */
export async function applyPack(dir, pack, resolutions = {}, { now = new Date() } = {}) {
  const plan = await planTake(dir, pack);
  const take = plan.filter((p) => p.action === "apply" || (p.action === "conflict" && resolutions[p.key] === "theirs"));
  const snapshot = await createSnapshot(dir, { kind: "before-take", label: `Před převzetím změn (${take.length})`, now, parts: CONTENT_PARTS });
  const model = await readModel(dir);
  for (const p of take) {
    const k = parseKey(p.key);
    if (k.kind === "book") model.book = p.theirs;
    else if (k.kind === "structure") model.structure = p.theirs ?? [];
    else if (k.kind === "page") { if (p.theirs) model.page[k.code] = p.theirs; else { delete model.page[k.code]; for (const id of Object.keys(model.section)) if (id.startsWith(`${k.code}/`)) delete model.section[id]; } }
    else if (k.kind === "section") { const id = `${k.page}/${k.code}`; if (p.theirs) model.section[id] = p.theirs; else delete model.section[id]; }
  }
  // every page in the structure, only existing ones; the sections in the order lists exist
  const theirOrder = (pack.entities.structure ?? []).map((s) => s.code);
  model.structure = model.structure.filter((s) => model.page[s.code]);
  for (const code of Object.keys(model.page)) {
    if (model.structure.some((s) => s.code === code)) continue;
    const i = theirOrder.indexOf(code), prev = i > 0 ? theirOrder.slice(0, i).reverse().find((c) => model.structure.some((s) => s.code === c)) : null;
    const at = prev ? model.structure.findIndex((s) => s.code === prev) + 1 : model.structure.length;
    model.structure.splice(at, 0, (pack.entities.structure ?? []).find((s) => s.code === code) ?? { code, indent: 0, visible: true });
  }
  for (const id of Object.keys(model.section)) if (!model.page[id.split("/")[0]]) delete model.section[id];
  for (const p of Object.values(model.page)) p.sectionOrderList = (p.sectionOrderList ?? []).filter((c) => model.section[`${p.code}/${c}`]).concat(Object.values(model.section).filter((s) => s.page === p.code && !(p.sectionOrderList ?? []).includes(s.code)).map((s) => s.code));
  await writeModel(dir, model);
  for (const [file, data] of Object.entries(pack.assets)) {
    const f = path.join(dir, ASSETS_DIR, file);
    if (!(await readFile(f).catch(() => null))) { await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, data); }
  }
  return { applied: take.length, kept: plan.filter((p) => p.action === "conflict" && resolutions[p.key] !== "theirs").length, same: plan.filter((p) => p.action === "same").length, snapshot: snapshot.id };
}

export async function readPacks(dir) { try { return JSON.parse(await readFile(path.join(dir, PACKS_FILE), "utf8")); } catch { return {}; } }
export async function writePacks(dir, v) { await mkdir(path.join(dir, STUDIO_DIR), { recursive: true }); await writeFile(path.join(dir, PACKS_FILE), JSON.stringify(v, null, 2)); }

/** The pack in the book: { meta, version } | null. */
async function remotePack(client) { const meta = await client.getBinary(PACK_CODE); return meta ? { meta, version: versionOf(meta) } : null; }
async function loadPack(client) { return readPack((await client.getBinaryData(PACK_CODE)).data); }

/** Where the hand-over stands: { remote, manifest (without items, with count), mine, taken, dismissed, local } (local = unpublished changes here). */
export async function packState(dir, client) {
  const [r, kept, model, remote] = await Promise.all([remotePack(client), readPacks(dir), readModel(dir), readRemote(dir)]);
  const local = remote ? localChanges(model, remote).length : 0;
  if (!r) return { remote: null, local };
  let manifest = kept.cache?.version === r.version ? kept.cache.manifest : null;
  if (!manifest) { manifest = (await loadPack(client)).manifest; await writePacks(dir, { ...kept, cache: { version: r.version, manifest } }); }
  const { items = [], ...m } = manifest;
  return { remote: { mts: r.meta.sys?.mts ?? null }, manifest: { ...m, count: items.length }, mine: kept.uploaded === r.version, taken: kept.taken === r.version, dismissed: kept.dismissed === r.version, local };
}

/** Uploads the unpublished changes as a pack for another author (with a note). → { items }. */
export async function uploadPack(dir, client, { from = null, note = "" } = {}) {
  const p = await packChanges(dir, { from, note });
  if (!p) throw new Error("The book has no unpublished changes.");
  const r = await remotePack(client), file = { filename: "changes.bkstudio.json.gz", contentType: "application/gzip", data: p.buf };
  const description = `Předané nepublikované změny uuBookKit Studio · ${from?.name ?? "autor"} · ${p.manifest.at.slice(0, 16).replace("T", " ")}`;
  if (r) await client.updateBinaryData({ code: PACK_CODE, description, ...file });
  else await client.createBinary({ code: PACK_CODE, name: "uuBookKit Studio – předané změny", description, contentDisposition: "attachment", ...file });
  const now = await remotePack(client).catch(() => null);
  await writePacks(dir, { ...(await readPacks(dir)), uploaded: now?.version ?? null, cache: now ? { version: now.version, manifest: p.manifest } : null });
  return { items: p.manifest.items.length };
}

/** What taking the pack over would do: the items with the action and both versions for the conflicts. */
export async function planPack(dir, client) {
  if (!(await remotePack(client))) throw new Error("The book has no handed-over changes.");
  const pack = await loadPack(client), remote = await readRemote(dir);
  const { items, ...m } = pack.manifest;
  return { manifest: { ...m, count: items.length }, newerBase: Boolean(remote?.pulledAt && m.basePulledAt && remote.pulledAt < m.basePulledAt), items: (await planTake(dir, pack)).map((x) => (x.action === "conflict" ? x : { ...x, mine: undefined, theirs: undefined })) };
}

/** Takes the pack over (resolutions { key: "mine" | "theirs" } for the conflicts). */
export async function takePack(dir, client, resolutions = {}) {
  const r = await remotePack(client);
  if (!r) throw new Error("The book has no handed-over changes.");
  const pack = await loadPack(client);
  const out = await applyPack(dir, pack, resolutions);
  await writePacks(dir, { ...(await readPacks(dir)), taken: r.version, takenFrom: pack.manifest.from ?? null });
  return { ...out, from: pack.manifest.from ?? null };
}

export async function dismissPack(dir, client) {
  const r = await remotePack(client);
  if (r) await writePacks(dir, { ...(await readPacks(dir)), dismissed: r.version });
  return true;
}

/** After a publish of the receiver: the pack they took is marked published, so the sender sees it (the same pack, publishedAt / By). */
export async function markPackPublished(dir, client, { by = null, now = new Date() } = {}) {
  const [r, kept] = await Promise.all([remotePack(client), readPacks(dir)]);
  if (!r || kept.taken !== r.version) return false;
  const pack = await loadPack(client);
  if (pack.manifest.publishedAt) return false;
  pack.manifest.publishedAt = now.toISOString(); pack.manifest.publishedBy = by;
  const buf = gzipSync(Buffer.from(JSON.stringify({ manifest: pack.manifest, entities: pack.entities, assets: Object.fromEntries(Object.entries(pack.assets).map(([k, v]) => [k, v.toString("base64")])) })));
  await client.updateBinaryData({ code: PACK_CODE, filename: "changes.bkstudio.json.gz", contentType: "application/gzip", data: buf });
  const after = await remotePack(client).catch(() => null);
  await writePacks(dir, { ...kept, taken: after?.version ?? kept.taken, cache: after ? { version: after.version, manifest: pack.manifest } : kept.cache });
  return true;
}
