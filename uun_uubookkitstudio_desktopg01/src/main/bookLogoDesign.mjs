// The design of the book's logo, made in the studio (the tab Graphics): the logos of uuBookKit are six pictures (16:9, 3:2, 4:3, 2:3,
// 10:1, 1:10) per language, drawn here from one design and uploaded by setBookLogo. Two styles:
//   "book"   — as the logos of Unicorn Publishing (Backend Systems): a flat colour, a motif in the background (hexagons …), the title,
//              a picture (a line illustration), the company logo and a badge ("BOOK");
//   "plus4u" — as Plus4U5.Tools.LogosEditor (uu_plus4u5toolsg01): a gradient of a type colour, subtitle, title, generation, author,
//              the company logo and an icon (white, 40 %); its settings file (baseProps, props per size) can be imported.
// A book of several languages has one logo per language: the texts (title, subtitle, author, badge) are per language, and the picture
// may be too (pictures: { <lang>: "picture-<lang>.<ext>" } over the common picture.<ext>); missingTexts says what a language lacks.
// .studio/logo/design.json keeps the design; .studio/logo/picture.<ext> and company.<ext> its pictures. The company logo is kept for
// the app too (userData/logo-company.<ext>): a new design of another book starts with it.
import { readFile, writeFile, mkdir, rm, readdir } from "node:fs/promises";
import path from "node:path";

/** Pixel sizes of the uploaded pictures (twice the sizes of the Plus4U editor, as the logos of Unicorn Publishing). */
export const SIZES = { "16x9": [512, 288], "3x2": [432, 288], "4x3": [384, 288], "2x3": [288, 432], "10x1": [800, 80], "1x10": [80, 800] };
export const TYPES = Object.keys(SIZES);
/** The type colours of Plus4U5.Tools.LogosEditor: [dark, light]. */
export const COLOR_MAP = {
  blue: ["#00216B", "#025BB8"], blueMD: ["#1975d2", "#2194f3"], green: ["#006279", "#00B3C8"], orange: ["#B85400", "#E47600"],
  pink: ["#79003B", "#C80077"], purple: ["#4A148C", "#6A1B9A"], grey: ["#8c8c8c", "#b0b0b0"], steel: ["#2a2f31", "#647c8a"],
  gold: ["#8A5F00", "#B98200"], brown: ["#7F2825", "#9D4936"],
};
export const STYLES = ["book", "plus4u"];
export const MOTIFS = ["hexagons", "circles", "waves", "dots", "none"];
const PICTURE_EXT = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const EXT_TYPE = Object.fromEntries(Object.entries(PICTURE_EXT).map(([k, v]) => [v, k]));
const MAX_PICTURE = 4 * 1024 * 1024;
const HEX = /^#[0-9a-f]{6}$/i;
const LANG = /^[a-z]{2}(-[a-z]{2})?$/i;

const logoDir = (dir) => path.join(dir, ".studio", "logo");
const designFile = (dir) => path.join(logoDir(dir), "design.json");

const lsiOf = (v) => (v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k, x]) => /^[a-z]{2}(-[a-z]{2})?$/i.test(k) && typeof x === "string").map(([k, x]) => [k, x.slice(0, 120)])) : typeof v === "string" ? null : {});

/** A design as the app keeps it: unknown keys out, values checked. */
export function cleanDesign(d = {}) {
  const color = d.color && (COLOR_MAP[d.color] || HEX.test(d.color)) ? d.color : "green";
  const out = {
    version: 1,
    style: STYLES.includes(d.style) ? d.style : "book",
    title: lsiOf(d.title) ?? {},
    subtitle: lsiOf(d.subtitle) ?? {},
    author: lsiOf(d.author) ?? {},
    generation: /^\d{0,2}$/.test(String(d.generation ?? "")) ? String(d.generation ?? "") : "",
    // one badge for all languages (a string) or one per language ({ en: "BOOK", cs: "KNIHA" })
    badge: typeof d.badge === "string" ? d.badge.slice(0, 16) : d.badge && typeof d.badge === "object" ? Object.fromEntries(Object.entries(lsiOf(d.badge) ?? {}).map(([k, v]) => [k, v.slice(0, 16)])) : "BOOK",
    color,
    color2: HEX.test(d.color2 ?? "") ? d.color2 : null,
    textColor: HEX.test(d.textColor ?? "") ? d.textColor : "#ffffff",
    motif: MOTIFS.includes(d.motif) ? d.motif : "hexagons",
    picture: typeof d.picture === "string" && /^picture\.(svg|png|jpg|webp)$/.test(d.picture) ? d.picture : null,
    pictures: Object.fromEntries(Object.entries(d.pictures && typeof d.pictures === "object" ? d.pictures : {}).filter(([l, f]) => LANG.test(l) && typeof f === "string" && f === `picture-${l}.${f.split(".").pop()}` && /\.(svg|png|jpg|webp)$/.test(f))),
    pictureTint: d.pictureTint === "none" ? "none" : "white",
    company: typeof d.company === "string" && /^company\.(svg|png|jpg|webp)$/.test(d.company) ? d.company : null,
    sizes: {},
  };
  // the per-size settings of the Plus4U editor (numbers and a padding), as its settings file has them
  for (const t of TYPES) {
    const s = d.sizes?.[t];
    if (!s || typeof s !== "object") continue;
    const keep = Object.fromEntries(Object.entries(s).filter(([k, v]) => /^[a-zA-Z]{2,24}$/.test(k) && (typeof v === "number" ? Number.isFinite(v) : k === "padding" && typeof v === "string" && /^[\d\s.px-]{1,40}$/.test(v))));
    if (Object.keys(keep).length) out.sizes[t] = keep;
  }
  return out;
}

/** The colours of a design: { dark, light } (a type colour, or a custom one with its own second colour or a darker shade of it). */
export function colorsOf(d) {
  if (COLOR_MAP[d.color]) return { dark: COLOR_MAP[d.color][0], light: COLOR_MAP[d.color][1] };
  return { dark: d.color2 ?? shade(d.color, -0.35), light: d.color };
}
export function shade(hex, by) {
  const n = parseInt(String(hex).slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const out = c.map((x) => Math.max(0, Math.min(255, Math.round(by < 0 ? x * (1 + by) : x + (255 - x) * by))));
  return `#${out.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** A design to start with: the name of the book as the title, green (the colour of the books of Unicorn Publishing), hexagons. */
export function defaultDesign(book = {}) {
  const name = book.name && typeof book.name === "object" ? book.name : {};
  return cleanDesign({ style: "book", title: name, color: "green", motif: "hexagons", badge: "BOOK" });
}

async function readJson(f) { try { return JSON.parse(await readFile(f, "utf8")); } catch { return null; } }

/** The design of the book, or null when there is none yet. */
export async function readDesign(dir) {
  const d = await readJson(designFile(dir));
  return d ? cleanDesign(d) : null;
}
export async function writeDesign(dir, d) {
  await mkdir(logoDir(dir), { recursive: true });
  const clean = cleanDesign(d);
  await writeFile(designFile(dir), JSON.stringify(clean, null, 2));
  return clean;
}
/** Changes some fields of the design (title etc. by language are merged); a design is started from the book when there is none. */
export async function patchDesign(dir, patch = {}, book = {}) {
  const now = (await readDesign(dir)) ?? defaultDesign(book);
  const next = { ...now, ...patch };
  for (const k of ["title", "subtitle", "author"]) if (patch[k] && typeof patch[k] === "object") next[k] = { ...now[k], ...patch[k] };
  // a badge per language starts from the one the design had for all of them
  if (patch.badge && typeof patch.badge === "object") {
    const all = typeof now.badge === "string" ? Object.fromEntries((book.languages ?? []).map((l) => [l, now.badge])) : now.badge;
    next.badge = { ...all, ...patch.badge };
  }
  if (patch.pictures && typeof patch.pictures === "object") next.pictures = { ...now.pictures, ...patch.pictures };
  if (patch.sizes && typeof patch.sizes === "object") next.sizes = { ...now.sizes, ...patch.sizes };
  return writeDesign(dir, next);
}

/** The kind of a picture from its bytes (the name may lie). */
export function pictureExt(buf) {
  const b = Buffer.from(buf ?? []);
  if (b[0] === 0x89 && b.toString("latin1", 1, 4) === "PNG") return "png";
  if (b[0] === 0xff && b[1] === 0xd8) return "jpg";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (/<svg[\s>]/i.test(b.toString("utf8", 0, Math.min(b.length, 4096)))) return "svg";
  return null;
}

/**
 * Keeps a picture of the design: role "picture" (the illustration / icon) or "company" (the company logo; also kept for the app in
 * `appDir`, so the next book starts with it). → the design.
 */
export async function setPicture(dir, role, data, { appDir = null, lang = null } = {}) {
  if (!["picture", "company"].includes(role)) throw new Error("Unknown picture of the logo.");
  if (lang) return setLangPicture(dir, lang, data);
  const buf = Buffer.from(data);
  if (buf.length > MAX_PICTURE) throw new Error("The picture is too large (at most 4 MB).");
  const ext = pictureExt(buf);
  if (!ext) throw new Error("The picture must be SVG, PNG, JPEG or WebP.");
  await mkdir(logoDir(dir), { recursive: true });
  for (const n of await readdir(logoDir(dir))) if (n.startsWith(`${role}.`)) await rm(path.join(logoDir(dir), n), { force: true });
  await writeFile(path.join(logoDir(dir), `${role}.${ext}`), buf);
  if (role === "company" && appDir) {
    await mkdir(appDir, { recursive: true });
    for (const n of await readdir(appDir)) if (/^logo-company\.\w+$/.test(n)) await rm(path.join(appDir, n), { force: true });
    await writeFile(path.join(appDir, `logo-company.${ext}`), buf);
  }
  return patchDesign(dir, { [role]: `${role}.${ext}` });
}
export async function removePicture(dir, role, { lang = null } = {}) {
  if (!["picture", "company"].includes(role)) throw new Error("Unknown picture of the logo.");
  if (lang) {
    if (role !== "picture" || !LANG.test(lang)) throw new Error("Only the picture can be per language.");
    for (const n of await readdir(logoDir(dir)).catch(() => [])) if (n.startsWith(`picture-${lang}.`)) await rm(path.join(logoDir(dir), n), { force: true });
    const d = (await readDesign(dir)) ?? cleanDesign();
    const pictures = { ...d.pictures }; delete pictures[lang];
    return writeDesign(dir, { ...d, pictures });
  }
  for (const n of await readdir(logoDir(dir)).catch(() => [])) if (n.startsWith(`${role}.`)) await rm(path.join(logoDir(dir), n), { force: true });
  return patchDesign(dir, { [role]: null });
}

/** The picture of the logo of one language (a book of several languages, when its picture carries words or must differ). */
async function setLangPicture(dir, lang, data) {
  if (!LANG.test(lang)) throw new Error(`${lang} is not a language code.`);
  const buf = Buffer.from(data);
  if (buf.length > MAX_PICTURE) throw new Error("The picture is too large (at most 4 MB).");
  const ext = pictureExt(buf);
  if (!ext) throw new Error("The picture must be SVG, PNG, JPEG or WebP.");
  await mkdir(logoDir(dir), { recursive: true });
  for (const n of await readdir(logoDir(dir))) if (n.startsWith(`picture-${lang}.`)) await rm(path.join(logoDir(dir), n), { force: true });
  await writeFile(path.join(logoDir(dir), `picture-${lang}.${ext}`), buf);
  return patchDesign(dir, { pictures: { [lang]: `picture-${lang}.${ext}` } });
}

/**
 * What the logo of each language lacks: { <lang>: ["title", …] } for the languages whose logo would show the text of another language
 * (title always; subtitle / author when the design uses them in another language; the badge when it is per language).
 */
export function missingTexts(d, languages = []) {
  const out = {};
  const has = (v, l) => Boolean(v && typeof v === "object" && String(v[l] ?? "").trim());
  const used = (v) => v && typeof v === "object" && Object.values(v).some((x) => String(x ?? "").trim());
  for (const l of languages) {
    const miss = [];
    if (!has(d?.title, l)) miss.push("title");
    if (d?.style === "plus4u") for (const k of ["subtitle", "author"]) if (used(d?.[k]) && !has(d[k], l)) miss.push(k);
    if (d?.style !== "plus4u" && d?.badge && typeof d.badge === "object" && used(d.badge) && !has(d.badge, l)) miss.push("badge");
    if (miss.length) out[l] = miss;
  }
  return out;
}

/** A new design: the company logo the app kept from another book comes with it. */
export async function startDesign(dir, book, { appDir = null } = {}) {
  const have = await readDesign(dir);
  if (have) return have;
  let d = await writeDesign(dir, defaultDesign(book));
  if (appDir) {
    const n = (await readdir(appDir).catch(() => [])).find((x) => /^logo-company\.(svg|png|jpg|webp)$/.test(x));
    if (n) d = await setPicture(dir, "company", await readFile(path.join(appDir, n)));
  }
  return d;
}

/** The design with its pictures as data URLs, for drawing in the window. */
export async function designForWindow(dir) {
  const d = await readDesign(dir);
  if (!d) return null;
  const url = async (n) => {
    if (!n) return null;
    const data = await readFile(path.join(logoDir(dir), n)).catch(() => null);
    return data ? `data:${EXT_TYPE[n.split(".").pop()]};base64,${data.toString("base64")}` : null;
  };
  const pictureUrls = {};
  for (const [l, n] of Object.entries(d.pictures ?? {})) { const u = await url(n); if (u) pictureUrls[l] = u; }
  return { ...d, pictureUrl: await url(d.picture), pictureUrls, companyUrl: await url(d.company), colors: colorsOf(d) };
}

/** The settings file of Plus4U5.Tools.LogosEditor ({ baseProps, props }) as a design patch in the style plus4u. */
export function importPlus4uSettings(json, lang = "en") {
  const cfg = typeof json === "string" ? JSON.parse(json) : json;
  if (!cfg || typeof cfg !== "object" || (!cfg.baseProps && !cfg.props)) throw new Error("This is not a settings file of the logo editor (baseProps, props).");
  const b = cfg.baseProps ?? {};
  const patch = { style: "plus4u", sizes: {} };
  if (typeof b.title === "string") patch.title = { [lang]: b.title };
  if (typeof b.subTitle === "string") patch.subtitle = { [lang]: b.subTitle };
  if (typeof b.author === "string") patch.author = { [lang]: b.author };
  if (b.generation != null) patch.generation = String(b.generation).replace(/\D/g, "").slice(0, 2);
  if (typeof b.color === "string" && (COLOR_MAP[b.color] || HEX.test(b.color))) patch.color = b.color;
  for (const t of TYPES) {
    const p = cfg.props?.[t];
    if (!p || typeof p !== "object") continue;
    const { width, height, title, ...rest } = p; // eslint-disable-line no-unused-vars
    patch.sizes[t] = rest;
  }
  return patch;
}

/** The pictures drawn in the window, written into the project (logo/<lang>/<type>.jpg) for the author to keep or send. → the folder. */
export async function saveRendered(dir, rendered) {
  const out = path.join(dir, "logo");
  for (const [lang, byType] of Object.entries(rendered ?? {})) {
    if (!/^[a-z]{2}(-[a-z]{2})?$/i.test(lang)) continue;
    await mkdir(path.join(out, lang), { recursive: true });
    for (const [t, b64] of Object.entries(byType ?? {})) if (SIZES[t]) await writeFile(path.join(out, lang, `${t}.jpg`), Buffer.from(String(b64), "base64"));
  }
  return out;
}

