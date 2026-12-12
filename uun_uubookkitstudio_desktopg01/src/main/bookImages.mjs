// Pictures of the book (binaries of uuBookKit): downloaded once with the author's token and kept in .studio/images/<code>
// (+ <code>.type with the content type), so the window shows them offline too and the agent can look at them.
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { STUDIO_DIR } from "./bookStore.mjs";

const CODE_RE = /^[\w.-]{1,128}$/;
export const imagesDir = (dir) => path.join(dir, STUDIO_DIR, "images");
const pending = new Map(); // dir/code → the download running

/** → { type, data: Buffer } from the cache, else from uuBookKit through `download(code)` (→ { type, data }). */
export async function bookImage(dir, code, download) {
  if (!CODE_RE.test(code)) throw new Error(`Not a binary code: ${code}`);
  const file = path.join(imagesDir(dir), code);
  try { return { data: await readFile(file), type: (await readFile(`${file}.type`, "utf8").catch(() => "")) || "application/octet-stream" }; } catch (e) { if (e.code !== "ENOENT") throw e; }
  const key = `${dir}/${code}`;
  if (!pending.has(key)) pending.set(key, (async () => {
    const r = await download(code);
    await mkdir(imagesDir(dir), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, r.data); await rename(tmp, file);
    await writeFile(`${file}.type`, r.type || "application/octet-stream");
    return r;
  })().finally(() => pending.delete(key)));
  return pending.get(key);
}
