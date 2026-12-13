// "Kopie do nové knihy" (plan, phase 7): the book in one language goes into another uuBookKit book (usually a new, empty one) as new
// pages of the project linked with it. Nothing is written to uuBookKit here: the copy is a local change of the target project, and the
// author publishes it there as usual (↑ Publikovat). Each section keeps only the chosen language (the primary one where the chosen one
// is missing), links between pages point at the copied pages, comment marks of the source book are left out. The pictures of the source
// book become local pictures of the copy (assets/), uploaded to the target book when it is published.
import { copyFile } from "node:fs/promises";
import path from "node:path";
import { readModel, writeModel, readProject, writeProject, RULES_FILE } from "../bookStore.mjs";
import { newLocalId, fixIndents } from "../bookModel/edit.mjs";
import { onlyLanguage } from "../../renderer/src/translation.js";
import { GLOSSARY_FILE } from "../translations.mjs";
import { localizeImages } from "../bookAssets.mjs";

const POINT = /<UuBookKit\.Review\.CommentPoint\b[^>]*\/>/g;
const LINK = /((?:src|code|page)=(?:\\*)(["']))([A-Za-z0-9_-]{1,64})(\\*\2)/g;

/** The content of the copy: one language, links to copied pages renamed, no comment marks. */
export function copyContent(content, lang, fallback, codes) {
  return onlyLanguage(String(content ?? ""), lang, fallback).replace(POINT, "").replace(LINK, (m, a, _q, code, b) => (codes.has(code) ? `${a}${codes.get(code)}${b}` : m));
}

/**
 * Adds the pages of the book in `fromDir` to the project `toDir` (already downloaded) in `lang`: → { pages, sections, codes }.
 * The target book gets `lang` as its primary language (one more change to publish).
 */
export async function copyToBook({ fromDir, toDir, lang, fromBase = null, readImage = null, now = new Date() }) {
  const src = await readModel(fromDir), dst = await readModel(toDir);
  const fallback = src.book?.primaryLanguage ?? null;
  const codes = new Map(src.structure.map((s) => [s.code, newLocalId()]));
  let sections = 0;
  const pictures = (text) => (fromBase && readImage ? localizeImages(text, { dir: toDir, fromBase, read: readImage }) : text);
  const added = [];
  for (const s of src.structure) {
    const p = src.page[s.code];
    if (!p) continue;
    const code = codes.get(s.code);
    const order = [];
    for (const c of p.sectionOrderList) {
      const sec = src.section[`${s.code}/${c}`];
      if (!sec) continue;
      const id = newLocalId();
      dst.section[`${code}/${id}`] = { page: code, code: id, content: await pictures(copyContent(sec.content, lang, fallback, codes)) };
      order.push(id); sections++;
    }
    const name = p.name?.[lang] ?? p.name?.[fallback] ?? Object.values(p.name ?? {})[0] ?? code;
    dst.page[code] = { code, name: { [lang]: name }, state: p.state, desc: await pictures(copyContent(p.desc ?? "<uu5string/>", lang, fallback, codes)), sectionOrderList: order };
    added.push({ code, indent: s.indent, visible: s.visible !== false });
  }
  if (added.length) added[0].indent = 0;
  dst.structure = fixIndents([...dst.structure, ...added]);
  const languages = [...new Set([lang, ...(dst.book?.languages ?? [])])].slice(0, 10);
  dst.book = { ...(dst.book ?? {}), languages, primaryLanguage: lang };
  await writeModel(toDir, dst);
  // the rules and the glossary of the source go along (the author may change them for the copy)
  for (const f of [RULES_FILE, GLOSSARY_FILE]) await copyFile(path.join(fromDir, f), path.join(toDir, f)).catch(() => {});
  const project = await readProject(toDir);
  const from = await readProject(fromDir);
  await writeProject(toDir, { ...project, origin: { name: from?.name ?? null, awid: from?.book?.awid ?? null, lang, copiedAt: now.toISOString() } });
  return { pages: added.length, sections, codes: Object.fromEntries(codes) };
}
