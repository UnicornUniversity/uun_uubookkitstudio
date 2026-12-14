// The entries of the dictionary of the book that its pages quote (UuBookKit.References.Quotation code): downloaded from uuBookKit and
// kept in .studio/dictionary/<code>.json, so the quotations show offline too. The studio only reads them; they are edited in uuBookKit.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { STUDIO_DIR } from "./bookStore.mjs";

const fileOf = (dir, code) => path.join(dir, STUDIO_DIR, "dictionary", `${String(code).replace(/[^\w.-]/g, "_")}.json`);

/** An entry from uuBookKit (client: getDictionaryEntry + getDictionaryEntryData) → { code, name, type, content | picture, at }. */
export async function fetchEntry(client, code, now = () => new Date()) {
  const [meta, data] = await Promise.all([client.getDictionaryEntry(code).catch(() => null), client.getDictionaryEntryData(code)]);
  const entry = { code, name: meta?.name ?? null, type: meta?.type ?? null, at: now().toISOString() };
  if (/^image\//.test(data.type)) entry.picture = `data:${data.type};base64,${data.data.toString("base64")}`;
  else if (/json/.test(data.type) || meta?.type === "json") entry.json = data.data.toString("utf8");
  else entry.content = data.data.toString("utf8");
  return entry;
}

export async function readEntry(dir, code) {
  try { return JSON.parse(await readFile(fileOf(dir, code), "utf8")); } catch { return null; }
}

async function saveEntry(dir, entry) {
  await mkdir(path.dirname(fileOf(dir, entry.code)), { recursive: true });
  await writeFile(fileOf(dir, entry.code), JSON.stringify(entry, null, 2));
}

/**
 * The entry `code` for the window: the kept one, else downloaded (when `client` can). → the entry, or { code, error } when it is neither
 * kept nor reachable (offline, signed out, a private entry of another book).
 */
export async function dictionaryEntry(dir, code, client = null) {
  const kept = await readEntry(dir, code);
  if (kept) return kept;
  if (!client) return { code, error: "offline" };
  try { const e = await fetchEntry(client, code); await saveEntry(dir, e); return e; } catch (e) { return { code, error: e.message }; }
}

/** After a download of the book: the quoted entries downloaded again (a failure keeps the entry kept before). → how many were refreshed. */
export async function refreshDictionary(dir, codes, client) {
  let n = 0;
  for (const code of codes) {
    try { await saveEntry(dir, await fetchEntry(client, code)); n++; } catch { /* kept as it was */ }
  }
  return n;
}
