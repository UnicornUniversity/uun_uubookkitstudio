// What the window shows in place of what only the uuBookKit app can render (the saved uu5string never changes, only what is shown):
//  - pictures of the book (<base>/getBinaryData?code=…) come through the main process, which has the token and keeps them on disk:
//    app://studio/book-binary/<awid>/<code>
//  - UuBookKit.References.Caption (needs the context of uuBookKit) becomes the caption text; the indexes and the table of contents a note.
const LABEL = {
  cs: { figure: "Obrázek", diagram: "Diagram", table: "Tabulka", index: "Rejstřík", contents: "Obsah knihy (vytvoří uuBookKit)", app: "komponenta aplikace, zobrazí ji uuBookKit" },
  en: { figure: "Figure", diagram: "Diagram", table: "Table", index: "Index", contents: "Table of contents (made by uuBookKit)", app: "an app component, shown by uuBookKit" },
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Attributes of a tag, whatever the escaping level of its quotes (a tag inside an attribute has \" or \\\"). */
function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([\w-]+)=(\\*)"([\s\S]*?)\2"/g)) out[m[1]] = m[3];
  return out;
}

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

export function forDisplay(text, { baseUri, awid, lang = "cs" } = {}) {
  let s = imagesToApp(text, { baseUri, awid }).replace(/(app:\/\/studio\/book-binary\/[\w-]+\/[\w.-]+)&(?:amp;)?contentDisposition=\w+/g, "$1");
  const L = LABEL[lang === "cs" ? "cs" : "en"];
  s = s.replace(/<UuBookKit\.References\.Caption\b([^>]*?)\/>/g, (tag) => {
    const a = attrs(tag);
    return `<em>${esc(L[a.type] ?? L.figure)}: ${esc(a.content ?? "")}</em>`;
  });
  s = s.replace(/<UuBookKit\.References\.CaptionIndex\b([^>]*?)\/>/g, (tag) => `<em>[${esc(L.index)}: ${esc(L[attrs(tag).type] ?? "")}]</em>`);
  s = s.replace(/<UuBookKit\.Bricks\.Contents\b[^>]*?\/>/g, () => `<em>[${esc(L.contents)}]</em>`);
  // components that need the context of a uuApp (uuFLS: "report an issue" needs the address of the FLS the book is linked with)
  s = s.replace(/<(UuFls\.[\w.]+)\b(?:[^>"]|"(?:[^"\\]|\\.)*")*?(?:\/>|>[\s\S]*?<\/\1>)/g, (_, name) => `<em>[${esc(name)}: ${esc(L.app)}]</em>`);
  return s;
}
