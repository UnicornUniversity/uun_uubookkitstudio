// Review of a page (plan, section Anotace): the author selects text in a section (Náhled) and a bubble offers Komentovat, a colour,
// Navrhnout úpravu and Zeptat se agenta. Annotations are drawn over the rendered sections with the CSS Custom Highlight API (no change of
// the DOM of the uu5 components) and as cards in the right margin, next to the line of their text. A card holds the thread, replies
// (a reply starting with @agent goes to the agent), resolve / reopen, and for a suggestion Přijmout / Zamítnout.
// ReviewPanel is the list of all annotations of the book.
import React from "react";
import { useState, useEffect, useRef, useMemo, useCallback } from "uu5g05";
import { call, on, lsiText, formatTs } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { domText, domOffset, domRange, locate, makeAnchor, quoteOf } from "./anchors.js";

export const COLORS = ["yellow", "green", "red", "blue", "purple"];
const KIND = { comment: t("Komentář", "Comment"), highlight: t("Zvýraznění", "Highlight"), suggestion: t("Návrh úpravy", "Suggested edit"), task: t("Úkol", "Task") };
const STATUS = { open: t("otevřené", "open"), resolved: t("vyřešené", "resolved"), accepted: t("přijatý", "accepted"), rejected: t("zamítnutý", "rejected") };
export const isOpen = (a) => a.status === "open";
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
    `The annotation ${a.id} (${a.kind}) on the page ${a.page} „${pageName}“, section ${a.section}, over the text ${a.anchor ? quoteOf(a.anchor) : "(orphaned)"}.`,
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
  const marginRef = useRef(null);

  const shown = useMemo(() => items.filter((a) => (showResolved || isOpen(a)) && (!only || a.color === only)), [items, showResolved, only]);

  // the highlights: computed over the rendered text, again whenever it changes (uu5 components render late, pictures load)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let timer = null;
    const compute = () => {
      const base = root.getBoundingClientRect().top;
      const byKey = {}, tops = {}, rs = {};
      for (const el of root.querySelectorAll("[data-annot-section]")) {
        const code = el.dataset.annotSection;
        const mine = shown.filter((a) => a.section === code && a.anchor);
        if (!mine.length && !(draft?.section === code)) continue;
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
        if (draft?.section === code) {
          const at = locate(proj.text, draft.anchor);
          if (at) { const r = domRange(proj, at.start, at.end); if (r) { (byKey["bk-hl-draft"] ??= []).push(r); tops.__draft = r.getBoundingClientRect().top - base; } }
        }
      }
      ranges.current = rs;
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
    const r = active && ranges.current[active];
    if (r) CSS.highlights.set("bk-hl-active", new Highlight(r)); else CSS.highlights.delete("bk-hl-active");
  }, [active, places]);

  // an annotation opened from the list of the book
  useEffect(() => {
    if (!focus?.id) return;
    setActive(focus.id);
    if (!isOpen(items.find((a) => a.id === focus.id) ?? { status: "open" })) setShowResolved(true);
    const go = () => { const r = ranges.current[focus.id]; if (r) r.startContainer.parentElement?.scrollIntoView({ block: "center", behavior: "smooth" }); };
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
      const p = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
      const node = p?.offsetNode, off = p?.offset;
      if (!node) return;
      const hit = Object.entries(ranges.current).find(([, r]) => { try { return r.isPointInRange(node, off); } catch { return false; } });
      if (hit) setActive(hit[0]);
    };
    root.addEventListener("mouseup", up);
    root.addEventListener("keyup", up);
    root.addEventListener("click", click);
    const away = (ev) => { if (!ev.target.closest?.(".bk-bubble")) setBubble(null); };
    document.addEventListener("mousedown", away);
    return () => { root.removeEventListener("mouseup", up); root.removeEventListener("keyup", up); root.removeEventListener("click", click); document.removeEventListener("mousedown", away); };
  }, [rootRef]);

  const add = async (input) => {
    try { const a = await call("annotations:add", dir, { page, lang, ...input }); setActive(a.id); return a; } catch (e) { toast(e.message, { err: true }); return null; }
  };
  const fromBubble = async (what, color) => {
    const b = bubble;
    setBubble(null);
    window.getSelection()?.removeAllRanges();
    if (what === "highlight") return add({ kind: "highlight", section: b.section, anchor: b.anchor, color });
    if (folded) fold(false);
    setDraft({ section: b.section, anchor: b.anchor, kind: what === "suggestion" ? "suggestion" : "comment", body: what === "agent" ? "@agent " : "", replacement: what === "suggestion" ? b.anchor.exact : null });
  };
  const saveDraft = async () => {
    const d = draft;
    const agent = /^\s*@agent\b/i.test(d.body);
    const body = d.body.replace(/^\s*@agent\b\s*/i, "").trim();
    if (d.kind === "suggestion" && (d.replacement ?? "") === d.anchor.exact) { toast(t("Návrh je stejný jako text.", "The suggestion is the same as the text."), { err: true }); return; }
    if (d.kind === "comment" && !body && !agent) return;
    const a = await add({ kind: d.kind, section: d.section, anchor: d.anchor, body: body || (agent ? t("(otázka pro agenta)", "(a question for the agent)") : undefined), replacement: d.replacement ?? undefined });
    setDraft(null);
    if (a && agent) onAsk?.(a, body);
  };

  const orphans = shown.filter((a) => !a.anchor || places[a.id] === null);
  const placed = shown.filter((a) => a.anchor && places[a.id] != null).sort((x, y) => places[x.id] - places[y.id]);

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
          <button type="button" onClick={() => fromBubble("suggestion")}><Ico name="file" /><span>{t("Navrhnout úpravu", "Suggest an edit")}</span></button>
          {onAsk && <button type="button" onClick={() => fromBubble("agent")}><Ico name="sparkle" /><span>{t("Zeptat se agenta", "Ask the agent")}</span></button>}
        </div>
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
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const key = (e) => { if (e.key === "Escape") onCancel(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSave(); } };
  return (
    <div className="bk-card bk-active bk-draft" data-top={top}>
      <div className="bk-quote">„{draft.anchor.exact}“</div>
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
  const quote = a.anchor?.exact ?? a.lastAnchor?.exact ?? "";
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
        </div>
      )}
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
            {onAsk && <button type="button" className="link" title={t("Poslat vlákno agentovi", "Send the thread to the agent")} onClick={() => onAsk(a, reply.trim() || null)}><Ico name="sparkle" /> {t("Agent", "Agent")}</button>}
            <span className="grow" />
            {reply.trim() && <button type="button" onClick={send}>{t("Odpovědět", "Reply")}</button>}
            {a.kind !== "suggestion" && (isOpen(a)
              ? <button type="button" onClick={() => set({ status: "resolved" })}><Ico name="check" /> {t("Vyřešit", "Resolve")}</button>
              : <button type="button" onClick={() => set({ status: "open" })}>{t("Znovu otevřít", "Reopen")}</button>)}
            {a.kind === "suggestion" && !isOpen(a) && <button type="button" onClick={() => set({ status: "open" })}>{t("Znovu otevřít", "Reopen")}</button>}
          </div>
        </>
      )}
    </div>
  );
}

/** All annotations of the book: filters, counts, a click opens the page at the annotation. */
export function ReviewPanel({ ann, pages, lang, onOpen, onBookReview = null }) {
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
        <div><strong>{ann.items.filter((a) => !a.anchor).length}</strong><span className="mute">{t("bez místa v textu", "not in the text")}</span></div>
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
                <span className="bk-review-quote">{a.anchor ? `„${a.anchor.exact.slice(0, 120)}“` : <em className="mute">{t("bez místa v textu", "not in the text")}: „{(a.lastAnchor?.exact ?? "").slice(0, 100)}“</em>}</span>
                {a.kind === "suggestion" && <span className="bk-sugg"><ins>{a.replacement}</ins></span>}
                {a.thread[0] && <span className="mute">{a.thread.at(-1).agent ? "Agent" : a.thread.at(-1).authorName}: {a.thread.at(-1).body.slice(0, 140)}</span>}
              </span>
              <span className="mute bk-review-meta">{KIND[a.kind]}{a.thread.length > 1 ? ` · ${a.thread.length}` : ""}{isOpen(a) ? "" : ` · ${STATUS[a.status]}`}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}
