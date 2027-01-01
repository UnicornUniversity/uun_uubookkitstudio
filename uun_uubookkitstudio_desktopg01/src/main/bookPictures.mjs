// The pictures of a book's texts (for the Graphics view): every image component of a uu5string with its src and alt, in reading order.
// Pure (no I/O): api.mjs "book:pictures" walks the sections of the model and calls picturesOf on each.
import { plainImages } from "../renderer/src/display.js";

// UU5.Bricks.Image, Uu5Elements.Image, UU5.Imaging.Image, Uu5ImagingBricks.Image, … and <img>; not ImageGallery and the like.
// A tag inside an attribute (uu5String="…") has its quotes escaped (\" or \\\"): the attribute values are taken whatever the level.
const TAG_RE = /<((?:[A-Za-z]\w*\.)+Image|img)(?=[\s/>])((?:\\*"[^"]*"|[^>"])*?)\/?>/g;
const ATTR_RE = /([\w-]+)=(\\*)"([\s\S]*?)\2"/g;

function attrs(s) {
  const out = {};
  for (const m of s.matchAll(ATTR_RE)) if (!(m[1] in out)) out[m[1]] = m[3];
  return out;
}

/** The texts of a content: a string, or an LSI object ({ cs: "…", en: "…" }) with the languages in `langs` first. */
export function textsOf(content, langs = []) {
  if (typeof content === "string") return [content];
  if (!content || typeof content !== "object") return [];
  const keys = [...new Set([...langs.filter((l) => l in content), ...Object.keys(content)])];
  return keys.map((k) => content[k]).filter((v) => typeof v === "string");
}

/** The pictures of a uu5string (or LSI content) → [{ src, alt, tag }] in order; the same picture in another language only once. */
export function picturesOf(content, langs = []) {
  const out = [];
  const seen = new Set();
  for (const text of textsOf(content, langs)) {
    for (const m of text.matchAll(TAG_RE)) {
      const a = attrs(m[2]);
      const src = (a.src ?? "").trim();
      if (!src) continue;
      const alt = a.alt ?? null;
      const key = `${src}\n${alt ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ src, alt, tag: m[1] });
    }
  }
  return out;
}

/** Every picture of a book model (with `baseUri` also those given only by the code of their binary) in reading order (structure → pages → sections) → [{ page, section, index, src, alt, tag }]. */
export function bookPictures(model, langs = [], baseUri = null) {
  const out = [];
  for (const s of model?.structure ?? []) {
    const page = model.page?.[s.code];
    for (const code of page?.sectionOrderList ?? []) {
      const pics = picturesOf(plainImages(model.section?.[`${s.code}/${code}`]?.content, { baseUri }), langs);
      pics.forEach((p, index) => out.push({ page: s.code, section: code, index, ...p }));
    }
  }
  return out;
}
