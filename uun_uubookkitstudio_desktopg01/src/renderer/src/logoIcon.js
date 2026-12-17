// The icon of a book in the header and the book menu, cut out of its 16:9 logo: the picture of a uuBookKit book logo sits at the left
// under the title, so where it is depends on how many lines the title has. A fixed crop showed the picture off centre; the picture
// is found in the pixels (pictureBox) and the icon is drawn centred on it.

const DIFF = 60; // how far (sum of RGB) a pixel must be from the background to count as a part of the title or the picture
const GAP = 10; // rows without ink that part the picture from the title (the lines of the title are closer than that)

/**
 * The box of the picture of a 16:9 logo in RGBA pixels (`data` of ImageData, `w` × `h`): the lowest block of rows with ink in the
 * left part, under the title and above the badge, set apart from the block above by GAP empty rows. → { x, y, w, h } | null.
 */
export function pictureBox(data, w, h) {
  const at = (x, y) => (y * w + x) * 4;
  const b = at(Math.round(w * 0.01), Math.round(h * 0.5)), bg = [data[b], data[b + 1], data[b + 2]];
  const ink = (x, y) => { const i = at(x, y); return Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > DIFF; };
  const x0 = Math.round(w * 0.02), x1 = Math.round(w * 0.5), y1 = Math.round(h * 0.88); // left part, above the badge
  const rows = [];
  for (let y = 0; y < y1; y++) { let n = 0; for (let x = x0; x < x1; x++) if (ink(x, y)) n++; rows.push(n > 1); }
  // blocks of rows with ink, parted by at least GAP empty rows
  const blocks = [];
  let start = -1, empty = GAP;
  rows.forEach((on, y) => {
    if (on) { if (start < 0 || empty >= GAP) blocks.push({ top: y, bottom: y }); else blocks[blocks.length - 1].bottom = y; start = y; empty = 0; }
    else empty++;
  });
  const pic = blocks.length > 1 ? blocks[blocks.length - 1] : null; // the first block is the title
  if (!pic || pic.bottom - pic.top < h * 0.06) return null;
  let left = x1, right = x0;
  for (let y = pic.top; y <= pic.bottom; y++) for (let x = x0; x < x1; x++) if (ink(x, y)) { if (x < left) left = x; if (x > right) right = x; }
  return right > left ? { x: left, y: pic.top, w: right - left + 1, h: pic.bottom - pic.top + 1 } : null;
}

/** The icon of a logo (a data URL) as a square data URL `size` px with the picture centred, or null when no picture is found. */
export async function logoIcon(src, size = 64) {
  const img = await new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
  if (!img?.naturalWidth) return null;
  const w = img.naturalWidth, h = img.naturalHeight;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const box = pictureBox(ctx.getImageData(0, 0, w, h).data, w, h);
  if (!box) return null;
  const side = Math.max(box.w, box.h) * 1.3, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const [r, g, b] = ctx.getImageData(Math.round(w * 0.01), Math.round(h * 0.5), 1, 1).data;
  const out = document.createElement("canvas");
  out.width = out.height = size;
  const o = out.getContext("2d");
  o.fillStyle = `rgb(${r},${g},${b})`; o.fillRect(0, 0, size, size); // the colour of the logo where the square reaches past it
  o.drawImage(img, cx - side / 2, cy - side / 2, side, side, 0, 0, size, size);
  return out.toDataURL("image/png");
}
