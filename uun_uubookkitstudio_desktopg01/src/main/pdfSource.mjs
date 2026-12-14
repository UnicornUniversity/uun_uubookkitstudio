// PDF materials (Book Studio only: the shared core reads md, txt, html, docx and pptx). The text is extracted page by page with unpdf and
// the material is stored as the core stores any file: sources/files/<name>, sources/text/<id>.md and an entry in sources.json.
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { listSources, saveSources, SOURCES_DIR } from "@uun/uustudio-core/sources";

export const isPdf = (file) => path.extname(String(file)).toLowerCase() === ".pdf";

/** Text of a PDF: one "## Strana N" heading per page, so the agent can say where a rule comes from. */
export async function pdfToText(data) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(data));
  const { text } = await extractText(pdf, { mergePages: false });
  const pages = (Array.isArray(text) ? text : [text]).map((t) => String(t).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim());
  if (!pages.some(Boolean)) throw new Error("The PDF has no text to read (it may be scanned images only).");
  return pages.length === 1 ? pages[0] : pages.map((t, i) => `## Strana ${i + 1}\n\n${t}`).join("\n\n");
}

/** Copies a PDF into the project's materials and stores its text. */
export async function addPdfSource(dir, filePath, { title } = {}) {
  const id = `src_${randomBytes(4).toString("hex")}`, name = `${id}-${path.basename(filePath).replace(/[^\w.-]+/g, "_")}`;
  const text = await pdfToText(await readFile(filePath));
  await mkdir(path.join(dir, SOURCES_DIR, "files"), { recursive: true });
  await mkdir(path.join(dir, SOURCES_DIR, "text"), { recursive: true });
  await copyFile(filePath, path.join(dir, SOURCES_DIR, "files", name));
  await writeFile(path.join(dir, SOURCES_DIR, "text", `${id}.md`), text, "utf8");
  const src = { id, kind: "file", title: title || path.basename(filePath), file: `files/${name}`, text: `text/${id}.md`, chars: text.length, addedAt: new Date().toISOString(), lessonOids: [] };
  await saveSources(dir, [...(await listSources(dir)), src]);
  return src;
}
