// What the window shows in place of what only the uuBookKit app can render (the saved uu5string never changes, only what is shown):
//  - pictures of the book (<base>/getBinaryData?code=…) come through the main process, which has the token and keeps them on disk:
//    app://studio/book-binary/<awid>/<code>
//  - UuBookKit.References.Caption (needs the context of uuBookKit) becomes the caption text, numbered as in the book (bookRefs.js)
//  - UuBookKit.Bricks.GoToPageLink becomes a link #bk-page=<code> (Uu5 of PageView opens the page in the studio)
//  - the table of contents, the lists of captions and the quotations are drawn by BookRefsUi.jsx; written inside a text (an attribute
//    of another component) they become a note
import { attrs, topLevelTags } from "./bookRefs.js";

const LABEL = {
  cs: { figure: "Obrázek", diagram: "Diagram", table: "Tabulka", video: "Video", index: "Seznam", contents: "Obsah (skládá uuBookKit)", quote: "citace ze slovníku", app: "komponenta aplikace, zobrazí ji uuBookKit" },
  en: { figure: "Figure", diagram: "Diagram", table: "Table", video: "Video", index: "List", contents: "Table of contents (made by uuBookKit)", quote: "a quotation from the dictionary", app: "an app component, shown by uuBookKit" },
};
const labels = (lang) => LABEL[lang === "cs" ? "cs" : "en"];

/** "Obrázek 3" / "Table 2" (without the number when it is not known). */
export const captionLabel = (type, lang, n = null) => `${labels(lang)[type] ?? labels(lang).figure}${n ? ` ${n}` : ""}`;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The pictures of the book as app://studio/book-binary/<awid>/<code> (the window cannot send the token itself). */
export function imagesToApp(text, { baseUri, awid } = {}) {
  if (!baseUri || !awid) return String(text ?? "");
  return String(text ?? "").replace(new RegExp(`${reEsc(baseUri)}/getBinaryData\\?code=([\\w.-]+)(?=(?:&(?:amp;)?contentDisposition=\\w+)?)`, "g"), (_, code) => `app://studio/book-binary/${awid}/${code}`);
}
/** Back: what the editor gives out keeps the addresses of uuBookKit. */
export function imagesBack(text, { baseUri, awid } = {}) {
  if (!baseUri || !awid) return String(text ?? "");
  return String(text ?? "").replace(new RegExp(`app://studio/book-binary/${reEsc(awid)}/([\\w.-]+)`, "g"), (_, code) => `${baseUri}/getBinaryData?code=${code}`);
}

/** The quote of the escaping level of a tag ("" at the top, \\" inside an attribute, \\\\\\" one level deeper). */
const quoteOf = (tag) => (/=\s*(\\*)"/.exec(tag)?.[1] ?? "") + '"';

/**
 * `refs` = { captions: [{ code, type, n }] of the language, pages: [{ code, name }], lang, fallback } (BookRefsUi; without it the captions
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
    if (name === "References.CaptionIndex") return `<em>[${esc(L.index)}: ${esc(L[a.type] ?? "")}]</em>`;
    return `<em>[${esc(L.quote)}: ${esc(typeof a.code === "string" ? a.code : "")}]</em>`;
  });
  const byCode = new Map((refs?.captions ?? []).filter((c) => c.code).map((c) => [c.code, c]));
  s = s.replace(/<UuBookKit\.References\.Caption\b([^>]*?)\/>/g, (tag) => {
    const a = attrs(tag), c = typeof a.code === "string" ? byCode.get(a.code) : null;
    // a paragraph of its own (as uuBookKit draws it), so the text after a picture or diagram does not stick to its caption
    const q = quoteOf(tag);
    return `<p className=${q}bk-caption${q}><em>${esc(captionLabel(c?.type ?? a.type, lang, c?.n))}: ${esc(typeof a.content === "string" ? a.content : "")}</em></p>`;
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
