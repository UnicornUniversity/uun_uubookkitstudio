// The tab States (after StatesView of uuCourseKit Studio): how far the book is (pages and their sections in each state), the pages in
// the tree of the book filtered by state, and setting the state of many pages at once (tick the pages, then pick a state; ticking a
// page ticks the pages under it). Every change is local until the book is published.
import React from "react";
import { useState, useMemo } from "uu5g05";
import { lsiText } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { STATE_LIST, StateDot, StateBar, stateLabel } from "@uun/uustudio-ui/states.jsx";

const st = (p) => p?.state ?? "initial";
const countBy = (list, weight = () => 1) => list.reduce((a, x) => ((a[st(x)] = (a[st(x)] ?? 0) + weight(x)), a), {});
const DONE = "active"; // the state a finished page of uuBookKit is in

/** The pages as a tree by indent: [{ page, children: [...] }]. */
function treeOf(pages) {
  const roots = [], stack = [];
  for (const page of pages) {
    const node = { page, children: [] };
    const indent = page.indent ?? 0;
    while (stack.length && (stack[stack.length - 1].page.indent ?? 0) >= indent) stack.pop();
    (stack.length ? stack[stack.length - 1].children : roots).push(node);
    stack.push(node);
  }
  return roots;
}

export default function BookStates({ book, lang, onSetState, onOpenPage }) {
  const [filter, setFilter] = useState(null); // a state: only the pages in it (and the pages above them)
  const [picked, setPicked] = useState(new Set());
  const [closed, setClosed] = useState({}); // pages with their subpages folded
  const [busy, setBusy] = useState(false);
  const pages = book?.pages ?? [];
  const tree = useMemo(() => treeOf(pages), [pages]);

  const match = (p) => !filter || st(p) === filter;
  const shown = (n) => match(n.page) || n.children.some(shown);
  const isOpenNode = (n) => (filter ? true : !closed[n.page.code]);

  /** The codes of a row and of the rows shown under it. */
  const codesUnder = (n) => [n.page.code, ...(isOpenNode(n) ? n.children.filter(shown).flatMap(codesUnder) : [])];
  const toggle = (codes) => { const next = new Set(picked), on = !codes.every((c) => next.has(c)); for (const c of codes) on ? next.add(c) : next.delete(c); setPicked(next); };
  const box = (n) => { const codes = codesUnder(n), k = codes.filter((c) => picked.has(c)).length; return <input type="checkbox" checked={k === codes.length} ref={(el) => el && (el.indeterminate = k > 0 && k < codes.length)} onChange={() => toggle(codes)} aria-label={t("Vybrat", "Select")} />; };
  const apply = async (state) => {
    setBusy(true);
    try { if (await onSetState([...picked], state)) setPicked(new Set()); } finally { setBusy(false); }
  };

  const name = (p) => lsiText(p.name, lang) || p.code || t("(bez názvu)", "(untitled)");
  const row = (n, depth) => {
    const p = n.page, kids = n.children.filter(shown);
    return (
      <React.Fragment key={p.code}>
        <div className={`sv-row${depth === 0 ? " d0" : ""}${picked.has(p.code) ? " on" : ""}`} style={depth ? { paddingLeft: 8 + depth * 22 } : undefined}>
          {box(n)}
          <button type="button" className="sv-tw" disabled={!kids.length || Boolean(filter)} aria-expanded={isOpenNode(n)} aria-label={t("Podstránky", "Subpages")} onClick={() => setClosed((c) => ({ ...c, [p.code]: !c[p.code] }))}><Ico name={isOpenNode(n) ? "chevD" : "chevR"} /></button>
          <StateDot state={p.state} />
          <button type="button" className="sv-name" onClick={() => onOpenPage?.(p.code)} title={t("Otevřít", "Open")}>{name(p)}</button>
          {p.visible === false && <span className="sv-hid mute" title={t("Skrytá stránka", "Hidden page")}>{t("skrytá", "hidden")}</span>}
          <span className="sv-st">{stateLabel(st(p))} · {plural(p.sections ?? 0, ["sekce", "sekce", "sekcí"], ["section", "sections"])}</span>
        </div>
        {isOpenNode(n) && kids.map((c) => row(c, depth + 1))}
      </React.Fragment>
    );
  };

  const kinds = [[t("Stránky", "Pages"), countBy(pages), pages.length], [t("Sekce", "Sections"), countBy(pages, (p) => p.sections ?? 0), pages.reduce((a, p) => a + (p.sections ?? 0), 0)]];
  const doneOf = (counts, total) => (total ? `${Math.round((100 * (counts[DONE] ?? 0)) / total)} % ${t("aktivní", "active")}` : "—");
  const states = [...STATE_LIST.map((x) => x[0]), "initial"];

  if (!pages.length) return <div className="states-view"><p className="mute">{t("Kniha zatím nemá stránky.", "The book has no pages yet.")}</p></div>;
  return (
    <div className="states-view">
      <div className="cv-card stv-sum">
        {kinds.map(([label, counts, total]) => (
          <div key={label} className="stv-kind">
            <span className="stv-k">{label}</span>
            <StateBar counts={counts} />
            <span className="stv-n">{doneOf(counts, total)}</span>
          </div>
        ))}
        <div className="stv-legend">{STATE_LIST.map(([s, label]) => <span key={s}><StateDot state={s} />{label}</span>)}</div>
      </div>

      <div className="stv-filter ef-seg" role="radiogroup" aria-label={t("Zobrazit", "Show")}>
        <button type="button" role="radio" aria-checked={!filter} onClick={() => setFilter(null)}>{t("Vše", "All")} {pages.length}</button>
        {states.map((s) => { const n = pages.filter((p) => st(p) === s).length; return n || filter === s ? <button key={s} type="button" role="radio" aria-checked={filter === s} onClick={() => setFilter(filter === s ? null : s)}><StateDot state={s} />{stateLabel(s)} {n}</button> : null; })}
      </div>

      <div className="stv-tree">
        {tree.filter(shown).map((n) => row(n, 0))}
        {filter && !tree.some(shown) && <p className="mute">{t(`Žádná stránka není ve stavu „${stateLabel(filter)}“.`, `No page is “${stateLabel(filter)}”.`)}</p>}
      </div>

      {picked.size > 0 && (
        <div className="stv-bulk" role="toolbar" aria-label={t("Hromadná změna stavu", "Set state of selected")}>
          <b>{t(`Vybráno ${picked.size}`, `${picked.size} selected`)}</b>
          <span className="grow" />
          {STATE_LIST.map(([s, label]) => <button key={s} type="button" disabled={busy} onClick={() => apply(s)}><StateDot state={s} />{label}</button>)}
          <button type="button" className="icon" aria-label={t("Zrušit výběr", "Clear selection")} onClick={() => setPicked(new Set())}><Ico name="cross" /></button>
        </div>
      )}
    </div>
  );
}
