// Review of a page (plan, section Anotace): the author selects text in a section (Náhled) and a bubble offers Komentovat, a colour,
// Navrhnout úpravu and Zeptat se agenta. Annotations are drawn over the rendered sections with the CSS Custom Highlight API (no change of
// the DOM of the uu5 components) and as cards in the right margin, next to the line of their text. A card holds the thread, replies
// (a reply starting with @agent goes to the agent), resolve / reopen, and for a suggestion Přijmout / Zamítnout.
// ReviewPanel is the list of all annotations of the book.
import React from "react";
import { useState, useEffect, useRef, useMemo, useCallback } from "uu5g05";
import { call, on, lsiText, formatTs } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { domText, domOffset, domRange, locate, makeAnchor, quoteOf } from "./anchors.js";
import { objectName, objectOfElement } from "./sectionObjects.js";
import { uiLang } from "@uun/uustudio-ui/i18n.js";
import ConsistencyPanel from "./Consistency.jsx";

export const COLORS = ["yellow", "green", "red", "blue", "purple"];
const KIND = { comment: t("Komentář", "Comment"), highlight: t("Zvýraznění", "Highlight"), suggestion: t("Návrh úpravy", "Suggested edit"), task: t("Úkol", "Task") };
const STATUS = { open: t("otevřené", "open"), resolved: t("vyřešené", "resolved"), accepted: t("přijatý", "accepted"), rejected: t("zamítnutý", "rejected") };
/** A highlight with no words: a mark of a highlighter in the text, nothing to answer or resolve (not a card, not counted). */
export const isMark = (a) => a.kind === "highlight" && !a.thread?.length;
/** An open comment, suggestion or task (a highlight with no words is never "open": it is only a colour in the text). */
export const isOpen = (a) => a.status === "open" && !isMark(a);
/** A comment on a picture, diagram, table… (not on a piece of text). */
const onObject = (a) => Boolean(a?.target);
/** An annotation with its place in the text of another language than the one shown. */
const otherLang = (a, lang) => Boolean(a.anchor && a.lang && lang && a.lang !== lang);
/** What an annotation points at, for a card or the list: the quoted text or the name of the object. */
export const whatOf = (a, lang = null) => (a.target ? objectName(a.target, lang ?? uiLang) : a.anchor?.exact ?? a.lastAnchor?.exact ?? "");
/** The wrapper of an object of a shown section (markObjects): by its key, else by its number. */
function objectElement(sectionEl, target) {
  const els = [...sectionEl.querySelectorAll("[data-annot-object]")].map((el) => ({ el, o: objectOfElement(el) })).filter((x) => x.o?.type === target.type);
  return (els.find((x) => x.o.key === target.key) ?? els.find((x) => x.o.n === target.n))?.el ?? null;
}
/**
 * A floating bar (fixed, drawn above its point) kept whole inside the window: moved sideways from the edge, and under the point
 * (`below`) when there is no room above it. A ref callback: runs after each drawing.
 */
const fitInView = (top, below) => (el) => {
  if (!el) return;
  el.style.top = `${top}px`; el.style.marginLeft = "0px"; el.style.removeProperty("transform");
  const m = 8, w = window.innerWidth, h = window.innerHeight;
  let r = el.getBoundingClientRect();
  if (r.top < m) {
    // no room above: under the point, or at the top of the window when the point is far below it too
    const y = below != null && below + 8 + r.height < h - m ? below + 8 : m;
    el.style.transform = "translate(-50%, 0)"; el.style.top = `${y}px`;
    r = el.getBoundingClientRect();
  }
  if (r.left < m) el.style.marginLeft = `${m - r.left}px`;
  else if (r.right > w - m) el.style.marginLeft = `${w - m - r.right}px`;
};
/** The box of a wrapper (display: contents has none of its own). */
const boxOf = (el) => { const r = el.ownerDocument.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
const labelOf = (labels, c) => (labels?.[c] && typeof labels[c] === "object" ? t(labels[c].cs, labels[c].en) : labels?.[c]) || c;

/** The annotations of the book, kept fresh: { items, reviewed, labels, reload }. */
export function useAnnotations(dir) {
  const [data, setData] = useState({ items: [], reviewed: {}, labels: {} });
  const reload = useCallback(() => call("annotations:list", dir).then(setData, () => {}), [dir]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => on("annotations:changed", (e) => { if (e.dir === dir) reload(); }), [dir, reload]);
  return { ...data, reload };
}

/** The text an agent gets for an annotation it should answer. */
export function askText(a, pageName, question) {
  const thread = a.thread.map((m) => `${m.agent ? "Agent" : m.authorName ?? "?"}: ${m.body}`).join("\n");
  return [
    `The annotation ${a.id} (${a.kind}) on the page ${a.page} „${pageName}“, section ${a.section}, ${a.target ? `on the ${a.target.type} ${a.target.n}${a.target.label ? ` „${a.target.label}“` : ""} of the section (page_get lists its objects; read the component with section_get)${a.target.gone ? " — it is no longer in the section" : ""}` : `over the text ${a.anchor ? quoteOf(a.anchor) : "(orphaned)"}`}.`,
    a.replacement != null ? `It suggests replacing the text with: „${a.replacement}“.` : "",
    a.area?.rects?.length ? `The author marked ${a.area.rects.length > 1 ? "areas" : "an area"} of the picture to change (fractions of its width and height from the top left): ${a.area.rects.map((r) => `{ x: ${r.x.toFixed(3)}, y: ${r.y.toFixed(3)}, w: ${r.w.toFixed(3)}, h: ${r.h.toFixed(3)} }`).join(", ")}. Change only there with image_edit_area (picture = the src of the picture in the section, areas = these), unless the comment asks for something else.` : "",
    thread ? `Its thread:\n${thread}` : "",
    question ? `The author asks: ${question}` : "Answer it.",
    "Reply in its thread with annotation_reply. If you change the section because of it, say what you changed there and resolve it with annotation_resolve.",
  ].filter(Boolean).join("\n\n");
}

const HL_BASE = ["bk-hl-yellow", "bk-hl-green", "bk-hl-red", "bk-hl-blue", "bk-hl-purple", "bk-hl-comment", "bk-hl-suggestion", "bk-hl-resolved"];
// the active annotation is drawn in a stronger shade of its own colour (as a highlighter pen), never in another colour over it
const HL = [...HL_BASE, ...HL_BASE.map((k) => `${k}-active`), "bk-hl-draft"];
const hlKey = (a) => (isMark(a) ? `bk-hl-${COLORS.includes(a.color) ? a.color : "yellow"}` : !isOpen(a) ? "bk-hl-resolved" : a.kind === "suggestion" ? "bk-hl-suggestion" : "bk-hl-comment");
const canHighlight = typeof CSS !== "undefined" && CSS.highlights && typeof Highlight !== "undefined";
// CSS.highlights is one registry for the whole window, and two layers can be shown at once (the reader over the page of the book, both
// in review): each layer keeps its own ranges here and the registry holds their union, so one layer never wipes out what the other drew
const layerRanges = new Map(); // layer → { base: { key → Range[] }, active: { key → Range[] } }
function paintHighlights(layer, part, byKey) {
  if (!canHighlight) return;
  if (part) layerRanges.set(layer, { ...(layerRanges.get(layer) ?? { base: {}, active: {} }), [part]: byKey });
  else layerRanges.delete(layer);
  for (const k of HL) {
    const all = [...layerRanges.values()].flatMap((l) => [...(l.base[k] ?? []), ...(l.active[k] ?? [])]);
    if (all.length) CSS.highlights.set(k, new Highlight(...all)); else CSS.highlights.delete(k);
  }
}

/**
 * The review layer of a page: highlights over the sections in Náhled (elements with data-annot-section), the bubble over a selection
 * and the cards in the margin. `items` are the annotations of the page.
 */
export function ReviewLayer({ dir, page, pageName, lang, rootRef, items, labels, focus, onAsk, mutateDone, pageNote = null }) {
  const toast = useToast();
  const [showResolved, setShowResolved] = useState(false);
  // the panel is open only on a page with an open comment, else folded; the author's click (or a comment opened, a new one) decides
  // for the page until another page is shown
  const [manual, setManual] = useState(null); // null: by the comments | true: folded | false: open
  useEffect(() => { setManual(null); }, [page]);
  // the comment on the whole page (opened or saved) lies at the top of the margin: it opens the panel
  const hasNote = Boolean(pageNote);
  useEffect(() => { if (hasNote) setManual(false); }, [hasNote]);
  const folded = manual ?? !(items.some(isOpen) || hasNote);
  const fold = (v) => setManual(v);
  const [active, setActiveRaw] = useState(null);
  const setActive = useCallback((id) => { setActiveRaw(id); if (id) setManual(false); }, []);
  const [markPop, setMarkPop] = useState(null); // { id, x, y } — the little bar of a highlight clicked in the text
  const [bubble, setBubble] = useState(null); // { x, y, section, anchor, range }
  const [draft, setDraft] = useState(null); // { section, anchor, kind, color, body, replacement, top }
  const [places, setPlaces] = useState({}); // id → top (px in the page) | null (not found in the shown text)
  const [tick, setTick] = useState(0);
  const ranges = useRef({});
  const objEls = useRef({}); // id → the wrapper of its object
  const [hover, setHover] = useState(null); // { el, section, x, y } — the object under the mouse
  const hoverTimer = useRef(null);
  const marginRef = useRef(null);
  const layer = useRef({}).current; // this layer's share of CSS.highlights
  const marksRef = useRef(new Set()); // the ids of the highlights (for the click in the text)
  marksRef.current = new Set(items.filter(isMark).map((a) => a.id));

  // the cards: comments, suggestions and tasks; the highlights are only painted (always, as a highlighter in a printed book)
  const notes = useMemo(() => items.filter((a) => !isMark(a) && (showResolved || isOpen(a))), [items, showResolved]);
  const shown = useMemo(() => [...items.filter(isMark), ...notes], [items, notes]);

  // the highlights: computed over the rendered text, again whenever it changes (uu5 components render late, pictures load)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let timer = null;
    const compute = () => {
      const base = root.getBoundingClientRect().top;
      const byKey = {}, tops = {}, rs = {}, objs = {};
      for (const w of root.querySelectorAll("[data-annot-object][data-annot]")) w.removeAttribute("data-annot");
      for (const el of root.querySelectorAll("[data-annot-section]")) {
        const code = el.dataset.annotSection;
        // comments on objects: a frame around the object, the card at its top
        for (const a of shown.filter((x) => x.section === code && onObject(x))) {
          const w = a.target.gone ? null : objectElement(el, a.target);
          if (!w) { tops[a.id] = null; continue; }
          objs[a.id] = w;
          w.setAttribute("data-annot", isMark(a) ? (COLORS.includes(a.color) ? a.color : "yellow") : !isOpen(a) ? "resolved" : "comment");
          tops[a.id] = boxOf(w).top - base;
        }
        if (draft?.target && draft.section === code) { const w = objectElement(el, draft.target); if (w) { w.setAttribute("data-annot", "draft"); tops.__draft = boxOf(w).top - base; } }
        const mine = shown.filter((a) => a.section === code && a.anchor && !onObject(a));
        if (!mine.length && !(draft?.section === code && draft.anchor)) continue;
        const proj = domText(el);
        for (const a of mine) {
          const at = locate(proj.text, a.anchor);
          if (!at) { tops[a.id] = null; continue; }
          const r = domRange(proj, at.start, at.end);
          if (!r) continue;
          rs[a.id] = r;
          (byKey[hlKey(a)] ??= []).push(r);
          tops[a.id] = r.getBoundingClientRect().top - base;
        }
        if (draft?.section === code && draft.anchor) {
          const at = locate(proj.text, draft.anchor);
          if (at) { const r = domRange(proj, at.start, at.end); if (r) { (byKey["bk-hl-draft"] ??= []).push(r); tops.__draft = r.getBoundingClientRect().top - base; } }
        }
      }
      ranges.current = rs;
      objEls.current = objs;
      paintHighlights(layer, "base", byKey);
      setPlaces((old) => (JSON.stringify(old) === JSON.stringify(tops) ? old : tops));
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(compute, 120); };
    compute();
    const mo = new MutationObserver(later);
    mo.observe(root, { subtree: true, childList: true, characterData: true });
    const ro = new ResizeObserver(later);
    ro.observe(root);
    return () => { clearTimeout(timer); mo.disconnect(); ro.disconnect(); };
  }, [rootRef, shown, draft, tick]);
  useEffect(() => () => paintHighlights(layer, null), [layer]);

  // the active annotation: a stronger highlight
  useEffect(() => {
    if (!canHighlight) return;
    for (const [id, w] of Object.entries(objEls.current)) { if (id === active) w.setAttribute("data-annot-active", ""); else w.removeAttribute("data-annot-active"); }
    const r = active && ranges.current[active];
    const a = r && shown.find((x) => x.id === active);
    paintHighlights(layer, "active", a ? { [`${hlKey(a)}-active`]: [r] } : {});
  }, [active, places, shown]);

  // an annotation opened from the list of the book
  useEffect(() => {
    if (!focus?.id) return;
    setActive(focus.id);
    if (!isOpen(items.find((a) => a.id === focus.id) ?? { status: "open" })) setShowResolved(true);
    const go = () => { const r = ranges.current[focus.id], w = objEls.current[focus.id]; if (r) r.startContainer.parentElement?.scrollIntoView({ block: "center", behavior: "smooth" }); else w?.firstElementChild?.scrollIntoView({ block: "center", behavior: "smooth" }); };
    setTimeout(go, 400);
  }, [focus?.n]);

  // a selection in a section → the bubble
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const up = () => setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      const el = (range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement)?.closest("[data-annot-section]");
      if (!el || !root.contains(el)) return;
      const proj = domText(el);
      const s = domOffset(proj, range.startContainer, range.startOffset), e = domOffset(proj, range.endContainer, range.endOffset);
      const anchor = s != null && e != null ? makeAnchor(proj.text, s, e) : null;
      if (!anchor) return;
      const rect = range.getBoundingClientRect();
      setBubble({ x: rect.left + rect.width / 2, y: rect.top, bottom: rect.bottom, section: el.dataset.annotSection, anchor });
    }, 0);
    // a click on highlighted text opens its card
    const click = (ev) => {
      if (!window.getSelection()?.isCollapsed) return;
      const w = ev.target.closest?.("[data-annot-object]");
      const onIt = w && Object.entries(objEls.current).find(([, x]) => x === w);
      if (onIt) { setActive(onIt[0]); return; }
      const p = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
      const node = p?.offsetNode, off = p?.offset;
      if (!node) return;
      const hits = Object.entries(ranges.current).filter(([, r]) => { try { return r.isPointInRange(node, off); } catch { return false; } });
      const note = hits.find(([id]) => !marksRef.current.has(id)), mark = hits.find(([id]) => marksRef.current.has(id));
      if (note) setActive(note[0]);
      else if (mark) setMarkPop({ id: mark[0], x: ev.clientX, y: ev.clientY });
    };
    // the object under the mouse: a button to comment on it
    const move = (ev) => {
      const w = ev.target.closest?.("[data-annot-object]");
      const sec = w?.closest("[data-annot-section]");
      if (!w || !sec || !root.contains(sec)) { leave(); return; }
      clearTimeout(hoverTimer.current);
      const b = boxOf(w);
      setHover((h) => (h?.el === w ? h : { el: w, section: sec.dataset.annotSection, x: b.left, y: b.top }));
    };
    // the mouse going onto the button itself (it lies outside the page) keeps it: its own onMouseEnter runs before this mouseleave
    const leave = (ev) => {
      if (ev?.relatedTarget?.closest?.(".bk-obj-btn")) { clearTimeout(hoverTimer.current); return; }
      clearTimeout(hoverTimer.current); hoverTimer.current = setTimeout(() => setHover(null), 350);
    };
    const scrolled = (ev) => { if (ev.target?.closest?.(".bk-bubble")) return; setHover(null); setBubble(null); setMarkPop(null); };
    root.addEventListener("mouseover", move);
    root.addEventListener("mouseleave", leave);
    window.addEventListener("scroll", scrolled, true);
    root.setAttribute("data-reviewing", "");
    root.addEventListener("mouseup", up);
    root.addEventListener("keyup", up);
    root.addEventListener("click", click);
    const away = (ev) => { if (!ev.target.closest?.(".bk-bubble")) { setBubble(null); setMarkPop(null); } };
    document.addEventListener("mousedown", away);
    return () => { root.removeEventListener("mouseup", up); root.removeEventListener("keyup", up); root.removeEventListener("click", click); document.removeEventListener("mousedown", away); root.removeEventListener("mouseover", move); root.removeEventListener("mouseleave", leave); window.removeEventListener("scroll", scrolled, true); root.removeAttribute("data-reviewing"); clearTimeout(hoverTimer.current); };
  }, [rootRef]);

  const add = async (input) => {
    try { const a = await call("annotations:add", dir, { page, lang, ...input }); if (!isMark(a)) setActive(a.id); return a; } catch (e) { toast(e.message, { err: true }); return null; }
  };
  const fromBubble = async (what, color, b = bubble) => {
    setBubble(null);
    window.getSelection()?.removeAllRanges();
    const where = b.target ? { target: b.target } : { anchor: b.anchor };
    if (what === "highlight") return add({ kind: "highlight", section: b.section, ...where, color });
    if (folded) fold(false);
    setDraft({ section: b.section, ...where, ...(b.img ? { img: b.img } : {}), kind: what === "suggestion" && !b.target ? "suggestion" : "comment", body: what === "agent" ? "@agent " : "", replacement: what === "suggestion" && !b.target ? b.anchor.exact : null });
  };
  const saveDraft = async () => {
    const d = draft;
    const agent = /^\s*@agent\b/i.test(d.body);
    const body = d.body.replace(/^\s*@agent\b\s*/i, "").trim();
    if (d.kind === "suggestion" && (d.replacement ?? "") === d.anchor?.exact) { toast(t("Návrh je stejný jako text.", "The suggestion is the same as the text."), { err: true }); return; }
    if (d.kind === "comment" && !body && !agent) return;
    const a = await add({ kind: d.kind, section: d.section, ...(d.target ? { target: d.target } : { anchor: d.anchor }), ...(d.area?.length ? { area: { src: d.img, rects: d.area } } : {}), body: body || (agent ? t("(otázka pro agenta)", "(a question for the agent)") : undefined), replacement: d.replacement ?? undefined });
    setDraft(null);
    if (a && agent) onAsk?.(a, body);
  };

  const mark = markPop && items.find((a) => a.id === markPop.id);
  const setMark = async (patch) => { const id = markPop.id; setMarkPop(null); try { await call(patch ? "annotations:update" : "annotations:remove", dir, id, ...(patch ? [patch] : [])); } catch (e) { toast(e.message, { err: true }); } };
  const placedAt = (a) => (onObject(a) ? !a.target.gone : Boolean(a.anchor)) && places[a.id] != null;
  const orphans = notes.filter((a) => !placedAt(a));
  // an annotation of the text in another language of the book is not lost, only not in the language shown
  const elsewhere = orphans.filter((a) => otherLang(a, lang)), lost = orphans.filter((a) => !otherLang(a, lang));
  const placed = notes.filter(placedAt).sort((x, y) => places[x.id] - places[y.id]);
  const commentObject = () => {
    const h = hover;
    setHover(null);
    const o = objectOfElement(h.el);
    if (!o) return;
    // "Komentovat obrázek" opens the comment at once (no second bar with Komentovat again)
    const img = o.type === "image" ? (h.el.tagName === "IMG" ? h.el : h.el.querySelector("img")) : null;
    fromBubble("comment", null, { section: h.section, target: o, object: true, img: img?.currentSrc || img?.src || null });
  };

  // the cards follow their lines, pushed down so they do not overlap; the active one keeps its place
  // `data-top` is measured from the top of the page (rootRef); the cards start lower in the margin (its head, orphans, and in the
  // Review mode of the reader the panel of the page above it), so that difference is taken off
  React.useLayoutEffect(() => {
    const m = marginRef.current;
    if (!m) return;
    const box = m.querySelector(".bk-cards"), root = rootRef.current;
    const shift = box && root ? box.getBoundingClientRect().top - root.getBoundingClientRect().top : 0;
    const cards = [...m.querySelectorAll(".bk-card[data-top]")];
    let bottom = 0;
    for (const c of cards) {
      const want = Number(c.dataset.top) - shift;
      const top = Math.max(want, bottom + 8);
      c.style.top = `${top}px`;
      bottom = top + c.offsetHeight;
    }
    m.style.minHeight = `${bottom + 20}px`;
  });

  const counts = { open: items.filter(isOpen).length, all: items.filter((a) => !isMark(a)).length };
  return (
    <>
      {bubble && (
        <div className="bk-bubble" ref={fitInView(bubble.y, bubble.bottom)} role="toolbar" aria-label={t("Revize výběru", "Review the selection")} style={{ left: bubble.x }} onMouseDown={(e) => e.preventDefault()}>
          <button type="button" onClick={() => fromBubble("comment")}><Ico name="comment" /><span>{t("Komentovat", "Comment")}</span></button>
          <span className="bk-bubble-colors" title={t("Zvýraznit (jako zvýrazňovačem; barva nic neznamená)", "Highlight (as with a highlighter; the colour means nothing)")}>{COLORS.map((c) => <button key={c} type="button" className={`bk-dot bk-c-${c}`} title={t("Zvýraznit", "Highlight")} aria-label={t(`Zvýraznit (${labelOf(labels, c)})`, `Highlight (${labelOf(labels, c)})`)} onClick={() => fromBubble("highlight", c)} />)}</span>
          {!bubble.object && <button type="button" onClick={() => fromBubble("suggestion")}><Ico name="file" /><span>{t("Navrhnout úpravu", "Suggest an edit")}</span></button>}
          {onAsk && <button type="button" onClick={() => fromBubble("agent")}><Ico name="sparkle" /><span>{t("Zeptat se agenta", "Ask the agent")}</span></button>}
        </div>
      )}
      {mark && (
        <div className="bk-bubble bk-markbar" ref={fitInView(markPop.y - 8, markPop.y + 8)} role="toolbar" aria-label={t("Zvýraznění", "Highlight")} style={{ left: markPop.x }} onMouseDown={(e) => e.preventDefault()}>
          <span className="bk-bubble-colors">{COLORS.map((c) => <button key={c} type="button" className={`bk-dot bk-c-${c}${mark.color === c ? " on" : ""}`} title={t("Změnit barvu", "Change the colour")} aria-label={labelOf(labels, c)} aria-pressed={mark.color === c} onClick={() => setMark({ color: c })} />)}</span>
          {mark.anchor && <button type="button" onClick={() => { setMarkPop(null); fromBubble("comment", null, { section: mark.section, anchor: mark.anchor }); }}><Ico name="comment" /><span>{t("Komentovat", "Comment")}</span></button>}
          <button type="button" title={t("Odebrat zvýraznění", "Remove the highlight")} onClick={() => setMark(null)}><Ico name="trash" /><span>{t("Odebrat", "Remove")}</span></button>
        </div>
      )}
      {hover && !bubble && (
        <button type="button" className="bk-obj-btn" style={{ left: hover.x, top: hover.y }} title={t("Komentovat tento objekt (obrázek, diagram, tabulku…)", "Comment on this object (picture, diagram, table…)")}
          onMouseEnter={() => clearTimeout(hoverTimer.current)} onMouseLeave={() => { hoverTimer.current = setTimeout(() => setHover(null), 350); }}
          onMouseDown={(e) => e.preventDefault()} onClick={commentObject}>
          <Ico name="comment" /><span>{t("Komentovat", "Comment")} {objectName(objectOfElement(hover.el), uiLang).toLowerCase()}</span>
        </button>
      )}
      {folded ? (
        <aside className="bk-margin bk-folded" aria-label={t("Revize stránky", "Page review")}>
          <button type="button" className="icon" title={t("Ukázat revizi stránky", "Show the page review")} onClick={() => fold(false)}><Ico name="comment" /></button>
          {counts.open > 0 && <span className="bk-folded-n">{counts.open}</span>}
        </aside>
      ) : (
      <aside className="bk-margin" ref={marginRef} aria-label={t("Revize stránky", "Page review")}>
        <div className="bk-margin-head">
          <span className="ct-head" style={{ padding: 0 }} title={t("Otevřené komentáře a návrhy úprav stránky; vyřešené ukáže ✓. Zvýraznění jsou jen barva v textu.", "Open comments and suggested edits of the page; ✓ shows the resolved ones. Highlights are only a colour in the text.")}>{t("Revize", "Review")}</span>
          <span className="grow" />
          <button type="button" className={`icon${showResolved ? " on" : ""}`} title={showResolved ? t("Skrýt vyřešené", "Hide resolved") : t("Ukázat i vyřešené", "Show resolved too")} aria-pressed={showResolved} onClick={() => setShowResolved(!showResolved)}><Ico name="check" /></button>
          <button type="button" className="icon" title={t("Sbalit panel revize", "Collapse the review panel")} onClick={() => fold(true)}><Ico name="chevR" /></button>
          <span className="mute bk-margin-count">{counts.open ? plural(counts.open, ["otevřený", "otevřené", "otevřených"], ["open", "open"]) : t("nic otevřeného", "nothing open")}{counts.all > counts.open ? ` · ${plural(counts.all - counts.open, ["vyřešený", "vyřešené", "vyřešených"], ["resolved", "resolved"])}` : ""}</span>
        </div>
        {pageNote}
        {!counts.all && !draft && !pageNote && <p className="mute bk-margin-empty">{t("Označte text v náhledu sekce a přidejte komentář nebo návrh úpravy, nebo ho zvýrazněte barvou.", "Select text in a section preview to add a comment or a suggested edit, or highlight it.")}</p>}
        {elsewhere.length > 0 && (
          <div className="bk-orphans">
            <div className="mute bk-orphans-head" title={t("Patří k textu v jiném jazyce knihy; v textu je uvidíte po přepnutí jazyka.", "They belong to the text in another language of the book; switch the language to see them in the text.")}>{t("V jiném jazyce", "In another language")} ({elsewhere.length})</div>
            {elsewhere.map((a) => <Card key={a.id} a={a} dir={dir} labels={labels} active={active === a.id} setActive={setActive} onAsk={onAsk} other mutateDone={mutateDone} />)}
          </div>
        )}
        {lost.length > 0 && (
          <div className="bk-orphans">
            <div className="mute bk-orphans-head">{t("Bez místa v textu", "Not in the text")} ({lost.length})</div>
            {lost.map((a) => <Card key={a.id} a={a} dir={dir} labels={labels} active={active === a.id} setActive={setActive} onAsk={onAsk} orphan mutateDone={mutateDone} />)}
          </div>
        )}
        <div className="bk-cards">
          {placed.map((a) => <Card key={a.id} a={a} dir={dir} labels={labels} top={places[a.id]} active={active === a.id} setActive={setActive} onAsk={onAsk} mutateDone={mutateDone} />)}
          {draft && <Draft draft={draft} top={places.__draft ?? 0} setDraft={setDraft} onSave={saveDraft} onCancel={() => setDraft(null)} />}
        </div>
      </aside>
      )}
    </>
  );
}

/**
 * A picture with the areas marked on it: with `onChange`, dragging over it marks an area (at most 4) and × takes one away. Areas are
 * fractions of the picture ({ x, y, w, h } from the top left), what image_edit_area of the agent takes.
 */
const MAX_AREAS = 4;
function AreaPicker({ src, rects, onChange = null }) {
  const box = useRef(null);
  const [drag, setDrag] = useState(null); // { x0, y0, x1, y1 } while dragging
  const at = (ev) => { const b = box.current.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (ev.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (ev.clientY - b.top) / b.height)) }; };
  const rectOf = (d) => ({ x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0) });
  const down = (ev) => { if (!onChange || ev.button !== 0 || rects.length >= MAX_AREAS || ev.target.closest(".bk-area-del")) return; ev.preventDefault(); const p = at(ev); box.current.setPointerCapture(ev.pointerId); setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); };
  const move = (ev) => { if (drag) { const p = at(ev); setDrag({ ...drag, x1: p.x, y1: p.y }); } };
  const up = () => { if (!drag) return; const r = rectOf(drag); setDrag(null); if (r.w >= 0.02 && r.h >= 0.02) onChange([...rects, r]); };
  const pct = (r) => ({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` });
  return (
    <div className="bk-area">
      <div ref={box} className={`bk-area-pic${onChange ? " bk-area-edit" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
        <img src={src} alt="" draggable={false} />
        {rects.map((r, i) => (
          <div key={i} className="bk-area-rect" style={pct(r)}>
            {onChange && <button type="button" className="bk-area-del" title={t("Zrušit oblast", "Remove the area")} onClick={() => onChange(rects.filter((_, j) => j !== i))}>×</button>}
          </div>
        ))}
        {drag && <div className="bk-area-rect bk-area-new" style={pct(rectOf(drag))} />}
      </div>
      {onChange && <div className="mute bk-area-hint">{rects.length ? t(`Vyznačeno: ${plural(rects.length, ["oblast", "oblasti", "oblastí"], ["area", "areas"])}. Agent změní jen tam, zbytek obrázku zůstane.`, `Marked: ${plural(rects.length, ["area", "areas"], ["area", "areas"])}. The agent changes only there, the rest of the picture stays.`) : t("Tažením vyznačte, co se má na obrázku změnit (nepovinné).", "Drag over the picture to mark what should change (optional).")}</div>}
    </div>
  );
}

function Draft({ draft, top, setDraft, onSave, onCancel }) {
  const ref = useRef(null), cardRef = useRef(null);
  // the card gets its place in the margin only after it renders (the layout effect of the margin): focus without the jump of the
  // browser to where it was first, then bring the whole card into view, so the author can write at once without scrolling to it
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    const id = requestAnimationFrame(() => cardRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    return () => cancelAnimationFrame(id);
  }, [top]);
  const key = (e) => { if (e.key === "Escape") onCancel(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSave(); } };
  return (
    <div className="bk-card bk-active bk-draft" data-top={top} ref={cardRef}>
      <div className="bk-quote">{draft.target ? <span className="bk-objname"><Ico name="layers" /> {objectName(draft.target, uiLang)}</span> : `„${draft.anchor.exact}“`}</div>
      {draft.img && <AreaPicker src={draft.img} rects={draft.area ?? []} onChange={(area) => setDraft({ ...draft, area })} />}
      {draft.kind === "suggestion" && <textarea ref={ref} className="bk-repl" rows={2} value={draft.replacement} aria-label={t("Nový text", "New text")} onChange={(e) => setDraft({ ...draft, replacement: e.target.value })} onKeyDown={key} />}
      <textarea ref={draft.kind === "suggestion" ? null : ref} rows={2} value={draft.body} placeholder={draft.kind === "suggestion" ? t("Proč (nepovinné)", "Why (optional)") : t("Komentář… (@agent pošle otázku agentovi)", "Comment… (@agent asks the agent)")} onChange={(e) => setDraft({ ...draft, body: e.target.value })} onKeyDown={key} />
      <div className="bk-card-actions">
        <span className="mute bk-hint">⌘↵</span>
        <span className="grow" />
        <button type="button" className="link" onClick={onCancel}>{t("Zrušit", "Cancel")}</button>
        <button type="button" className="primary" onClick={onSave}>{draft.kind === "suggestion" ? t("Navrhnout", "Suggest") : t("Komentovat", "Comment")}</button>
      </div>
    </div>
  );
}

function Card({ a, dir, labels, top, active, setActive, onAsk, orphan = false, other = false, mutateDone }) {
  const toast = useToast();
  const [reply, setReply] = useState("");
  const [menu, setMenu] = useState(false);
  const run = async (p) => { try { return await p; } catch (e) { toast(e.message, { err: true }); return null; } };
  const send = async () => {
    const text = reply.trim();
    if (!text) return;
    const agent = /^@agent\b/i.test(text);
    const body = text.replace(/^@agent\b\s*/i, "");
    if (await run(call("annotations:reply", dir, a.id, body || text))) { setReply(""); if (agent) onAsk?.(a, body); }
  };
  const set = (patch) => run(call("annotations:update", dir, a.id, patch));
  /** Předat agentovi: the comment, its quote and thread go to the agent's chat at once; a reply typed in the box goes along (and into the thread). */
  const toAgent = async () => {
    const text = reply.trim().replace(/^@agent\b\s*/i, "");
    if (text && !(await run(call("annotations:reply", dir, a.id, text)))) return;
    setReply(""); onAsk(a, text || null);
  };
  const accept = async () => { const r = await run(call("annotations:accept", dir, a.id)); if (r) { toast(t("Návrh je v textu (⌘Z vrátí).", "The suggestion is in the text (⌘Z undoes it).")); mutateDone?.(r); } };
  const quote = onObject(a) ? "" : a.anchor?.exact ?? a.lastAnchor?.exact ?? "";
  const msgs = active || a.thread.length < 3 ? a.thread : [a.thread[0], a.thread.at(-1)];
  return (
    <div className={`bk-card bk-k-${a.kind}${active ? " bk-active" : ""}${isOpen(a) ? "" : " bk-closed"}`} data-top={orphan || other ? undefined : top}
      onMouseEnter={() => setActive(a.id)} onClick={() => setActive(a.id)}>
      <div className="bk-card-head">
        <Ico name={a.kind === "suggestion" ? "file" : "comment"} />
        <span className="bk-kind">{KIND[a.kind]}{a.origin?.bookThreadId ? " · uuBookKit" : ""}{a.byAgent ? " · Agent" : ""}{other ? ` · ${a.lang}` : ""}</span>
        {!isOpen(a) && <span className="mute"> · {STATUS[a.status]}</span>}
        <span className="grow" />
        <button type="button" className="icon sm bk-del" title={t("Smazat", "Delete")} onClick={(e) => { e.stopPropagation(); if (a.thread.length < 2 || window.confirm(t("Smazat i s odpověďmi?", "Delete with its replies?"))) run(call("annotations:remove", dir, a.id)); }}><Ico name="trash" /></button>
        {a.kind !== "suggestion" && <button type="button" className="icon sm" title={t("Další", "More")} onClick={(e) => { e.stopPropagation(); setMenu(!menu); }}><Ico name="more" /></button>}
      </div>
      {menu && (
        <div className="bk-card-menu" onMouseLeave={() => setMenu(false)}>
          {a.kind === "comment" && <button type="button" className="link" onClick={() => { setMenu(false); set({ kind: "task" }); }}>{t("Udělat z toho úkol", "Make it a task")}</button>}
          {a.kind === "task" && <button type="button" className="link" onClick={() => { setMenu(false); set({ kind: "comment" }); }}>{t("Jen komentář", "Just a comment")}</button>}
        </div>
      )}
      {onObject(a) && <div className={`bk-quote bk-objname bk-card-obj${orphan ? " bk-gone" : ""}`} title={orphan ? t("Objekt už v sekci není", "The object is no longer in the section") : objectName(a.target, uiLang)}>{objectName(a.target, uiLang)}</div>}
      {quote && <div className={`bk-quote${orphan ? " bk-gone" : ""}`} title={orphan ? t("Text, ke kterému se vztahuje, už na stránce není", "Its text is no longer on the page") : undefined}>„{quote.length > 140 ? `${quote.slice(0, 140)}…` : quote}“</div>}
      {a.area?.rects?.length > 0 && a.area.src && <AreaPicker src={a.area.src} rects={a.area.rects} />}
      {a.kind === "suggestion" && <div className="bk-sugg"><del>{quote}</del> <ins>{a.replacement}</ins></div>}
      {msgs.map((m) => (
        <div key={m.id} className={`bk-msg${m.agent ? " bk-agent" : ""}`}>
          <div className="bk-msg-head"><strong>{m.agent ? "Agent" : m.authorName ?? t("Neznámý", "Unknown")}</strong> <span className="mute">{formatTs(m.at)}</span></div>
          <div className="bk-msg-body">{m.body}</div>
        </div>
      ))}
      {!active && a.thread.length > 2 && <div className="mute bk-more">{t(`+ ${a.thread.length - 2} odpovědí`, `+ ${a.thread.length - 2} replies`)}</div>}
      {active && (
        <>
          {a.kind === "suggestion" && isOpen(a) && (
            <div className="bk-card-actions">
              <button type="button" className="primary" disabled={orphan} onClick={accept}><Ico name="check" /> {t("Přijmout", "Accept")}</button>
              <button type="button" onClick={() => set({ status: "rejected" })}>{t("Zamítnout", "Reject")}</button>
            </div>
          )}
          <div className="bk-reply">
            <textarea rows={1} value={reply} placeholder={t("Odpovědět… (@agent)", "Reply… (@agent)")} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
          </div>
          <div className="bk-card-actions">
            <span className="grow" />
            {reply.trim() && <button type="button" onClick={send}>{t("Odpovědět", "Reply")}</button>}
            {onAsk && isOpen(a) && <button type="button" className={a.kind === "suggestion" ? undefined : "primary"} title={t("Pošle komentář s citovaným místem a vláknem agentovi do chatu; napsaná odpověď jde s ním", "Sends the comment with the quoted place and the thread to the agent in the chat; a reply you typed goes along")} onClick={toAgent}><Ico name="sparkle" /> {t("Předat agentovi", "Pass to the agent")}</button>}
            {a.kind !== "suggestion" && (isOpen(a)
              ? <button type="button" className="bk-resolve" onClick={() => set({ status: "resolved" })}><Ico name="check" /> {t("Vyřešit", "Resolve")}</button>
              : <button type="button" onClick={() => set({ status: "open" })}>{t("Znovu otevřít", "Reopen")}</button>)}
            {a.kind === "suggestion" && !isOpen(a) && <button type="button" onClick={() => set({ status: "open" })}>{t("Znovu otevřít", "Reopen")}</button>}
          </div>
        </>
      )}
    </div>
  );
}

/** Which check an annotation comes from: by the mark its first message starts with (reviewChecks.js, citationCheck.js). */
const MARKS = { citation: "©", fact: "⚑", persona: "👤" };
const checkOf = (a) => {
  const body = a.thread?.[0]?.body ?? "";
  for (const [k, m] of Object.entries(MARKS)) if (body.trimStart().startsWith(m)) return k;
  return a.byAgent && a.kind === "suggestion" ? "language" : "";
};
const MODES = () => [["report", t("Report", "Report")], ["consistency", t("Konzistence", "Consistency")], ["language", t("Jazyková kontrola", "Language review")], ["citation", t("Citace", "Citations")], ["fact", t("Věcná revize", "Fact review")], ["persona", t("Test personou", "Persona test")]];

function Meter({ label, value, total, sub, tone = "" }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className={`rr-stat ${tone}`}>
      <div className="rr-sv"><b>{value}</b><span className="mute"> / {total}</span><span className="grow" /><span className="rr-pct">{pct} %</span></div>
      <div className="au-pbar"><span style={{ width: `${pct}%` }} /></div>
      <div className="rr-sl">{label}{sub ? <span className="mute"> · {sub}</span> : null}</div>
    </div>
  );
}

/**
 * The review of the book, as Kontrola in uuCourseKit Studio: Report (the state of the review, the pages by chapters with their
 * comments) and a tab for each check of the agent (language, citations, facts, persona) with its run and its findings.
 */
/**
 * The facts of the book (factRegister.mjs): what the agent recorded for every page, the subjects with two values, the facts a page no
 * longer states. One value of every fact in the whole book: the agent keeps to them when it writes and the app checks it after it.
 */
export function FactsCard({ dir, lang, nameOf, onOpen, onRecord = null, onFix = null }) {
  const [data, setData] = useState(null);
  const [all, setAll] = useState(false);
  const toast = useToast();
  const load = useCallback(() => call("facts:list", dir, lang).then(setData, () => setData({ facts: [], conflicts: [] })), [dir, lang]);
  useEffect(() => { load(); const a = on("facts:changed", (e) => { if (e.dir === dir) load(); }), b = on("book:changed", (e) => { if (e.dir === dir) load(); }); return () => { a(); b(); }; }, [load]);
  if (!data) return null;
  const { facts, conflicts } = data;
  const stale = facts.filter((f) => f.stale || f.gone);
  const remove = (ids) => call("facts:remove", dir, ids).catch((e) => toast(e.message, { err: true }));
  const byPage = new Map();
  for (const f of facts) { if (!byPage.has(f.page)) byPage.set(f.page, []); byPage.get(f.page).push(f); }
  const groups = [...byPage.entries()];
  const shown = all ? groups : groups.slice(0, 6);
  const pageLink = (code) => <button type="button" className="link" onClick={() => onOpen(code)}>{nameOf[code] ?? code}</button>;
  return (
    <section className="cv-card fc-card">
      <div className="rr-head">
        <h3 className="od-h">{t("Fakta knihy", "Facts of the book")}</h3>
        <span className="mute fc-n">{facts.length ? plural(facts.length, ["fakt", "fakta", "faktů"], ["fact", "facts"]) : ""}</span>
        <span className="grow" />
        {onRecord && <button type="button" className="secondary" onClick={onRecord} title={t("Agent projde stránky a zapíše jejich klíčová fakta; knihu nemění", "The agent goes through the pages and records their key facts; it does not change the book")}><Ico name="sparkle" /> {facts.length ? t("Doplnit fakta z knihy", "Add facts from the book") : t("Zapsat fakta z knihy", "Record facts from the book")}</button>}
      </div>
      <p className="mute fc-intro">{t("Klíčová čísla, výchozí hodnoty, verze norem, limity a názvy, které kniha uvádí, každé se stránkou, kde stojí. Každý fakt má v celé knize jednu hodnotu: agent se jich drží při psaní, a když napíše jinou hodnotu, aplikace to po jeho tahu najde a pošle mu to k opravě.", "The key numbers, defaults, versions of standards, limits and names the book states, each with the page it stands on. Every fact has one value in the whole book: the agent keeps to them when it writes, and when it writes another value the app finds it after its request and sends it back to be fixed.")}</p>
      {conflicts.length > 0 && (
        <div className="cv-card cv-warn fc-conf">
          <b>{plural(conflicts.length, ["rozpor", "rozpory", "rozporů"], ["contradiction", "contradictions"])}</b>
          <ul>
            {conflicts.map((c) => (
              <li key={c.subject}>
                <span className="fc-subj">{c.subject}</span>: {c.values.map((v, i) => <span key={i}>{i > 0 && <span className="mute"> × </span>}<b className="fc-val">{v.value}</b> <span className="mute">({v.pages.map((p, j) => <span key={p}>{j > 0 && ", "}{pageLink(p)}</span>)})</span></span>)}
              </li>
            ))}
          </ul>
          {onFix && <button type="button" className="secondary" onClick={() => onFix(conflicts)}><Ico name="sparkle" /> {t("Sjednotit s agentem", "Unify with the agent")}</button>}
        </div>
      )}
      {stale.length > 0 && <p className="fc-stale"><Ico name="alert" /> {t(`${plural(stale.length, ["fakt už stránka neuvádí", "fakta už stránky neuvádějí", "faktů už stránky neuvádějí"], ["fact is no longer on its page", "facts are no longer on their pages"])} (označené níže). Upravte je, nebo je odeberte.`, `${plural(stale.length, ["fakt už stránka neuvádí", "fakta už stránky neuvádějí", "faktů už stránky neuvádějí"], ["fact is no longer on its page", "facts are no longer on their pages"])} (marked below). Change or remove them.`)}</p>}
      {!facts.length ? <p className="mute">{t("Zatím žádná fakta. Agent je zapisuje, když píše stránky; pro hotovou knihu použijte „Zapsat fakta z knihy“.", "No facts yet. The agent records them when it writes pages; for a finished book use “Record facts from the book”.")}</p> : (
        <div className="fc-pages">
          {shown.map(([code, list]) => (
            <div key={code} className="fc-page">
              <div className="fc-ph">{pageLink(code)}{list.some((f) => f.gone) && <span className="mute"> · {t("stránka už v knize není", "the page is no longer in the book")}</span>}</div>
              {list.map((f) => (
                <div key={f.id} className={`fc-row${f.stale || f.gone ? " stale" : ""}`} title={f.statement || ""}>
                  <span className="fc-subj">{f.subject}</span>
                  <b className="fc-val">{f.value}</b>
                  <span className="mute fc-flag">{f.gone ? "" : f.stale ? t("stránka to už neuvádí", "no longer on the page") : ""}</span>
                  <button type="button" className="fc-del" title={t("Odebrat z rejstříku", "Remove from the register")} onClick={() => remove([f.id])}><Ico name="cross" /></button>
                </div>
              ))}
            </div>
          ))}
          {groups.length > 6 && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? t("Méně", "Less") : t(`Všechny stránky (${groups.length})`, `All pages (${groups.length})`)}</button>}
        </div>
      )}
    </section>
  );
}

export function ReviewPanel({ ann, pages, lang, onOpen, states = {}, onAskAll = null, shareCard = null, onBookReview = null, onBookCitationCheck = null, onBookFactCheck = null, onBookPersonaCheck = null, personas = null, onPersonas = null, factsCard = null, consistency = null, modeRequest = null }) {
  const [mode, setMode] = useState("report");
  // a part of the review opened from elsewhere (the mark of inconsistency in the tree → Konzistence): { mode, n }
  useEffect(() => { if (modeRequest?.mode) setMode(modeRequest.mode); }, [modeRequest?.n]);
  const [status, setStatus] = useState("open");
  const [kind, setKind] = useState("");
  const [opened, setOpened] = useState(() => new Set());
  const nameOf = useMemo(() => Object.fromEntries(pages.map((p) => [p.code, lsiText(p.name, lang) || p.code])), [pages, lang]);
  const order = useMemo(() => Object.fromEntries(pages.map((p, i) => [p.code, i])), [pages]);
  const inMode = (a) => mode === "report" || checkOf(a) === mode;
  const shown = (a) => inMode(a) && (status === "all" || (status === "open" ? isOpen(a) : !isOpen(a))) && (!kind || a.kind === kind) && !isMark(a);
  const byPage = useMemo(() => {
    const m = new Map();
    for (const a of ann.items) if (shown(a)) { if (!m.has(a.page)) m.set(a.page, []); m.get(a.page).push(a); }
    for (const l of m.values()) l.sort((x, y) => (x.anchor?.start ?? 0) - (y.anchor?.start ?? 0));
    return m;
  }, [ann.items, mode, status, kind]);
  const open = ann.items.filter(isOpen), modeItems = ann.items.filter((a) => inMode(a) && !isMark(a)), modeOpen = modeItems.filter(isOpen);
  const reviewed = Object.keys(ann.reviewed ?? {}).filter((c) => order[c] != null).length;
  // as in uuCourseKit Studio: what the agent checked (by its checks of the review) and what changed since; the same for the authors
  const withText = pages.filter((p) => p.sections > 0);
  const agentChecked = withText.filter((p) => states[p.code]?.agent === "checked").length, agentChanged = withText.filter((p) => states[p.code]?.agent === "changed").length;
  const authorChanged = pages.filter((p) => states[p.code]?.author === "changed").length;
  const lastAgent = withText.map((p) => states[p.code]?.agentAt).filter(Boolean).sort().at(-1);
  const CHECK = { language: t("jazyk", "language"), citation: t("citace", "citations"), fact: t("fakta", "facts"), persona: t("persona", "persona") };
  const closed = modeItems.length - modeOpen.length;
  // the chapters: a page at the top level with the pages under it
  const chapters = [];
  for (const p of pages) { if (!(p.indent > 0) || !chapters.length) chapters.push({ head: p, pages: [p] }); else chapters.at(-1).pages.push(p); }
  const rowShown = (p) => byPage.has(p.code) || (mode === "report" && status === "all" && !kind);
  const toggle = (code) => setOpened((s) => { const n = new Set(s); if (n.has(code)) n.delete(code); else n.add(code); return n; });
  const chip = (on, label, count, onClick) => <button type="button" className={`fchip${on ? " on" : ""}`} aria-pressed={on} onClick={onClick}>{label}{count != null && <span className="fchip-n">{count}</span>}</button>;
  const item = (a) => (
    <button key={a.id} type="button" className={`bk-review-item${isOpen(a) ? "" : " bk-closed"}`} onClick={() => onOpen(a.page, a.id)}>
      <Ico name={a.kind === "suggestion" ? "file" : "comment"} />
      <span className="bk-review-text">
        <span className="bk-review-quote">{onObject(a) ? <span className="bk-objname">{objectName(a.target, uiLang)}{a.target.gone ? <em className="mute"> · {t("už není v sekci", "no longer in the section")}</em> : null}</span> : a.anchor ? `„${a.anchor.exact.slice(0, 120)}“` : <em className="mute">{t("bez místa v textu", "not in the text")}: „{(a.lastAnchor?.exact ?? "").slice(0, 100)}“</em>}</span>
        {a.kind === "suggestion" && <span className="bk-sugg"><ins>{a.replacement}</ins></span>}
        {a.thread[0] && <span className="mute">{a.thread.at(-1).agent ? "Agent" : a.thread.at(-1).authorName}: {a.thread.at(-1).body.slice(0, 160)}</span>}
      </span>
      {(() => {
        const meta = [a.kind !== "comment" ? KIND[a.kind] : null, a.thread.length > 1 ? plural(a.thread.length, ["zpráva", "zprávy", "zpráv"], ["message", "messages"]) : null, isOpen(a) ? null : STATUS[a.status]].filter(Boolean);
        return meta.length ? <span className="mute bk-review-meta">{meta.join(" · ")}</span> : null;
      })()}
    </button>
  );
  const run = {
    language: onBookReview && (
      <div className="bk-bookrev">
        <Ico name="sparkle" />
        <span className="grow">{t("Agent projde stránky jednu po druhé (pravopis, gramatika, styl, terminologie podle pravidel knihy) a nálezy zapíše jako návrhy úprav. Mezitím můžete dál pracovat.", "The agent goes through the pages one by one (spelling, grammar, style, terminology by the rules of the book) and writes the findings as suggested edits. You can keep working meanwhile.")}</span>
        <button type="button" className="secondary" onClick={() => onBookReview("unreviewed")} disabled={reviewed - authorChanged >= pages.length}>{t(`Nezrevidované (${pages.length - reviewed + authorChanged})`, `Not reviewed (${pages.length - reviewed + authorChanged})`)}</button>
        <button type="button" className="secondary" onClick={() => onBookReview("all")}>{t(`Všechny stránky (${pages.length})`, `All pages (${pages.length})`)}</button>
      </div>
    ),
    citation: onBookCitationCheck && (
      <div className="bk-bookrev">
        <Ico name="search" />
        <span className="grow">{t("Agent vyhledá pasáže stránek na internetu a shody se zdroji, které kniha necituje, a chybějící zdroje obrázků zapíše jako komentáře se znakem ©. Knihu nemění.", "The agent searches the internet for passages of the pages and records matches with sources the book does not cite, and missing sources of pictures, as comments marked ©. It does not change the book.")}</span>
        <button type="button" className="secondary" onClick={onBookCitationCheck}>{t("Zkontroluj citace", "Check citations")}</button>
      </div>
    ),
    fact: onBookFactCheck && (
      <div className="bk-bookrev">
        <Ico name="check" />
        <span className="grow">{t("Agent ověří tvrzení, čísla, verze norem, data a definice proti materiálům knihy a internetu. Nepravdy, zastaralé, nepřesné a rozporné údaje zapíše jako komentáře a návrhy úprav se znakem ⚑. Knihu nemění.", "The agent verifies statements, numbers, versions of standards, dates and definitions against the materials of the book and the internet. False, outdated, imprecise and contradictory facts become comments and suggested edits marked ⚑. It does not change the book.")}</span>
        <button type="button" className="secondary" onClick={onBookFactCheck}>{t("Zkontroluj fakta", "Check the facts")}</button>
      </div>
    ),
    persona: onBookPersonaCheck && personas && <PersonaCheck personas={personas} onPersonas={onPersonas} onRun={onBookPersonaCheck} />,
  };
  const modeTitle = MODES().find(([k]) => k === mode)?.[1];
  return (
    <div className="bk-review">
      <div className="sw au-tabs" role="tablist" aria-label={t("Kontroly knihy", "Checks of the book")}>
        {MODES().map(([id, l]) => {
          const n = id === "report" ? 0 : id === "consistency" ? consistency?.rep?.count ?? 0 : ann.items.filter((a) => isOpen(a) && checkOf(a) === id).length;
          return <button key={id} type="button" role="tab" aria-selected={mode === id} className={mode === id ? "on" : ""} onClick={() => setMode(id)}>{l}{n > 0 && <span className="cv-tab-n">{n}</span>}</button>;
        })}
      </div>

      {mode === "report" ? (
        <section className="cv-card rr-sum">
          <div className="rr-head">
            <h3 className="od-h">{t("Stav revize knihy", "Review state of the book")}</h3>
            <span className="grow" />
            {onAskAll && <button type="button" className="primary" disabled={!open.length} onClick={() => onAskAll(open)} title={t("Pošle agentovi všechny otevřené komentáře, návrhy a úkoly; vyřeší je a odpoví ve vláknech", "Sends all open comments, suggestions and tasks to the agent; it resolves them and replies in their threads")}><Ico name="sparkle" /> {t(`Předat agentovi všechny otevřené (${open.length})`, `Send all open to the agent (${open.length})`)}</button>}
          </div>
          <div className="rr-stats">
            <Meter label={t("stránek zkontrolováno agentem", "pages checked by the agent")} value={agentChecked} total={withText.length} tone={agentChanged ? "warn" : ""}
              sub={agentChanged ? t(`${agentChanged} změněno po kontrole`, `${agentChanged} changed since`) : lastAgent ? `${t("naposledy", "last")} ${new Date(lastAgent).toLocaleDateString()}` : null} />
            <Meter label={t("stránek zrevidováno autorem", "pages reviewed by an author")} value={reviewed - authorChanged} total={pages.length} tone={authorChanged ? "warn" : ""} sub={authorChanged ? t(`${authorChanged} změněno po revizi`, `${authorChanged} changed since`) : null} />
            <div className="rr-stat">
              <div className="rr-sv"><b>{open.length}</b><span className="mute"> {t("otevřených", "open")}</span></div>
              <div className="rr-sl">{t(`návrhů úprav ${open.filter((a) => a.kind === "suggestion").length} · úkolů ${open.filter((a) => a.kind === "task").length}`, `suggested edits ${open.filter((a) => a.kind === "suggestion").length} · tasks ${open.filter((a) => a.kind === "task").length}`)}</div>
            </div>
            <div className="rr-stat">
              <div className="rr-sv"><b>{ann.items.length - open.length}</b><span className="mute"> {t("vyřešených", "resolved")}</span></div>
              <div className="rr-sl">{(() => { const lost = ann.items.filter((a) => isOpen(a) && (onObject(a) ? a.target.gone : !a.anchor)).length; return lost ? t(`${lost} bez místa v textu`, `${lost} not in the text`) : t("všechny na svém místě v textu", "all in their place in the text"); })()}</div>
            </div>
          </div>
          {shareCard}
        </section>
      ) : mode === "consistency" ? (consistency ? <ConsistencyPanel {...consistency} onOpen={(c) => onOpen(c)} onFacts={() => setMode("fact")} /> : null) : mode === "fact" && factsCard ? <>{run.fact}{factsCard}</> : (run[mode] || <p className="mute">{t("Tuto kontrolu teď spustit nejde: potřebuje agenta (Claude Code nebo Codex) a právo upravovat knihu.", "This check cannot run now: it needs the agent (Claude Code or Codex) and the right to edit the book.")}</p>)}

      {mode !== "consistency" && <section className="cv-card">
        <div className="au-fhead">
          <b className="au-ftitle">{mode === "report" ? t("Stránky", "Pages") : t(`Nálezy: ${modeTitle}`, `Findings: ${modeTitle}`)}</b>
          <div className="fchips" role="group" aria-label={t("Stav", "State")}>
            {chip(status === "open", t("Otevřené", "Open"), modeOpen.length, () => setStatus("open"))}
            {chip(status === "closed", t("Vyřešené", "Resolved"), closed, () => setStatus("closed"))}
            {chip(status === "all", t("Vše", "All"), null, () => setStatus("all"))}
          </div>
          <span className="fsep" />
          <div className="fchips" role="group" aria-label={t("Druh", "Kind")}>
            {Object.entries(KIND).filter(([k]) => k !== "highlight").map(([k, l]) => <React.Fragment key={k}>{chip(kind === k, l, null, () => setKind(kind === k ? "" : k))}</React.Fragment>)}
          </div>
        </div>
        {!byPage.size && !(mode === "report" && status === "all" && !kind) && <p className="mute rr-hint">{modeItems.length ? t("Nic neodpovídá filtru.", "Nothing matches the filter.") : mode === "report" ? t("Kniha zatím nemá žádné komentáře. Označte text na stránce, nebo spusťte některou kontrolu agentem.", "The book has no comments yet. Select text on a page, or run one of the checks of the agent.") : t("Tato kontrola zatím nic nenašla – nebo ještě neproběhla.", "This check has found nothing yet – or has not run.")}</p>}
        {chapters.filter((c) => c.pages.some(rowShown)).map((c) => (
          <div key={c.head.code} className="rr-block">
            <div className="rr-bh">{nameOf[c.head.code]}</div>
            {c.pages.filter(rowShown).map((p) => {
              const list = byPage.get(p.code) ?? [], isOn = opened.has(p.code), rv = ann.reviewed?.[p.code], openN = list.filter(isOpen).length, st = states[p.code] ?? {};
              const ag = st.agent ?? "none", checks = Object.keys(st.checks ?? {}).map((k) => CHECK[k] ?? k).join(", ");
              return (
                <div key={p.code} className={`rr-l${isOn ? " open" : ""}`}>
                  <button type="button" className="rr-lh" onClick={() => (list.length ? toggle(p.code) : onOpen(p.code, null))} aria-expanded={list.length ? isOn : undefined}>
                    <Ico name={list.length ? (isOn ? "chevD" : "chevR") : "check"} />
                    <span className="rr-ln">{nameOf[p.code]}{p.code !== c.head.code && <small className="mute"> · {nameOf[c.head.code]}</small>}</span>
                    <span className="grow" />
                    {p.sections > 0 && <span className={`rr-ag ${ag}`} title={st.agentAt ? `${t("Agent", "Agent")}: ${checks} · ${new Date(st.agentAt).toLocaleString()}` : t("Agent stránku zatím nekontroloval", "The agent has not checked the page yet")}>{ag === "checked" ? `✓ ${t("agent", "agent")}` : ag === "changed" ? `⚠ ${t("změněno po kontrole", "changed since the check")}` : `— ${t("agent", "agent")}`}</span>}
                    <span className={`rr-man${st.author === "changed" ? " warn" : ""}${rv ? "" : " none"}`} title={rv ? `${rv.by ?? ""} ${rv.at ? new Date(rv.at).toLocaleString() : ""}`.trim() : t("Stránku zatím nikdo neoznačil jako zrevidovanou", "Nobody has marked the page reviewed yet")}>{rv ? (st.author === "changed" ? `⚠ ${t("autor: změněno po revizi", "author: changed since")}` : `✓ ${t("autor", "author")}`) : `— ${t("autor", "author")}`}</span>
                    <span className={`rr-n${openN ? " has" : ""}`} title={t("Komentáře a návrhy", "Comments and suggestions")}>{list.length}</span>
                  </button>
                  {isOn && <div className="rr-fs">{list.map(item)}<button type="button" className="link rr-open" onClick={() => onOpen(p.code, null)}>{t("Otevřít stránku", "Open the page")} →</button></div>}
                </div>
              );
            })}
          </div>
        ))}
      </section>}
    </div>
  );
}

/**
 * The persona check of the book (as in uuCourseKit Studio): the agent reads the pages as a reader and says how hard or easy they are and
 * what is missing. The persona is picked here (the active one is used by the button on a page too) and the personas can be edited.
 */
function PersonaCheck({ personas, onPersonas, onRun }) {
  const [edit, setEdit] = useState(null); // the list being edited
  const toast = useToast();
  const active = personas.active ?? "";
  const pick = (id) => onPersonas?.({ ...personas, active: id || null }).catch((e) => toast(e.message, { err: true }));
  const save = () => onPersonas?.({ active: personas.active, list: edit }).then(() => setEdit(null), (e) => toast(e.message, { err: true }));
  const field = (i, k, v) => setEdit((l) => l.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const current = personas.list.find((p) => p.id === active);
  return (
    <div className="bk-bookrev bk-persona">
      <Ico name="user" />
      <span className="grow">{t("Kontrola personou: agent si stránky přečte jako zvolený čtenář a řekne, co je pro něj těžké, co zbytečně lehké a co mu chybí (definice, příklady, předpoklady). Nálezy a celkové hodnocení obtížnosti 1–5 zapíše jako komentáře se znakem 👤. Knihu nemění.", "Persona check: the agent reads the pages as the chosen reader and says what is hard for them, what is needlessly easy and what they miss (definitions, examples, prerequisites). Findings and an overall difficulty 1–5 become comments marked 👤. It does not change the book.")}</span>
      <select value={active} onChange={(e) => pick(e.target.value)} aria-label={t("Persona", "Persona")}>
        <option value="">{t("Čtenář podle pravidel knihy", "The reader of the rules of the book")}</option>
        {personas.list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      {onPersonas && <button type="button" className="secondary" onClick={() => setEdit(edit ? null : personas.list.map((p) => ({ ...p })))}>{edit ? t("Zavřít", "Close") : t("Upravit persony", "Edit personas")}</button>}
      <button type="button" className="secondary" onClick={() => onRun(active || null)}>{t("Přečíst knihu personou", "Read the book as the persona")}</button>
      {!edit && current && <p className="mute bk-persona-desc">{current.background}{current.goal ? ` ${t("Cíl", "Goal")}: ${current.goal}` : ""}</p>}
      {edit && (
        <div className="bk-persona-edit">
          {edit.map((p, i) => (
            <fieldset key={p.id ?? i}>
              <input value={p.name} placeholder={t("Název persony", "Name of the persona")} onChange={(e) => field(i, "name", e.target.value)} />
              <textarea rows={3} value={p.background} placeholder={t("Co čtenář zná a umí (vzdělání, zkušenosti, co nezná)", "What the reader knows (education, experience, what they do not know)")} onChange={(e) => field(i, "background", e.target.value)} />
              <input value={p.goal} placeholder={t("Co od knihy chce", "What they want from the book")} onChange={(e) => field(i, "goal", e.target.value)} />
              <button type="button" className="link" onClick={() => setEdit((l) => l.filter((_, j) => j !== i))}><Ico name="trash" /> {t("Odebrat", "Remove")}</button>
            </fieldset>
          ))}
          <div className="bk-persona-actions">
            <button type="button" className="secondary" onClick={() => setEdit((l) => [...l, { id: `p${Date.now().toString(36)}`, name: "", background: "", goal: "" }])}><Ico name="plus" /> {t("Přidat personu", "Add a persona")}</button>
            <span className="grow" />
            <button type="button" className="primary" onClick={save}>{t("Uložit", "Save")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
