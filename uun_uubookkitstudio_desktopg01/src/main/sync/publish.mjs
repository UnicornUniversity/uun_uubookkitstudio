// Publish: the local changes of a book go to uuBookKit (docs/plan.md, "sync/publish.mjs"). Only the app writes to uuBookKit, never the agent.
//
// Three-way per entity: base = the state of the last pull or publish (.studio/remote.json: the hash, and for the book, the structure and
// the pages also the value), local = the working copy, remote = uuBookKit now. A change only here is pushed, a change only in uuBookKit
// is "incoming" (taken over after the publish), a change on both sides is a conflict the author decides (mine / theirs). Pages compare
// field by field (name, state, section order), so a rename here and a state change there do not clash.
//
// Order of the run: new pages (addPage at their place; the empty section uuBookKit adds is filled) → trashed pages → moves, indents and
// visibility (updatePage previous/next, in reading order) → names → states (setStateOnPageList) → sections (lock → update → unlock, one
// at a time) → new and trashed sections → order of sections → the book. New pages and sections get their codes in uuBookKit: the local
// ids (local:…) are rewritten on disk at once (also in links of the content and in annotations), so a run that stops halfway never
// creates a page twice. After the run the working copy is rebased on uuBookKit (rebase()).
import { createSnapshot } from "@uun/uustudio-core/snapshots";
import { recordChange } from "@uun/uustudio-core/journal";
import { uploadAssets } from "../bookAssets.mjs";
import { entityMap, hashOf, keyOf, parseKey, readingOrder, baseEntry, BOOK_FIELDS, BOOK_TEXTS, ABOUT_FIELDS, aboutCmdField, cleanColophon, colophonDto } from "../bookModel/normalize.mjs";
import { readModel, writeModel, readRemote, writeRemote, readProject, CONTENT_PARTS } from "../bookStore.mjs";
import { checkEdit } from "../uu5String.mjs";
import { fetchRemote } from "./pull.mjs";
import { newLocalId } from "../bookModel/edit.mjs";
import { captionTypeMap, captionTypesFromMap } from "../../renderer/src/bookRefs.js";

export { baseEntry };
export const isLocal = (code) => String(code ?? "").startsWith("local:");
/** A section with no content (only the uu5string mark). */
export const isEmptyUu5 = (content) => !String(content ?? "").replace(/<uu5string\s*\/>/g, "").trim();
const same = (a, b) => hashOf(a ?? null) === hashOf(b ?? null);
/** Fields of a page the publish writes (name with updatePage, state with setStateOnPageList); desc has no uuCmd known to the studio. */
export const PAGE_FIELDS = ["name", "state"];
const BOOK_FIELD_LABEL = { theme: "barvy", name: "název", languages: "jazyky", primaryLanguage: "hlavní jazyk", home: "domovská stránka", technologyType: "technologie", useCustomMenu: "vlastní menu", leadingAuthorList: "hlavní autoři", otherAuthorList: "další autoři", aboutDesc: "popis na stránce O knize", colophon: "tiráž" };
const BOOK_TEXT_LABEL = { desc: "popis", intro: "úvod pro čtenáře bez přístupu", textPageTested: "text stránky v testování", textPageUnderConstruction: "text rozpracované stránky", textPageClosed: "text uzavřené stránky", textPageNotFound: "text nenalezené stránky" };
export const OPS = ["captionTypes", "addPage", "trashPage", "move", "pageFields", "states", "updateSection", "pageDesc", "addSection", "trashSection", "orderSections", "book", "bookText", "aboutBook"];

/** Three-way of one value: "same" | "push" | "incoming" | "conflict". `base` undefined = not known (local vs remote only). */
export function three(base, local, remote) {
  if (same(local, remote)) return "same";
  if (base === undefined) return "conflict";
  const l = !same(base, local), r = !same(base, remote);
  return l && r ? "conflict" : l ? "push" : r ? "incoming" : "same";
}
/** The same by hashes (sections keep only the hash in the base). */
function threeHash(baseHash, local, remote) {
  if (same(local, remote)) return "same";
  if (baseHash == null) return "conflict";
  const l = baseHash !== hashOf(local), r = baseHash !== hashOf(remote);
  return l && r ? "conflict" : l ? "push" : r ? "incoming" : "same";
}

const slim = (list) => (list ?? []).map((s) => ({ code: s.code, indent: s.indent ?? 0, visible: s.visible !== false }));

/** Inserts the items of `extra` that `list` lacks after their predecessor in `extraOrder` (or at the start). */
function insertAfterPrev(list, extraOrder, pick) {
  const out = [...list], has = new Set(out.map((s) => s.code ?? s));
  extraOrder.forEach((x, i) => {
    const c = x.code ?? x;
    if (has.has(c) || !pick(c)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) { const p = extraOrder[j].code ?? extraOrder[j]; const k = out.findIndex((s) => (s.code ?? s) === p); if (k >= 0) { at = k + 1; break; } }
    out.splice(at, 0, x);
    has.add(c);
  });
  return out;
}

/**
 * The order of the book after the publish. `mine` true: the local structure; false (the structure is a conflict not decided): the
 * remote structure. Either way pages new on the other side keep their place after their predecessor; pages removed on one side and
 * not on the other are left out unless `keep(code)`. → [{ code, indent, visible }].
 */
export function targetStructure({ local, remote, baseCodes, mine = true }) {
  const L = slim(local), R = slim(remote);
  if (mine) return insertAfterPrev(L, R, (c) => !baseCodes.has(c));
  const localCodes = new Set(L.map((s) => s.code));
  return insertAfterPrev(R.filter((s) => localCodes.has(s.code) || !baseCodes.has(s.code)), L, (c) => !baseCodes.has(c));
}

/**
 * The updatePage calls that turn `current` into `target` (both [{ code, indent, visible }] with the same codes): in reading order, a page
 * out of its place moves right after its predecessor in the target (previous) and before the page now at that place (next); indent and
 * visibility go along. → [{ code, moved, previous, next, indent?, visible? }].
 */
export function structureMoves(current, target) {
  const sim = slim(current).filter((s) => target.some((t) => t.code === s.code)), out = [];
  target.forEach((t, i) => {
    const j = sim.findIndex((s) => s.code === t.code);
    if (j < 0) return;
    const op = { code: t.code, moved: j !== i };
    if (op.moved) {
      const [s] = sim.splice(j, 1);
      sim.splice(i, 0, s);
      op.previous = i ? target[i - 1].code : "";
      op.next = sim[i + 1]?.code ?? "";
    }
    if (sim[i].indent !== t.indent) { op.indent = t.indent; sim[i].indent = t.indent; }
    if (sim[i].visible !== (t.visible !== false)) { op.visible = t.visible !== false; sim[i].visible = op.visible; }
    if (op.moved || "indent" in op || "visible" in op) out.push(op);
  });
  return out;
}

const pageName = (p) => (p?.name ? Object.values(p.name).find(Boolean) ?? p.code : p?.code ?? "");
const sectionLabel = (model, page, code) => {
  const p = model.page[page];
  const i = p?.sectionOrderList.indexOf(code) ?? -1;
  return `${pageName(p)} — sekce ${i >= 0 ? i + 1 : "?"}`;
};

/**
 * The plan of a publish: { items, conflicts, incoming, blocked, summary, structureMine, baseCodes }.
 *   local  the working model;  remote  { model, meta } of fetchRemote;  base  remote.json entities ({ key: { hash, base?, rev… } })
 *   resolutions { key: "mine" | "theirs" }  conflicts the author decided: mine is published, theirs is taken from uuBookKit when
 *   publishing; both stay listed in `decided` with the choice.
 *   full  send again also the sections that are the same here and in uuBookKit (e.g. after a change of the format), as uuCourseKit
 *         Studio does with "Unchanged too"; a change made only in uuBookKit is never overwritten.
 * An item: { id, op, key, page?, code?, label, … }. A conflict: { key, what, field?, label, local, remote }. Incoming: { key, label, what }.
 * Blocked (not publishable): { key, label, reason, errors? }.
 */
export function planPublish({ local, remote, base = {}, resolutions = {}, full = false }) {
  const R = remote.model, items = [], conflicts = [], incoming = [], blocked = [];
  const push = (it) => items.push(it);
  // a conflict the author decided (as in uuCourseKit Studio: Moje | Z uuBookKit, applied when publishing) stays listed with its choice
  const decided = [];
  const conflict = (c) => { const choice = resolutions[c.key]; if (choice === "mine" || choice === "theirs") { decided.push({ ...c, choice }); return choice; } conflicts.push(c); return "conflict"; };
  const decide = (key, how, c) => {
    if (how === "conflict") { const ch = conflict({ key, ...c }); return ch === "mine" ? "push" : ch; }
    if (how === "incoming") incoming.push({ key, label: c.label, what: "changed" });
    return how;
  };
  /** The base value of a field: the stored base, else (an old pull) the remote value when the entity did not change in uuBookKit. */
  // a field the stored base does not have (uuBookKit had none at the download and fills one in later, e.g. its default colours of the
  // book): the base is what uuBookKit has now, so a change of it here goes out as a change, not as a conflict nobody sees
  const baseField = (k, f, remoteValue) => (base[k]?.base ? (f in base[k].base ? base[k].base[f] : remoteValue.__whole?.[f]) : base[k] && base[k].hash === hashOf(remoteValue.__whole) ? remoteValue.__whole[f] : undefined);

  const baseCodes = new Set(Object.keys(base).filter((k) => k.startsWith("page/")).map((k) => k.slice(5)));
  const skipPages = new Set();

  // ---- pages: new here, removed on one side, fields
  for (const s of local.structure) if (isLocal(s.code) && local.page[s.code]) push({ op: "addPage", key: keyOf.page(s.code), page: s.code, label: pageName(local.page[s.code]), sections: local.page[s.code].sectionOrderList.length });
  for (const code of baseCodes) {
    const k = keyOf.page(code), inL = code in local.page, inR = code in R.page;
    if (!inL && inR) {
      if (base[k].hash === hashOf(R.page[code]) || conflict({ key: k, what: "removedHereChangedThere", label: pageName(R.page[code]), local: null, remote: R.page[code] }) === "mine") push({ op: "trashPage", key: k, page: code, label: pageName(R.page[code]) });
      skipPages.add(code);
    } else if (inL && !inR) {
      const changed = base[k].hash !== hashOf(local.page[code]);
      if (changed) conflict({ key: k, what: "removedThere", label: pageName(local.page[code]), local: local.page[code], remote: null });
      else incoming.push({ key: k, label: pageName(local.page[code]), what: "removed" });
      skipPages.add(code);
    }
  }
  for (const code of Object.keys(R.page)) if (!(code in local.page) && !baseCodes.has(code)) incoming.push({ key: keyOf.page(code), label: pageName(R.page[code]), what: "added" });

  const byState = new Map();
  for (const [code, L] of Object.entries(local.page)) {
    if (isLocal(code) || skipPages.has(code) || !R.page[code]) continue;
    const k = keyOf.page(code), Rp = R.page[code];
    const whole = { __whole: Rp };
    for (const f of [...PAGE_FIELDS, "desc"]) {
      const how = three(baseField(k, f, whole), L[f], Rp[f]);
      if (f === "desc") {
        // the perex is a section of the page with its own code (lock → updatePageSection → unlock)
        if (decide(`${k}#desc`, how, { what: "field", field: f, label: `${pageName(L)} — perex`, local: L[f], remote: Rp[f] }) === "push") {
          const v = checkEdit(Rp.desc ?? "", L.desc ?? "");
          if (v.ok) push({ op: "pageDesc", key: `${k}#desc`, page: code, label: `${pageName(L)} — perex` });
          else blocked.push({ key: `${k}#desc`, label: `${pageName(L)} — perex`, reason: "invalidUu5", errors: v.errors.slice(0, 3).map((e) => e.message.split("\n")[0]) });
        }
        continue;
      }
      if (decide(`${k}#${f}`, how, { what: "field", field: f, label: `${pageName(L)} — ${f === "name" ? "název" : "stav"}`, local: L[f], remote: Rp[f] }) !== "push") continue;
      if (f === "name") push({ op: "pageFields", key: `${k}#name`, page: code, label: pageName(L), fields: { name: L.name }, from: pageName(Rp) });
      else byState.set(L.state, [...(byState.get(L.state) ?? []), code]);
    }
  }
  for (const [state, pages] of byState) push({ op: "states", key: `states/${state}`, state, pages, label: pages.map((c) => pageName(local.page[c])).join(", ") });

  // ---- structure: order, indent, visibility of pages known on all sides
  const bStruct = base.structure?.base;
  const common = (c) => !isLocal(c) && c in local.page && c in R.page && baseCodes.has(c);
  const view = (list) => slim(list).filter((s) => common(s.code));
  const sHow = three(bStruct ? view(bStruct) : base.structure?.hash === hashOf(R.structure) ? view(R.structure) : undefined, view(local.structure), view(R.structure));
  const structureMine = decide("structure", sHow, { what: "structure", label: "Struktura knihy (pořadí, odsazení, viditelnost)", local: local.structure, remote: R.structure }) === "push" || sHow === "same";
  const target = targetStructure({ local: local.structure.filter((s) => !skipPages.has(s.code) || R.page[s.code]), remote: R.structure, baseCodes, mine: structureMine })
    .filter((s) => !(baseCodes.has(s.code) && !(s.code in local.page) && !conflicts.some((c) => c.key === keyOf.page(s.code))));
  // the remote order as it will be after the new pages are added at their place
  const afterAdds = insertAfterPrev(slim(R.structure), target, (c) => isLocal(c));
  for (const m of structureMoves(afterAdds, target)) {
    if (isLocal(m.code)) continue; // a new page is placed by addPage
    push({ op: "move", key: `structure/${m.code}`, page: m.code, label: pageName(local.page[m.code] ?? R.page[m.code]), moved: m.moved, indent: m.indent, visible: m.visible });
  }

  // ---- sections
  const ids = new Set([...Object.keys(local.section), ...Object.keys(R.section), ...Object.keys(base).filter((k) => k.startsWith("section/")).map((k) => k.slice(8))]);
  const reordered = new Set();
  for (const id of ids) {
    const [page, code] = id.split("/");
    if (isLocal(page) || skipPages.has(page)) continue;
    const k = keyOf.section(page, code), l = local.section[id], r = R.section[id], b = base[k];
    const label = sectionLabel(l ? local : R, page, code);
    const valid = (before, after) => { const v = checkEdit(before, after); if (!v.ok) blocked.push({ key: k, label, reason: "invalidUu5", errors: v.errors.slice(0, 3).map((e) => e.message.split("\n")[0]) }); return v.ok; };
    if (isLocal(code)) { if (l && valid("", l.content)) { push({ op: "addSection", key: k, page, code, label }); reordered.add(page); } continue; }
    if (l && r) {
      const how = threeHash(b?.hash, l, r);
      if (decide(k, how, { what: "section", label, local: l.content, remote: r.content }) === "push" && valid(r.content, l.content)) push({ op: "updateSection", key: k, page, code, label, remoteHash: hashOf(r) });
      else if (full && how === "same") push({ op: "updateSection", key: k, page, code, label, remoteHash: hashOf(r), again: true });
    } else if (!l && r && b) {
      if (b.hash === hashOf(r) || conflict({ key: k, what: "removedHereChangedThere", label, local: null, remote: r.content }) === "mine") { push({ op: "trashSection", key: k, page, code, label }); reordered.add(page); }
    } else if (l && !r && b) {
      if (b.hash === hashOf(l)) incoming.push({ key: k, label, what: "removed" });
      else conflict({ key: k, what: "removedThere", label, local: l.content, remote: null });
    } else if (!l && r && !b) {
      // the empty section uuBookKit makes with a new page, left after a publish that broke off: away, not taken into the studio
      if (isEmptyUu5(r.content) && local.page[page]) { push({ op: "trashSection", key: k, page, code, label }); reordered.add(page); }
      else incoming.push({ key: k, label, what: "added" });
    }
  }
  // order of sections: changed here, or sections added / trashed here
  for (const [code, L] of Object.entries(local.page)) {
    if (isLocal(code) || skipPages.has(code) || !R.page[code]) continue;
    const k = keyOf.page(code), lo = L.sectionOrderList, ro = R.page[code].sectionOrderList, bo = base[k]?.base?.sectionOrderList;
    const keep = (c) => !isLocal(c) && lo.includes(c) && ro.includes(c) && (!bo || bo.includes(c));
    const how = bo ? three(bo.filter(keep), lo.filter(keep), ro.filter(keep)) : "same";
    const d = decide(`${k}#sectionOrderList`, how, { what: "field", field: "sectionOrderList", label: `${pageName(L)} — pořadí sekcí`, local: lo, remote: ro });
    if (d === "push" || reordered.has(code)) push({ op: "orderSections", key: `${k}#sectionOrderList`, page: code, label: pageName(L) });
  }

  // ---- the book
  if (local.book && R.book) {
    const fields = {}, whole = { __whole: R.book };
    for (const f of [...BOOK_FIELDS, ...BOOK_TEXTS]) {
      if (!(f in local.book) && !(f in R.book)) continue;
      const how = three(baseField("book", f, whole), local.book[f], R.book[f]);
      if (decide(`book#${f}`, how, { what: "field", field: f, label: `Kniha — ${f}`, local: local.book[f], remote: R.book[f] }) !== "push") continue;
      // the texts of the book (desc, intro, texts of page states) are book sections: lock → updateBookSection → unlock
      if (BOOK_TEXTS.includes(f)) push({ op: "bookText", key: `book#${f}`, field: f, label: `Kniha — ${BOOK_TEXT_LABEL[f] ?? f}` });
      else fields[f] = local.book[f];
    }
    if (Object.keys(fields).length) push({ op: "book", key: "book", label: "Kniha", fields });
    // the authors (page About the book): setAboutBook with the whole lists; only when uuBookKit gave them (getAboutBook)
    const about = {};
    for (const f of ABOUT_FIELDS) {
      if (!(f in local.book) || !(f in R.book)) continue;
      // written here in a book pulled before the studio read About the book: pushed while uuBookKit has nothing there, else the author decides
      const known = base.book?.base && f in base.book.base;
      const empty = (v) => v == null || (Array.isArray(v) ? !v.length : typeof v === "object" ? Object.values(v).every(empty) : !String(v).replace(/^\s*<uu5string\s*\/>/, "").trim());
      const how = known ? three(baseField("book", f, whole), local.book[f], R.book[f]) : same(local.book[f], R.book[f]) ? "same" : empty(R.book[f]) ? "push" : "conflict";
      if (decide(`book#${f}`, how, { what: "field", field: f, label: `Kniha — ${BOOK_FIELD_LABEL[f]}`, local: local.book[f], remote: R.book[f] }) === "push") {
        if (f === "colophon") Object.assign(about, colophonDto(cleanColophon(local.book[f])));
        else about[aboutCmdField(f)] = local.book[f];
      }
    }
    // the types of captions (setCaptionTypeMap with the whole map): type by type, so a type added here and another added in uuBookKit
    // both stay; first of all items, a caption of a new type then shows its name. Only when uuBookKit gave its map (getCaptionTypeMap)
    if (local.book.captionTypes && R.book.captionTypes) {
      const bt = base.book?.base?.captionTypes, lt = local.book.captionTypes, rt = R.book.captionTypes, changes = {};
      for (const code of new Set([...Object.keys(lt), ...Object.keys(rt), ...Object.keys(bt ?? {})])) {
        // a book downloaded before the studio read its types: what it lacks here is not a removal
        if (!bt && !(code in lt)) continue;
        // null, not undefined: a type that was not there is a known base (three() takes undefined for "base not known")
        const how = three((bt ? bt[code] : rt[code]) ?? null, lt[code] ?? null, rt[code] ?? null);
        if (decide(`book#captionTypes.${code}`, how, { what: "field", field: "captionTypes", label: `Kniha — typ titulků ${code}`, local: lt[code] ?? null, remote: rt[code] ?? null }) === "push") changes[code] = lt[code] ?? null;
      }
      if (Object.keys(changes).length) push({ op: "captionTypes", key: "book#captionTypes", label: `Kniha — typy titulků (${Object.keys(changes).join(", ")})`, changes });
    }
    if (Object.keys(about).length) push({ op: "aboutBook", key: "book#about", label: `Kniha — ${[...new Set(Object.keys(about).map((f) => BOOK_FIELD_LABEL[f === "desc" ? "aboutDesc" : ["publisher", "yearOfPublishing", "edition", "isbn"].includes(f) ? "colophon" : f]))].join(", ")}`, fields: about });
  }

  items.forEach((it, i) => { it.id = String(i); });
  items.sort((a, b) => OPS.indexOf(a.op) - OPS.indexOf(b.op) || Number(a.id) - Number(b.id));
  const summary = Object.fromEntries(OPS.map((op) => [op, items.filter((i) => i.op === op).length]).filter(([, n]) => n));
  return { items, conflicts, decided, incoming, blocked, summary, structureMine, baseCodes: [...baseCodes] };
}

// ---- publishing a picked part ----------------------------------------------------------------------------------------------------

/** The part of the book an item, a conflict or an incoming change belongs to: "page/<code>", "book" or "structure". */
export function scopeOf(key) {
  const k = String(key ?? "").split("#")[0];
  if (k === "book" || k.startsWith("book")) return "book";
  if (k.startsWith("page/")) return k;
  if (k.startsWith("section/")) return `page/${k.slice(8).split("/")[0]}`;
  if (k.startsWith("structure/")) return `page/${k.slice(10)}`;
  return "structure";
}

/**
 * Only a picked part of a plan, as "Publish only the picked" of uuCourseKit Studio: `only` = ["page/<code>", "book"]; a page brings
 * all its changes (name, state, perex, sections, their order, its move). What the picked needs comes with it and is listed in `added`:
 * a new page needs the new pages right before it (uuBookKit places a new page after an existing one), and the moves of pages run
 * together (they depend on each other). Conflicts outside the picked part do not block and wait. → { plan, added, selected }.
 */
export function scopePlan(plan, only, local) {
  const picked = new Set(only ?? []), added = new Set();
  const order = (local?.structure ?? []).map((s) => s.code);
  // a new page picked needs only its new chapter (the pages above it with a smaller indent), not every new page before it: it is
  // placed after the nearest page uuBookKit already has, and the others take their place when they are published
  const indentOf = new Map((local?.structure ?? []).map((s) => [s.code, s.indent ?? 0]));
  for (const k of [...picked]) {
    if (!k.startsWith("page/") || !isLocal(k.slice(5))) continue;
    let cur = indentOf.get(k.slice(5)) ?? 0;
    for (let i = order.indexOf(k.slice(5)) - 1; i >= 0 && cur > 0; i--) {
      const ind = indentOf.get(order[i]) ?? 0;
      if (ind >= cur) continue;
      cur = ind;
      const d = `page/${order[i]}`;
      if (isLocal(order[i]) && !picked.has(d)) { picked.add(d); added.add(d); }
    }
  }
  const inScope = (it) => (it.op === "states" ? it.pages.some((c) => picked.has(`page/${c}`)) : picked.has(scopeOf(it.key)));
  if (plan.items.some((it) => it.op === "move" && inScope(it))) for (const it of plan.items) if (it.op === "move" && !picked.has(scopeOf(it.key))) { picked.add(scopeOf(it.key)); added.add(scopeOf(it.key)); }
  const items = plan.items.filter(inScope).map((it) => (it.op === "states" ? { ...it, pages: it.pages.filter((c) => picked.has(`page/${c}`)), label: it.pages.filter((c) => picked.has(`page/${c}`)).map((c) => pageName(local?.page?.[c]) || c).join(", ") } : it));
  // the structure is written by new pages, trashed pages and moves: its conflict blocks only then
  const writesStructure = items.some((it) => ["addPage", "trashPage", "move"].includes(it.op));
  const conflicts = plan.conflicts.filter((c) => (scopeOf(c.key) === "structure" ? writesStructure : picked.has(scopeOf(c.key))));
  const decided = (plan.decided ?? []).filter((c) => (scopeOf(c.key) === "structure" ? writesStructure : picked.has(scopeOf(c.key))));
  const blocked = plan.blocked.filter((b) => picked.has(scopeOf(b.key)));
  const summary = Object.fromEntries(OPS.map((op) => [op, items.filter((i) => i.op === op).length]).filter(([, n]) => n));
  return { plan: { ...plan, items, conflicts, decided, blocked, summary }, added: [...added], selected: [...picked] };
}

/**
 * The parts of the book with their changes, for picking in the window: the pages in reading order with their indent, then pages
 * removed here, then the book. [{ key, label, indent, status: "create" | "update" | "delete" | "conflict" | null, n }].
 */
export function planTree(plan, local) {
  const count = new Map(), status = new Map();
  const mark = (k, st) => { count.set(k, (count.get(k) ?? 0) + 1); const prev = status.get(k); if (!prev || st === "conflict" || (st === "create" && prev === "update") || st === "delete") status.set(k, st); };
  for (const it of plan.items) {
    const st = it.op === "addPage" ? "create" : it.op === "trashPage" ? "delete" : "update";
    if (it.op === "states") for (const c of it.pages) mark(`page/${c}`, st); else mark(scopeOf(it.key), st);
  }
  for (const c of plan.conflicts) if (scopeOf(c.key) !== "structure") mark(scopeOf(c.key), "conflict");
  const out = (local?.structure ?? []).map((s) => ({ key: `page/${s.code}`, label: pageName(local.page[s.code]) || s.code, indent: s.indent ?? 0, status: status.get(`page/${s.code}`) ?? null, n: count.get(`page/${s.code}`) ?? 0 }));
  for (const it of plan.items) if (it.op === "trashPage") out.push({ key: it.key, label: it.label, indent: 0, status: "delete", n: 1 });
  if (count.has("book")) out.push({ key: "book", label: "Kniha (vlastnosti a texty)", indent: 0, status: status.get("book"), n: count.get("book") });
  return out;
}

// ---- running a plan ---------------------------------------------------------------------------------------------------------

/** Rewrites local ids (map local → code) in a model: pages, sections, structure, the content of sections (links), the home page. */
export function remapModel(model, map) {
  if (!map.size) return model;
  // whole codes only (a page code 47823259 is not a part of a longer number or code)
  const re = new RegExp(`(?<![\\w:-])(?:${[...map.keys()].map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\w-])`, "g");
  const sub = (c) => map.get(c) ?? c;
  model.structure = model.structure.map((s) => ({ ...s, code: sub(s.code) }));
  model.page = Object.fromEntries(Object.values(model.page).map((p) => [sub(p.code), { ...p, code: sub(p.code), sectionOrderList: p.sectionOrderList.map(sub) }]));
  model.section = Object.fromEntries(Object.values(model.section).map((s) => {
    const n = { ...s, page: sub(s.page), code: sub(s.code), content: String(s.content).replace(re, (m) => map.get(m)) };
    return [`${n.page}/${n.code}`, n];
  }));
  if (model.book?.home) model.book.home = sub(model.book.home);
  return model;
}

const errorOf = (e) => ({ message: e?.message ?? String(e), code: e?.code ?? null, conflict: !!e?.isConflict, locked: !!e?.isLocked });
const codeOf = (r) => r?.code ?? r?.section?.code ?? r?.data?.code ?? null;
const remoteOrder = (structure) => readingOrder(structure).map((c) => ({ code: c, indent: structure.itemMap[c].indent ?? 0, visible: structure.itemMap[c].visible !== false }));

/**
 * Runs the items of a plan against uuBookKit (`client`, bookKitClient.mjs). Each item is tried on its own: a failure is recorded and the
 * run goes on with what does not depend on it. `onRemap(map)` is awaited whenever new codes come (the caller rewrites the disk).
 * → { done: [id], failed: [{ id, op, label, key, error }], skipped: [id], written: Set<key>, remap: Map }.
 */
export async function runPlan({ plan, dir, client, onProgress = () => {}, onRemap = async () => {} }) {
  const done = [], failed = [], skipped = [], written = new Set(), remap = new Map(), failedPages = new Set();
  const adding = new Set(plan.items.filter((i) => i.op === "addPage").map((i) => i.page)); // new pages of this run (local until created)
  const total = plan.items.length;
  let n = 0, movesDone = null;
  const loadPage = (code) => client.loadPage(code);
  const sub = (c) => remap.get(c) ?? c;

  /** lock → update with the rev uuBookKit has now → unlock (always). `expectHash`: the section must still be what the plan saw. */
  async function writeSection(page, code, content, expectHash = null) {
    const p = await loadPage(page);
    const s = (p.body ?? []).find((x) => x.code === code);
    if (!s) throw Object.assign(new Error("Sekce v uuBookKit už není."), { code: "sectionMissing" });
    if (expectHash && hashOf({ page, code, content: s.content ?? "<uu5string/>" }) !== expectHash) throw Object.assign(new Error("Sekci mezitím v uuBookKit někdo změnil."), { isConflict: true, code: "changedSincePlan" });
    await client.lockPageSection(page, code);
    try { await client.updatePageSection(page, code, content, s.sys?.rev ?? 0); } finally { await client.unlockPageSection(page, code).catch(() => {}); }
  }
  /** The perex of a page: a section of the page with the code in page.desc. */
  async function writeDesc(page, content) {
    const p = await loadPage(page);
    const code = p.desc?.code;
    if (!code) throw new Error("Stránka v uuBookKit nemá sekci perexu.");
    await client.lockPageSection(page, code);
    try { await client.updatePageSection(page, code, content, p.desc.sys?.rev ?? 0); } finally { await client.unlockPageSection(page, code).catch(() => {}); }
  }
  async function newCodes(map) { for (const [k, v] of map) remap.set(k, v); await onRemap(map); }

  /** All moves at once (they depend on each other): → Map code → error | null. */
  async function runMoves() {
    const out = new Map();
    const m = await readModel(dir);
    const cur = remoteOrder(await client.getBookStructure());
    const baseCodes = new Set(plan.baseCodes);
    const curCodes = new Set(cur.map((s) => s.code));
    const target = targetStructure({ local: m.structure.filter((s) => !isLocal(s.code)), remote: cur, baseCodes, mine: plan.structureMine }).filter((s) => curCodes.has(s.code));
    for (const mv of structureMoves(cur, target)) {
      try {
        const pg = await loadPage(mv.code);
        const dto = { code: mv.code, sys: { rev: pg.sys?.rev ?? 0 } };
        if (mv.moved) { if (mv.previous) dto.previous = mv.previous; if (mv.next) dto.next = mv.next; dto.moveBranch = false; dto.indent = target.find((t) => t.code === mv.code).indent; }
        if ("indent" in mv) dto.indent = mv.indent;
        if ("visible" in mv) dto.visible = mv.visible;
        await client.updatePage(dto);
        out.set(mv.code, null);
      } catch (e) { out.set(mv.code, e); }
    }
    return out;
  }

  /** The sections of the new pages: uuBookKit adds one empty section to a new page, the first section fills it, the others follow. */
  const fills = [];
  async function fillPages() {
    for (const f of fills) {
      try {
        const m = await readModel(dir);
        const order = m.page[f.code].sectionOrderList;
        const auto = f.auto ?? (await loadPage(f.code)).body?.[0]?.code ?? null;
        const secMap = new Map();
        try {
          for (let i = 0; i < order.length; i++) {
            const content = m.section[`${f.code}/${order[i]}`].content;
            if (i === 0 && auto) { await writeSection(f.code, auto, content); secMap.set(order[i], auto); }
            else { const a = await client.addPageSection(f.code, content, i); secMap.set(order[i], codeOf(a)); }
          }
          if (!order.length && auto) await client.trashPageSection(f.code, auto).catch(() => {});
          const desc = m.page[f.code].desc;
          if (desc && desc.replace(/<uu5string\s*\/>/g, "").trim()) { await writeDesc(f.code, desc); written.add(`${keyOf.page(f.code)}#desc`); }
          written.add(keyOf.page(f.code)); // the whole page is in uuBookKit now
        } catch (e) {
          // the empty section uuBookKit made with the page, not filled: away, or it would come back as a section of the page
          if (auto && !secMap.has(order[0])) await client.trashPageSection(f.code, auto).catch(() => {});
          throw e;
        } finally {
          if (secMap.size) await newCodes(secMap);
          for (const c of secMap.values()) written.add(keyOf.section(f.code, c));
        }
        done.push(f.it.id);
      } catch (e) { failed.push({ id: f.it.id, op: "addPage", label: f.it.label, key: f.it.key, error: errorOf(e) }); }
    }
  }

  let filled = false;
  for (const it of plan.items) {
    if (it.op !== "addPage" && !filled) { filled = true; await fillPages(); }
    onProgress({ step: "item", done: n, total, op: it.op, label: it.label });
    n++;
    try {
      if (it.op === "addPage") {
        const m = await readModel(dir);
        const p = m.page[it.page];
        if (!p) { skipped.push(it.id); continue; }
        const at = m.structure.findIndex((s) => s.code === it.page), s = m.structure[at];
        // after the nearest page uuBookKit has: new pages before it that are not published now are skipped (they take their place
        // later); one that should have been created now and was not stops this one
        let prev = null;
        for (let j = at - 1; j >= 0; j--) {
          const c = m.structure[j].code;
          if (!isLocal(c)) { prev = c; break; }
          if (adding.has(c)) throw new Error("Stránku před ní se nepodařilo vytvořit.");
        }
        const next = prev ? null : m.structure.slice(at + 1).find((x) => !isLocal(x.code))?.code ?? null;
        const dto = { name: p.name, state: p.state, indent: s.indent, visible: s.visible !== false };
        if (prev) dto.previous = prev; else if (next) dto.next = next;
        const r = await client.addPage(dto);
        const code = codeOf(r);
        if (!code) throw new Error("uuBookKit nevrátil kód nové stránky.");
        await newCodes(new Map([[it.page, code]]));
        // only what this call wrote: the perex and the sections follow in fillPages, and what does not get there stays here (taking
        // the whole page from uuBookKit would replace the perex with its empty one)
        for (const f of ["name", "state"]) written.add(`${keyOf.page(code)}#${f}`);
        if (plan.structureMine) written.add("structure");
        // the sections come after all new pages exist, so links between new pages already carry their codes
        fills.push({ it, code, auto: r.sectionOrderList?.[0] ?? null });
        continue;
      } else if (it.op === "trashPage") {
        await client.trashPage(it.page);
        written.add(keyOf.page(it.page)); if (plan.structureMine) written.add("structure");
      } else if (it.op === "move") {
        movesDone ??= await runMoves();
        if (movesDone.has(it.page) && movesDone.get(it.page)) throw movesDone.get(it.page);
        written.add("structure");
      } else if (it.op === "pageFields") {
        const pg = await loadPage(it.page);
        await client.updatePage({ code: it.page, ...it.fields, sys: { rev: pg.sys?.rev ?? 0 } });
        written.add(`${keyOf.page(it.page)}#name`);
      } else if (it.op === "states") {
        await client.setStateOnPageList(it.pages, it.state);
        for (const c of it.pages) written.add(`${keyOf.page(c)}#state`);
      } else if (it.op === "updateSection") {
        const s = (await readModel(dir)).section[`${it.page}/${it.code}`];
        if (!s) { skipped.push(it.id); continue; }
        await writeSection(it.page, it.code, s.content, it.remoteHash ?? null);
        written.add(it.key);
      } else if (it.op === "addSection") {
        const page = sub(it.page), m = await readModel(dir), s = m.section[`${page}/${sub(it.code)}`];
        if (!s || isLocal(page)) { skipped.push(it.id); continue; }
        const a = await client.addPageSection(page, s.content, Math.max(0, m.page[page].sectionOrderList.indexOf(s.code)));
        const code = codeOf(a);
        if (!code) throw new Error("uuBookKit nevrátil kód nové sekce.");
        await newCodes(new Map([[it.code, code]]));
        written.add(keyOf.section(page, code));
      } else if (it.op === "trashSection") {
        await client.trashPageSection(it.page, it.code);
        written.add(it.key);
      } else if (it.op === "orderSections") {
        const m = await readModel(dir), pg = await loadPage(it.page);
        const ro = pg.sectionOrderList ?? (pg.body ?? []).map((s) => s.code);
        const target = insertAfterPrev(m.page[it.page].sectionOrderList.filter((c) => ro.includes(c)), ro, (c) => !m.page[it.page].sectionOrderList.includes(c) && !plan.items.some((x) => x.op === "trashSection" && x.code === c));
        if (!same(target, ro)) await client.updatePage({ code: it.page, sectionOrderList: target, sys: { rev: pg.sys?.rev ?? 0 } });
        written.add(`${keyOf.page(it.page)}#sectionOrderList`);
      } else if (it.op === "pageDesc") {
        await writeDesc(it.page, (await readModel(dir)).page[it.page]?.desc ?? "<uu5string/>");
        written.add(it.key);
      } else if (it.op === "book") {
        // as the settings of uuBookKit send it: the changed fields with the revision of the book read just now ({ theme, sys: { rev } }).
        // Then read back: a field uuBookKit did not take (it answers OK and only warns) is a failure, not a silent "done" whose change
        // then disappears in the rebase; read twice, the first answer after the write may still be the old one
        const book = async () => { const ws = await client.loadWorkspace?.().catch(() => null); return ws ? (ws.data ?? ws) : null; };
        const rev = (await book())?.sys?.rev;
        const r = await client.updateBook({ ...it.fields, ...(rev != null ? { sys: { rev } } : {}) });
        const missing = (now) => (now ? Object.keys(it.fields).filter((f) => !same(now[f], it.fields[f])) : []);
        let notTaken = missing(await book());
        if (notTaken.length) { await new Promise((res) => setTimeout(res, 1500)); notTaken = missing(await book()); }
        if (notTaken.length) {
          const warn = Object.values(r?.uuAppErrorMap ?? {}).map((w) => w?.message).filter(Boolean).join("; ");
          throw new Error(`uuBookKit změnu nepřevzal (${notTaken.map((f) => BOOK_FIELD_LABEL[f] ?? f).join(", ")})${warn ? `: ${warn}` : ""}.`);
        }
        written.add("book");
      } else if (it.op === "captionTypes") {
        // the map as uuBookKit has it now with the types changed here (null = removed), sent whole as its caption manager sends it
        const now = captionTypesFromMap((await client.getCaptionTypeMap()).typeMap) ?? {};
        for (const [code, names] of Object.entries(it.changes)) { if (names == null) delete now[code]; else now[code] = names; }
        const m = await readModel(dir);
        await client.setCaptionTypeMap(captionTypeMap(now, m.book?.languages?.length ? m.book.languages : [m.book?.primaryLanguage ?? "cs"]));
        written.add("book");
      } else if (it.op === "aboutBook") {
        // as the page About the book of uuBookKit sends them: the whole list of authors (name, role, desc, uuIdentity or code), its desc
        await client.setAboutBook(it.fields);
        written.add("book");
      } else if (it.op === "bookText") {
        const ws = await client.loadWorkspace();
        const cur = (ws.data ?? ws)[it.field];
        if (!cur?.code) throw new Error("Kniha tento text v uuBookKit nemá.");
        const content = (await readModel(dir)).book?.[it.field] ?? "<uu5string/>";
        await client.lockBookSection(cur.code);
        try { await client.updateBookSection(cur.code, content, cur.sys?.rev ?? 0); } finally { await client.unlockBookSection(cur.code).catch(() => {}); }
        written.add("book");
      }
      done.push(it.id);
    } catch (e) {
      failed.push({ id: it.id, op: it.op, label: it.label, key: it.key, error: errorOf(e) });
      if (it.op === "addPage") failedPages.add(it.page);
    }
  }
  if (!filled) await fillPages();
  onProgress({ step: "item", done: total, total });
  return { done, failed, skipped, written, remap };
}

// ---- after the run: rebase on uuBookKit -------------------------------------------------------------------------------------------

/**
 * The working copy and the base after a publish: → { model, entities }. `written` = keys (and "page/<c>#field") the run wrote; they take
 * the remote value even when uuBookKit normalized them. Per entity: written, equal to remote, or not changed here → the remote value
 * (incoming changes come in too) with base = remote; otherwise (unpublished: a conflict left open, an error) the local value stays with
 * its old base, so it is still a change — and still a conflict.
 */
export function rebase({ local, remote, base = {}, written = new Set() }) {
  const L = entityMap(local), R = entityMap(remote.model), meta = remote.meta ?? {}, out = {}, entities = {};
  const take = (k, r) => { out[k] = r; entities[k] = baseEntry(k, r, meta[k] ?? {}); };
  for (const k of new Set([...Object.keys(L), ...Object.keys(R), ...Object.keys(base)])) {
    const l = L[k], r = R[k], b = base[k], kind = parseKey(k).kind;
    // a page new in this publish whose perex or sections did not all get there has no base yet: what uuBookKit has is its base
    if (kind === "page" && l && r && (b?.base || (!b && !written.has(k)))) {
      // field by field: a field changed here and not written stays local
      const bb = b?.base ?? r, merged = { ...r }, mergedBase = { ...r };
      let kept = false;
      for (const f of [...PAGE_FIELDS, "desc", "sectionOrderList"]) {
        if (written.has(k) || written.has(`${k}#${f}`) || same(l[f], r[f]) || (b?.base && same(bb[f], l[f]))) continue;
        merged[f] = l[f]; mergedBase[f] = bb[f]; kept = true;
      }
      out[k] = merged;
      entities[k] = { ...(meta[k] ?? {}), hash: hashOf(kept ? mergedBase : r), base: kept ? mergedBase : r };
      continue;
    }
    const changedHere = b ? b.hash !== (l === undefined ? null : hashOf(l)) : l !== undefined && !(r !== undefined && same(l, r));
    if (written.has(k) || !changedHere || (l !== undefined && r !== undefined && same(l, r))) { if (r !== undefined) take(k, r); continue; }
    if (l !== undefined) out[k] = l;
    if (b) entities[k] = b;
  }
  const model = { book: out.book ?? null, structure: out.structure ?? [], page: {}, section: {} };
  for (const [k, v] of Object.entries(out)) {
    const p = parseKey(k);
    if (p.kind === "page") model.page[p.code] = v;
    if (p.kind === "section") model.section[`${p.page}/${p.code}`] = v;
  }
  for (const id of Object.keys(model.section)) if (!model.page[id.split("/")[0]]) delete model.section[id];
  // the structure lists only pages that exist, and every page is in it: a new page not published yet (a publish of a picked part)
  // keeps its place after the page before it here, a page of uuBookKit its place there
  model.structure = model.structure.filter((s) => model.page[s.code]);
  const localOnly = new Set(Object.keys(model.page).filter((c) => !model.structure.some((s) => s.code === c) && !remote.model.structure.some((s) => s.code === c)));
  if (localOnly.size) model.structure = insertAfterPrev(model.structure, slim(local.structure), (c) => localOnly.has(c));
  for (const code of Object.keys(model.page)) if (!model.structure.some((s) => s.code === code)) { const rs = remote.model.structure.find((s) => s.code === code); model.structure.push(rs ? { ...rs } : { code, indent: 0, visible: true }); }
  // sections in the order lists exist
  for (const p of Object.values(model.page)) p.sectionOrderList = p.sectionOrderList.filter((c) => model.section[`${p.code}/${c}`]).concat(Object.values(model.section).filter((s) => s.page === p.code && !p.sectionOrderList.includes(s.code)).map((s) => s.code));
  return { model, entities };
}

// ---- the whole publish ------------------------------------------------------------------------------------------------------------

/** Reads uuBookKit and makes the plan: → { plan, remote }. */
export async function preparePublish({ dir, client, resolutions = {}, full = false, onProgress = () => {} }) {
  const [local, remoteJson] = await Promise.all([readModel(dir), readRemote(dir)]);
  if (!remoteJson) throw new Error("Kniha ještě nebyla stažena: nejdřív ji stáhněte.");
  const remote = await fetchRemote(client, { onProgress });
  return { plan: planPublish({ local, remote, base: remoteJson.entities ?? {}, resolutions, full }), remote, local };
  // (planPublish already gives updateSection items the hash uuBookKit had: checked again right before the write)
}

/**
 * Publishes a plan: snapshot "before publish", the run, a fresh read of uuBookKit, rebase, snapshot "publish", the journal.
 * `onRemap(map)` is told of new codes (annotations). → { done, failed, skipped, remap: { local: code }, snapshot, beforeSnapshot }.
 */
export async function publish({ dir, client, plan, onProgress = () => {}, onRemap = async () => {}, now = () => new Date(), by = null }) {
  const project = await readProject(dir);
  if (!project?.book?.baseUri) throw new Error("The project is not linked to a uuBookKit book.");
  const before = await createSnapshot(dir, { kind: "before-publish", label: "Před publikací", now: now(), parts: CONTENT_PARTS });
  // new pictures (assets/) first: the texts then carry the addresses of uuBookKit
  if (client.createBinary) await uploadAssets({ dir, client, baseUri: project.book.baseUri, onProgress });
  const run = await runPlan({
    plan, dir, client, onProgress,
    onRemap: async (map) => { await writeModel(dir, remapModel(await readModel(dir), map)); await onRemap(map); },
  });
  onProgress({ step: "refresh" });
  const remote = await fetchRemote(client, { onProgress });
  const [local, remoteJson] = await Promise.all([readModel(dir), readRemote(dir)]);
  const { model, entities } = rebase({ local, remote, base: remoteJson?.entities ?? {}, written: run.written });
  await writeModel(dir, model);
  await writeRemote(dir, { ...remoteJson, bookName: model.book?.name ?? remoteJson?.bookName ?? null, book: remote.meta.book, structure: remote.meta.structure, entities, publishedAt: now().toISOString() });
  const snapshot = await createSnapshot(dir, { kind: "publish", label: `Publikace (${run.done.length})`, now: now(), parts: CONTENT_PARTS });
  try { await recordChange(dir, { source: "publish", label: `Publikace do uuBookKit: ${run.done.length} změn${run.failed.length ? `, ${run.failed.length} chyb` : ""}`, by, before: {}, after: {} }); } catch { /* the journal is not essential */ }
  onProgress({ step: "done" });
  return { done: run.done.length, failed: run.failed, skipped: run.skipped.length, remap: Object.fromEntries(run.remap), snapshot: snapshot.id, beforeSnapshot: before.id };
}

/**
 * Takes the uuBookKit version of a conflict into the working copy: the entity (or one field "<key>#<field>") gets the remote value and
 * its base moves to it. `remote` = { model, meta } of fetchRemote. → the key.
 */
export async function takeRemote({ dir, remote, key }) {
  const local = await readModel(dir), remoteJson = await readRemote(dir);
  const ents = { ...(remoteJson?.entities ?? {}) }, R = entityMap(remote.model), meta = remote.meta ?? {};
  const [k, field] = key.split("#"), p = parseKey(k);
  if (field) {
    const L = k === "book" ? local.book : local.page[p.code];
    if (L && R[k]) {
      L[field] = structuredClone(R[k][field]);
      const b = { ...(ents[k]?.base ?? R[k]), [field]: R[k][field] };
      ents[k] = { ...(ents[k] ?? {}), base: b, hash: hashOf(b) };
    }
  } else if (p.kind === "structure") {
    local.structure = targetStructure({ local: local.structure, remote: remote.model.structure, baseCodes: new Set(Object.keys(ents).filter((x) => x.startsWith("page/")).map((x) => x.slice(5))), mine: false }).filter((s) => local.page[s.code]);
    ents.structure = baseEntry("structure", remote.model.structure, meta.structure ?? {});
  } else if (p.kind === "section") {
    const id = `${p.page}/${p.code}`, order = local.page[p.page]?.sectionOrderList;
    if (R[k]) {
      local.section[id] = R[k];
      if (order && !order.includes(p.code)) order.splice(Math.min(remote.model.page[p.page]?.sectionOrderList.indexOf(p.code) ?? order.length, order.length), 0, p.code);
      ents[k] = baseEntry(k, R[k], meta[k] ?? {});
    } else {
      delete local.section[id];
      if (order) local.page[p.page].sectionOrderList = order.filter((c) => c !== p.code);
      delete ents[k];
    }
  } else if (p.kind === "page") {
    if (R[k]) {
      local.page[p.code] = R[k];
      for (const [id, s] of Object.entries(remote.model.section)) if (id.startsWith(`${p.code}/`)) { const sk = keyOf.section(s.page, s.code); local.section[id] = s; ents[sk] = baseEntry(sk, s, meta[sk] ?? {}); }
      if (!local.structure.some((s) => s.code === p.code)) local.structure = insertAfterPrev(local.structure, slim(remote.model.structure), (c) => c === p.code);
      ents[k] = baseEntry(k, R[k], meta[k] ?? {});
    } else {
      delete local.page[p.code];
      for (const id of Object.keys(local.section)) if (id.startsWith(`${p.code}/`)) { delete local.section[id]; delete ents[`section/${id}`]; }
      local.structure = local.structure.filter((s) => s.code !== p.code);
      delete ents[k];
    }
  }
  await writeModel(dir, local);
  await writeRemote(dir, { ...remoteJson, entities: ents });
  return k;
}

/**
 * Unpublish: the pages go to the trash of uuBookKit (they can be restored there) and stay here as new, unpublished pages with their
 * sections, perex and place, so the next publish creates them again. A chapter takes its published subpages with it. `codes` = the
 * pages picked. → { done: [{ code, local }], failed: [{ code, error }] }.
 */
export async function unpublishPages({ dir, client, codes, onRemap = async () => {}, now = () => new Date(), by = null }) {
  const model = await readModel(dir);
  const order = model.structure;
  const all = new Set();
  for (const c of codes) {
    const at = order.findIndex((s) => s.code === c);
    if (at < 0 || isLocal(c)) continue;
    all.add(c);
    for (let i = at + 1; i < order.length && (order[i].indent ?? 0) > (order[at].indent ?? 0); i++) if (!isLocal(order[i].code)) all.add(order[i].code);
  }
  if (!all.size) return { done: [], failed: [] };
  await createSnapshot(dir, { kind: "before-publish", label: "Před zrušením publikace", now: now(), parts: CONTENT_PARTS });
  // subpages first: a chapter then goes alone
  const list = order.map((s) => s.code).filter((c) => all.has(c)).reverse();
  const trashed = [], failed = [];
  for (const code of list) {
    try { await client.trashPage(code); trashed.push(code); } catch (e) { failed.push({ code, error: errorOf(e) }); }
  }
  if (!trashed.length) return { done: [], failed };
  // here they become new: local ids for the pages and their sections (links in the texts go along), no base
  const map = new Map();
  for (const code of trashed) {
    map.set(code, newLocalId());
    for (const sc of model.page[code]?.sectionOrderList ?? []) if (!isLocal(sc)) map.set(sc, newLocalId());
  }
  await writeModel(dir, remapModel(model, map));
  await onRemap(map);
  const remoteJson = await readRemote(dir), ents = { ...(remoteJson?.entities ?? {}) };
  for (const code of trashed) {
    delete ents[keyOf.page(code)];
    for (const k of Object.keys(ents)) if (k.startsWith(`section/${code}/`)) delete ents[k];
  }
  if (Array.isArray(ents.structure?.base)) {
    const base = ents.structure.base.filter((s) => !trashed.includes(s.code ?? s));
    ents.structure = { ...ents.structure, base, hash: hashOf(base) };
  }
  await writeRemote(dir, { ...remoteJson, entities: ents });
  try { await recordChange(dir, { source: "publish", label: `Zrušení publikace v uuBookKit: ${trashed.length} stránek`, by, before: {}, after: {} }); } catch { /* the journal is not needed */ }
  return { done: trashed.map((code) => ({ code, local: map.get(code) })), failed };
}
