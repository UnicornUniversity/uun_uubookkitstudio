// Model logos: pictures of logos the author likes (a screenshot, a file, a logo made in uuCourseKit Studio) that the logo of a book
// follows in style. Shared by all books: <projects root>/.logo-models/models.json and the pictures next to it.
//   { id, name, note, file, colors: ["#rrggbb"…], source: { kind: "picture" | "coursekit", course? }, design?: a patch of the book design }
import { mkdir, readdir, readFile, rm, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { pictureExt } from "./bookLogoDesign.mjs";

const HEX = /^#[0-9a-f]{6}$/i;
const MAX = 10 * 1024 * 1024;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const lsiText = (v, lang = "cs") => (v && typeof v === "object" ? v[lang] || v.en || Object.values(v).find(Boolean) || "" : String(v ?? ""));

/** The logo of a uuCourseKit course drawn as uuCourseKit draws it (a gradient, the icon, the title): the picture of the model. */
export function courseLogoSvg({ from, to, direction = "bottomRight", title = "", icon = "" }) {
  const dir = { bottomRight: 'x1="0" y1="0" x2="1" y2="1"', right: 'x1="0" y1="0" x2="1" y2="0"', bottom: 'x1="0" y1="0" x2="0" y2="1"' }[direction] ?? 'x1="0" y1="0" x2="1" y2="1"';
  const inner = String(icon).replace(/<\?xml[^>]*>/, "").replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const vb = String(icon).match(/viewBox="([^"]+)"/)?.[1] ?? "0 0 77 77";
  const words = String(title).split(/\s+/), lines = [];
  for (const w of words) { const l = lines.at(-1); if (l && (l + " " + w).length <= 22) lines[lines.length - 1] = l + " " + w; else lines.push(w); }
  const text = lines.slice(0, 3).map((l, i) => `<tspan x="210" dy="${i ? 34 : 0}">${esc(l)}</tspan>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="288" viewBox="0 0 512 288"><defs><linearGradient id="g" ${dir}><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`
    + `<rect width="512" height="288" fill="url(#g)"/>${inner ? `<svg x="40" y="84" width="140" height="120" viewBox="${vb}">${inner}</svg>` : ""}`
    + `<text x="210" y="${144 - (Math.min(lines.length, 3) - 1) * 17}" fill="#fff" font-family="Helvetica, Arial, sans-serif" font-size="28" font-weight="700" dominant-baseline="middle">${text}</text></svg>`;
}

/** The logo of a course as uuCourseKit Studio shows it: what uuCourseKit has (.studio/logo.json) with the author's edits not published
 *  yet on top (.studio/logo.local.json, null = removed). */
export async function courseLogo(courseDir) {
  const studio = path.join(courseDir, ".studio");
  const server = await readFile(path.join(studio, "logo.json"), "utf8").then(JSON.parse, () => null);
  const local = await readFile(path.join(studio, "logo.local.json"), "utf8").then(JSON.parse, () => null);
  if (!server && !local) return null;
  const out = { ...(server ?? {}) };
  for (const [k, v] of Object.entries(local ?? {})) { if (v == null) delete out[k]; else out[k] = v; }
  if (local && "imageUri" in local) delete out.image; // the picture edited here replaces the one kept from uuCourseKit
  return out;
}

/** The icon of a course logo as an SVG text: a picture edited here (a data: address) or the one kept from uuCourseKit. */
async function courseIcon(courseDir, logo) {
  const m = /^data:(image\/[\w+.-]+);base64,(.+)$/.exec(String(logo.imageUri ?? ""));
  if (m) {
    const buf = Buffer.from(m[2], "base64");
    if (m[1] === "image/svg+xml") return buf.toString("utf8");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image href="data:${m[1]};base64,${m[2]}" width="100" height="100"/></svg>`;
  }
  return logo.image ? readFile(path.join(courseDir, ".studio", path.basename(logo.image)), "utf8").catch(() => "") : "";
}

/** The courses of uuCourseKit Studio with a logo: [{ course, name, dir }]. */
export async function courseLogos(coursesRoot) {
  const names = await readdir(coursesRoot).catch(() => []);
  const out = [];
  for (const n of names) {
    if (n.startsWith(".")) continue;
    const dir = path.join(coursesRoot, n);
    const logo = await courseLogo(dir);
    if (!logo?.background?.from) continue;
    const project = await readFile(path.join(dir, ".studio", "project.json"), "utf8").then(JSON.parse, () => ({}));
    out.push({ course: n, name: project.name || lsiText(logo.title) || n, dir });
  }
  return out;
}

/** The books of the studio (other than `except`) with a logo: from uuBookKit (.studio/logo.<ext>) and/or designed here (.studio/logo/design.json). */
export async function bookLogos(booksRoot, { except = null } = {}) {
  const names = await readdir(booksRoot).catch(() => []);
  const out = [];
  for (const n of names) {
    const dir = path.join(booksRoot, n);
    if (n.startsWith(".") || (except && path.resolve(dir) === path.resolve(except))) continue;
    const studio = path.join(dir, ".studio");
    const files = await readdir(studio).catch(() => []);
    const picture = files.find((f) => /^logo\.(png|jpe?g|svg|webp)$/i.test(f));
    const design = await readFile(path.join(studio, "logo", "design.json"), "utf8").then(JSON.parse, () => null);
    if (!picture && !design) continue;
    const project = await readFile(path.join(studio, "project.json"), "utf8").then(JSON.parse, () => ({}));
    out.push({ book: n, name: project.name || lsiText(design?.title) || n, dir, picture: picture ? path.join(studio, picture) : null, designed: Boolean(design) });
  }
  return out;
}

/** What can be taken from a model: its colours, its style (book / plus4u, with the badge), its background motif, its picture (icon). */
export const TAKE = ["colors", "style", "motif", "icon"];
const takeOf = (m) => (Array.isArray(m.take) ? m.take.filter((x) => TAKE.includes(x)) : m.source?.kind === "picture" ? ["colors"] : ["colors", "style", "icon", ...(m.source?.kind === "book" ? ["motif"] : [])]);

export function createLogoModels(root, { palette = async () => [] } = {}) {
  const dir = path.join(root, ".logo-models");
  const listFile = path.join(dir, "models.json");
  const read = async () => JSON.parse(await readFile(listFile, "utf8").catch(() => "[]"));
  const write = async (list) => { await mkdir(dir, { recursive: true }); await writeFile(listFile, JSON.stringify(list, null, 2)); };
  const withPath = (m) => ({ ...m, take: takeOf(m), path: path.join(dir, m.file) });
  const find = async (id) => { const list = await read(); const m = list.find((x) => x.id === id); if (!m) throw new Error(`No model logo ${id} (see logo_models).`); return { list, m }; };

  async function add({ buf, ext, name, note = "", colors = null, source, design = null }) {
    const id = `m${randomBytes(5).toString("hex")}`, file = `${id}.${ext}`;
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, file), buf);
    const cs = (Array.isArray(colors) ? colors : await palette(buf, ext).catch(() => [])).filter((c) => HEX.test(c)).slice(0, 6);
    const m = { id, name: String(name || "Vzor loga").slice(0, 120), note: String(note ?? "").slice(0, 2000), file, colors: cs, source, ...(design ? { design } : {}), created: new Date().toISOString() };
    await write([...(await read()), m]);
    return withPath(m);
  }

  return {
    async list() { return (await read()).map(withPath); },
    /** A picture of a logo (a screenshot, a file): `data` = its bytes. */
    async addPicture(data, { name, note, colors } = {}) {
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data ?? ""), "base64");
      if (!buf.length || buf.length > MAX) throw new Error("The picture is empty or larger than 10 MB.");
      const ext = pictureExt(buf);
      if (!ext) throw new Error("Not a picture (SVG, PNG, JPG or WebP).");
      return add({ buf, ext, name, note, colors, source: { kind: "picture" } });
    },
    /** A picture file of the author (inside one of `allowed` folders). */
    async addFile(file, { name, note, allowed = [] } = {}) {
      const abs = path.resolve(file);
      if (!allowed.some((a) => abs === a || abs.startsWith(a + path.sep))) throw new Error("The picture must be in the folder of the book (e.g. a picture attached in the chat) or among the projects.");
      if (!(await stat(abs).catch(() => null))?.isFile()) throw new Error(`No file ${file}.`);
      return this.addPicture(await readFile(abs), { name: name || path.basename(abs).replace(/\.\w+$/, ""), note });
    },
    /** The logo of a course of uuCourseKit Studio: its picture and its design (gradient, icon) for the book logo in the Plus4U style. */
    async addCourse(courseDir, { name, note } = {}) {
      const logo = await courseLogo(courseDir);
      const { from, to, direction } = logo?.background ?? {};
      if (!HEX.test(from ?? "") || !HEX.test(to ?? "")) throw new Error("The course logo has no colours.");
      const icon = await courseIcon(courseDir, logo);
      const title = lsiText(logo.title);
      const svg = courseLogoSvg({ from, to, direction, title, icon });
      const m = await add({ buf: Buffer.from(svg), ext: "svg", name: name || title || path.basename(courseDir), note, colors: [from, to], source: { kind: "coursekit", course: path.basename(courseDir) }, design: { style: "plus4u", color: to, color2: from } }); // the book design: color = the light end, color2 = the dark one
      if (icon) { await writeFile(path.join(dir, `${m.id}-icon.svg`), icon); const list = await read(); const x = list.find((y) => y.id === m.id); x.icon = `${m.id}-icon.svg`; await write(list); return withPath(x); }
      return m;
    },
    /** The logo of another book of the studio: its picture (from uuBookKit, or its design here) and, when designed here, its design and picture. */
    async addBook(book, { name, note } = {}) {
      const { dir: bookDir, picture } = book;
      const design = await readFile(path.join(bookDir, ".studio", "logo", "design.json"), "utf8").then(JSON.parse, () => null);
      const keep = design ? Object.fromEntries(["style", "color", "color2", "motif", "badge", "pictureTint", "textColor"].filter((k) => design[k] != null).map((k) => [k, design[k]])) : null;
      let buf = picture ? await readFile(picture).catch(() => null) : null, ext = buf ? pictureExt(buf) : null;
      const iconName = design?.picture && /^picture\.(svg|png|jpg|webp)$/.test(design.picture) ? design.picture : null;
      const icon = iconName ? await readFile(path.join(bookDir, ".studio", "logo", iconName)).catch(() => null) : null;
      if (!buf && icon) { buf = icon; ext = pictureExt(icon); }
      if (!buf || !ext) throw new Error("The book has no picture of its logo.");
      const colors = keep?.color && HEX.test(keep.color) ? [keep.color, ...(HEX.test(keep.color2 ?? "") ? [keep.color2] : [])] : null;
      const m = await add({ buf, ext, name: name || book.name, note, colors: colors ?? undefined, source: { kind: "book", book: book.book }, design: keep });
      if (icon) { const f = `${m.id}-icon.${pictureExt(icon)}`; await writeFile(path.join(dir, f), icon); const list = await read(); const x = list.find((y) => y.id === m.id); x.icon = f; await write(list); return withPath(x); }
      return m;
    },
    async update(id, { name, note, take }) {
      const { list, m } = await find(id);
      if (Array.isArray(take)) m.take = take.filter((x) => TAKE.includes(x));
      if (name != null && String(name).trim()) m.name = String(name).trim().slice(0, 120);
      if (note != null) m.note = String(note).slice(0, 2000);
      await write(list); return withPath(m);
    },
    async remove(id) {
      const list = await read(), m = list.find((x) => x.id === id);
      if (!m) return false;
      await rm(path.join(dir, m.file), { force: true }); if (m.icon) await rm(path.join(dir, m.icon), { force: true });
      await write(list.filter((x) => x.id !== id)); return true;
    },
    /** What the book design takes over from models, in order (a later one wins): of each what its `take` says (or `take` given). */
    async forDesign(ids, take = null) {
      const list = await read();
      const patch = {}; let icon = null; const from = {}; // what each part came from: { colors: name, … }
      for (const id of [].concat(ids)) {
        const m = list.find((x) => x.id === id);
        if (!m) throw new Error(`No model logo ${id} (see logo_models).`);
        const what = take ?? takeOf(m), d = m.design ?? {};
        if (what.includes("colors")) {
          if (d.color) { Object.assign(patch, { color: d.color, color2: d.color2 ?? null, ...(d.textColor ? { textColor: d.textColor } : {}) }); from.colors = m.name; }
          else if (m.colors?.length) { Object.assign(patch, { color: m.colors[0], color2: m.colors[1] ?? null }); from.colors = m.name; }
        }
        if (what.includes("style") && d.style) { Object.assign(patch, { style: d.style, ...(d.badge != null ? { badge: d.badge } : {}) }); from.style = m.name; }
        if (what.includes("motif") && d.motif) { patch.motif = d.motif; from.motif = m.name; }
        if (what.includes("icon") && m.icon) { icon = path.join(dir, m.icon); if (d.pictureTint) patch.pictureTint = d.pictureTint; from.icon = m.name; }
      }
      return { patch, icon, from };
    },
  };
}

/** The main colours of a picture from its pixels (BGRA, as Electron's nativeImage gives them): saturated ones first, white and black left out. */
export function paletteOf(bitmap, { max = 5, near = 60 } = {}) {
  const counts = new Map();
  for (let i = 0; i + 3 < bitmap.length; i += 4) {
    const b = bitmap[i], g = bitmap[i + 1], r = bitmap[i + 2], a = bitmap[i + 3];
    if (a < 200) continue;
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    if (hi > 235 && lo > 225) continue; // white
    if (hi < 28) continue; // black
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const c = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0, sat: hi ? (hi - lo) / hi : 0 };
    c.n++; c.r += r; c.g += g; c.b += b; counts.set(key, c);
  }
  const total = [...counts.values()].reduce((s, c) => s + c.n, 0) || 1;
  const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v / c.n).toString(16).padStart(2, "0")).join("");
  const out = [];
  for (const c of [...counts.values()].filter((c) => c.n / total > 0.01).sort((a, b) => b.n * (0.4 + b.sat) - a.n * (0.4 + a.sat))) {
    const h = hex(c), [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    if (out.some((o) => { const [r2, g2, b2] = [1, 3, 5].map((i) => parseInt(o.slice(i, i + 2), 16)); return Math.abs(r - r2) + Math.abs(g - g2) + Math.abs(b - b2) < near; })) continue;
    out.push(h);
    if (out.length >= max) break;
  }
  return out;
}
