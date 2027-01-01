// The pictures of a FILE of the materials (pdf, pptx, docx) for the gallery in Materials. Nothing of them is stored with the material: where
// they are comes from the original file (materialPages of the core) and the drawn pictures are its cache in .studio/material-pages, which is
// not shared and can be made again. So files added before the app could do this, or by another author, have them too.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pagesDir } from "@uun/uustudio-core/materialPages";

/** A page with this many lines and shapes, or pictures, is a scheme: shown whole, not as its fragments. */
const SCHEME_SHAPES = 4, SCHEME_PICTURES = 3;

/** The index of a file (materialPages.index) → its pictures: [{ id: "p37" | "p4.1" | "d2", page, label }]. */
export function picturesOf({ unit, pages = [], figures = [] }, t = (cs) => cs) {
  if (unit === "picture") return figures.map((f) => ({ id: `d${f.n}`, page: f.heading || "", label: f.name || "" }));
  const where = (n) => (unit === "slide" ? t(`snímek ${n}`, `slide ${n}`) : t(`strana ${n}`, `page ${n}`));
  return pages.flatMap((p) => {
    const whole = p.shapes >= SCHEME_SHAPES || p.pictures.length >= SCHEME_PICTURES || p.noText || p.other?.length > 0;
    if (whole) return [{ id: `p${p.page}`, page: where(p.page), label: p.title || "" }];
    return p.pictures.map((x, i) => ({ id: `p${p.page}.${i + 1}`, page: where(p.page), label: x.name || p.title || "" }));
  });
}

/** What a file added now has, without drawing it (fast): for the chip in Materials. */
export async function countPictures(materialPages, dir, id) {
  return { images: picturesOf(await materialPages.index(dir, id)).length, diagrams: 0 };
}

/**
 * The pictures of a file, drawn (those drawn before are taken from the cache): → [{ id, page, label, file, data }]; one that cannot be drawn
 * has `error` instead of the file. `onProgress({ done, total })`.
 */
export async function filePictures(materialPages, dir, id, { t, onProgress = () => {} } = {}) {
  const list = picturesOf(await materialPages.index(dir, id), t), out = [];
  onProgress({ done: 0, total: list.length });
  for (const f of list) {
    const file = path.join(pagesDir(dir, id), `${f.id}.jpg`);
    const data = await readFile(file).catch(() => null);
    if (data?.length) out.push({ ...f, file, data });
    else try { const r = await materialPages.look(dir, id, f.id); out.push({ ...f, file: r.file, data: r.data }); } catch (e) { out.push({ ...f, error: String(e?.message ?? e) }); }
    onProgress({ done: out.length, total: list.length });
  }
  return out;
}
