// Draws the logos of a book from its design (bookLogoDesign.mjs) on a canvas: the six pictures uuBookKit keeps per language. Two styles:
//   "book"   — as the logos of Unicorn Publishing (Backend Systems): a flat colour with a motif, the title, a line picture, the company
//              logo and a badge;
//   "plus4u" — as Plus4U5.Tools.LogosEditor: a gradient of the type colour, subtitle, title, generation, author, company logo, icon.
// Everything is drawn here (no remote scripts), so the pictures are the same offline and in every window.
export const SIZES = { "16x9": [512, 288], "3x2": [432, 288], "4x3": [384, 288], "2x3": [288, 432], "10x1": [800, 80], "1x10": [80, 800] };
export const TYPES = Object.keys(SIZES);
const FONT = "Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif";

/** The settings of Plus4U5.Tools.LogosEditor per size (in its own pixels: the pictures here are twice as large). */
export const PLUS4U_SIZES = {
  "16x9": { padding: "9px 16px 16px", subTitleFontSize: 14, subTitleBottom: 6, titleFontSize: 23, generationFontSize: 14, generationTop: 3, unicornHeight: 8, iconWidth: 100, iconRight: 0, iconBottom: 0 },
  "3x2": { padding: "8px 16px 16px", subTitleFontSize: 15, subTitleBottom: 6, titleFontSize: 22, generationFontSize: 14, generationTop: 4, unicornHeight: 8, iconWidth: 90, iconRight: 0, iconBottom: 0 },
  "4x3": { padding: "9px 16px 16px", subTitleFontSize: 12, subTitleBottom: 6, titleFontSize: 23, generationFontSize: 14, generationTop: 4, unicornHeight: 8, iconWidth: 80, iconRight: 0, iconBottom: 0 },
  "2x3": { padding: "8px 8px 10px", subTitleFontSize: 12, subTitleBottom: 5, titleFontSize: 19, generationFontSize: 14, generationTop: 3, unicornHeight: 8, iconWidth: 90, iconRight: 0, iconBottom: 0, authorFontSize: 10, authorTop: 4 },
  "10x1": { padding: "4px 16px", subTitleFontSize: 9, subTitleBottom: -2, titleFontSize: 18, generationFontSize: 16 },
};

const lsi = (v, lang) => (v && typeof v === "object" ? v[lang] ?? Object.values(v).find((x) => x) ?? "" : String(v ?? ""));
const padding = (p) => { const s = String(p ?? "0").split(/\s+/).map((x) => parseFloat(x) || 0); return { top: s[0], right: s[1] ?? s[0], bottom: s[2] ?? s[0], left: s[3] ?? s[1] ?? s[0] }; };

/** The lines of `text` (its own line breaks kept) that fit `max` pixels at the font set on `ctx`. */
export function wrapLines(ctx, text, max) {
  const out = [];
  for (const para of String(text ?? "").split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > max) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}
/** The largest font size from `size` down to `min` at which `text` takes at most `maxLines` lines no wider than `max`. */
export function fitText(ctx, text, { size, min = 10, max, maxLines, weight = 700 }) {
  for (let s = size; s >= min; s -= 1) {
    ctx.font = `${weight} ${s}px ${FONT}`;
    const lines = wrapLines(ctx, text, max);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= max)) return { size: s, lines };
  }
  ctx.font = `${weight} ${min}px ${FONT}`;
  return { size: min, lines: wrapLines(ctx, text, max).slice(0, maxLines) };
}

/** Loads a picture (a data URL) as an image; null when there is none or it cannot be read. */
export function loadImage(src) {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
}
/** The images of a design for drawing: { picture, company, pictures: { <lang>: the picture of that language } }. */
export async function loadImages(design) {
  const langs = Object.keys(design?.pictureUrls ?? {});
  const [picture, company, ...own] = await Promise.all([loadImage(design?.pictureUrl), loadImage(design?.companyUrl), ...langs.map((l) => loadImage(design.pictureUrls[l]))]);
  return { picture, company, pictures: Object.fromEntries(langs.map((l, i) => [l, own[i]]).filter(([, i]) => i)) };
}

const sizeOf = (img) => { const w = img.naturalWidth || img.width || 300, h = img.naturalHeight || img.height || 300; return { w, h }; };
/** Draws `img` contained in the box (x, y, w, h), aligned by ax / ay (0 start, .5 centre, 1 end); white (alpha) when tinted. */
function drawContained(ctx, img, x, y, w, h, { ax = 0, ay = 0, tint = null, alpha = 1 } = {}) {
  if (!img || w <= 0 || h <= 0) return null;
  const s = sizeOf(img), k = Math.min(w / s.w, h / s.h), dw = s.w * k, dh = s.h * k;
  const dx = x + (w - dw) * ax, dy = y + (h - dh) * ay;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (tint) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(dw * 2)); c.height = Math.max(1, Math.round(dh * 2));
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, c.width, c.height);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(c, dx, dy, dw, dh);
  } else ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
  return { x: dx, y: dy, w: dw, h: dh };
}

function hexagon(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i; ctx[i ? "lineTo" : "moveTo"](cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  ctx.closePath();
}
function darker(hex, by) { const n = parseInt(String(hex).slice(1), 16); return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => Math.round(x * (1 - by)).toString(16).padStart(2, "0")).join("")}`; }
function rgba(hex, a) { const n = parseInt(String(hex).slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }

/** The shapes of the motif (in units of the picture: u = its short side / 288, or / 80 for the 10:1 strip), anchored to the right. */
function motifShapes(type, W, H) {
  if (type === "10x1") {
    const u = H / 80;
    return [[W - 140 * u, 4 * u, 50 * u, "fill", 0.4], [W - 245 * u, 38 * u, 30 * u, "stroke"], [W - 300 * u, 78 * u, 44 * u, "fill", 0.28], [W - 60 * u, 70 * u, 26 * u, "fill", 0.2]];
  }
  const u = Math.min(W, H) / 288;
  const portrait = H > W;
  const x0 = portrait ? W + 30 * u : W;
  return [
    [x0 - 70 * u, 58 * u, 80 * u, "fill", 0.38],
    [x0 - 92 * u, 78 * u, 40 * u, "stroke"],
    [x0 - 175 * u, 150 * u, 34 * u, "stroke"],
    [x0 - 205 * u, (portrait ? 30 : 200) * u, 50 * u, "fill", 0.26],
    [x0 - 200 * u, (portrait ? 175 : 24) * u, 28 * u, "fill", 0.22],
  ];
}
function drawMotif(ctx, design, type, W, H, dark) {
  const motif = design.motif ?? "hexagons";
  if (motif === "none") return;
  const u = type === "10x1" ? H / 80 : Math.min(W, H) / 288;
  ctx.save();
  if (motif === "waves") {
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      const y0 = H * (0.25 + i * 0.22);
      ctx.moveTo(W * 0.45, y0);
      for (let x = W * 0.45; x <= W + 10; x += 6) ctx.lineTo(x, y0 + Math.sin((x / W) * Math.PI * 3 + i) * 18 * u);
      ctx.lineTo(W, H); ctx.lineTo(W * 0.45, H); ctx.closePath();
      ctx.fillStyle = rgba(dark, 0.12); ctx.fill();
    }
  } else if (motif === "dots") {
    const step = 22 * u, r = 3.2 * u;
    ctx.fillStyle = rgba(dark, 0.35);
    for (let y = step / 2; y < H; y += step) for (let x = W * 0.55; x < W; x += step) { ctx.beginPath(); ctx.arc(x + ((y / step) % 2) * step / 2, y, r, 0, Math.PI * 2); ctx.fill(); }
  } else {
    // a second colour of its own (color2): the shapes are solid in it and their outlines a shade darker, as the logos of Unicorn
    // Publishing draw them (Backend Systems: #0099b8 on #00b7c5, outlines #008cb1); without one, shades of the dark colour
    const solid = design.color2 && /^#[0-9a-f]{6}$/i.test(design.color2) ? design.color2 : null;
    for (const [cx, cy, r, kind, a = 0.3] of motifShapes(type, W, H)) {
      if (motif === "circles") { ctx.beginPath(); ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2); } else hexagon(ctx, cx, cy, r);
      if (kind === "fill") { ctx.fillStyle = solid ?? rgba(dark, a); ctx.fill(); }
      else { ctx.lineWidth = 3 * u; ctx.strokeStyle = solid ? darker(solid, 0.09) : rgba(dark, 0.55); ctx.stroke(); }
    }
  }
  ctx.restore();
}

/** The badge ("BOOK"): flush with the bottom edge, rounded top corners, light with the dark colour of the logo. */
function drawBadge(ctx, text, x, H, u, dark, { right = false, W = 0 } = {}) {
  if (!String(text ?? "").trim()) return;
  ctx.save();
  ctx.font = `700 ${15 * u}px ${FONT}`;
  const pad = 8 * u, h = 26 * u, w = ctx.measureText(text).width + pad * 2, r = 5 * u;
  const bx = right ? W - x - w : x, by = H - h;
  ctx.beginPath();
  ctx.moveTo(bx, H); ctx.lineTo(bx, by + r); ctx.quadraticCurveTo(bx, by, bx + r, by);
  ctx.lineTo(bx + w - r, by); ctx.quadraticCurveTo(bx + w, by, bx + w, by + r); ctx.lineTo(bx + w, H); ctx.closePath();
  ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.fill();
  ctx.fillStyle = dark; ctx.textBaseline = "middle"; ctx.fillText(text, bx + pad, by + h / 2 + u);
  ctx.restore();
}

function drawBook(ctx, type, d, img, lang, W, H) {
  const { dark, light } = d.colors;
  ctx.fillStyle = light; ctx.fillRect(0, 0, W, H);
  drawMotif(ctx, d, type, W, H, dark);
  const title = lsi(d.title, lang);
  ctx.fillStyle = d.textColor || "#fff";
  ctx.textBaseline = "top";
  if (type === "10x1") {
    const u = H / 80;
    const t = fitText(ctx, title.replace(/\n/g, " "), { size: 26 * u, min: 12 * u, max: W * 0.62, maxLines: 1 });
    ctx.textBaseline = "middle";
    ctx.fillText(t.lines[0] ?? "", 28 * u, H / 2);
    drawBadge(ctx, lsi(d.badge, lang), 40 * u, H, u * 0.95, dark, { right: true, W });
    return;
  }
  const portrait = H > W, u = Math.min(W, H) / 288, pad = 20 * u;
  const spec = { "16x9": [32, 0.62], "3x2": [34, 0.58], "4x3": [32, 0.62], "2x3": [34, 0.8] }[type];
  const t = fitText(ctx, title, { size: spec[0] * u, min: 16 * u, max: W * spec[1], maxLines: 3 });
  const lh = t.size * 1.18;
  t.lines.forEach((l, i) => ctx.fillText(l, pad, pad + i * lh));
  const titleBottom = pad + t.lines.length * lh;
  const badgeTop = H - 26 * u;
  const tint = d.pictureTint === "none" ? null : "#fff";
  if (portrait) drawContained(ctx, img.picture, W * 0.15, titleBottom + 40 * u, W * 0.7, H * 0.74 - titleBottom - 40 * u, { ax: 0.5, ay: 0.5, tint });
  else drawContained(ctx, img.picture, pad, titleBottom + 12 * u, W * (type === "16x9" ? 0.4 : 0.48), badgeTop - titleBottom - 26 * u, { ax: 0, ay: 0, tint });
  const ch = (portrait ? 64 : 56) * u;
  drawContained(ctx, img.company, W - pad - ch * 1.6, H - pad - ch, ch * 1.6, ch, { ax: 1, ay: 1 });
  drawBadge(ctx, lsi(d.badge, lang), pad, H, u, dark);
}

function drawPlus4u(ctx, type, d, img, lang, W, H) {
  const { dark, light } = d.colors, k = 2;
  const p = { ...PLUS4U_SIZES[type === "1x10" ? "10x1" : type], ...(d.sizes?.[type] ?? {}) };
  const g = type === "10x1" ? ctx.createLinearGradient(0, 0, W, 0) : ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, dark); g.addColorStop(1, light);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const pd = padding(p.padding), color = d.textColor || "#fff";
  const subtitle = lsi(d.subtitle, lang), title = lsi(d.title, lang), author = lsi(d.author, lang);
  const gen = d.generation ? `(g${String(d.generation).padStart(2, "0")})` : "";
  ctx.fillStyle = color; ctx.textBaseline = "top";
  if (type === "10x1") {
    const x = pd.left * k;
    ctx.textBaseline = "middle";
    ctx.font = `700 ${p.titleFontSize * k}px ${FONT}`;
    const tw = Math.min(ctx.measureText(title.replace(/\n/g, " ")).width, W * 0.7);
    if (subtitle) {
      ctx.font = `400 ${p.subTitleFontSize * k}px ${FONT}`; ctx.fillText(subtitle, x, H * 0.3);
      ctx.font = `700 ${p.titleFontSize * k}px ${FONT}`; ctx.fillText(title.replace(/\n/g, " "), x, H * 0.66, W * 0.7);
    } else ctx.fillText(title.replace(/\n/g, " "), x, H / 2, W * 0.7);
    if (gen) { ctx.font = `300 ${p.generationFontSize * k}px ${FONT}`; ctx.fillText(gen, x + tw + 12 * k, H / 2); }
    drawContained(ctx, img.company, W - pd.right * k - 120 * k, H * 0.2, 120 * k, H * 0.6, { ax: 1, ay: 0.5 });
    return;
  }
  // the icon first: the texts go over it, as in the editor (z-index -1)
  if (img.picture) drawContained(ctx, img.picture, W - (p.iconWidth ?? 100) * k - Math.max(0, p.iconRight ?? 0) * k, H * 0.25, (p.iconWidth ?? 100) * k, H * 0.75 - Math.max(0, p.iconBottom ?? 0) * k, { ax: 1, ay: 1, tint: d.pictureTint === "none" ? null : "#fff", alpha: 0.4 });
  const x = pd.left * k, max = W - (pd.left + pd.right) * k;
  let y = pd.top * k;
  if (subtitle) {
    ctx.font = `300 ${p.subTitleFontSize * k}px ${FONT}`;
    for (const l of wrapLines(ctx, subtitle, max)) { ctx.fillText(l, x, y); y += p.subTitleFontSize * k * 1.2; }
    y += (p.subTitleBottom ?? 0) * k;
  }
  const t = fitText(ctx, title, { size: p.titleFontSize * k, min: 10 * k, max, maxLines: 3 });
  t.lines.forEach((l) => { ctx.fillText(l, x, y); y += t.size * 1.15; });
  if (gen) { y += (p.generationTop ?? 0) * k; ctx.font = `700 ${p.generationFontSize * k}px ${FONT}`; ctx.fillText(gen, x, y); y += p.generationFontSize * k * 1.2; }
  if (author && p.authorFontSize) { y += (p.authorTop ?? 4) * k; ctx.font = `400 ${p.authorFontSize * k}px ${FONT}`; ctx.fillText(author, x, y, max); }
  const ch = Math.max(16, (p.unicornHeight ?? 8) * k * 2);
  drawContained(ctx, img.company, x, H - pd.bottom * k - ch, W * 0.4, ch, { ax: 0, ay: 1 });
}

/** One logo of the design as a canvas. `images` from loadImages(design). */
export function drawLogo(type, design, images = {}, lang = "en") {
  // the logo of one language: its own picture (when it has one) over the common one
  if (images.pictures?.[lang] && images.picture !== images.pictures[lang]) images = { ...images, picture: images.pictures[lang] };
  const [W, H] = SIZES[type];
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (type === "1x10") {
    // the vertical strip is the 10:1 one turned (read from the bottom up), as the logos of uuBookKit
    const strip = drawLogo("10x1", design, images, lang);
    ctx.translate(0, H); ctx.rotate(-Math.PI / 2); ctx.drawImage(strip, 0, 0);
    return canvas;
  }
  (design.style === "plus4u" ? drawPlus4u : drawBook)(ctx, type, design, images, lang, W, H);
  return canvas;
}

/** Waits for the fonts the logos use (so the first drawing does not measure a fallback). */
export async function fontsReady() {
  try { await Promise.all([document.fonts.load(`700 30px ${FONT}`), document.fonts.load(`400 14px ${FONT}`), document.fonts.load(`300 14px ${FONT}`)]); await document.fonts.ready; } catch { /* drawn with what there is */ }
}

/** All six logos for each of `langs` as base64 JPEG: { lang: { type: base64 } }. */
export async function renderAll(design, langs, quality = 0.9) {
  await fontsReady();
  const images = await loadImages(design), out = {};
  for (const lang of langs) {
    out[lang] = {};
    for (const t of TYPES) out[lang][t] = drawLogo(t, design, images, lang).toDataURL("image/jpeg", quality).split(",")[1];
  }
  return out;
}
