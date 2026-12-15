// The book as it is, drawn like the structure view of uuCourseKit Studio: chapters (pages at indent 0) as blocks, the pages under them as
// cards and the deeper pages listed in their card. Each page shows its state, its sections and whether it is hidden; a click opens it.
// Simple edits of the structure go through `mutate` (book:mutate): indent / outdent, move up / down, hide / show, a new page after it.
import React from "react";
import { useMemo } from "uu5g05";
import { lsiText } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { StateDot, stateLabel } from "@uun/uustudio-ui/states.jsx";
import { t as tr, plural } from "@uun/uustudio-ui/i18n.js";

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

/** The tools of one page (shown on hover, as the comment bubble of Course Studio). */
function Tools({ rows, r, mutate, lang }) {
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
    </span>
  );
}

/** The name of a page as a link with its state and hidden mark. */
function PageLink({ r, lang, onOpenPage }) {
  const name = lsiText(r.name, lang) || r.code;
  return (
    <>
      <StateDot state={r.state} />
      <button type="button" className={`link bsv-name${r.visible ? "" : " mute"}`} title={`${tr("Otevřít stránku", "Open the page")} · ${stateLabel(r.state ?? "initial")}${r.visible ? "" : tr(" · skrytá", " · hidden")}`} onClick={() => onOpenPage(r.code)}>{name}</button>
      {!r.visible && <span className="bsv-hidden" title={tr("Skrytá stránka", "Hidden page")}><Ico name="hidden" /></span>}
    </>
  );
}

const keys = (mutate, r) => (e) => {
  if (e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); e.stopPropagation(); mutate("indentPage", r.code, e.key === "ArrowRight" ? 1 : -1); }
};

/** A page at indent 1 as a card, with the pages under it listed inside. */
function PageCard({ rows, r, lang, mutate, onOpenPage }) {
  const under = rows.slice(r.i + 1, r.i + r.n);
  const sections = [r, ...under].reduce((a, x) => a + (x.sections ?? 0), 0);
  return (
    <article className={`pv-lesson bsv-card${r.visible ? "" : " bsv-off"}`} id={`bsv-${r.code}`} onKeyDown={keys(mutate, r)}>
      <header>
        <span className="pv-num">{r.num}</span>
        <h4><PageLink r={r} lang={lang} onOpenPage={onOpenPage} /></h4>
      </header>
      {under.length > 0 && (
        <ul className="pv-items">
          {under.map((x) => (
            <li key={x.code} className={x.visible ? "" : "bsv-off"} style={{ paddingLeft: ((x.indent ?? 2) - 2) * 16 }} onKeyDown={keys(mutate, x)}>
              <span className="pv-t">{x.num}</span>
              <span className="pv-in bsv-in"><PageLink r={x} lang={lang} onOpenPage={onOpenPage} /><small>{plural(x.sections ?? 0, ...SECTIONS)}</small></span>
              <Tools rows={rows} r={x} mutate={mutate} lang={lang} />
            </li>
          ))}
        </ul>
      )}
      <footer className="mute bsv-foot">
        <span>{[plural(r.sections ?? 0, ...SECTIONS), under.length && plural(under.length, ...SUBPAGES), under.length && tr(`celkem ${plural(sections, ...SECTIONS)}`, `${plural(sections, ...SECTIONS)} in all`)].filter(Boolean).join(" · ")}</span>
        {/* the tools in the footer: the name of the page has the whole width of the card */}
        <Tools rows={rows} r={r} mutate={mutate} lang={lang} />
      </footer>
    </article>
  );
}

/** `book` = book:open; `mutate(op, ...args)` = book:mutate (null on failure); `onOpenPage(code)` opens a page. */
export default function BookStructureView({ book, lang, mutate, onOpenPage }) {
  const rows = useMemo(() => outline(book?.pages ?? []), [book]);
  const chapters = rows.filter((r) => (r.indent ?? 0) === 0);
  const hidden = rows.filter((r) => !r.visible).length;
  const sections = rows.reduce((a, r) => a + (r.sections ?? 0), 0);
  const addChapter = async () => { const r = await mutate("addPage", { after: chapters.at(-1)?.code ?? null, lang }); if (r?.result) onOpenPage(r.result); };
  return (
    <div className="sv bsv">
      <div className="sv-bar">
        <span className="mute">
          {rows.length
            ? <>{plural(chapters.length, ["kapitola", "kapitoly", "kapitol"], ["chapter", "chapters"])} · {plural(rows.length, ["stránka", "stránky", "stránek"], ["page", "pages"])} · {plural(sections, ...SECTIONS)}{hidden ? <> · {tr(`skryté: ${hidden}`, `hidden: ${hidden}`)}</> : null}. {tr("Šipkami u stránky ji posunete nebo zanoříte (také Alt+← / Alt+→), okem skryjete.", "Use the arrows next to a page to move or nest it (also Alt+← / Alt+→), the eye to hide it.")}</>
            : tr("Kniha zatím nemá žádné stránky.", "The book has no pages yet.")}
        </span>
        <span className="grow" />
        <button type="button" onClick={addChapter}><Ico name="plus" />{tr("Nová kapitola", "New chapter")}</button>
      </div>
      <div className="pvw">
        {chapters.map((c) => {
          const kids = rows.slice(c.i + 1, c.i + c.n).filter((r) => r.indent === 1);
          return (
            <section key={c.code} className={`pv-block${c.visible ? "" : " bsv-off"}`} id={`bsv-${c.code}`}>
              <div className="sv-head pv-bh" onKeyDown={keys(mutate, c)}>
                <span className="pv-bk">{tr(`Kapitola ${c.num}`, `Chapter ${c.num}`)}</span>
                <PageLink r={c} lang={lang} onOpenPage={onOpenPage} />
                <span className="mute bsv-count">{[plural(c.sections ?? 0, ...SECTIONS), kids.length && plural(c.n - 1, ...SUBPAGES)].filter(Boolean).join(" · ")}</span>
                <Tools rows={rows} r={c} mutate={mutate} lang={lang} />
              </div>
              <div className="pv-grid">
                {kids.map((r) => <PageCard key={r.code} rows={rows} r={r} lang={lang} mutate={mutate} onOpenPage={onOpenPage} />)}
                {!kids.length && <div className="pv-empty mute">{tr("Kapitola nemá podstránky", "This chapter has no subpages")}</div>}
              </div>
            </section>
          );
        })}
        {!rows.length && <div className="pv-empty mute">{tr("Kniha zatím nemá strukturu. Přidejte první kapitolu, nebo požádejte agenta v režimu Plán o návrh.", "The book has no structure yet. Add the first chapter, or ask the agent in Plan mode to propose one.")}</div>}
      </div>
    </div>
  );
}
