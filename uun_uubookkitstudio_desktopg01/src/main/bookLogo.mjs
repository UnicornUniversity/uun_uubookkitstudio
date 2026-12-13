// The logo of a book (uuBookKit › Visual settings): the workspace lists the logos by aspect ratio and language as binary codes
// ({ "16x9": { en: code, cs: null }, … }). The download keeps one (16:9 first, as the tiles of uuBookKit) in .studio/logo.<ext>, so
// the dashboard and the reader show it offline too.
import { readFile, writeFile, readdir, rm, mkdir } from "node:fs/promises";
import path from "node:path";

const EXT = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const TYPE = Object.fromEntries(Object.entries(EXT).map(([k, v]) => [v, k]));
const ORDER = ["16x9", "3x2", "4x3", "2x3", "10x1", "1x10"];
const MAX = 4 * 1024 * 1024;

/** The code of the logo to show: the preferred aspect ratio, in the language asked for, else the primary one, else any. */
export function pickLogo(logos, langs = []) {
  for (const type of [...ORDER, ...Object.keys(logos ?? {})]) {
    const byLang = logos?.[type];
    if (!byLang || typeof byLang !== "object") continue;
    for (const l of [...langs, ...Object.keys(byLang)]) if (byLang[l]) return { type, lang: l, code: byLang[l] };
  }
  return null;
}

/** Downloads the logo of the book into the project (or removes the old one when the book has none). → { type, code } | null. */
export async function saveBookLogo(dir, client, { langs = [] } = {}) {
  const ws = await client.loadWorkspace();
  const d = ws?.data ?? ws;
  const pick = pickLogo(d?.logos, [...langs, d?.primaryLanguage].filter(Boolean));
  const studio = path.join(dir, ".studio");
  await mkdir(studio, { recursive: true });
  const old = (await readdir(studio)).filter((n) => /^logo\.\w+$/.test(n));
  if (!pick) { for (const n of old) await rm(path.join(studio, n), { force: true }); return null; }
  const img = await client.getBinaryData(pick.code);
  const ext = EXT[img.type];
  if (!ext || img.data.length > MAX) return null;
  for (const n of old) if (n !== `logo.${ext}`) await rm(path.join(studio, n), { force: true });
  await writeFile(path.join(studio, `logo.${ext}`), img.data);
  return { type: pick.type, code: pick.code };
}

/** The logo kept in the project as a data URL, or null. */
export async function readBookLogo(dir) {
  const studio = path.join(dir, ".studio");
  const n = (await readdir(studio).catch(() => [])).find((x) => /^logo\.\w+$/.test(x));
  if (!n) return null;
  const type = TYPE[n.split(".").pop()];
  if (!type) return null;
  return `data:${type};base64,${(await readFile(path.join(studio, n))).toString("base64")}`;
}
