// What the window shows in place of what only the uuBookKit app can render (the saved uu5string never changes, only what is shown):
//  - pictures of the book (<base>/getBinaryData?code=…) come through the main process, which has the token and keeps them on disk:
//    app://studio/book-binary/<awid>/<code>
//  - UuBookKit.References.Caption (needs the context of uuBookKit) becomes the caption text, numbered as in the book (bookRefs.js)
//  - UuBookKit.Bricks.GoToPageLink becomes a link #bk-page=<code> (Uu5 of PageView opens the page in the studio)
//  - the table of contents, the lists of captions and the quotations are drawn by BookRefsUi.jsx; written inside a text (an attribute
//    of another component) they become a note
import { attrs, topLevelTags, captionTypeName } from "./bookRefs.js";

const LABEL = {
  cs: { figure: "Obrázek", diagram: "Diagram", table: "Tabulka", video: "Video", index: "Seznam", contents: "Obsah (skládá uuBookKit)", quote: "citace ze slovníku", app: "komponenta aplikace, zobrazí ji uuBookKit" },
  en: { figure: "Figure", diagram: "Diagram", table: "Table", video: "Video", index: "List", contents: "Table of contents (made by uuBookKit)", quote: "a quotation from the dictionary", app: "an app component, shown by uuBookKit" },
};
const labels = (lang) => LABEL[lang === "cs" ? "cs" : "en"];

/**
 * "Obrázek 3" / "Table 2" / "Ukázka kódu 1" (without the number when it is not known). `types` = the types of captions of the book
 * (book.captionTypes): their names win; a type the book does not have shows only its number, as in uuBookKit.
 */
export const captionLabel = (type, lang, n = null, types = null) => {
  const word = types ? captionTypeName(types, type, lang) : (labels(lang)[type] ?? labels(lang).figure);
  return [word ?? (types ? null : labels(lang).figure), n || null].filter(Boolean).join(" ");
};

/**
 * The text of a UuBookKit.References.Caption as the book shows it: "Diagram 11: <content>", numbered by `captions` ([{ code, type, n }]
 * of the language; the caption is found by its code). Used by the preview (forDisplay) and by the editor (the Caption of BookRefsUi).
 */
export function captionText({ code, type, content } = {}, captions = [], lang = "cs", types = null) {
  const c = typeof code === "string" && code ? (captions ?? []).find((x) => x.code === code) : null;
  const label = captionLabel(c?.type ?? (typeof type === "string" && type ? type : "figure"), lang, c?.n, types);
  return `${label ? `${label}: ` : ""}${typeof content === "string" ? content : ""}`;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The pictures of the book as app://studio/book-binary/<awid>/<code> (the window cannot send the token itself). */
export function imagesToApp(text, { baseUri, awid } = {}) {
  if (!baseUri || !awid) return String(text ?? "");
  return String(text ?? "").replace(new RegExp(`${reEsc(baseUri)}/getBinaryData\\?code=([\\w.-]+)(?=(?:&(?:amp;)?contentDisposition=\\w+)?)`, "g"), (_, code) => `app://studio/book-binary/${awid}/${code}`);
}
// the older pictures of uuBookKit: the code of the binary in `code`, `data` or a bare `src`; the address is made by uuBookKit from its context
const PLAIN_IMAGE = /<(UuBookKit\.Bricks\.Image|UuContentKit\.Images\.Image)(?=[\s/>])((?:\\*"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
const PLAIN_IMAGE_ATTR = /\s+(?:code|data|src|baseUri|fileName)\s*=\s*(\\*)(["'])[\s\S]*?\1\2/g;
/**
 * The pictures written only by the code of their binary (<UuContentKit.Images.Image src="<code>"/>, <UuBookKit.Bricks.Image code|data="<code>"/>)
 * as UU5.Bricks.Image with the address in `baseUri`: outside uuBookKit their own components show only an error ("missing Binary store
 * configuration"). For showing, downloading and copying; the saved uu5string of the book keeps its components: with `keep` (an editor)
 * the address ends with #bk=<what the tag was>, from which plainImagesBack makes the component again.
 */
export function plainImages(text, { baseUri, keep = false } = {}) {
  if (!baseUri) return String(text ?? "");
  return String(text ?? "").replace(PLAIN_IMAGE, (tag, name, attrText, self) => {
    const a = Object.fromEntries([...attrText.matchAll(/([\w-]+)\s*=\s*(\\*)(["'])([\s\S]*?)\2\3/g)].map((m) => [m[1], m[4].trim()]));
    const pic = name.startsWith("UuBookKit") ? a.code || a.data : a.src || a.code;
    if (!pic) return tag;
    const src = /^[\w.-]+$/.test(pic) ? `${(a.baseUri || baseUri).replace(/\/$/, "")}/getBinaryData?code=${pic}` : pic;
    const q = quoteOf(tag), key = ["code", "data", "src"].find((k) => a[k] === pic);
    const was = keep ? `#bk=${encodeURIComponent(JSON.stringify([name, key, pic, ["fileName", "baseUri"].filter((k) => a[k] != null).map((k) => [k, a[k]])])).replace(/'/g, "%27")}` : "";
    return `<UU5.Bricks.Image src=${q}${src}${was}${q}${attrText.replace(PLAIN_IMAGE_ATTR, "")}${self}>`;
  }).replace(/<\/(?:UuBookKit\.Bricks\.Image|UuContentKit\.Images\.Image)>/g, "</UU5.Bricks.Image>");
}
const KEPT_IMAGE = /<UU5\.Bricks\.Image(?=\s)((?:\\*"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>(\s*<\/UU5\.Bricks\.Image>)?/g;
/** Back from plainImages with `keep`: the component and its attribute as they were, the other attributes as the editor left them. */
export function plainImagesBack(text) {
  return String(text ?? "").replace(KEPT_IMAGE, (tag, attrText, self, close) => {
    const m = /\s+src\s*=\s*(\\*)(["'])[^"'\\]*?#bk=([^"'\\\s]+)\1\2/.exec(attrText);
    if (!m) return tag;
    let was;
    try { was = JSON.parse(decodeURIComponent(m[3])); } catch { return tag; }
    const [name, key, pic, rest] = was, q = m[1] + m[2];
    const own = [[key, pic], ...rest].map(([k, v]) => ` ${k}=${q}${v}${q}`).join("");
    return `<${name}${own}${attrText.replace(m[0], "")}${self}>${close ? `</${name}>` : ""}`;
  });
}
/** Back: what the editor gives out keeps the addresses of uuBookKit. */
export function imagesBack(text, { baseUri, awid } = {}) {
  if (!baseUri || !awid) return String(text ?? "");
  return String(text ?? "").replace(new RegExp(`app://studio/book-binary/${reEsc(awid)}/([\\w.-]+)`, "g"), (_, code) => `${baseUri}/getBinaryData?code=${code}`);
}

/** The quote of the escaping level of a tag ("" at the top, \\" inside an attribute, \\\\\\" one level deeper). */
const quoteOf = (tag) => (/=\s*(\\*)"/.exec(tag)?.[1] ?? "") + '"';

/**
 * `refs` = { captions: [{ code, type, n }] of the language, types (book.captionTypes), pages: [{ code, name }], lang, fallback } (BookRefsUi; without it the captions
 * have no numbers and the links to pages no names).
 */
export function forDisplay(text, { baseUri, awid, lang = "cs", refs = null } = {}) {
  let s = imagesToApp(text, { baseUri, awid }).replace(/(app:\/\/studio\/book-binary\/[\w-]+\/[\w.-]+)&(?:amp;)?contentDisposition=\w+/g, "$1");
  const L = labels(lang);
  // the components drawn by BookRefsUi stay where they are on the level of the section; inside a text they become a note
  const top = topLevelTags(s);
  s = s.replace(/<UuBookKit\.(Bricks\.Contents|References\.CaptionIndex|References\.Quotation)\b([^>]*?)\/>/g, (tag, name, _a, at) => {
    if (top.has(at)) return tag;
    const a = attrs(tag);
    if (name === "Bricks.Contents") return `<em>[${esc(L.contents)}]</em>`;
    if (name === "References.CaptionIndex") return `<em>[${esc(L.index)}: ${esc((refs?.types ? captionTypeName(refs.types, a.type, lang) : null) ?? L[a.type] ?? "")}]</em>`;
    return `<em>[${esc(L.quote)}: ${esc(typeof a.code === "string" ? a.code : "")}]</em>`;
  });
  s = s.replace(/<UuBookKit\.References\.Caption\b([^>]*?)\/>/g, (tag) => {
    // a paragraph of its own (as uuBookKit draws it), so the text after a picture or diagram does not stick to its caption
    const q = quoteOf(tag);
    return `<p className=${q}bk-caption${q}><em>${esc(captionText(attrs(tag), refs?.captions, lang, refs?.types ?? null))}</em></p>`;
  });
  // a link to a page of the book: opened in the studio (#bk-page=<code>, Uu5 of PageView catches the click)
  const pageName = (code) => { const p = refs?.pages?.find((x) => x.code === code); const n = p?.name; return (n && typeof n === "object" ? n[refs?.lang] || n[refs?.fallback] || Object.values(n).find(Boolean) : n) || code; };
  s = s.replace(/<UuBookKit\.Bricks\.GoToPageLink\b([^>]*?)(\/?)>/g, (tag, _a, self) => {
    const a = attrs(tag), code = typeof a.page === "string" ? a.page.trim() : "", q = quoteOf(tag);
    const open = `<a href=${q}#bk-page=${esc(code)}${q}>`;
    return self ? `${open}${esc(pageName(code))}</a>` : open;
  }).replace(/<\/UuBookKit\.Bricks\.GoToPageLink>/g, "</a>");
  // components that need the context of a uuApp (uuFLS: "report an issue" needs the address of the FLS the book is linked with)
  s = s.replace(/<(UuFls\.[\w.]+)\b(?:[^>"]|"(?:[^"\\]|\\.)*")*?(?:\/>|>[\s\S]*?<\/\1>)/g, (_, name) => `<em>[${esc(name)}: ${esc(L.app)}]</em>`);
  return s;
}

// the videos of uuMediaStreamingService: their service wants a token of its own (video:access, VideoAccess of PageView)
const STREAM_VIDEO = /<UuMss\.Bricks\.StreamDetail\b[^>]*?(?:\/>|>\s*<\/UuMss\.Bricks\.StreamDetail>)/g;
/** The addresses of the services whose videos are in the text, each once. */
export function streamServices(text) {
  const all = (String(text ?? "").match(STREAM_VIDEO) ?? []).map((tag) => /\bbaseUri\s*=\s*\\*["']([^"'\\]+)/.exec(tag)?.[1]?.replace(/\/+$/, ""));
  return [...new Set(all.filter(Boolean))];
}
/** The text with a note in place of those videos (the app has no access to their service yet; the component would show only an error). */
export const withoutStreams = (text, lang) => String(text ?? "").replace(STREAM_VIDEO, `<em>[${labels(lang).video}]</em>`);
