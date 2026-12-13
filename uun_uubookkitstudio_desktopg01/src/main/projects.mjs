// Book projects: one folder per book in ~/Documents/uuBookKit Studio (STUDIO_PROJECTS_DIR overrides it).
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseBookUri, formatBookUri } from "./bookUri.mjs";
import { readProject, writeProject, readRemote } from "./bookStore.mjs";

export const projectsRoot = ({ env = process.env, home = os.homedir() } = {}) => env.STUDIO_PROJECTS_DIR || path.join(home, "Documents", "uuBookKit Studio");

/** A folder name from a project name: letters, digits and dashes, without diacritics. */
export function slugOf(name) {
  return String(name ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "book";
}

const ORDER_FILE = ".order.json";
async function readOrder(root) {
  try { const v = JSON.parse(await readFile(path.join(root, ORDER_FILE), "utf8")); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
}

/** The books of the studio, in the order the author set on the dashboard; books not in it (linked since) first, newest first. */
export async function listProjects(root = projectsRoot()) {
  let names = [];
  try { names = await readdir(root); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
  const out = [];
  for (const n of names) {
    const dir = path.join(root, n);
    if (n.startsWith(".") || !(await stat(dir).catch(() => null))?.isDirectory()) continue;
    const p = await readProject(dir).catch(() => null);
    if (!p) continue;
    const r = await readRemote(dir).catch(() => null);
    out.push({ dir, name: p.name, book: p.book, createdAt: p.createdAt, pulledAt: r?.pulledAt ?? null, bookName: r?.bookName ?? null });
  }
  const order = await readOrder(root), at = (p) => order.indexOf(path.basename(p.dir));
  return out.sort((a, b) => {
    const ia = at(a), ib = at(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0 || ib >= 0) return ia >= 0 ? 1 : -1;
    return String(b.pulledAt ?? b.createdAt).localeCompare(String(a.pulledAt ?? a.createdAt));
  });
}

/** The project linked with the book `awid` other than `except`: two projects of one book would publish over each other. */
export async function linkedBook(root, awid, except = null) {
  const same = (a, b) => path.resolve(a) === path.resolve(b);
  const p = (await listProjects(root)).find((x) => x.book?.awid === awid && !(except && same(x.dir, except)));
  return p ? { dir: p.dir, name: p.name } : null;
}

/** A folder of `root` that does not exist yet: `base`, else `base-2`, `base-3` … */
export async function freeDir(root, base) {
  let dir = path.join(root, base);
  for (let i = 2; await stat(dir).catch(() => null); i++) dir = path.join(root, `${base}-${i}`);
  return dir;
}

/** A new project linked to a book. `bookUrl` is any address of the book in uuBookKit (home or a page). */
export async function createProject({ root = projectsRoot(), name, bookUrl, now = new Date() }) {
  const book = parseBookUri(bookUrl);
  const other = await linkedBook(root, book.awid);
  if (other) throw Object.assign(new Error(`The book is already linked in the studio as „${other.name}“.`), { code: "alreadyLinked", dir: other.dir });
  const dir = await freeDir(root, slugOf(name || book.awid));
  await mkdir(dir, { recursive: true });
  const project = { name: name || book.awid, createdAt: now.toISOString(), book: { gateway: book.gateway, awid: book.awid, baseUri: book.baseUri, url: formatBookUri(book) } };
  await writeProject(dir, project);
  return { dir, ...project };
}

/**
 * Removes a linked book from Studio: its folder (with everything Studio keeps of it, .studio/ too) goes to the trash of the system, from
 * where it can be put back; nothing changes in uuBookKit. `trash(path)` moves a path to the trash (Electron's shell.trashItem).
 */
export async function removeProject(root, dir, { trash }) {
  if (path.dirname(path.resolve(dir)) !== path.resolve(root)) throw new Error("Only a book folder of the projects folder can be removed.");
  try { JSON.parse(await readFile(path.join(dir, ".studio", "project.json"), "utf8")); } catch { throw new Error("The folder is not a linked book."); }
  await trash(dir);
  const order = await readOrder(root), name = path.basename(dir);
  if (order.includes(name)) await writeFile(path.join(root, ORDER_FILE), JSON.stringify(order.filter((n) => n !== name), null, 2));
  return true;
}

/** The order of the books on the dashboard: `dirs` = the project folders in the new order (only folders of `root` are kept). */
export async function setProjectOrder(root, dirs) {
  const names = (Array.isArray(dirs) ? dirs : []).filter((d) => typeof d === "string" && path.dirname(d) === root).map((d) => path.basename(d));
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, ORDER_FILE), JSON.stringify([...new Set(names)], null, 2));
  return names.length;
}
