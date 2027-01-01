// Pictures of a book project, kept locally as in uuCourseKit Studio:
//  - the pictures of the book (binaries of uuBookKit) are all downloaded into .studio/images/<code> when the book is downloaded
//    (bookImages.mjs keeps the same cache for the window), so the book is complete offline and the agent can look at them;
//  - a new picture (a file of the author, a picture of the agent, a picture of the source book in a copy) is a file in assets/ and in the
//    sections an address app://studio/project-asset/<project folder>/<file>. Publikovat uploads it as a binary of the book
//    (createBinary), puts the address of uuBookKit (…/getBinaryData?code=…) in its place and keeps the file as the cached binary.
import { mkdir, readFile, writeFile, copyFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { readModel, writeModel, STUDIO_DIR } from "./bookStore.mjs";
import { plainImages } from "../renderer/src/display.js";
import { bookImage, imagesDir } from "./bookImages.mjs";

export const ASSETS_DIR = "assets";
const MAP_FILE = "assets.json"; // in .studio: file → binary code of the book it was uploaded to
const FILE_RE = /^[\w-]{1,80}\.(png|jpe?g|gif|webp|svg)$/i;
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg" };
const TYPE = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const assetUrl = (dir, file) => `app://studio/project-asset/${encodeURIComponent(path.basename(dir))}/${file}`;
/** The addresses of local pictures in a text: → [{ url, file }]. */
export const ASSET_RE = /app:\/\/studio\/project-asset\/[^/"'\\\s]+\/([\w.-]+)/g;
export const typeOf = (file) => TYPE[path.extname(file).slice(1).toLowerCase()] ?? "application/octet-stream";

/** A picture in the uu5string of the book (as uuBookKit writes it). */
export const imageTag = (src, alt = "") => `<Uu5ImagingBricks.Image src="${src}" alt="${String(alt).replace(/["<>\\]/g, "")}"/>`;

/** Keeps a picture in assets/ under the hash of its bytes: → the file name. */
export async function saveAsset(dir, data, type) {
  const ext = EXT[type] ?? (/^(png|jpe?g|gif|webp|svg)$/i.test(type ?? "") ? type.toLowerCase() : null);
  if (!ext) throw new Error("Only pictures (png, jpg, gif, webp, svg) can be put into the book.");
  if (data.length > 20 * 1024 * 1024) throw new Error("The picture is larger than 20 MB.");
  const file = `${createHash("sha1").update(data).digest("hex").slice(0, 16)}.${ext}`;
  await mkdir(path.join(dir, ASSETS_DIR), { recursive: true });
  const to = path.join(dir, ASSETS_DIR, file);
  if (!(await stat(to).catch(() => null))) await writeFile(to, data);
  return file;
}

/** A file of the author into assets/: → the file name. */
export async function addAssetFile(dir, from) {
  const ext = path.extname(from).slice(1).toLowerCase();
  if (!TYPE[ext]) throw new Error("Only pictures (png, jpg, gif, webp, svg) can be put into the book.");
  return saveAsset(dir, await readFile(from), TYPE[ext]);
}

/** A local picture for the window: → { type, data }. */
export async function readAsset(dir, file) {
  if (!FILE_RE.test(file)) throw new Error(`Not a picture of the project: ${file}`);
  return { type: typeOf(file), data: await readFile(path.join(dir, ASSETS_DIR, file)) };
}

/** Every text of the book (sections, perexes, texts of the book): [{ get, set }]. */
function textsOf(model) {
  const out = [];
  for (const s of Object.values(model.section)) out.push({ get: () => s.content ?? "", set: (v) => { s.content = v; } });
  for (const p of Object.values(model.page)) out.push({ get: () => p.desc ?? "", set: (v) => { p.desc = v; } });
  if (model.book) for (const k of ["desc", "intro", "textPageTested", "textPageUnderConstruction", "textPageClosed", "textPageNotFound"]) if (typeof model.book[k] === "string") out.push({ get: () => model.book[k], set: (v) => { model.book[k] = v; } });
  return out;
}

/** The binary codes of the book's pictures used in the texts of a model. */
export function bookImageCodes(model, baseUri) {
  const re = new RegExp(`${reEsc(baseUri)}/getBinaryData\\?code=([\\w.-]+)`, "g");
  const codes = new Set();
  for (const x of textsOf(model)) for (const m of plainImages(x.get(), { baseUri }).matchAll(re)) codes.add(m[1]);
  return [...codes];
}

/** Downloads every picture of the book not yet in the cache (`download(code)` → { type, data }): → { total, downloaded, failed }. */
export async function downloadImages({ dir, baseUri, download, parallel = 4, onProgress = () => {} }) {
  const codes = bookImageCodes(await readModel(dir), baseUri);
  const missing = [];
  for (const c of codes) if (!(await stat(path.join(imagesDir(dir), c)).catch(() => null))) missing.push(c);
  let next = 0, done = 0, failed = 0;
  onProgress({ step: "images", done, total: missing.length });
  await Promise.all(Array.from({ length: Math.min(parallel, missing.length) }, async () => {
    while (next < missing.length) {
      const c = missing[next++];
      try { await bookImage(dir, c, download); } catch { failed++; }
      onProgress({ step: "images", done: ++done, total: missing.length });
    }
  }));
  return { total: codes.length, downloaded: missing.length - failed, failed };
}

/** The local pictures used in the texts of the project. */
export async function usedAssets(dir) {
  const files = new Set();
  for (const x of textsOf(await readModel(dir))) for (const m of x.get().matchAll(ASSET_RE)) files.add(m[1]);
  return [...files];
}

/**
 * Before a publish: uploads the local pictures used in the texts as binaries of the book and puts the addresses of uuBookKit in their
 * place (the project keeps the file as the cached binary). → { uploaded: [{ file, code }] }.
 */
export async function uploadAssets({ dir, client, baseUri, onProgress = () => {} }) {
  const model = await readModel(dir);
  const texts = textsOf(model);
  const files = new Set();
  for (const x of texts) for (const m of x.get().matchAll(ASSET_RE)) files.add(m[1]);
  if (!files.size) return { uploaded: [] };
  const mapFile = path.join(dir, STUDIO_DIR, MAP_FILE);
  const map = JSON.parse(await readFile(mapFile, "utf8").catch(() => "{}"));
  const uploaded = [];
  let n = 0;
  for (const file of files) {
    onProgress({ step: "images", done: n++, total: files.size });
    if (map[file]?.baseUri === baseUri) continue;
    const { type, data } = await readAsset(dir, file);
    const r = await client.createBinary({ name: file, filename: file, contentType: type, data });
    const code = r?.code ?? r?.binary?.code;
    if (!code) throw new Error("uuBookKit nevrátil kód obrázku.");
    map[file] = { baseUri, code };
    await mkdir(path.dirname(mapFile), { recursive: true });
    await writeFile(mapFile, JSON.stringify(map, null, 2));
    // the file is the binary: the window and the agent keep seeing it without downloading
    await mkdir(imagesDir(dir), { recursive: true });
    await copyFile(path.join(dir, ASSETS_DIR, file), path.join(imagesDir(dir), code));
    await writeFile(path.join(imagesDir(dir), `${code}.type`), type);
    uploaded.push({ file, code });
  }
  for (const x of texts) {
    const v = x.get(), w = v.replace(ASSET_RE, (m, file) => (map[file]?.baseUri === baseUri ? `${baseUri}/getBinaryData?code=${map[file].code}` : m));
    if (w !== v) x.set(w);
  }
  await writeModel(dir, model);
  onProgress({ step: "images", done: files.size, total: files.size });
  return { uploaded };
}

/**
 * The pictures of another book in a text (a copy into a new book): each binary of `fromBase` becomes a local picture of the project `dir`
 * (`read(code)` → { type, data }, from the cache of the source project). → the text. A picture that cannot be read keeps its address in `fromBase`.
 */
export async function localizeImages(text, { dir, fromBase, read }) {
  const re = new RegExp(`${reEsc(fromBase)}/getBinaryData\\?code=([\\w.-]+)(?:&(?:amp;)?contentDisposition=\\w+)?`, "g");
  text = plainImages(text, { baseUri: fromBase }); // a picture given only by its code would be looked for in the new book
  const found = new Map();
  for (const m of String(text).matchAll(re)) found.set(m[1], null);
  for (const code of found.keys()) {
    try { const r = await read(code); found.set(code, assetUrl(dir, await saveAsset(dir, r.data, r.type || "image/png"))); } catch { /* keep the address */ }
  }
  return String(text).replace(re, (m, code) => found.get(code) ?? m);
}
