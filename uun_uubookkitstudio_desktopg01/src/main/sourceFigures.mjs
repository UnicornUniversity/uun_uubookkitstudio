// The pictures and diagrams of a material (a uuBookKit book, a uuManagementKit document, a uuCourseKit course): the text of the material
// has a marker in their place ("[F3 diagram: …]", "[F2 picture: …]"), and they are kept here as they were, so the agent puts the original
// into the book (source_figure_insert) instead of drawing it again.
//   sources/figures/<id>/figures.json   [{ id: "F1", kind: "image" | "diagram", page, src?, alt?, file?, value?, label?, simpleMode? }]
//   sources/figures/<id>/F1.png         a picture downloaded (the agent can look at it; the book gets it as its own picture)
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { SOURCES_DIR } from "@uun/uustudio-core/sources";
import { readDiagrams } from "@uun/uustudio-core/uubmlDiagram";

const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg" };
const MAX = 20 * 1024 * 1024;
export const figuresDir = (dir, id) => path.join(dir, SOURCES_DIR, "figures", String(id).replace(/[^\w-]/g, ""));
const listFile = (dir, id) => path.join(figuresDir(dir, id), "figures.json");

/** The tag of a diagram from its JSON, as the uuBml generator writes it (JSON with backslashes doubled, then quotes escaped). */
export function diagramTag(value, { simpleMode = true } = {}) {
  const esc = JSON.stringify(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `<UuBml.Draw.Diagram${simpleMode ? " simpleMode=true" : ""} value="<uu5json/>${esc}"/>`;
}

/**
 * Keeps the figures of a material (the earlier ones go away); the pictures are downloaded with `download(url)` → { type, data }
 * (the author's sign-in for Plus4U addresses). A picture that cannot be downloaded keeps only its address. → { images, diagrams, failed }.
 */
export async function saveFigures(dir, id, figures, { download, parallel = 4 } = {}) {
  const to = figuresDir(dir, id);
  await rm(to, { recursive: true, force: true });
  const list = (figures ?? []).map((f) => ({ ...f }));
  if (!list.length) return { images: 0, diagrams: 0, failed: 0 };
  await mkdir(to, { recursive: true });
  const pics = list.filter((f) => f.kind === "image" && /^https?:\/\//i.test(f.src ?? ""));
  let next = 0, failed = 0;
  await Promise.all(Array.from({ length: Math.min(parallel, pics.length) }, async () => {
    while (next < pics.length) {
      const f = pics[next++];
      try {
        const r = await download(f.src);
        const type = String(r.type ?? "").split(";")[0].trim().toLowerCase();
        const ext = EXT[type] ?? /\.(png|jpe?g|gif|webp|svg)(?:[?#]|$)/i.exec(f.src)?.[1]?.toLowerCase().replace("jpeg", "jpg");
        if (!ext || !r.data?.length || r.data.length > MAX) throw new Error("not a picture");
        await writeFile(path.join(to, `${f.id}.${ext}`), r.data);
        f.file = `${f.id}.${ext}`;
      } catch (e) { f.error = String(e?.message ?? e).slice(0, 200); failed++; }
    }
  }));
  await writeFile(listFile(dir, id), JSON.stringify(list, null, 1));
  return { images: list.filter((f) => f.kind === "image").length, diagrams: list.filter((f) => f.kind === "diagram").length, failed };
}

export async function readFigures(dir, id) {
  try { return JSON.parse(await readFile(listFile(dir, id), "utf8")); } catch { return []; }
}

export const removeFigures = (dir, id) => rm(figuresDir(dir, id), { recursive: true, force: true });

/** The figures of a material for the agent: pictures with the file to look at, diagrams with what they show (Mermaid with `full`). */
export async function figuresForAgent(dir, id, { figure = null, full = false } = {}) {
  const list = (await readFigures(dir, id)).filter((f) => !figure || f.id === figure);
  return list.map((f) => {
    if (f.kind === "image") return { figure: f.id, kind: "picture", page: f.page, alt: f.alt || undefined, file: f.file ? path.join(figuresDir(dir, id), f.file) : undefined, src: f.file ? undefined : f.src, note: f.file ? undefined : `not downloaded (${f.error ?? "no address"}): inserted with its address` };
    const d = readDiagrams(diagramTag(f.value))[0] ?? {};
    return { figure: f.id, kind: "diagram", page: f.page, label: f.label || undefined, ...(full ? { mermaid: d.mermaid } : {}), summary: full ? d.summary : String(d.summary ?? "").slice(0, 600), error: d.error };
  });
}

/** One figure ready for the book: { kind, tag?, file?, src?, alt }. */
export async function figureOf(dir, id, figure) {
  const f = (await readFigures(dir, id)).find((x) => x.id === figure);
  if (!f) throw new Error(`The material ${id} has no figure ${figure} (see source_figures).`);
  if (f.kind === "diagram") return { kind: "diagram", tag: diagramTag(f.value, { simpleMode: true }) };
  return { kind: "image", file: f.file ? path.join(figuresDir(dir, id), f.file) : null, src: f.src, alt: f.alt ?? "" };
}
