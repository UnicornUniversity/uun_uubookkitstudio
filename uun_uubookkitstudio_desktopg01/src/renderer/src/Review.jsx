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

export const COLORS = ["yellow", "green", "red", "blue", "purple"];
const KIND = { comment: t("Komentář", "Comment"), highlight: t("Zvýraznění", "Highlight"), suggestion: t("Návrh úpravy", "Suggested edit"), task: t("Úkol", "Task") };
const STATUS = { open: t("otevřené", "open"), resolved: t("vyřešené", "resolved"), accepted: t("přijatý", "accepted"), rejected: t("zamítnutý", "rejected") };
export const isOpen = (a) => a.status === "open";
/** A comment on a picture, diagram, table… (not on a piece of text). */
const onObject = (a) => Boolean(a?.target);
/** What an annotation points at, for a card or the list: the quoted text or the name of the object. */
export const whatOf = (a, lang = null) => (a.target ? objectName(a.target, lang ?? uiLang) : a.anchor?.exact ?? a.lastAnchor?.exact ?? "");
/** The wrapper of an object of a shown section (markObjects): by its key, else by its number. */
function objectElement(sectionEl, target) {
  const els = [...sectionEl.querySelectorAll("[data-annot-object]")].map((el) => ({ el, o: objectOfElement(el) })).filter((x) => x.o?.type === target.type);
  return (els.find((x) => x.o.key === target.key) ?? els.find((x) => x.o.n === target.n))?.el ?? null;
}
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
    thread ? `Its thread:\n${thread}` : "",
    question ? `The author asks: ${question}` : "Answer it.",
    "Reply in its thread with annotation_reply. If you change the section because of it, say what you changed there and resolve it with annotation_resolve.",
  ].filter(Boolean).join("\n\n");
}

const HL = ["bk-hl-yellow", "bk-hl-green", "bk-hl-red", "bk-hl-blue", "bk-hl-purple", "bk-hl-comment", "bk-hl-suggestion", "bk-hl-resolved", "bk-hl-active", "bk-hl-draft"];
const hlKey = (a) => (!isOpen(a) ? "bk-hl-resolved" : a.kind === "suggestion" ? "bk-hl-suggestion" : a.color && COLORS.includes(a.color) ? `bk-hl-${a.color}` : "bk-hl-comment");
const canHighlight = typeof CSS !== "undefined" && CSS.highlights && typeof Highlight !== "undefined";

/**
 * The review layer of a page: highlights over the sections in Náhled (elements with data-annot-section), the bubble over a selection
 * and the cards in the margin. `items` are the annotations of the page.
 */
export function ReviewLayer({ dir, page, pageName, lang, rootRef, items, labels, focus, onAsk, mutateDone }) {
  const toast = useToast();
  const [showResolved, setShowResolved] = useState(false);
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem("bkstudio.reviewFolded") === "1"; } catch { return false; } });
  const fold = (v) => { setFolded(v); try { localStorage.setItem("bkstudio.reviewFolded", v ? "1" : "0"); } catch { /* per viewer */ } };
  const [only, setOnly] = useState(null); // a colour
  const [active, setActive] = useState(null);
  const [bubble, setBubble] = useState(null); // { x, y, section, anchor, range }
  const [draft, setDraft] = useState(null); // { section, anchor, kind, color, body, replacement, top }
  const [places, setPlaces] = useState({}); // id → top (px in the page) | null (not found in the shown text)
  const [tick, setTick] = useState(0);
  const ranges = useRef({});
  const objEls = useRef({}); // id → the wrapper of its object
  const [hover, setHover] = useState(null); // { el, section, x, y } — the object under the mouse
  const hoverTimer = useRef(null);
  const marginRef = useRef(null);

  const shown = useMemo(() => items.filter((a) => (showResolved || isOpen(a)) && (!only || a.color === only)), [items, showResolved, only]);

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
          w.setAttribute("data-annot", !isOpen(a) ? "resolved" : a.color && COLORS.includes(a.color) ? a.color : "comment");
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
      if (canHighlight) {
        for (const k of HL) if (k !== "bk-hl-active") { if (byKey[k]?.length) CSS.highlights.set(k, new Highlight(...byKey[k])); else CSS.highlights.delete(k); }
      }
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
  useEffect(() => () => { if (canHighlight) for (const k of HL) CSS.highlights.delete(k); }, []);

  // the active annotation: a stronger highlight
  useEffect(() => {
    if (!canHighlight) return;
    for (const [id, w] of Object.entries(objEls.current)) { if (id === active) w.setAttribute("data-annot-active", ""); else w.removeAttribute("data-annot-active"); }
    const r = active && ranges.current[active];
    if (r) CSS.highlights.set("bk-hl-active", new Highlight(r)); else CSS.highlights.delete("bk-hl-active");
  }, [active, places]);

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
      setBubble({ x: rect.left + rect.width / 2, y: rect.top, section: el.dataset.annotSection, anchor });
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
      const hit = Object.entries(ranges.current).find(([, r]) => { try { return r.isPointInRange(node, off); } catch { return false; } });
      if (hit) setActive(hit[0]);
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
    const leave = () => { clearTimeout(hoverTimer.current); hoverTimer.current = setTimeout(() => setHover(null), 350); };
    const scrolled = () => setHover(null);
    root.addEventListener("mouseover", move);
    root.addEventListener("mouseleave", leave);
    window.addEventListener("scroll", scrolled, true);
    root.setAttribute("data-reviewing", "");
    root.addEventListener("mouseup", up);
    root.addEventListener("keyup", up);
    root.addEventListener("click", click);
    const away = (ev) => { if (!ev.target.closest?.(".bk-bubble")) setBubble(null); };
    document.addEventListener("mousedown", away);
    return () => { root.removeEventListener("mouseup", up); root.removeEventListener("keyup", up); root.removeEventListener("click", click); document.removeEventListener("mousedown", away); root.removeEventListener("mouseover", move); root.removeEventListener("mouseleave", leave); window.removeEventListener("scroll", scrolled, true); root.removeAttribute("data-reviewing"); clearTimeout(hoverTimer.current); };
  }, [rootRef]);

  const add = async (input) => {
    try { const a = await call("annotations:add", dir, { page, lang, ...input }); setActive(a.id); return a; } catch (e) { toast(e.message, { err: true }); return null; }
  };
  const fromBubble = async (what, color) => {
    const b = bubble;
    setBubble(null);
    window.getSelection()?.removeAllRanges();
    const where = b.target ? { target: b.target } : { anchor: b.anchor };
    if (what === "highlight") return add({ kind: "highlight", section: b.section, ...where, color });
    if (folded) fold(false);
    setDraft({ section: b.section, ...where, kind: what === "suggestion" && !b.target ? "suggestion" : "comment", body: what === "agent" ? "@agent " : "", replacement: what === "suggestion" && !b.target ? b.anchor.exact : null });
  };
  const saveDraft = async () => {
    const d = draft;
    const agent = /^\s*@agent\b/i.test(d.body);
    const body = d.body.replace(/^\s*@agent\b\s*/i, "").trim();
    if (d.kind === "suggestion" && (d.replacement ?? "") === d.anchor?.exact) { toast(t("Návrh je stejný jako text.", "The suggestion is the same as the text."), { err: true }); return; }
    if (d.kind === "comment" && !body && !agent) return;
    const a = await add({ kind: d.kind, section: d.section, ...(d.target ? { target: d.target } : { anchor: d.anchor }), body: body || (agent ? t("(otázka pro agenta)", "(a question for the agent)") : undefined), replacement: d.replacement ?? undefined });
    setDraft(null);
    if (a && agent) onAsk?.(a, body);
  };

  const placedAt = (a) => (onObject(a) ? !a.target.gone : Boolean(a.anchor)) && places[a.id] != null;
  const orphans = shown.filter((a) => !placedAt(a));
  const placed = shown.filter(placedAt).sort((x, y) => places[x.id] - places[y.id]);
  const commentObject = () => {
    const h = hover;
    setHover(null);
    const o = objectOfElement(h.el);
    if (!o) return;
    const b = boxOf(h.el);
    setBubble({ x: b.left + b.width / 2, y: b.top, section: h.section, target: o, object: true });
  };

  // the cards follow their lines, pushed down so they do not overlap; the active one keeps its place
  React.useLayoutEffect(() => {
    const m = marginRef.current;
    if (!m) return;
    const cards = [...m.querySelectorAll(".bk-card[data-top]")];
    let bottom = 0;
    for (const c of cards) {
      const want = Number(c.dataset.top);
      const top = Math.max(want, bottom + 8);
      c.style.top = `${top}px`;
      bottom = top + c.offsetHeight;
    }
    m.style.minHeight = `${bottom + 20}px`;
  });

  const counts = { open: items.filter(isOpen).length, all: items.length };
  return (
    <>
      {bubble && (
        <div className="bk-bubble" role="toolbar" aria-label={t("Revize výběru", "Review the selection")} style={{ left: bubble.x, top: bubble.y }} onMouseDown={(e) => e.preventDefault()}>
          <button type="button" onClick={() => fromBubble("comment")}><Ico name="comment" /><span>{t("Komentovat", "Comment")}</span></button>
          <span className="bk-bubble-colors">{COLORS.map((c) => <button key={c} type="button" className={`bk-dot bk-c-${c}`} title={t(`Zvýraznit: ${labelOf(labels, c)}`, `Highlight: ${labelOf(labels, c)}`)} aria-label={labelOf(labels, c)} onClick={() => fromBubble("highlight", c)} />)}</span>
          {!bubble.object && <button type="button" onClick={() => fromBubble("suggestion")}><Ico name="file" /><span>{t("Navrhnout úpravu", "Suggest an edit")}</span></button>}
          {onAsk && <button type="button" onClick={() => fromBubble("agent")}><Ico name="sparkle" /><span>{t("Zeptat se agenta", "Ask the agent")}</span></button>}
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
          <span className="ct-head" style={{ padding: 0 }}>{t("Revize", "Review")} <span className="mute">{counts.open}{counts.all > counts.open ? ` / ${counts.all}` : ""}</span></span>
          <span className="grow" />
          <span className="bk-filter-colors">{COLORS.map((c) => <button key={c} type="button" className={`bk-dot bk-c-${c}${only === c ? " on" : ""}`} title={t(`Jen ${labelOf(labels, c)}`, `Only ${labelOf(labels, c)}`)} aria-pressed={only === c} onClick={() => setOnly(only === c ? null : c)} />)}</span>
          <button type="button" className={`icon${showResolved ? " on" : ""}`} title={showResolved ? t("Skrýt vyřešené", "Hide resolved") : t("Ukázat i vyřešené", "Show resolved too")} aria-pressed={showResolved} onClick={() => setShowResolved(!showResolved)}><Ico name="check" /></button>
          <button type="button" className="icon" title={t("Sbalit panel revize", "Collapse the review panel")} onClick={() => fold(true)}><Ico name="chevR" /></button>
        </div>
        {!items.length && !draft && <p className="mute bk-margin-empty">{t("Označte text v náhledu sekce a přidejte komentář, barvu nebo návrh úpravy.", "Select text in a section preview to add a comment, a colour or a suggested edit.")}</p>}
        {orphans.length > 0 && (
          <div className="bk-orphans">
            <div className="mute bk-orphans-head">{t("Bez místa v textu", "Not in the text")} ({orphans.length})</div>
            {orphans.map((a) => <Card key={a.id} a={a} dir={dir} labels={labels} active={active === a.id} setActive={setActive} onAsk={onAsk} orphan mutateDone={mutateDone} />)}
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

function Card({ a, dir, labels, top, active, setActive, onAsk, orphan = false, mutateDone }) {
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
  const accept = async () => { const r = await run(call("annotations:accept", dir, a.id)); if (r) { toast(t("Návrh je v textu (⌘Z vrátí).", "The suggestion is in the text (⌘Z undoes it).")); mutateDone?.(r); } };
  const quote = onObject(a) ? "" : a.anchor?.exact ?? a.lastAnchor?.exact ?? "";
  const msgs = active || a.thread.length < 3 ? a.thread : [a.thread[0], a.thread.at(-1)];
  return (
    <div className={`bk-card bk-k-${a.kind}${active ? " bk-active" : ""}${isOpen(a) ? "" : " bk-closed"}`} data-top={orphan ? undefined : top}
      onMouseEnter={() => setActive(a.id)} onClick={() => setActive(a.id)}>
      <div className="bk-card-head">
        {a.color ? <span className={`bk-dot bk-c-${a.color} sm`} title={labelOf(labels, a.color)} /> : <Ico name={a.kind === "suggestion" ? "file" : "comment"} />}
        <span className="bk-kind">{a.kind === "highlight" && a.color ? labelOf(labels, a.color) : KIND[a.kind]}{a.origin?.bookThreadId ? " · uuBookKit" : ""}{a.byAgent ? " · Agent" : ""}</span>
        {!isOpen(a) && <span className="mute"> · {STATUS[a.status]}</span>}
        <span className="grow" />
        <button type="button" className="icon sm bk-del" title={t("Smazat", "Delete")} onClick={(e) => { e.stopPropagation(); if (a.thread.length < 2 || window.confirm(t("Smazat i s odpověďmi?", "Delete with its replies?"))) run(call("annotations:remove", dir, a.id)); }}><Ico name="trash" /></button>
        <button type="button" className="icon sm" title={t("Další", "More")} onClick={(e) => { e.stopPropagation(); setMenu(!menu); }}><Ico name="more" /></button>
      </div>
      {menu && (
        <div className="bk-card-menu" onMouseLeave={() => setMenu(false)}>
          {a.kind !== "suggestion" && <div className="bk-card-colors">{COLORS.map((c) => <button key={c} type="button" className={`bk-dot bk-c-${c}${a.color === c ? " on" : ""}`} title={labelOf(labels, c)} onClick={() => { setMenu(false); set({ color: a.color === c && a.kind !== "highlight" ? null : c }); }} />)}</div>}
          {a.kind === "comment" && <button type="button" className="link" onClick={() => { setMenu(false); set({ kind: "task" }); }}>{t("Udělat z toho úkol", "Make it a task")}</button>}
          {a.kind === "task" && <button type="button" className="link" onClick={() => { setMenu(false); set({ kind: "comment" }); }}>{t("Jen komentář", "Just a comment")}</button>}
          {onAsk && <button type="button" className="link" title={t("Poslat vlákno agentovi", "Send the thread to the agent")} onClick={() => { setMenu(false); onAsk(a, reply.trim() || null); }}><Ico name="sparkle" /> {t("Poslat agentovi", "Send to the agent")}</button>}
        </div>
      )}
      {onObject(a) && <div className={`bk-quote bk-objname bk-card-obj${orphan ? " bk-gone" : ""}`} title={orphan ? t("Objekt už v sekci není", "The object is no longer in the section") : objectName(a.target, uiLang)}>{objectName(a.target, uiLang)}</div>}
      {quote && <div className={`bk-quote${orphan ? " bk-gone" : ""}`} title={orphan ? t("Text, ke kterému se vztahuje, už na stránce není", "Its text is no longer on the page") : undefined}>„{quote.length > 140 ? `${quote.slice(0, 140)}…` : quote}“</div>}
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

/** All annotations of the book: filters, counts, a click opens the page at the annotation. */
export function ReviewPanel({ ann, pages, lang, onOpen, onBookReview = null, onBookCitationCheck = null, onBookFactCheck = null, onBookPersonaCheck = null, personas = null, onPersonas = null }) {
  const [status, setStatus] = useState("open");
  const [kind, setKind] = useState("");
  const [color, setColor] = useState("");
  const order = useMemo(() => Object.fromEntries(pages.map((p, i) => [p.code, i])), [pages]);
  const nameOf = useMemo(() => Object.fromEntries(pages.map((p) => [p.code, lsiText(p.name, lang) || p.code])), [pages, lang]);
  const list = ann.items
    .filter((a) => (status === "all" || (status === "open" ? isOpen(a) : !isOpen(a))) && (!kind || a.kind === kind) && (!color || a.color === color))
    .sort((x, y) => (order[x.page] ?? 1e9) - (order[y.page] ?? 1e9) || (x.anchor?.start ?? 0) - (y.anchor?.start ?? 0));
  const byPage = [];
  for (const a of list) { const last = byPage.at(-1); if (last?.page === a.page) last.items.push(a); else byPage.push({ page: a.page, items: [a] }); }
  const open = ann.items.filter(isOpen);
  const reviewed = Object.keys(ann.reviewed ?? {}).filter((c) => order[c] != null).length;
  return (
    <div className="bk-review">
      <div className="bk-review-stats">
        <div><strong>{open.length}</strong><span className="mute">{t("otevřených", "open")}</span></div>
        <div><strong>{open.filter((a) => a.kind === "suggestion").length}</strong><span className="mute">{t("návrhů úprav", "suggested edits")}</span></div>
        <div><strong>{open.filter((a) => a.kind === "task").length}</strong><span className="mute">{t("úkolů", "tasks")}</span></div>
        <div><strong>{ann.items.filter((a) => (onObject(a) ? a.target.gone : !a.anchor)).length}</strong><span className="mute">{t("bez místa v textu", "not in the text")}</span></div>
        <div><strong>{reviewed} / {pages.length}</strong><span className="mute">{t("stránek zrevidováno", "pages reviewed")}</span></div>
      </div>
      {onBookReview && (
        <div className="bk-bookrev">
          <Ico name="sparkle" />
          <span className="grow">{t("Jazyková kontrola celé knihy: agent projde stránky jednu po druhé a nálezy zapíše jako návrhy úprav. Mezitím můžete dál pracovat.", "Language review of the whole book: the agent goes through the pages one by one and writes its findings as suggested edits. You can keep working meanwhile.")}</span>
          <button type="button" className="secondary" onClick={() => onBookReview("unreviewed")} disabled={reviewed >= pages.length}>{t(`Nezrevidované (${pages.length - reviewed})`, `Not reviewed (${pages.length - reviewed})`)}</button>
          <button type="button" className="secondary" onClick={() => onBookReview("all")}>{t(`Všechny stránky (${pages.length})`, `All pages (${pages.length})`)}</button>
        </div>
      )}
      {onBookCitationCheck && (
        <div className="bk-bookrev">
          <Ico name="search" />
          <span className="grow">{t("Kontrola citací a autorských práv: agent vyhledá pasáže stránek na internetu a shody se zdroji, které kniha necituje, zapíše jako komentáře se znakem ©. Knihu nemění.", "Citation and copyright check: the agent searches the internet for passages of the pages and writes matches with sources the book does not cite as comments marked ©. It does not change the book.")}</span>
          <button type="button" className="secondary" onClick={onBookCitationCheck}>{t("Zkontroluj citace", "Check citations")}</button>
        </div>
      )}
      {onBookFactCheck && (
        <div className="bk-bookrev">
          <Ico name="check" />
          <span className="grow">{t("Věcná kontrola: agent ověří tvrzení, čísla, verze norem, data a definice proti materiálům knihy a internetu. Nepravdy, zastaralé, nepřesné a rozporné údaje zapíše jako komentáře a návrhy úprav se znakem ⚑. Knihu nemění.", "Fact review: the agent verifies the statements, numbers, versions of standards, dates and definitions against the materials of the book and the internet. False, outdated, imprecise and contradictory facts become comments and suggested edits marked ⚑. It does not change the book.")}</span>
          <button type="button" className="secondary" onClick={onBookFactCheck}>{t("Zkontroluj fakta", "Check the facts")}</button>
        </div>
      )}
      {onBookPersonaCheck && personas && <PersonaCheck personas={personas} onPersonas={onPersonas} onRun={onBookPersonaCheck} />}
      <div className="bk-review-filters">
        <div className="seg">{[["open", t("Otevřené", "Open")], ["closed", t("Uzavřené", "Closed")], ["all", t("Vše", "All")]].map(([k, l]) => <button key={k} type="button" className={status === k ? "on" : ""} onClick={() => setStatus(k)}>{l}</button>)}</div>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t("Druh", "Kind")}>
          <option value="">{t("Všechny druhy", "All kinds")}</option>
          {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <span className="bk-filter-colors">{COLORS.map((c) => <button key={c} type="button" className={`bk-dot bk-c-${c}${color === c ? " on" : ""}`} title={labelOf(ann.labels, c)} aria-pressed={color === c} onClick={() => setColor(color === c ? "" : c)} />)}</span>
      </div>
      {!list.length && <p className="mute">{ann.items.length ? t("Nic neodpovídá filtru.", "Nothing matches the filter.") : t("Kniha zatím nemá žádné komentáře. Označte text na stránce, nebo nechte agenta udělat jazykovou kontrolu.", "The book has no comments yet. Select text on a page, or let the agent do a language review.")}</p>}
      {byPage.map((g) => (
        <section key={g.page} className="bk-review-page">
          <h3><button type="button" className="link" onClick={() => onOpen(g.page, null)}>{nameOf[g.page] ?? g.page}</button> <span className="mute">{g.items.length}</span>{ann.reviewed?.[g.page] && <span className="bk-reviewed-tag" title={t(`Zrevidováno ${formatTs(ann.reviewed[g.page].at)}`, `Reviewed ${formatTs(ann.reviewed[g.page].at)}`)}><Ico name="check" /></span>}</h3>
          {g.items.map((a) => (
            <button key={a.id} type="button" className={`bk-review-item${isOpen(a) ? "" : " bk-closed"}`} onClick={() => onOpen(a.page, a.id)}>
              {a.color ? <span className={`bk-dot bk-c-${a.color} sm`} /> : <Ico name={a.kind === "suggestion" ? "file" : "comment"} />}
              <span className="bk-review-text">
                <span className="bk-review-quote">{onObject(a) ? <span className="bk-objname"><Ico name="layers" /> {objectName(a.target, uiLang)}{a.target.gone ? <em className="mute"> · {t("už není v sekci", "no longer in the section")}</em> : null}</span> : a.anchor ? `„${a.anchor.exact.slice(0, 120)}“` : <em className="mute">{t("bez místa v textu", "not in the text")}: „{(a.lastAnchor?.exact ?? "").slice(0, 100)}“</em>}</span>
                {a.kind === "suggestion" && <span className="bk-sugg"><ins>{a.replacement}</ins></span>}
                {a.thread[0] && <span className="mute">{a.thread.at(-1).agent ? "Agent" : a.thread.at(-1).authorName}: {a.thread.at(-1).body.slice(0, 140)}</span>}
              </span>
              {(() => {
                // the kind only when it is not a plain comment (the icon says that); replies and a closed state
                const meta = [a.kind !== "comment" ? KIND[a.kind] : null, a.thread.length > 1 ? plural(a.thread.length, ["zpráva", "zprávy", "zpráv"], ["message", "messages"]) : null, isOpen(a) ? null : STATUS[a.status]].filter(Boolean);
                return meta.length ? <span className="mute bk-review-meta">{meta.join(" · ")}</span> : null;
              })()}
            </button>
          ))}
        </section>
      ))}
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
