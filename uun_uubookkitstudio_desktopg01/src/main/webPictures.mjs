// Pictures the agent takes from elsewhere (the web, another uuBookKit book, a uuManagementKit document): found and downloaded by
// @uun/uustudio-core/webPictures, kept in .studio/downloads/ (the agent looks at it with Read and puts it into the book with
// image_insert, or generates from it).
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { createPictureFetcher as createFetcher } from "@uun/uustudio-core/webPictures";
import { STUDIO_DIR } from "./bookStore.mjs";

export { pictureKind, publicUrl, picturesOfHtml, largestOfSrcset } from "@uun/uustudio-core/webPictures";
export const DOWNLOADS_DIR = "downloads";

/** find(url) as the core; download(dir, url) → { file (absolute), name, type, bytes, url }. */
export function createPictureFetcher(opts = {}) {
  const f = createFetcher(opts);
  async function download(dir, url) {
    const p = await f.picture(url);
    const name = `${createHash("sha1").update(p.data).digest("hex").slice(0, 16)}.${p.kind}`;
    const to = path.join(dir, STUDIO_DIR, DOWNLOADS_DIR);
    await mkdir(to, { recursive: true });
    await writeFile(path.join(to, name), p.data);
    return { file: path.join(to, name), name, type: p.type, bytes: p.bytes, url: p.url };
  }
  return { find: f.find, download };
}
