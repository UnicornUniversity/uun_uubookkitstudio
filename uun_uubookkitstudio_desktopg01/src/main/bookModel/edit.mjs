// Changes of the local model of a book: pure functions over the model in memory (normalize.mjs). Each one changes the model in place
// and returns what it made (a code); bookChanges.mjs writes only the entities that changed, records undo and the journal.
// New pages and sections get local ids (local:<12 hex>) until the publish gives them their codes in uuBookKit.
import { cleanTheme } from "../../renderer/src/bookTheme.js";
import { codeCaptions, captionTypesOf, captionTypesUsed, CAPTION_TYPE_CODE } from "../../renderer/src/bookRefs.js";
import { withFeedback } from "../../renderer/src/feedbackButton.js";
import { randomBytes } from "node:crypto";
import { PAGE_STATES } from "./schemas.mjs";

export const newLocalId = () => `local:${randomBytes(6).toString("hex")}`;
const EMPTY = "<uu5string/>";
/**
 * A caption without a code gets one (hexa32, as uuBookKit writes it): uuBookKit numbers captions and builds its indexes by it. The codes
 * the section had and the new text lost are given back first, in order, so an editor that sends the text without them keeps them.
 */
function withCaptionCodes(content, before = "") {
  const codesIn = (t) => [...String(t ?? "").matchAll(/<UuBookKit\.References\.Caption\b[^>]*?\scode\s*=\s*\\*"([0-9a-f]{32})\\*"/g)].map((m) => m[1]);
  const kept = new Set(codesIn(content)), free = codesIn(before).filter((c) => !kept.has(c));
  return codeCaptions(content, () => free.shift() ?? randomBytes(16).toString("hex"));
}

function pageOf(model, code) {
  const p = model.page[code];
  if (!p) throw new Error(`The page ${code} does not exist.`);
  return p;
}
const at = (model, code) => {
  const i = model.structure.findIndex((s) => s.code === code);
  if (i < 0) throw new Error(`The page ${code} is not in the structure.`);
  return i;
};

/** The page and the pages under it (the following pages with a bigger indent): [index, count]. */
export function subtreeOf(model, code) {
  const i = at(model, code), base = model.structure[i].indent;
  let n = 1;
  while (i + n < model.structure.length && model.structure[i + n].indent > base) n++;
  return [i, n];
}

/** Indents in the allowed range: the first page 0, each next at most one level deeper than the page before it. */
export function fixIndents(structure) {
  structure.forEach((s, i) => { s.indent = Math.max(0, Math.min(s.indent, i ? structure[i - 1].indent + 1 : 0, 5)); });
  return structure;
}

/** A new page after `after` (the end when null), as a child (`child`) or a sibling of it. */
export function addPage(model, { name, lang = "en", after = null, child = false, state = "underConstruction", visible = true } = {}) {
  const code = newLocalId();
  let index = model.structure.length, indent = 0;
  if (after) {
    const [i, n] = subtreeOf(model, after);
    index = child ? i + 1 : i + n;
    indent = model.structure[i].indent + (child ? 1 : 0);
  }
  model.page[code] = { code, name: { [lang]: name || (lang === "cs" ? "Nová stránka" : "New page") }, state, desc: EMPTY, sectionOrderList: [] };
  model.structure.splice(index, 0, { code, indent: Math.min(indent, 5), visible });
  fixIndents(model.structure);
  return code;
}

/** Name (one language or LSI), description (perex). */
export function updatePage(model, code, { name, lang, desc } = {}) {
  const p = pageOf(model, code);
  if (name != null) p.name = typeof name === "object" ? { ...name } : { ...p.name, [lang ?? Object.keys(p.name)[0] ?? "en"]: name };
  if (desc != null) p.desc = desc;
  return code;
}

/** Moves a page with the pages under it to `index` (a position in the structure without them) and `indent`. */
export function movePage(model, code, { index, indent } = {}) {
  const [i, n] = subtreeOf(model, code);
  const block = model.structure.splice(i, n);
  const to = Math.max(0, Math.min(index ?? i, model.structure.length));
  // the page may go at most one level under the page before it; the pages under it keep their depth relative to it
  const head = Math.max(0, Math.min(indent ?? block[0].indent, to ? model.structure[to - 1].indent + 1 : 0, 5));
  const delta = head - block[0].indent;
  for (const s of block) s.indent = Math.max(0, Math.min(5, s.indent + delta));
  model.structure.splice(to, 0, ...block);
  fixIndents(model.structure);
  return code;
}

/** Indent by one level (`delta` +1) or out (−1), with the pages under it. */
export const indentPage = (model, code, delta) => movePage(model, code, { index: at(model, code), indent: model.structure[at(model, code)].indent + delta });

export function setVisible(model, codes, visible) {
  for (const c of codes) model.structure[at(model, c)].visible = Boolean(visible);
  return codes.length;
}

/** The state of many pages at once (as setStateOnPageList). */
export function setStates(model, codes, state) {
  if (!PAGE_STATES.includes(state)) throw new Error(`Unknown page state: ${state}`);
  for (const c of codes) pageOf(model, c).state = state;
  return codes.length;
}

/**
 * Removes a page with its sections; the pages under it move one level up, or (`withSubpages`) go with it, a whole chapter at once.
 * → the code, or with subpages the codes removed.
 */
export function removePage(model, code, { withSubpages = false } = {}) {
  const [i, n] = subtreeOf(model, code);
  const gone = withSubpages ? model.structure.slice(i, i + n).map((s) => s.code) : [code];
  if (withSubpages) model.structure.splice(i, n);
  else {
    for (let k = i + 1; k < i + n; k++) model.structure[k].indent--;
    model.structure.splice(i, 1);
  }
  fixIndents(model.structure);
  for (const c of gone) {
    for (const s of pageOf(model, c).sectionOrderList) delete model.section[`${c}/${s}`];
    delete model.page[c];
  }
  return withSubpages ? gone : code;
}

/** A new section of a page at `index` (the end when missing). */
export function addSection(model, page, { content = EMPTY, index } = {}) {
  const p = pageOf(model, page), code = newLocalId();
  model.section[`${page}/${code}`] = { page, code, content: withCaptionCodes(content) };
  p.sectionOrderList.splice(index ?? p.sectionOrderList.length, 0, code);
  return code;
}

export function updateSection(model, page, code, content) {
  const s = model.section[`${page}/${code}`];
  if (!s) throw new Error(`The section ${code} of the page ${page} does not exist.`);
  s.content = withCaptionCodes(content, s.content);
  return code;
}

/** Several sections at once (one step of undo): [{ page, code, content }] — e.g. the look of the book unified (consistency.mjs). */
export function updateSections(model, list) {
  for (const x of list ?? []) updateSection(model, x.page, x.code, x.content);
  return (list ?? []).length;
}

export function moveSection(model, page, code, index) {
  const list = pageOf(model, page).sectionOrderList, i = list.indexOf(code);
  if (i < 0) throw new Error(`The section ${code} is not on the page ${page}.`);
  list.splice(i, 1);
  list.splice(Math.max(0, Math.min(index, list.length)), 0, code);
  return code;
}

export function removeSection(model, page, code) {
  const list = pageOf(model, page).sectionOrderList, i = list.indexOf(code);
  if (i < 0) throw new Error(`The section ${code} is not on the page ${page}.`);
  list.splice(i, 1);
  delete model.section[`${page}/${code}`];
  return code;
}

/** The languages of the book (adding one is the first step of an in-page translation); `primary` must be one of them. */
export function setBookLanguages(model, languages, primary) {
  const list = [...new Set((languages ?? []).map((l) => String(l).trim().toLowerCase()).filter(Boolean))];
  if (!list.length || list.length > 10 || list.some((l) => !/^[a-z]{2}(-[a-z]{2})?$/.test(l))) throw new Error("Languages: 1 to 10 codes like en or en-gb.");
  const p = primary ?? model.book?.primaryLanguage ?? list[0];
  if (!list.includes(p)) throw new Error(`The primary language ${p} must be one of the languages.`);
  model.book = { ...(model.book ?? {}), languages: list, primaryLanguage: p };
  return list;
}

/**
 * A type of captions of the book (uuBookKit …/book/captionManager), new or renamed: `code` (3–64 letters, digits, _; it never changes,
 * the captions point at it), `names` = { <lang>: name } (≤256 characters; every language of the book). A book read before the studio
 * knew its types starts from the defaults of uuBookKit (figure, table, diagram).
 */
export function setCaptionType(model, code, names) {
  const c = String(code ?? "").trim();
  if (!CAPTION_TYPE_CODE.test(c)) throw new Error(`The code of a type of captions has 3 to 64 letters, digits or _ (${c || "empty"}).`);
  const clean = Object.fromEntries(Object.entries(names ?? {}).map(([l, x]) => [String(l).trim(), String(x ?? "").replace(/\s+/g, " ").trim()]).filter(([l, x]) => l && x));
  if (!Object.keys(clean).length) throw new Error(`The type of captions ${c} needs a name.`);
  if (Object.values(clean).some((x) => x.length > 256)) throw new Error("The name of a type of captions has at most 256 characters.");
  const langs = model.book?.languages?.length ? model.book.languages : [model.book?.primaryLanguage ?? "cs"];
  const missing = langs.filter((l) => !clean[l]);
  if (missing.length) throw new Error(`The type of captions ${c} needs a name in every language of the book (missing: ${missing.join(", ")}).`);
  model.book = { ...(model.book ?? {}), captionTypes: { ...structuredClone(captionTypesOf(model.book)), [c]: clean } };
  return c;
}

/** Removes a type of captions; refused while a caption of the book is of that type (uuBookKit would show it without a name). */
export function removeCaptionType(model, code) {
  const types = captionTypesOf(model.book);
  if (!(code in types)) throw new Error(`The book has no type of captions ${code}.`);
  const used = Object.values(model.section ?? {}).filter((s) => captionTypesUsed(s.content).has(code)).length;
  if (used) throw new Error(`The type of captions ${code} is used in ${used} section${used === 1 ? "" : "s"}: change those captions first.`);
  const next = structuredClone(types);
  delete next[code];
  model.book = { ...(model.book ?? {}), captionTypes: next };
  return code;
}

/** The colours of the book (uuBookKit settings: the main colour of its bars and the text on it); `theme` = { main, fontColor? }. */
export function setBookTheme(model, theme) {
  const clean = cleanTheme(theme);
  model.book = { ...(model.book ?? {}), theme: clean };
  return clean;
}

/**
 * The texts of the book (uu5string): desc = the description of the book (its desc section), intro = …/book/intro (book sections of
 * uuBookKit), aboutDesc = the text of the page About the book (…/aboutBook, setAboutBook desc).
 */
export const BOOK_TEXT_KEYS = ["desc", "intro", "aboutDesc"];
const LSI_ITEM = /<(UU5|Uu5)\.Bricks\.Lsi\.Item\b[^>]*\blanguage\s*=\s*["']([\w-]+)["'][^>]*>/;

/**
 * A text of the book in one language: `content` = the uu5string of that language only; the other languages stay. Without `lang` the
 * whole text is replaced (it must then carry all its languages in an UU5.Bricks.Lsi, as uuBookKit keeps it).
 */
export function setBookText(model, key, lang, content) {
  if (!BOOK_TEXT_KEYS.includes(key)) throw new Error(`Unknown text of the book: ${key} (desc, intro or aboutDesc).`);
  const body = String(content ?? "").trim().replace(/^<uu5string\s*\/>\s*/, "");
  const before = model.book?.[key] ?? "";
  let next;
  if (!lang) next = `<uu5string/>${body}`;
  else {
    if (LSI_ITEM.test(body)) throw new Error("Give the text of one language only (without UU5.Bricks.Lsi).");
    const langs = model.book?.languages ?? [];
    if (langs.length && !langs.includes(lang)) throw new Error(`The book has no language ${lang}.`);
    const item = (l, inner) => `<UU5.Bricks.Lsi.Item language="${l}">${inner}</UU5.Bricks.Lsi.Item>`;
    const m = /^(\s*<uu5string\s*\/>\s*<(UU5|Uu5)\.Bricks\.Lsi\b[^>]*>)([\s\S]*)(<\/(UU5|Uu5)\.Bricks\.Lsi>\s*)$/.exec(before);
    if (m) {
      const items = [...m[3].matchAll(/<(UU5|Uu5)\.Bricks\.Lsi\.Item\b[^>]*\blanguage\s*=\s*["']([\w-]+)["'][^>]*>([\s\S]*?)<\/\1\.Bricks\.Lsi\.Item>/g)];
      const has = items.find((x) => x[2] === lang);
      next = has ? m[1] + m[3].replace(has[0], item(lang, body)) + m[4] : m[1] + m[3].replace(/\s*$/, "") + item(lang, body) + "\n" + m[4];
    } else if (langs.length <= 1) {
      // a book of one language whose text has no Lsi (as uuBookKit writes the page About the book): it stays without one
      next = `<uu5string/>${body}`;
    } else {
      // no Lsi yet: what the text had stays as the primary language (when it had anything)
      const old = before.replace(/^\s*<uu5string\s*\/>\s*/, "").trim(), primary = model.book?.primaryLanguage ?? lang;
      const items = old && primary !== lang ? item(primary, old) + item(lang, body) : item(lang, body);
      next = `<uu5string/><UU5.Bricks.Lsi>${items}</UU5.Bricks.Lsi>`;
    }
  }
  model.book = { ...(model.book ?? {}), [key]: next };
  return key;
}

const ISBN = (s) => {
  const d = String(s).replace(/[\s-]/g, "").toUpperCase();
  if (/^\d{9}[\dX]$/.test(d)) return [...d].reduce((a, c, i) => a + (c === "X" ? 10 : +c) * (10 - i), 0) % 11 === 0;
  if (/^\d{13}$/.test(d)) return [...d].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0) % 10 === 0;
  return false;
};

/**
 * What the page About the book (…/aboutBook) shows besides the description: the name and the copyright per language ({ <lang>: text },
 * merged with what is there; an empty text removes that language), the ISBN ("" removes it) and the tags.
 */
export function setBookInfo(model, { name, copyright, isbn, tags } = {}) {
  const book = { ...(model.book ?? {}) };
  const merge = (now, patch, what) => {
    const out = { ...(now ?? {}) };
    for (const [l, v] of Object.entries(patch)) {
      if (!/^[a-z]{2}(-[a-z]{2})?$/.test(l)) throw new Error(`${what}: ${l} is not a language code.`);
      const s = String(v ?? "").trim();
      if (s.length > 256) throw new Error(`${what} (${l}): at most 256 characters.`);
      if (s) out[l] = s; else delete out[l];
    }
    return out;
  };
  const done = [];
  if (name) { book.name = merge(book.name, name, "Name"); if (!Object.keys(book.name).length) throw new Error("The book must keep a name."); done.push("name"); }
  if (copyright) { book.copyright = merge(book.copyright, copyright, "Copyright"); done.push("copyright"); }
  if (isbn != null) {
    const s = String(isbn).trim();
    if (s && !ISBN(s)) throw new Error(`${s} is not a valid ISBN-10 or ISBN-13.`);
    if (s) book.isbn = s; else delete book.isbn;
    done.push("isbn");
  }
  if (tags) {
    const list = [...new Set(tags.map((x) => String(x).trim()).filter(Boolean))];
    if (list.length > 20) throw new Error("At most 20 tags.");
    book.tags = list; done.push("tags");
  }
  model.book = book;
  return done;
}

/**
 * The authors of the book (page About the book): `leadingAuthorList` (the main authors) and / or `otherAuthorList`, each the whole
 * list as uuBookKit keeps it — { name, role: text or { <lang>: text }, desc?: uu5string, uuIdentity (a person of Plus4U) or code
 * (someone without one: kept, or a new one made) }.
 */
export function setBookAuthors(model, lists = {}) {
  const book = { ...(model.book ?? {}) }, done = [];
  for (const key of ["leadingAuthorList", "otherAuthorList"]) {
    if (lists[key] == null) continue;
    if (!Array.isArray(lists[key]) || lists[key].length > 50) throw new Error(`${key}: a list of at most 50 authors.`);
    book[key] = lists[key].map((a, i) => {
      const name = String(a?.name ?? "").replace(/\s+/g, " ").trim();
      if (!name || name.length > 256) throw new Error(`${key}[${i}]: the name of the author (1–256 characters).`);
      const out = { name };
      if (typeof a.role === "string" ? a.role.trim() : a.role && typeof a.role === "object") {
        if (typeof a.role === "object") {
          const role = Object.fromEntries(Object.entries(a.role).map(([l, v]) => [l, String(v ?? "").trim()]).filter(([, v]) => v));
          for (const l of Object.keys(role)) if (!/^[a-z]{2}(-[a-z]{2})?$/.test(l)) throw new Error(`${key}[${i}].role: ${l} is not a language code.`);
          if (Object.keys(role).length) out.role = role;
        } else out.role = a.role.trim();
      }
      if (a.desc) { if (!/^\s*<uu5string\s*\/>/.test(a.desc)) throw new Error(`${key}[${i}].desc must be a uu5string.`); out.desc = a.desc; }
      if (a.uuIdentity) {
        if (!/^\d+(-\d+){1,3}$/.test(String(a.uuIdentity))) throw new Error(`${key}[${i}]: ${a.uuIdentity} is not a uuIdentity (like 1234-5678-1).`);
        out.uuIdentity = String(a.uuIdentity);
      } else out.code = a.code ? String(a.code) : [...crypto.getRandomValues(new Uint8Array(4))].map((x) => x.toString(16).padStart(2, "0")).join("");
      return out;
    });
    done.push(key);
  }
  model.book = book;
  return done;
}

/**
 * The colophon (Tiráž) of the page About the book: publisher (text), yearOfPublishing (a year or null), edition and isbn as
 * { <lang>: text } (merged per language; "" removes one). Only what is given changes.
 */
export function setBookColophon(model, { publisher, yearOfPublishing, edition, isbn } = {}) {
  const now = model.book?.colophon ?? { publisher: "", yearOfPublishing: null, edition: {}, isbn: {} };
  const c = { ...now, edition: { ...(now.edition ?? {}) }, isbn: { ...(now.isbn ?? {}) } };
  if (publisher != null) { const s = String(publisher).trim(); if (s.length > 256) throw new Error("Publisher: at most 256 characters."); c.publisher = s; }
  if (yearOfPublishing !== undefined) {
    const y = yearOfPublishing === null || yearOfPublishing === "" ? null : Number(yearOfPublishing);
    if (y !== null && !(Number.isInteger(y) && y >= 1000 && y <= 9999)) throw new Error(`${yearOfPublishing} is not a year.`);
    c.yearOfPublishing = y;
  }
  const merge = (to, patch, what, check) => {
    for (const [l, v] of Object.entries(patch ?? {})) {
      if (!/^[a-z]{2}(-[a-z]{2})?$/.test(l)) throw new Error(`${what}: ${l} is not a language code.`);
      const s = String(v ?? "").trim();
      if (s && check && !check(s)) throw new Error(`${what} (${l}): ${s} is not a valid ISBN-10 or ISBN-13.`);
      if (s) to[l] = s; else delete to[l];
    }
  };
  merge(c.edition, edition, "Edition");
  merge(c.isbn, isbn, "ISBN", ISBN);
  // the settings of the book follow the colophon (one place to write them): the copyright "© <year> <publisher>" in every language,
  // the ISBN of the primary language
  const b = model.book ?? {}, langs = b.languages?.length ? b.languages : [b.primaryLanguage ?? "cs"];
  const extra = {};
  if ((publisher != null || yearOfPublishing !== undefined) && c.publisher && c.yearOfPublishing) extra.copyright = Object.fromEntries(langs.map((l) => [l, `© ${c.yearOfPublishing} ${c.publisher}`]));
  if (isbn) extra.isbn = c.isbn[b.primaryLanguage] ?? Object.values(c.isbn)[0] ?? "";
  model.book = { ...b, colophon: c, ...extra };
  return "colophon";
}

/** The changes the app (and later the agent through book-studio) may call by name. */
/**
 * The button for feedback on the page About the book (UuFls.Bricks.CreateIssueButton in aboutDesc): `fls` = { flsBaseUri, productCode }
 * of the uuFls where the requests go. The buttons in every language get them; a text without one gets one at its end. Both empty
 * removes the button.
 */
export function setBookFeedback(model, fls) {
  if (model.book?.aboutDesc == null) throw new Error("The description of the page About the book is not downloaded yet (download the book first).");
  const next = withFeedback(model.book.aboutDesc, fls ?? {}, model.book?.primaryLanguage ?? model.book?.languages?.[0] ?? "cs");
  model.book = { ...model.book, aboutDesc: next };
  return "aboutDesc";
}

export const MUTATIONS = { setBookLanguages, setBookTheme, setCaptionType, removeCaptionType, setBookText, setBookInfo, setBookAuthors, setBookColophon, setBookFeedback, addPage, updatePage, movePage, indentPage, setVisible, setStates, removePage, addSection, updateSection, moveSection, removeSection, updateSections };
