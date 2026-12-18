// The book as it is, drawn like the structure view of uuCourseKit Studio: chapters (pages at indent 0) as blocks, the pages under them as
// cards and the deeper pages listed in their card. Each page shows its state, its sections and whether it is hidden; a click opens it.
// Simple edits of the structure go through `mutate` (book:mutate): indent / outdent, move up / down, hide / show, a new page after it,
// remove (a chapter with its subpages, after a confirmation), and drag and drop of chapters, pages and subpages (usePlanDnd of the plan
// canvas of uuCourseKit Studio: the same marks where it lands).
// Minimalisticky (a BookKit extra for books with many chapters): one line per page, chapters folded, a drop on the upper / lower part of
// a line puts the page before / after it, on its middle into it as its last subpage.
import React from "react";
import { useMemo, useRef, useState } from "uu5g05";
import { lsiText } from "./api.js";
import { Ico, Confirm } from "@uun/uustudio-ui/ui.jsx";
import { usePlanDnd } from "@uun/uustudio-ui/PlanCanvas.jsx";
import { StateDot, stateLabel } from "@uun/uustudio-ui/states.jsx";
import { t as tr, plural } from "@uun/uustudio-ui/i18n.js";
import { pageIssueText } from "./Consistency.jsx";
import { listDropTarget, shownRows } from "./bookStructure.js";

const SECTIONS = [["sekce", "sekce", "sekcí"], ["section", "sections"]];
const SUBPAGES = [["podstránka", "podstránky", "podstránek"], ["subpage", "subpages"]];

/** The pages with their place in the outline: number ("1.2.1"), index, size of the subtree (the page and all pages under it). */
function outline(pages) {
  const out = [], path = [];
  pages.forEach((p, i) => {
    const d = Math.max(0, Math.min(p.indent ?? 0, path.length));
    path.length = d + 1;
    path[d] = (path[d] ?? 0) + 1;
    let n = 1;
    while (i + n < pages.length && (pages[i + n].indent ?? 0) > (p.indent ?? 0)) n++;
    out.push({ ...p, i, n, num: path.join(".") });
  });
  return out;
}

/** The moves possible for a page: the target of movePage up / down (null when it cannot move), indent / outdent. */
function movesOf(rows, r) {
  const ind = r.indent ?? 0;
  let up = null, down = null;
  for (let k = r.i - 1; k >= 0; k--) { const x = rows[k].indent ?? 0; if (x < ind) break; if (x === ind) { up = { index: k, indent: ind }; break; } }
  const next = rows[r.i + r.n];
  if (next && (next.indent ?? 0) === ind) down = { index: r.i + next.n, indent: ind }; // positions are counted without the moved subtree
  const prev = rows[r.i - 1];
  return { up, down, canIndent: Boolean(prev) && (prev.indent ?? 0) >= ind && ind < 5, canOutdent: ind > 0 };
}

/**
 * Where a drop puts a page (for usePlanDnd: paths end with the index of the row): before / after the row `over` at its depth, or
 * (`into` a chapter) as its last page. → the args of movePage { code, to: { index, indent } }, or null (into itself).
 */
export function dropTarget(rows, dragPath, overPath, where) {
  const m = rows[dragPath.at(-1)], t = rows[overPath.at(-1)];
  if (!m || !t || (t.i >= m.i && t.i < m.i + m.n)) return null;
  let index = where === "before" ? t.i : t.i + t.n;
  const indent = where === "into" ? (t.indent ?? 0) + 1 : t.indent ?? 0;
  if (m.i < index) index -= m.n; // positions are counted without the moved subtree
  return { code: m.code, to: { index, indent } };
}

/** The tools of one page (shown on hover, as the comment bubble of Course Studio). */
function Tools({ rows, r, mutate, lang, onRemove }) {
  const m = movesOf(rows, r);
  const act = (fn) => (e) => { e.stopPropagation(); fn(); };
  return (
    <span className="bsv-tools">
      <button type="button" className="pv-cbtn" disabled={!m.up} title={tr("Posunout výš", "Move up")} aria-label={tr("Posunout výš", "Move up")} onClick={act(() => mutate("movePage", r.code, m.up))}><Ico name="chevU" /></button>
      <button type="button" className="pv-cbtn" disabled={!m.down} title={tr("Posunout níž", "Move down")} aria-label={tr("Posunout níž", "Move down")} onClick={act(() => mutate("movePage", r.code, m.down))}><Ico name="chevD" /></button>
      <button type="button" className="pv-cbtn" disabled={!m.canOutdent} title={tr("O úroveň výš (Alt+←)", "One level up (Alt+←)")} aria-label={tr("O úroveň výš", "One level up")} onClick={act(() => mutate("indentPage", r.code, -1))}><Ico name="back" /></button>
      <button type="button" className="pv-cbtn" disabled={!m.canIndent} title={tr("Zanořit pod předchozí stránku (Alt+→)", "Nest under the previous page (Alt+→)")} aria-label={tr("Zanořit", "Nest")} onClick={act(() => mutate("indentPage", r.code, 1))}><Ico name="chevR" /></button>
      <button type="button" className="pv-cbtn" title={r.visible ? tr("Skrýt stránku", "Hide the page") : tr("Zobrazit stránku", "Show the page")} aria-label={r.visible ? tr("Skrýt", "Hide") : tr("Zobrazit", "Show")} onClick={act(() => mutate("setVisible", [r.code], !r.visible))}><Ico name={r.visible ? "hidden" : "eye"} /></button>
      <button type="button" className="pv-cbtn" title={tr("Přidat stránku za tuto", "Add a page after this one")} aria-label={tr("Přidat stránku", "Add a page")} onClick={act(() => mutate("addPage", { after: r.code, lang }))}><Ico name="plus" /></button>
      <button type="button" className="pv-cbtn bsv-del" title={r.n > 1 ? tr("Smazat i s podstránkami", "Delete with its subpages") : tr("Smazat stránku", "Delete the page")} aria-label={tr("Smazat", "Delete")} onClick={act(() => onRemove(r))}><Ico name="trash" /></button>
    </span>
  );
}

/** What each page has inconsistent with the book (consistency.mjs pages): its mark next to the name. */
const Issues = React.createContext(null);

/** The name of a page as a link with its state, hidden mark and the mark of what is inconsistent with the book. */
function PageLink({ r, lang, onOpenPage }) {
  const name = lsiText(r.name, lang) || r.code;
  const issue = React.useContext(Issues)?.[r.code];
  return (
    <>
      <StateDot state={r.state} />
      <button type="button" className={`link bsv-name${r.visible ? "" : " mute"}`} title={`${tr("Otevřít stránku", "Open the page")} · ${stateLabel(r.state ?? "initial")}${r.visible ? "" : tr(" · skrytá", " · hidden")}`} onClick={() => onOpenPage(r.code)}>{name}</button>
      {!r.visible && <span className="bsv-hidden" title={tr("Skrytá stránka", "Hidden page")}><Ico name="hidden" /></span>}
      {issue && <span className="ct-cons" title="" data-hint={tr(`Nejednotné se zbytkem knihy: ${pageIssueText(issue)}. Podrobnosti v Revize → Konzistence.`, `Inconsistent with the rest of the book: ${pageIssueText(issue)}. Details in Review → Consistency.`)}><Ico name="layers" /></span>}
    </>
  );
}

const keys = (mutate, r) => (e) => {
  if (e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); e.stopPropagation(); mutate("indentPage", r.code, e.key === "ArrowRight" ? 1 : -1); }
};

/** A page at indent 1 as a card, with the pages under it listed inside. */
function PageCard({ rows, r, path, lang, mutate, onOpenPage, onRemove, dnd }) {
  const under = rows.slice(r.i + 1, r.i + r.n);
  const sections = [r, ...under].reduce((a, x) => a + (x.sections ?? 0), 0);
  return (
    <article className={`pv-lesson bsv-card${r.visible ? "" : " bsv-off"}${dnd.cls(path)}`} id={`bsv-${r.code}`} onKeyDown={keys(mutate, r)} {...dnd.props(path, "x")}>
      <header>
        <span className="pv-num">{r.num}</span>
        <h4><PageLink r={r} lang={lang} onOpenPage={onOpenPage} /></h4>
      </header>
      {under.length > 0 && (
        <ul className="pv-items">
          {under.map((x) => (
            <li key={x.code} className={`${x.visible ? "" : "bsv-off"}${dnd.cls([...path, x.i])}`} style={{ paddingLeft: ((x.indent ?? 2) - 2) * 16 }} onKeyDown={keys(mutate, x)} {...dnd.props([...path, x.i], "y")}>
              <span className="pv-t">{x.num}</span>
              <span className="pv-in bsv-in"><PageLink r={x} lang={lang} onOpenPage={onOpenPage} /><small>{plural(x.sections ?? 0, ...SECTIONS)}</small></span>
              <Tools rows={rows} r={x} mutate={mutate} lang={lang} onRemove={onRemove} />
            </li>
          ))}
        </ul>
      )}
      <footer className="mute bsv-foot">
        <span>{[plural(r.sections ?? 0, ...SECTIONS), under.length && plural(under.length, ...SUBPAGES), under.length && tr(`celkem ${plural(sections, ...SECTIONS)}`, `${plural(sections, ...SECTIONS)} in all`)].filter(Boolean).join(" · ")}</span>
        {/* the tools in the footer: the name of the page has the whole width of the card */}
        <Tools rows={rows} r={r} mutate={mutate} lang={lang} onRemove={onRemove} />
      </footer>
    </article>
  );
}

/** The nearest ancestor that scrolls (for scrolling while dragging near its edge). */
const scroller = (el) => { for (let x = el?.parentElement; x; x = x.parentElement) { const o = getComputedStyle(x).overflowY; if ((o === "auto" || o === "scroll") && x.scrollHeight > x.clientHeight) return x; } return document.scrollingElement; };

/** Minimalisticky: the book as one indented list, subpages folded under their page. */
function StructureList({ rows, open, setOpen, lang, mutate, onOpenPage, onRemove }) {
  const [drag, setDrag] = useState(null); // the index of the dragged row
  const [over, setOver] = useState(null); // { i, where }
  const box = useRef(null);
  const shown = shownRows(rows, open);
  const toggle = (code) => setOpen((o) => { const n = new Set(o); n.has(code) ? n.delete(code) : n.add(code); return n; });
  const zone = (e, r) => {
    const b = e.currentTarget.getBoundingClientRect(), y = (e.clientY - b.top) / b.height;
    if ((r.indent ?? 0) < 5 && y > 0.3 && y < 0.7) return "into";
    return y < 0.5 ? "before" : "after";
  };
  const edge = (e) => { // scrolls when the mouse is near the top or the bottom of the visible part
    const sc = scroller(box.current), b = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
    if (e.clientY < b.top + 48) sc.scrollBy(0, -14); else if (e.clientY > b.bottom - 48) sc.scrollBy(0, 14);
  };
  const can = Boolean(mutate);
  return (
    <div className="bsl" role="tree" aria-label={tr("Struktura knihy", "Book structure")} ref={box} onDragOver={can && drag != null ? edge : undefined}>
      {shown.map((r) => {
        const d = r.indent ?? 0, kids = r.n > 1, isOpen = open.has(r.code);
        return (
          <div key={r.code} role="treeitem" aria-level={d + 1} aria-expanded={kids ? isOpen : undefined} id={`bsv-${r.code}`}
            className={`bsl-row${d === 0 ? " ch" : ""}${r.visible ? "" : " bsv-off"}${drag === r.i ? " dragging" : ""}${over?.i === r.i ? ` drop-${over.where}` : ""}`}
            style={{ paddingLeft: 4 + d * 20 }} onKeyDown={can ? keys(mutate, r) : undefined}
            {...(can ? {
              draggable: true,
              onDragStart: (e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", r.code); setDrag(r.i); },
              onDragEnd: () => { setDrag(null); setOver(null); },
              onDragOver: (e) => {
                if (drag == null) return;
                const where = zone(e, r);
                if (!listDropTarget(rows, drag, r.i, where, isOpen)) { if (over) setOver(null); return; }
                e.preventDefault();
                if (over?.i !== r.i || over.where !== where) setOver({ i: r.i, where });
              },
              onDrop: (e) => {
                e.preventDefault();
                const t = over && listDropTarget(rows, drag, over.i, over.where, open.has(rows[over.i]?.code));
                if (t && over.where === "into") setOpen((o) => new Set(o).add(rows[over.i].code)); // shows where the page went
                setDrag(null); setOver(null);
                if (t) mutate("movePage", t.code, t.to);
              },
            } : {})}>
            {kids
              ? <button type="button" className="bsl-tw" aria-label={isOpen ? tr("Sbalit", "Collapse") : tr("Rozbalit", "Expand")} title={isOpen ? tr("Sbalit", "Collapse") : tr("Rozbalit", "Expand")} onClick={() => toggle(r.code)}><Ico name={isOpen ? "chevD" : "chevR"} /></button>
              : <span className="bsl-tw" />}
            <span className="bsl-num">{r.num}</span>
            <PageLink r={r} lang={lang} onOpenPage={onOpenPage} />
            <span className="mute bsl-meta">{[plural(r.sections ?? 0, ...SECTIONS), kids && !isOpen && plural(r.n - 1, ...SUBPAGES)].filter(Boolean).join(" · ")}</span>
            {can && <Tools rows={rows} r={r} mutate={mutate} lang={lang} onRemove={onRemove} />}
          </div>
        );
      })}
    </div>
  );
}

const MODE_KEY = "bkstudio.structureMode";

/** `book` = book:open; `mutate(op, ...args)` = book:mutate (null on failure); `onOpenPage(code)` opens a page. */
export default function BookStructureView({ book, lang, mutate, onOpenPage, issues = null }) {
  const rows = useMemo(() => outline(book?.pages ?? []), [book]);
  const chapters = rows.filter((r) => (r.indent ?? 0) === 0);
  const hidden = rows.filter((r) => !r.visible).length;
  const sections = rows.reduce((a, r) => a + (r.sections ?? 0), 0);
  const addChapter = async () => { const r = await mutate("addPage", { after: chapters.at(-1)?.code ?? null, lang }); if (r?.result) onOpenPage(r.result); };
  // drag and drop: a chapter among chapters, a page among the pages of any chapter (or into an empty one), a subpage in a card
  const dnd = usePlanDnd(rows, (t) => t && mutate("movePage", t.code, t.to), Boolean(mutate), dropTarget);
  const [removing, setRemoving] = useState(null); // the row to remove, after a confirmation
  // Podrobně (blocks and cards, as uuCourseKit Studio) or Minimalisticky (one list): remembered; a big book starts in the list
  const [mode, setMode] = useState(() => { try { return localStorage.getItem(MODE_KEY); } catch { return null; } });
  const list = (mode ?? (chapters.length > 8 || rows.length > 40 ? "list" : "blocks")) === "list";
  const pickMode = (m) => { setMode(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* per viewer */ } };
  const [open, setOpen] = useState(() => new Set()); // the pages of the list that show their subpages (all closed at first)
  const parents = rows.filter((r) => r.n > 1);
  const allOpen = parents.length > 0 && parents.every((r) => open.has(r.code));
  const nameOf = (r) => lsiText(r.name, lang) || r.code;
  const removeDetail = (r) => {
    const under = rows.slice(r.i + 1, r.i + r.n), secs = [r, ...under].reduce((a, x) => a + (x.sections ?? 0), 0);
    return [under.length ? tr(`Smaže se i ${plural(under.length, ...SUBPAGES)}`, `Its ${plural(under.length, ...SUBPAGES)} go too`) : null, tr(`celkem ${plural(secs, ...SECTIONS)}`, `${plural(secs, ...SECTIONS)} in all`)].filter(Boolean).join(", ") + ". " + tr("Jde to vrátit přes Zpět (⌘Z); z uuBookKit se stránky odstraní až při publikaci.", "Undo (⌘Z) brings it back; the pages leave uuBookKit only when you publish.");
  };
  return (
    <Issues.Provider value={issues}>
    <div className="sv bsv">
      <div className="sv-bar bsv-bar">
        <span className="mute bsv-stats">
          {rows.length
            ? <>
                <b>{chapters.length}</b> {plural(chapters.length, ["kapitola", "kapitoly", "kapitol"], ["chapter", "chapters"]).replace(/^\d+\s/, "")}
                <i>·</i><b>{rows.length}</b> {plural(rows.length, ["stránka", "stránky", "stránek"], ["page", "pages"]).replace(/^\d+\s/, "")}
                <i>·</i><b>{sections}</b> {plural(sections, ...SECTIONS).replace(/^\d+\s/, "")}
                {hidden ? <><i>·</i>{tr(`skryté: ${hidden}`, `hidden: ${hidden}`)}</> : null}
              </>
            : tr("Kniha zatím nemá žádné stránky.", "The book has no pages yet.")}
        </span>
        <span className="grow" />
        {list && parents.length > 0 && <button type="button" className="link bsv-fold" onClick={() => setOpen(allOpen ? new Set() : new Set(parents.map((r) => r.code)))}><Ico name={allOpen ? "chevU" : "chevD"} />{allOpen ? tr("Sbalit vše", "Collapse all") : tr("Rozbalit vše", "Expand all")}</button>}
        {rows.length > 0 && (
          <span className="ef-seg bsv-mode" role="radiogroup" aria-label={tr("Zobrazení struktury", "Structure view")}>
            <button type="button" role="radio" aria-checked={!list} title={tr("Kapitoly jako bloky a stránky jako karty", "Chapters as blocks, pages as cards")} onClick={() => pickMode("blocks")}><Ico name="grid" />{tr("Podrobně", "Detailed")}</button>
            <button type="button" role="radio" aria-checked={list} title={tr("Jeden řádek na stránku, kapitoly sbalené: snadné přetahování i u velké knihy", "One line per page, chapters folded: easy dragging even in a big book")} onClick={() => pickMode("list")}><Ico name="list" />{tr("Minimalisticky", "Minimal")}</button>
          </span>
        )}
        {mutate && <button type="button" className="primary" onClick={addChapter}><Ico name="plus" />{tr("Nová kapitola", "New chapter")}</button>}
      </div>
      {mutate && rows.length > 0 && (
        <p className="mute bsv-hint">{list
          ? tr("Přetáhněte řádek nad nebo pod jiný, na jeho střed jako podstránku.", "Drag a line above or below another, onto its middle to make it a subpage.")
          : tr("Přetáhněte myší, šipky posunou nebo zanoří (Alt+← / Alt+→).", "Drag with the mouse; the arrows move or nest (Alt+← / Alt+→).")}</p>
      )}
      <div className="pvw">
        {list && rows.length > 0 && <StructureList rows={rows} open={open} setOpen={setOpen} lang={lang} mutate={mutate} onOpenPage={onOpenPage} onRemove={setRemoving} />}
        {!list && chapters.map((c) => {
          const kids = rows.slice(c.i + 1, c.i + c.n).filter((r) => r.indent === 1);
          return (
            <section key={c.code} className={`pv-block${c.visible ? "" : " bsv-off"}${dnd.cls([c.i])}`} id={`bsv-${c.code}`} {...dnd.props([c.i], "y")}>
              <div className="sv-head pv-bh" onKeyDown={keys(mutate, c)}>
                <span className="pv-bk">{tr(`Kapitola ${c.num}`, `Chapter ${c.num}`)}</span>
                <PageLink r={c} lang={lang} onOpenPage={onOpenPage} />
                <span className="mute bsv-count">{[plural(c.sections ?? 0, ...SECTIONS), kids.length && plural(c.n - 1, ...SUBPAGES)].filter(Boolean).join(" · ")}</span>
                <Tools rows={rows} r={c} mutate={mutate} lang={lang} onRemove={setRemoving} />
              </div>
              <div className={`pv-grid${dnd.cls([c.i]).includes("drop-into") ? " drop-into" : ""}`} {...dnd.into([c.i])}>
                {kids.map((r) => <PageCard key={r.code} rows={rows} r={r} path={[c.i, r.i]} lang={lang} mutate={mutate} onOpenPage={onOpenPage} onRemove={setRemoving} dnd={dnd} />)}
                {!kids.length && <div className="pv-empty mute">{tr("Kapitola nemá podstránky", "This chapter has no subpages")}</div>}
              </div>
            </section>
          );
        })}
        {removing && <Confirm title={(removing.indent ?? 0) === 0 ? tr(`Smazat kapitolu „${nameOf(removing)}“?`, `Delete the chapter “${nameOf(removing)}”?`) : tr(`Smazat stránku „${nameOf(removing)}“?`, `Delete the page “${nameOf(removing)}”?`)} detail={removeDetail(removing)} okText={tr("Smazat", "Delete")} danger onCancel={() => setRemoving(null)} onOk={() => { const r = removing; setRemoving(null); mutate("removePage", r.code, { withSubpages: true }); }} />}
        {!rows.length && <div className="pv-empty mute">{tr("Kniha zatím nemá strukturu. Přidejte první kapitolu, nebo požádejte agenta v režimu Plán o návrh.", "The book has no structure yet. Add the first chapter, or ask the agent in Plan mode to propose one.")}</div>}
      </div>
    </div>
    </Issues.Provider>
  );
}
