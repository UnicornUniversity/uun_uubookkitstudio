// A uuBookKit in memory for tests of the publish: reads as the fixture book, writes the way the real one was seen to (docs/bookkit-model.md,
// "Verified by writing"): addPage adds one empty section, updatePageSection needs the lock and the right rev, updatePage moves a page
// after `previous` (or before `next`), trashPage relinks the neighbours.
import { workspace, structure, pages } from "./book.mjs";
import { readingOrder } from "../../src/main/bookModel/normalize.mjs";

let seq = 0;
const hex32 = () => (++seq).toString(16).padStart(32, "f");
const conflict = (cmd) => Object.assign(new Error(`${cmd}: invalidRevision`), { code: `uu-bookkit-main/${cmd}/invalidRevision`, isConflict: true });

/** `data` { workspace, structure, pages: { code: loadPage dtoOut } } (default: the fixture book). */
export function fakeBookKit({ me = "6-11-1", data = { workspace, structure, pages } } = {}) {
  const structure = data.structure;
  const ws = structuredClone(data.workspace);
  const order = readingOrder(structure).map((c) => ({ code: c, indent: structure.itemMap[c].indent, visible: structure.itemMap[c].visible }));
  const pg = structuredClone(data.pages);
  const threads = [];
  const calls = [];
  const binaries = {}; // code → { name, filename, contentType, data }
  let structureRev = structure.sys.rev, pageSeq = 90000000;
  const log = (cmd, dto) => calls.push({ cmd, dto: structuredClone(dto) });
  const page = (code) => { const p = pg[code]; if (!p || p.deleted) throw Object.assign(new Error(`pageDoesNotExist ${code}`), { code: "pageDoesNotExist" }); return p; };
  const section = (p, code) => { const pg = page(p); const s = pg.body.find((x) => x.code === code) ?? (pg.desc?.code === code ? Object.assign(pg.desc, { lock: pg.desc.lock ?? null, sys: pg.desc.sys ?? { rev: 0 } }) : null); if (!s) throw new Error(`sectionDoesNotExist ${code}`); return s; };
  const place = (code, { previous, next } = {}) => {
    const item = order.splice(order.findIndex((o) => o.code === code), 1)[0];
    let at = order.length;
    if (previous) at = order.findIndex((o) => o.code === previous) + 1;
    else if (next) at = order.findIndex((o) => o.code === next);
    order.splice(at, 0, item);
  };
  const bump = (p) => { p.sys.rev++; structureRev++; };

  const api = {
    calls, pages: pg, order, threads, binaries, workspace: ws,
    getBinaryData: async (code) => { const b = binaries[code]; if (!b) throw new Error(`binaryDoesNotExist ${code}`); return { type: b.contentType, data: b.data }; },
    loadWorkspace: async () => structuredClone(ws),
    // the page About the book: its authors (getAboutBook / setAboutBook, as the uuBookKit editor of the authors sends them)
    about: { leadingAuthorList: [{ name: "Jana Autorka", role: { cs: "Autorka", en: "Author" }, desc: "<uu5string/>O autorce", uuIdentity: "1-2345-1" }], otherAuthorList: [], desc: "<uu5string/><Uu5Bricks.Div className=\"center\">Nahlásit požadavek</Uu5Bricks.Div>", sys: { rev: 1 } },
    getAboutBook: async () => structuredClone(api.about),
    setAboutBook: async (dto) => {
      log("setAboutBook", dto);
      // as uuBookKit validates it: edition and isbn are uu5strings (an Lsi) or "", not maps
      const bad = ["edition", "isbn"].filter((k) => k in dto && typeof dto[k] !== "string");
      if (bad.length) throw Object.assign(new Error(`DtoIn is not valid. [$, ${bad.join(", ")}]`), { code: "uu-bookkit-main/setAboutBook/invalidDtoIn" }); for (const [k, v] of Object.entries(dto)) api.about[k] = structuredClone(v); api.about.sys.rev++; return structuredClone(api.about); },
    // the types of captions (…/book/captionManager): the whole map is set at once, as the forms of uuBookKit send it
    typeMap: { figure: { name: { en: "Figure" } }, table: { name: { en: "Table" } }, diagram: { name: { en: "Diagram" } } },
    getCaptionTypeMap: async () => ({ typeMap: structuredClone(api.typeMap) }),
    setCaptionTypeMap: async (typeMap) => { log("setCaptionTypeMap", { typeMap }); api.typeMap = structuredClone(typeMap); return { typeMap: structuredClone(api.typeMap) }; },
    getBookStructure: async () => {
      const itemMap = {};
      order.forEach((o, i) => { const p = pg[o.code]; itemMap[o.code] = { previous: order[i - 1]?.code ?? "", next: order[i + 1]?.code ?? "", label: p.name, state: p.state, visible: o.visible, indent: o.indent }; });
      return { itemMap, pageOrderList: order.map((o) => o.code).sort(), sys: { rev: structureRev } };
    },
    loadPage: async (code) => { const p = page(code); return structuredClone({ ...p, sectionOrderList: p.body.map((s) => s.code) }); },
    // ---- writing
    addPage: async (dto) => {
      log("addPage", dto);
      if (!dto.name) throw new Error("addPage: name required");
      const code = String(pageSeq++);
      const auto = { code: hex32(), content: "<uu5string/>", lock: null, sys: { rev: 0 } };
      pg[code] = { code, name: dto.name, state: dto.state ?? "underConstruction", desc: { content: "<uu5string/>", code: hex32(), sys: { rev: 0 } }, sys: { rev: 0 }, id: `p${code}`, body: [auto] };
      order.push({ code, indent: dto.indent ?? 0, visible: dto.visible !== false });
      place(code, dto);
      structureRev++;
      return { ...structuredClone(pg[code]), sectionOrderList: [auto.code] };
    },
    updatePage: async (dto) => {
      log("updatePage", dto);
      const p = page(dto.code);
      if (dto.name) p.name = dto.name;
      if (dto.state) p.state = dto.state;
      if (dto.sectionOrderList) {
        const by = new Map(p.body.map((s) => [s.code, s]));
        if (dto.sectionOrderList.length !== p.body.length || dto.sectionOrderList.some((c) => !by.has(c))) throw new Error("updatePage: sectionOrderList does not match");
        p.body = dto.sectionOrderList.map((c) => by.get(c));
      }
      const o = order.find((x) => x.code === dto.code);
      if (dto.previous !== undefined || dto.next !== undefined) place(dto.code, dto);
      if (dto.indent !== undefined) o.indent = dto.indent;
      if (dto.visible !== undefined) o.visible = dto.visible;
      bump(p);
      return structuredClone(p);
    },
    trashPage: async (code) => { log("trashPage", { code }); page(code).deleted = true; order.splice(order.findIndex((o) => o.code === code), 1); structureRev++; return {}; },
    setStateOnPageList: async (pageList, state) => { log("setStateOnPageList", { pageList, state }); for (const c of pageList) { page(c).state = state; bump(page(c)); } return { pageList }; },
    addPageSection: async (code, content, ord) => {
      log("addPageSection", { page: code, content, order: ord });
      const p = page(code), s = { code: hex32(), content, lock: null, sys: { rev: 0 } };
      p.body.splice(Math.min(ord ?? p.body.length, p.body.length), 0, s);
      p.sys.rev += 2;
      return structuredClone(s);
    },
    lockPageSection: async (p, code) => { log("lockPageSection", { page: p, code }); const s = section(p, code); if (s.lock && s.lock.uuIdentity !== me) throw Object.assign(new Error("locked"), { code: "uu-bookkit-main/lockPageSection/sectionIsLocked", isLocked: true }); s.lock = { uuIdentity: me }; return {}; },
    updatePageSection: async (p, code, content, rev) => {
      log("updatePageSection", { page: p, code, content, rev });
      const s = section(p, code);
      if (s.lock?.uuIdentity !== me) throw new Error("updatePageSection: not locked");
      if (s.sys.rev !== rev) throw conflict("updatePageSection");
      s.content = content; s.sys.rev++;
      return structuredClone(s);
    },
    unlockPageSection: async (p, code) => { log("unlockPageSection", { page: p, code }); section(p, code).lock = null; return {}; },
    trashPageSection: async (p, code) => { log("trashPageSection", { page: p, code }); const pp = page(p); pp.body = pp.body.filter((s) => s.code !== code); pp.sys.rev++; return {}; },
    lockBookSection: async (code) => { log("lockBookSection", { code }); return {}; },
    updateBookSection: async (code, content, rev) => {
      log("updateBookSection", { code, content, rev });
      const k = Object.keys(ws.data).find((x) => ws.data[x]?.code === code);
      if (!k) throw new Error("bookSectionDoesNotExist");
      if ((ws.data[k].sys?.rev ?? 0) !== rev) throw conflict("updateBookSection");
      ws.data[k] = { ...ws.data[k], content, sys: { rev: rev + 1 } };
      return {};
    },
    unlockBookSection: async (code) => { log("unlockBookSection", { code }); return {}; },
    createBinary: async (dto) => { log("createBinary", { name: dto.name, filename: dto.filename }); const code = hex32(); binaries[code] = dto; return { code }; },
    updateBook: async (dto) => { log("updateBook", dto); for (const [k, v] of Object.entries(dto)) ws.data[k] = k === "desc" ? { ...ws.data.desc, content: v.content } : v; ws.data.sys.rev++; return {}; },
    // ---- comments
    listCommentThreads: async () => structuredClone(threads),
    createCommentThread: async (dto) => {
      log("createCommentThread", dto);
      page(dto.page);
      const t = { id: hex32().slice(8), page: dto.page, commentPoint: dto.commentPoint, name: dto.name, type: dto.type ?? "comment", personal: !!dto.personal, active: true, commentList: [{ id: hex32(), content: dto.content, author: me, authorName: "Me", active: true }], sys: { cts: "2026-12-13T10:00:00.000Z" } };
      threads.push(t);
      return structuredClone(t);
    },
    addComment: async (id, content) => { log("addComment", { id, content }); const t = threads.find((x) => x.id === id); const c = { id: hex32(), content, author: me, authorName: "Me", active: true }; t.commentList.push(c); return { ...structuredClone(t), comment: c }; },
    closeCommentThread: async (id) => { log("closeCommentThread", { id }); threads.find((x) => x.id === id).active = false; return {}; },
    // ---- helpers for tests (a colleague writing in uuBookKit)
    colleague: {
      setSection(p, code, content) { const s = section(p, code); s.content = content; s.sys.rev++; },
      setState(p, state) { page(p).state = state; bump(page(p)); },
      rename(p, name) { page(p).name = name; bump(page(p)); },
    },
  };
  return api;
}
