// The look of another book taken over at once: its colours (uuBookKit settings: theme) and the style of its logo (the design here:
// style, colours, motif, badge, colour of the title). From a book here (its book.json and .studio/logo/design.json), or from a book
// of uuBookKit (its theme and the colours of its logo picture: the style of a logo made elsewhere is not known, only its colours).
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { colorsOf, cleanDesign } from "./bookLogoDesign.mjs";
import { themeFromDesign, themeOf, fontColorFor, cleanTheme, parseColor, rgbToHsl, toHex } from "../renderer/src/bookTheme.js";
import { pickLogo, sniff } from "./bookLogo.mjs";

/** Colours of a logo picture: finer than for models, so that the shapes a shade darker than the background stay apart. */
const PALETTE = { max: 8, near: 24 };

/** What of a logo design is its look (not its texts or pictures). */
export const LOGO_KEYS = ["style", "color", "color2", "textColor", "motif", "badge", "pictureTint"];

const lsiText = (v, lang) => (v && typeof v === "object" ? v[lang] || Object.values(v).find(Boolean) || "" : String(v ?? ""));

/**
 * The look to take over: `theme` of the book (or none), `design` of its logo made here (or none), `colors` of its logo picture
 * (#rrggbb, the most covering first). Returns { theme, logo }: the theme (the book's own, else from the logo), and a patch of the
 * logo design (all of the look of a design; only the colour of a picture).
 */
export function styleToTake({ theme = null, design = null, colors = [] } = {}) {
  let th = null;
  try { th = theme?.main ? cleanTheme(theme) : null; } catch { th = null; }
  const d = design ? cleanDesign(design) : null;
  if (!th && d) th = themeFromDesign({ style: d.style, colors: colorsOf(d), textColor: d.textColor });
  const first = (colors ?? []).find((c) => parseColor(c));
  if (!th && first) th = themeOf(first);
  let logo = null;
  if (d) logo = Object.fromEntries(LOGO_KEYS.filter((k) => d[k] != null).map((k) => [k, d[k]]));
  // a logo picture made elsewhere: only its colour; the title on it as the book writes text on its colour (its theme), else by contrast
  else if (first) logo = { color: first.toLowerCase(), color2: shapesColor(colors, first), textColor: (th?.fontColor ?? fontColorFor(first)) === "light" ? "#ffffff" : "#1d1f24" };
  return { theme: th, logo };
}

/**
 * The colour of the shapes in the background of a logo picture (the hexagons of Unicorn Publishing): the colour of the picture of the
 * same hue that is a little darker than its background; else the background a shade darker.
 */
export function shapesColor(colors, background) {
  const bg = parseColor(background), [h0, , l0] = rgbToHsl(bg);
  for (const c of colors ?? []) {
    const rgb = parseColor(c);
    if (!rgb) continue;
    const [h, s, l] = rgbToHsl(rgb), dh = Math.min(Math.abs(h - h0), 360 - Math.abs(h - h0));
    if (s > 0.25 && dh <= 25 && l < l0 - 0.01 && l > l0 - 0.25) return toHex(rgb);
  }
  return toHex(bg.map((x) => Math.round(x * 0.84)));
}

/** The look of a book here (its folder); without a design, the colours of its logo picture (`palette(buf, ext)`). */
export async function styleOfProject(dir, { palette = async () => [] } = {}) {
  const book = await readFile(path.join(dir, "book.json"), "utf8").then(JSON.parse, () => ({}));
  const design = await readFile(path.join(dir, ".studio", "logo", "design.json"), "utf8").then(JSON.parse, () => null);
  const project = await readFile(path.join(dir, ".studio", "project.json"), "utf8").then(JSON.parse, () => ({}));
  const lang = book.primaryLanguage || book.languages?.[0] || "cs";
  let colors = [];
  if (!design) {
    const n = (await readdir(path.join(dir, ".studio")).catch(() => [])).find((x) => /^logo\.(png|jpe?g|webp|svg)$/i.test(x));
    const buf = n ? await readFile(path.join(dir, ".studio", n)).catch(() => null) : null;
    const ext = buf ? sniff(buf) : null;
    if (ext) colors = await palette(buf, ext, PALETTE).catch(() => []);
  }
  return { name: project.name || lsiText(book.name, lang) || path.basename(dir), theme: book.theme ?? null, design, colors };
}

/** The look of a book of uuBookKit: `client` = createBookKitClient of the book, `palette(buf, ext)` = colours of a picture. */
export async function styleOfRemote(client, { palette = async () => [] } = {}) {
  const ws = await client.loadWorkspace();
  const d = ws?.data ?? ws ?? {};
  const lang = d.primaryLanguage || d.languages?.[0] || "cs";
  let colors = [];
  const pick = pickLogo(d.logos, [lang]);
  if (pick) {
    const img = await (client.getBookLogo ? client.getBookLogo(pick.type, pick.lang) : client.getBinaryData(pick.code)).catch(() => null);
    const ext = img ? sniff(img.data) : null;
    if (ext) colors = await palette(img.data, ext, PALETTE).catch(() => []);
  }
  return { name: lsiText(d.name, lang) || "uuBookKit", theme: d.theme ?? null, design: null, colors };
}

