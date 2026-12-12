// The book on disk (docs/plan.md, "Lokální projekt"):
//   book.json                         the book (name, languages, texts …)
//   structure.json                    [{ code, indent, visible }] in reading order
//   pages/<code>.json                 { code, name, state, desc, sectionOrderList }
//   sections/<page>/<section>.uu5     the content of a section as plain uu5string (readable diffs; the editor and the agent write the same)
//   .studio/project.json              name, the linked book;  .studio/remote.json  the state of the last pull (hash + rev per entity)
import { mkdir, readFile, readdir, rm, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { STUDIO_DIR, RULES_FILE, writeJson } from "@uun/uustudio-core/store";
import { emptyModel, keyOf, parseKey } from "./bookModel/normalize.mjs";

export { STUDIO_DIR, RULES_FILE, writeJson };

export const BOOK_FILE = "book.json";
export const STRUCTURE_FILE = "structure.json";
export const PAGES_DIR = "pages";
export const SECTIONS_DIR = "sections";
/** What a version (snapshot) of the book holds. */
export const CONTENT_PARTS = [BOOK_FILE, STRUCTURE_FILE, PAGES_DIR, SECTIONS_DIR, RULES_FILE];

/** A safe file name of a code: a local id `local:x` becomes `local-x` (":" is not allowed on Windows). */
export const fileNameOf = (code) => String(code).replace(/^local:/, "local-").replace(/[^\w.-]/g, "_");
const codeOfFile = (name) => name.replace(/^local-/, "local:");

async function readJson(file, fallback = null) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch (e) { if (e.code === "ENOENT") return fallback; throw new Error(`${file}: ${e.message}`); }
}
async function list(dir, ext) {
  try { return (await readdir(dir)).filter((n) => n.endsWith(ext)).sort(); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
}
/** Writes text through a temporary file, so a crash never leaves half a section. */
async function writeText(file, text) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  await writeFile(tmp, text);
  await rename(tmp, file);
}

const pageFile = (dir, code) => path.join(dir, PAGES_DIR, `${fileNameOf(code)}.json`);
const sectionFile = (dir, page, code) => path.join(dir, SECTIONS_DIR, fileNameOf(page), `${fileNameOf(code)}.uu5`);

/** Reads the model of a book folder (or of a snapshot folder: same layout). */
export async function readModel(dir) {
  const model = emptyModel();
  model.book = await readJson(path.join(dir, BOOK_FILE));
  model.structure = (await readJson(path.join(dir, STRUCTURE_FILE))) ?? [];
  for (const n of await list(path.join(dir, PAGES_DIR), ".json")) {
    const p = await readJson(path.join(dir, PAGES_DIR, n));
    if (p?.code) model.page[p.code] = p;
  }
  let folders = [];
  try { folders = (await readdir(path.join(dir, SECTIONS_DIR), { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort(); } catch (e) { if (e.code !== "ENOENT") throw e; }
  for (const f of folders) {
    const page = codeOfFile(f);
    for (const n of await list(path.join(dir, SECTIONS_DIR, f), ".uu5")) {
      const code = codeOfFile(n.slice(0, -4));
      model.section[`${page}/${code}`] = { page, code, content: await readFile(path.join(dir, SECTIONS_DIR, f, n), "utf8") };
    }
  }
  return model;
}

/** Writes one entity by its key; `null` removes it. */
export async function writeEntity(dir, key, value) {
  const k = parseKey(key);
  if (k.kind === "book") return value == null ? rm(path.join(dir, BOOK_FILE), { force: true }) : writeJson(path.join(dir, BOOK_FILE), value);
  if (k.kind === "structure") return writeJson(path.join(dir, STRUCTURE_FILE), value ?? []);
  if (k.kind === "page") return value == null ? rm(pageFile(dir, k.code), { force: true }) : writeJson(pageFile(dir, k.code), value);
  if (k.kind === "section") return value == null ? rm(sectionFile(dir, k.page, k.code), { force: true }) : writeText(sectionFile(dir, k.page, k.code), value.content);
  throw new Error(`Unknown entity key: ${key}`);
}

/** Writes a whole model; files of pages and sections that are not in the model any more are removed. */
export async function writeModel(dir, model) {
  if (model.book) await writeEntity(dir, "book", model.book);
  await writeEntity(dir, "structure", model.structure ?? []);
  await mkdir(path.join(dir, PAGES_DIR), { recursive: true });
  const keepPages = new Set();
  for (const p of Object.values(model.page ?? {})) { keepPages.add(`${fileNameOf(p.code)}.json`); await writeEntity(dir, keyOf.page(p.code), p); }
  for (const n of await list(path.join(dir, PAGES_DIR), ".json")) if (!keepPages.has(n)) await rm(path.join(dir, PAGES_DIR, n), { force: true });
  const keep = new Set();
  for (const s of Object.values(model.section ?? {})) { keep.add(path.join(fileNameOf(s.page), `${fileNameOf(s.code)}.uu5`)); await writeEntity(dir, keyOf.section(s.page, s.code), s); }
  let folders = [];
  try { folders = await readdir(path.join(dir, SECTIONS_DIR)); } catch (e) { if (e.code !== "ENOENT") throw e; }
  for (const f of folders) {
    const files = await list(path.join(dir, SECTIONS_DIR, f), ".uu5");
    for (const n of files) if (!keep.has(path.join(f, n))) await rm(path.join(dir, SECTIONS_DIR, f, n), { force: true });
    if (!(await list(path.join(dir, SECTIONS_DIR, f), ".uu5")).length) await rm(path.join(dir, SECTIONS_DIR, f), { recursive: true, force: true });
  }
}

export const projectFile = (dir) => path.join(dir, STUDIO_DIR, "project.json");
export const remoteFile = (dir) => path.join(dir, STUDIO_DIR, "remote.json");
export const readProject = (dir) => readJson(projectFile(dir));
export const writeProject = (dir, p) => writeJson(projectFile(dir), p);
export const readRemote = (dir) => readJson(remoteFile(dir));
export const writeRemote = (dir, r) => writeJson(remoteFile(dir), r);
