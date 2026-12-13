// uuBookKit → the local model of the studio (docs/plan.md, "Lokální projekt").
//
// The model in memory:
//   { book, structure: [{ code, indent, visible }], page: { <code>: page }, section: { "<page>/<code>": { page, code, content } } }
// Page names and states live on the page only (uuBookKit repeats them as label/state in the structure; the publish fills them in).
// What only uuBookKit needs (sys.rev, ids, locks, authors) goes to `meta`, kept in .studio/remote.json next to the hash of each entity.
import { hashOf } from "@uun/uustudio-core/store";

export { hashOf };

/** The fields of the book the author edits (the rest of sys/uuAppWorkspace/load is uuBookKit's). */
export const BOOK_FIELDS = ["name", "state", "languages", "primaryLanguage", "home", "technologyType", "theme", "tags", "copyright", "isbn", "useCustomMenu", "hidePagesAccordingToProfile"];
/** Texts of the book in uu5string (each a section of its own in uuBookKit, with code and sys.rev). */
export const BOOK_TEXTS = ["desc", "intro", "textPageTested", "textPageUnderConstruction", "textPageClosed", "textPageNotFound"];

/** Keys of entities: "book", "structure", "page/<code>", "section/<page>/<code>". */
export const keyOf = {
  page: (code) => `page/${code}`,
  section: (page, code) => `section/${page}/${code}`,
};
export function parseKey(key) {
  const [kind, a, b] = String(key).split("/");
  return kind === "section" ? { kind, page: a, code: b } : kind === "page" ? { kind, code: a } : { kind };
}

/**
 * Page codes in reading order: the `previous` / `next` linked list of the itemMap (pageOrderList is not in reading order in big books);
 * pages the list does not reach (a broken link) follow in the order of pageOrderList, else of their codes.
 */
export function readingOrder(structure) {
  const map = structure?.itemMap ?? {}, codes = Object.keys(map);
  const first = codes.filter((c) => !map[c].previous || !map[map[c].previous]);
  const out = [], seen = new Set();
  for (let cur = first[0]; cur && map[cur] && !seen.has(cur); cur = map[cur].next) { seen.add(cur); out.push(cur); }
  const rest = (Array.isArray(structure?.pageOrderList) ? structure.pageOrderList : codes.sort()).filter((c) => map[c] && !seen.has(c));
  return [...out, ...rest];
}

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));

/** The book from sys/uuAppWorkspace/load (`data`) → { book, meta }. */
export function normalizeWorkspace(ws) {
  const d = ws?.data ?? ws ?? {};
  const book = pick(d, BOOK_FIELDS);
  const texts = {};
  for (const k of BOOK_TEXTS) if (d[k]?.content != null) { book[k] = d[k].content; texts[k] = { code: d[k].code ?? null, rev: d[k].sys?.rev ?? 0 }; }
  const states = ws?.territoryData?.data?.appTypeData?.stateList ?? null;
  const meta = {
    id: d.id ?? null,
    rev: d.sys?.rev ?? null,
    texts,
    logos: d.logos ?? null,
    stateList: states?.map((s) => pick(s, ["code", "name", "type", "icon"])) ?? null,
    profiles: ws?.sysData?.profileData?.uuIdentityProfileList ?? null,
    menu: d.menu ?? null,
  };
  return { book, meta };
}

/** One page of loadPage → { page, sections: [{ page, code, content }], meta: { page, sections: { code: {...} } } }. */
export function normalizePage(p) {
  const body = Array.isArray(p?.body) ? p.body : [];
  const page = {
    code: p.code,
    name: p.name ?? {},
    state: p.state ?? "underConstruction",
    desc: p.desc?.content ?? "<uu5string/>",
    sectionOrderList: body.map((s) => s.code),
  };
  const sections = body.map((s) => ({ page: p.code, code: s.code, content: s.content ?? "<uu5string/>" }));
  const meta = {
    page: { id: p.id ?? null, rev: p.sys?.rev ?? 0, mts: p.sys?.mts ?? null, desc: p.desc ? { code: p.desc.code ?? null, rev: p.desc.sys?.rev ?? 0 } : null },
    sections: Object.fromEntries(body.map((s) => [s.code, { rev: s.sys?.rev ?? 0, mts: s.sys?.mts ?? null, uuIdentity: s.uuIdentity ?? null, uuIdentityName: s.uuIdentityName ?? null, locked: s.lock ? { by: s.lock.uuIdentityName ?? s.lock.uuIdentity ?? null, until: s.lock.expTs ?? null } : null }])),
  };
  return { page, sections, meta };
}

export const emptyModel = () => ({ book: null, structure: [], page: {}, section: {} });

/**
 * The whole book: { workspace, structure (getBookStructure), pages: [loadPage dtoOut] } → { model, meta }.
 * `meta` maps entity keys to what the publish needs ({ rev, … }); pages missing in `pages` keep the label and state of the structure.
 */
export function normalizeRemote({ workspace, structure, pages }) {
  const model = emptyModel(), meta = {};
  const b = normalizeWorkspace(workspace);
  model.book = b.book;
  meta.book = b.meta;
  const map = structure?.itemMap ?? {};
  model.structure = readingOrder(structure).map((code) => ({ code, indent: map[code].indent ?? 0, visible: map[code].visible !== false }));
  meta.structure = { rev: structure?.sys?.rev ?? null };
  const loaded = new Map((pages ?? []).filter(Boolean).map((p) => [p.code, p]));
  for (const { code } of model.structure) {
    const raw = loaded.get(code);
    if (!raw) { model.page[code] = { code, name: map[code].label ?? {}, state: map[code].state ?? "active", desc: "<uu5string/>", sectionOrderList: [], notLoaded: true }; continue; }
    const n = normalizePage(raw);
    // uuBookKit gives the name of a page also as the label of the structure; a page whose name is missing takes the label
    if (!Object.keys(n.page.name).length && map[code].label) n.page.name = map[code].label;
    model.page[code] = n.page;
    meta[keyOf.page(code)] = n.meta.page;
    for (const s of n.sections) {
      model.section[`${code}/${s.code}`] = s;
      meta[keyOf.section(code, s.code)] = n.meta.sections[s.code];
    }
  }
  return { model, meta };
}

/** The base of an entity as pull and publish keep it in remote.json: the hash, and the value itself except for sections (big). */
export const baseEntry = (key, value, meta = {}) => ({ ...meta, hash: hashOf(value), ...(String(key).startsWith("section/") ? {} : { base: value }) });

/** Every entity of a model by its key: { "book": …, "structure": […], "page/<code>": …, "section/<page>/<code>": … }. */
export function entityMap(model) {
  const out = {};
  if (model.book) out.book = model.book;
  out.structure = model.structure ?? [];
  for (const [code, p] of Object.entries(model.page ?? {})) out[keyOf.page(code)] = p;
  for (const s of Object.values(model.section ?? {})) out[keyOf.section(s.page, s.code)] = s;
  return out;
}
