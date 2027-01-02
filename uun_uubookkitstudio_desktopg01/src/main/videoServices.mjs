// The services of the videos (uuMediaStreamingService) used in the books on disk: the sign-in asks for their tokens with those of the books.
import path from "node:path";
import { readdir, readFile } from "node:fs/promises";
import { SECTIONS_DIR } from "./bookStore.mjs";
import { streamBase } from "./registryAuth.mjs";
import { streamServices } from "../renderer/src/display.js";

export async function videoServices(dirs) {
  const found = new Set();
  for (const dir of dirs) {
    const root = path.join(dir, SECTIONS_DIR);
    const files = (await readdir(root, { recursive: true }).catch(() => [])).filter((f) => f.endsWith(".uu5"));
    const texts = await Promise.all(files.map((f) => readFile(path.join(root, f), "utf8").catch(() => "")));
    for (const uri of texts.flatMap(streamServices)) { const base = streamBase(uri); if (base) found.add(base); }
  }
  return [...found];
}
