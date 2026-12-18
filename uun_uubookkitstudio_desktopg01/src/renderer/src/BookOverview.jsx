// The overview of a book as a dashboard (after OverviewDashboard of uuCourseKit Studio): four tiles (content, review, translation,
// materials), the content per chapter (a chapter = a page with indent 0 and the pages under it) and the states of the pages.
import React from "react";
import { useState, useEffect, useMemo } from "uu5g05";
import { call, lsiText } from "./api.js";
import { isOpen } from "./Review.jsx";
import { pageStatus } from "./translation.js";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { HoverTip } from "@uun/uustudio-ui/ui.jsx";
import { STATE_LIST, stateLabel, stateColor } from "@uun/uustudio-ui/states.jsx";

const SERIES = [["visible", t("Sekce viditelných stránek", "Sections of visible pages"), "var(--viz-1)"], ["hidden", t("Sekce skrytých stránek", "Sections of hidden pages"), "var(--viz-3)"]];
const st = (p) => p.state ?? "initial";

function Tile({ label, value, unit, sub, warn, onClick }) {
  if (onClick) return <button type="button" className={`od-tile od-click${warn ? " warn" : ""}`} onClick={onClick}><div className="od-v">{value}{unit && <span className="od-u"> {unit}</span>}</div><div className="od-l">{label}</div>{sub && <div className="od-s">{sub}</div>}</button>;
  return <div className={`od-tile${warn ? " warn" : ""}`}><div className="od-v">{value}{unit && <span className="od-u"> {unit}</span>}</div><div className="od-l">{label}</div>{sub && <div className="od-s">{sub}</div>}</div>;
}

function Legend() {
  return <div className="od-legend">{SERIES.map(([k, l, c]) => <span key={k}><i style={{ background: c }} />{l}</span>)}</div>;
}

/** The chapters of the book: a page with indent 0 and the pages after it with a larger indent (pages before the first one are their own chapters). */
function chaptersOf(pages) {
  const out = [];
  for (const p of pages) {
    if (!out.length || !(p.indent > 0)) out.push({ code: p.code, name: p.name, pages: 0, visible: 0, hidden: 0, hiddenPages: 0 });
    const c = out[out.length - 1];
    c.pages++;
    if (p.visible === false) { c.hidden += p.sections ?? 0; c.hiddenPages++; } else c.visible += p.sections ?? 0;
  }
  return out;
}

/** Chapters as horizontal stacked bars (sections of visible and hidden pages), with a hover tooltip. */
function ChapterBars({ chapters, lang, onOpen }) {
  const [tip, setTip] = useState(null);
  const max = Math.max(1, ...chapters.map((x) => x.visible + x.hidden));
  return (
    <div className="od-bars">
      {chapters.map((ch) => (
        <button key={ch.code} type="button" className="od-brow" onClick={() => onOpen?.(ch.code)} onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, ch })} onMouseLeave={() => setTip(null)}>
          <span className="od-bl">{lsiText(ch.name, lang) || ch.code}</span>
          <span className="od-track">{SERIES.map(([k, , c]) => ch[k] ? <span key={k} className="od-seg" style={{ width: `${(ch[k] / max) * 100}%`, background: c }} /> : null)}</span>
          <span className="od-bn">{ch.visible + ch.hidden}</span>
        </button>
      ))}
      {tip && <HoverTip x={tip.x} y={tip.y}><b>{lsiText(tip.ch.name, lang) || tip.ch.code}</b><div>{plural(tip.ch.pages, ["stránka", "stránky", "stránek"], ["page", "pages"])}{tip.ch.hiddenPages ? t(` (${tip.ch.hiddenPages} skrytých)`, ` (${tip.ch.hiddenPages} hidden)`) : ""}</div>{SERIES.map(([k, l]) => <div key={k}>{l}: {tip.ch[k]}</div>)}</HoverTip>}
    </div>
  );
}

function StateBar({ states, onClick }) {
  const total = Object.values(states).reduce((a, b) => a + b, 0) || 1;
  const order = [...STATE_LIST.map((x) => x[0]), ...Object.keys(states).filter((s) => !STATE_LIST.some((x) => x[0] === s))];
  const list = order.filter((s) => states[s]);
  const bar = <div className="od-state">{list.map((s) => <span key={s} className="od-st" style={{ width: `${(states[s] / total) * 100}%`, background: stateColor(s) }} title={`${stateLabel(s)}: ${states[s]}`} />)}</div>;
  return (
    <>
      {onClick ? <button type="button" className="ov-statebtn" onClick={onClick} title={t("Otevřít stavy stránek", "Open the page states")}>{bar}</button> : bar}
      <div className="od-legend">{list.map((s) => <span key={s}><i style={{ background: stateColor(s) }} />{stateLabel(s)} {states[s]}</span>)}</div>
    </>
  );
}

export default function BookOverview({ dir, book, lang, ann, reviewOf, onOpenPage, onOpenView }) {
  const [sources, setSources] = useState(null);
  const [trans, setTrans] = useState(null);
  const pages = book?.pages ?? [];
  const languages = book?.book?.languages ?? [];
  const multi = languages.length > 1;
  useEffect(() => {
    let live = true;
    call("sources:list", dir).then((r) => live && setSources(Array.isArray(r) ? r.length : 0), () => {});
    if (multi) call("translation:status", dir).then((r) => live && setTrans(r), () => {});
    return () => { live = false; };
  }, [dir, multi, book]);

  const chapters = useMemo(() => chaptersOf(pages), [pages]);
  const states = useMemo(() => pages.reduce((a, p) => ((a[st(p)] = (a[st(p)] ?? 0) + 1), a), {}), [pages]);
  const sections = pages.reduce((a, p) => a + (p.sections ?? 0), 0);
  const hiddenPages = pages.filter((p) => p.visible === false).length;
  const rv = (c) => (reviewOf ? reviewOf(c) : ann?.reviewed?.[c] ? "checked" : null);
  const reviewed = pages.filter((p) => rv(p.code) === "checked").length, changedRv = pages.filter((p) => rv(p.code) === "changed").length;
  const open = (ann?.items ?? []).filter(isOpen).length;

  // translation: per other language the pages done, in all of them together a share
  const transValue = languages.length || "–";
  let transSub = languages.join(" · ") || t("bez jazyka", "no language"), transWarn = false;
  if (multi && trans) {
    const others = trans.languages.filter((l) => l !== trans.source);
    const per = others.map((l) => [l, trans.rows.filter((r) => r.langs[l] && pageStatus(r.langs[l], l, trans.source) === "done").length]);
    const all = trans.rows.length * others.length;
    const done = per.reduce((a, [, n]) => a + n, 0);
    transSub = `${trans.source} → ${per.map(([l, n]) => `${l} ${trans.rows.length ? Math.round((n / trans.rows.length) * 100) : 0} %`).join(" · ")}`;
    transWarn = all > 0 && done < all;
  }

  if (!pages.length) return <div className="od"><p className="mute">{t("Kniha zatím nemá stránky. Přidejte je ve stromu knihy nebo požádejte agenta.", "The book has no pages yet. Add them in the book tree or ask the agent.")}</p></div>;
  return (
    <div className="od">
      <div className="od-tiles">
        <Tile label={t("Obsah", "Content")} value={pages.length} unit={t("stránek", "pages")} sub={t(`${sections} sekcí · ${chapters.length} kapitol${hiddenPages ? ` · ${hiddenPages} skrytých` : ""}`, `${sections} sections · ${chapters.length} chapters${hiddenPages ? ` · ${hiddenPages} hidden` : ""}`)} onClick={onOpenView ? () => onOpenView("structure") : undefined} />
        <Tile label={t("Revize", "Review")} value={`${Math.round((reviewed / pages.length) * 100)} %`} sub={[t(`${reviewed} z ${pages.length} stránek zrevidováno`, `${reviewed} of ${pages.length} pages reviewed`), changedRv ? t(`${changedRv} změněno po revizi`, `${changedRv} changed after review`) : null, open ? t(`${open} otevřených komentářů`, `${open} open comments`) : null].filter(Boolean).join(" · ")} warn={open > 0 || changedRv > 0} onClick={onOpenView ? () => onOpenView("review") : undefined} />
        <Tile label={t("Překlad", "Translation")} value={transValue} unit={t("jazyků", "languages")} sub={transSub} warn={transWarn} onClick={onOpenView ? () => onOpenView("translation") : undefined} />
        <Tile label={t("Materiály", "Materials")} value={sources ?? "…"} sub={sources === 0 ? t("žádné podklady", "no materials") : null} onClick={onOpenView ? () => onOpenView("sources") : undefined} />
      </div>
      <div className="od-grid">
        <section className="cv-card"><h3 className="od-h">{t("Obsah po kapitolách", "Content by chapter")}</h3><Legend /><ChapterBars chapters={chapters} lang={lang} onOpen={onOpenPage} /><p className="mute od-p od-tip">{t("Kliknutím na kapitolu ji otevřete.", "Click a chapter to open it.")}</p></section>
        <section className="cv-card"><h3 className="od-h">{t("Stavy stránek", "Page states")}</h3><StateBar states={states} onClick={onOpenView ? () => onOpenView("states") : undefined} />{onOpenView && <p className="mute od-p od-tip">{t("Stavy více stránek najednou nastavíte v záložce ", "Set the states of many pages at once in the ")}<button type="button" className="link" onClick={() => onOpenView("states")}>{t("Stavy", "States")}</button>{t(".", " tab.")}</p>}</section>
      </div>
    </div>
  );
}
