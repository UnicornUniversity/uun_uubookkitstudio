// The colours of a book in uuBookKit (its settings, updateBook { theme: { main: "hsla(h,s%,l%,1)", fontColor: "light" | "dark" } }):
// the main colour of the bars of the book and the colour of the text on it. Taken from the logo: from its design here (the colour it
// is drawn with), or from its picture (the colour that covers most of it). Shared by the window and the main process (book-studio).

/** A colour as [r, g, b] (0–255): #rgb, #rrggbb, rgb(a)(…), hsl(a)(…); null when it is none of them. */
export function parseColor(v) {
  const s = String(v ?? "").trim().toLowerCase();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (m) { const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1]; const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(s);
  if (m) return [m[1], m[2], m[3]].map((x) => Math.max(0, Math.min(255, Math.round(Number(x)))));
  m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/.exec(s);
  if (m) return hslToRgb(Number(m[1]), Number(m[2]) / 100, Number(m[3]) / 100);
  return null;
}

export function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + m) * 255));
}

export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

/** The form uuBookKit keeps: hsla(207,100%,33%,1). */
export function toHsla(color) {
  const rgb = Array.isArray(color) ? color : parseColor(color);
  if (!rgb) return null;
  const [h, s, l] = rgbToHsl(rgb);
  return `hsla(${Math.round(h)},${Math.round(s * 100)}%,${Math.round(l * 100)}%,1)`;
}

export function toHex(color) {
  const rgb = Array.isArray(color) ? color : parseColor(color);
  return rgb ? `#${rgb.map((x) => x.toString(16).padStart(2, "0")).join("")}` : null;
}

const lum = (rgb) => { const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** The text on the colour: "light" (white) when it reads better than black, else "dark". */
export function fontColorFor(color) {
  const rgb = Array.isArray(color) ? color : parseColor(color);
  if (!rgb) return "light";
  const L = lum(rgb);
  return contrast(1, L) >= contrast(L, 0) ? "light" : "dark";
}

/** The theme of a colour: { main: hsla, fontColor }. */
export function themeOf(color) {
  const rgb = Array.isArray(color) ? color : parseColor(color);
  return rgb ? { main: toHsla(rgb), fontColor: fontColorFor(rgb) } : null;
}

/** A theme as uuBookKit takes it, or an Error with what is wrong. `main` may be any colour parseColor reads. */
export function cleanTheme(theme) {
  const rgb = parseColor(theme?.main);
  if (!rgb) throw new Error("The main colour of the book must be a colour like #0b5ea8 or hsla(207,100%,33%,1).");
  const fontColor = theme?.fontColor == null ? fontColorFor(rgb) : theme.fontColor;
  if (!["light", "dark"].includes(fontColor)) throw new Error('fontColor is "light" or "dark".');
  return { main: /^hsla\(/i.test(String(theme.main).trim()) ? String(theme.main).replace(/\s+/g, "") : toHsla(rgb), fontColor };
}

/**
 * The colour of a logo designed here: `colors` = { dark, light } of the design (colorsOf). The style "book" is a flat light colour,
 * "plus4u" a gradient that starts dark: its dark end is the colour of the bars. `textColor` = the colour of its title.
 */
export function themeFromDesign(design) {
  const c = design?.colors;
  if (!c) return null;
  const th = themeOf(design.style === "plus4u" ? c.dark ?? c.light : c.light ?? c.dark);
  // the text of the book on its colour as the logo writes its title on it (white → light), else what reads better
  const text = parseColor(design.textColor);
  if (th && text) th.fontColor = lum(text) > 0.5 ? "light" : "dark";
  return th;
}

/**
 * The colour that covers most of a picture: RGBA bytes (a canvas). Transparent, almost white, almost black and grey pixels are left
 * out (the background, the text); the rest fall into buckets of hue and lightness, and the fullest bucket (weighted by saturation)
 * gives its average colour. Null when the picture has no such colour (e.g. black on white).
 */
export function dominantColor(data, { step = 4 } = {}) {
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4 * step) {
    if (data[i + 3] < 128) continue;
    const rgb = [data[i], data[i + 1], data[i + 2]];
    const [h, s, l] = rgbToHsl(rgb);
    if (l > 0.92 || l < 0.08 || s < 0.18) continue;
    const key = `${Math.round(h / 15) % 24}:${Math.round(l * 5)}`;
    const b = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0 };
    const w = 0.4 + s;
    b.w += w; b.r += rgb[0] * w; b.g += rgb[1] * w; b.b += rgb[2] * w;
    buckets.set(key, b);
  }
  let best = null;
  for (const b of buckets.values()) if (!best || b.w > best.w) best = b;
  return best ? [best.r, best.g, best.b].map((x) => Math.round(x / best.w)) : null;
}
