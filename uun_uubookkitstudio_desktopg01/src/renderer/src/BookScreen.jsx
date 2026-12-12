// The screen of one book (the layout of uuCourseKit Studio): the header with the book and ↓ Stáhnout, the tree of pages on the left
// (states, indent, hidden pages, right click = state), the page in the middle: its sections one under another as uuBookKit shows them.
// Editing sections (WYSIWYG / source), drag and drop in the tree and the agent come in phases 3 and 4.
import React from "react";
import { useState, useEffect, useCallback, useMemo, Utils } from "uu5g05";
import { call, on, lsiText, formatTs } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { StateDot, StateMenu, stateLabel } from "@uun/uustudio-ui/states.jsx";
import AccountButton from "@uun/uustudio-ui/AccountButton.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

const STEP = { book: t("kniha", "book"), structure: t("struktura", "structure"), pages: t("stránky", "pages"), write: t("ukládám", "saving"), done: t("hotovo", "done") };

export default function BookScreen({ project, account, onAccountChange, onBack }) {
  const dir = project.dir;
  const [book, setBook] = useState(null);
  const [current, setCurrent] = useState(null); // page code
  const [pulling, setPulling] = useState(null); // { step, done, total }
  const [menu, setMenu] = useState(null); // StateMenu at the mouse
  const [hist, setHist] = useState({ undo: null, redo: null });
  const [rev, setRev] = useState(0);
  const toast = useToast();

  const load = useCallback(() => call("book:open", dir).then((b) => { setBook(b); setCurrent((c) => c ?? b.pages[0]?.code ?? null); }, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => on("book:changed", (e) => { if (e.dir === dir) { load(); setRev((r) => r + 1); call("book:history", dir).then(setHist, () => {}); } }), [dir, load]);
  useEffect(() => on("pull:progress", (p) => { if (p.dir === dir) setPulling(p.step === "done" ? null : p); }), [dir]);

  const pull = useCallback(async () => {
    setPulling({ step: "book" });
    try {
      const r = await call("book:pull", dir);
      toast(t(`Kniha je stažená: ${r.counts.pages} stránek, ${r.counts.sections} sekcí.`, `The book is downloaded: ${r.counts.pages} pages, ${r.counts.sections} sections.`) + (r.localChangesKept ? t(` Vaše lokální změny (${r.localChangesKept}) jsou uložené ve verzi.`, ` Your local changes (${r.localChangesKept}) are kept in a version.`) : "") + (r.issues.length ? t(` ${r.issues.length} položek neodpovídá modelu.`, ` ${r.issues.length} items don’t match the model.`) : ""));
    } catch (e) { toast(e.message, { err: true }); }
    setPulling(null);
  }, [dir, toast]);
  useEffect(() => { if (project.autoPull) pull(); }, []);

  const mutate = async (op, ...args) => { try { const r = await call("book:mutate", dir, op, ...args); setHist({ undo: r.undo, redo: r.redo }); return r; } catch (e) { toast(e.message, { err: true }); return null; } };
  const travel = async (which) => { try { const r = await call(`book:${which}`, dir); setHist({ undo: r.undo, redo: r.redo }); } catch (e) { toast(e.message, { err: true }); } };
  useEffect(() => {
    const k = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? "")) return;
      e.preventDefault(); travel(e.shiftKey ? "redo" : "undo");
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [dir]);

  const lang = book?.book?.primaryLanguage ?? "en";
  const name = lsiText(book?.book?.name, lang) || project.name;
  const pulled = Boolean(book?.remote);
  const changes = book?.localChanges?.length ?? 0;
  const pageOf = useMemo(() => Object.fromEntries((book?.pages ?? []).map((p) => [p.code, p])), [book]);

  return (
    <div id="dash" className="cs with-tree">
      <section id="dash-pane">
        <header id="dash-top" className="drag">
          <button type="button" className="icon" title={t("Zpět na knihy", "Back to books")} aria-label={t("Zpět na knihy", "Back to books")} onClick={onBack}><Ico name="back" /></button>
          <h1 style={{ marginLeft: 8 }}>{name}</h1>
          <span className="grow" />
          <div className="dash-tools">
            <div className="tbgroup" role="group" aria-label={t("Úpravy", "Edits")}>
              <button type="button" disabled={!hist.undo} title={hist.undo ? t(`Zpět: ${hist.undo} (⌘Z)`, `Undo: ${hist.undo} (⌘Z)`) : t("Není co vrátit", "Nothing to undo")} onClick={() => travel("undo")}><Ico name="undo" /></button>
            </div>
            <div className="tbgroup" role="group" aria-label="uuBookKit">
              <button id="syncbtn" type="button" className={pulling ? "spin" : ""} disabled={Boolean(pulling) || !account?.signedIn} title={account?.signedIn ? t("Stáhnout aktuální stav knihy z uuBookKit", "Download the current state of the book from uuBookKit") : t("Nejdřív se přihlaste do Plus4U", "Sign in to Plus4U first")} onClick={pull}>
                <Ico name={pulling ? "sync" : "cloudDown"} /><span>{pulled ? t("Stáhnout", "Download") : t("Stáhnout knihu", "Download book")}</span>
              </button>
              <button type="button" className={`pubbtn${changes ? " has" : ""}`} disabled title={t("Publikace přijde ve fázi 6", "Publishing comes in phase 6")}><Ico name="cloudUp" /><span>{t("Publikovat", "Publish")}</span>{changes ? <span className="pubcount">{changes}</span> : null}</button>
            </div>
            <div id="acctgrp"><AccountButton account={account} onChange={onAccountChange} /></div>
          </div>
        </header>
        <div className="cs-body">
          <aside className="cs-tree" aria-label={t("Struktura knihy", "Book structure")}>
            <div className="cs-tree-head">
              <span className="ct-head">{t("Struktura knihy", "Book structure")}</span>
              {pulled && <button type="button" className="icon" title={t("Přidat stránku za vybranou", "Add a page after the selected one")} onClick={async () => { const r = await mutate("addPage", { after: current, lang }); if (r) setCurrent(r.result); }}><Ico name="plus" /></button>}
            </div>
            <div id="course-tree" role="tree">
              {!book ? <p className="mute" style={{ padding: "4px 10px" }}>{t("Načítám…", "Loading…")}</p> : !pulled ? <p className="mute" style={{ padding: "4px 10px" }}>{t("Strom se zobrazí po stažení knihy.", "The tree appears once the book is downloaded.")}</p> : book.pages.map((p) => (
                <button key={p.code} type="button" role="treeitem" aria-selected={p.code === current} className={`ct-row${p.code === current ? " on" : ""}${p.visible ? "" : " mute"}`} style={{ paddingLeft: 10 + p.indent * 14 }}
                  title={`${p.code} · ${stateLabel(p.state)}${p.visible ? "" : t(" · skrytá", " · hidden")}`}
                  onClick={() => setCurrent(p.code)}
                  onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, key: p.code, state: p.state, name: lsiText(p.name, lang), count: 0 }); }}
                  onKeyDown={(e) => { if (e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); mutate("indentPage", p.code, e.key === "ArrowRight" ? 1 : -1); } }}>
                  <StateDot state={p.state} />
                  <span className="ct-label">{lsiText(p.name, lang) || p.code}</span>
                  {!p.visible && <Ico name="hidden" />}
                  <span className="ct-n">{p.sections}</span>
                </button>
              ))}
            </div>
          </aside>
          <div id="dash-scroll"><div className="cv-main">
            <div className="cv-sub cv-row"><span className="grow">
              {pulled ? <>{t(`staženo ${formatTs(book.remote.pulledAt)}`, `downloaded ${formatTs(book.remote.pulledAt)}`)} · {book.pages.length} {t("stránek", "pages")}{changes ? <> · {t(`lokální změny: ${changes}`, `local changes: ${changes}`)}</> : null}</> : t("Kniha zatím není stažená.", "The book is not downloaded yet.")}
              {" · "}<a className="link" href={book?.project?.book?.url} target="_blank" rel="noreferrer">{t("otevřít v uuBookKit ↗", "open in uuBookKit ↗")}</a>
            </span></div>
            {pulling && <div className="cv-progress"><span className="st run" />{STEP[pulling.step] ?? pulling.step}{pulling.total ? ` ${pulling.done}/${pulling.total}` : ""}…</div>}
            {pulled && current && pageOf[current] && <PageView key={`${current}:${rev}`} dir={dir} code={current} lang={lang} />}
          </div></div>
        </div>
      </section>
      {menu && <StateMenu at={menu} onClose={() => setMenu(null)} onPick={(state) => { setMenu(null); mutate("setStates", [menu.key], state); }} />}
    </div>
  );
}

/** The page as uuBookKit shows it: the name, the perex, the sections; each section rendered from its uu5string, with who wrote it last. */
function PageView({ dir, code, lang }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { call("book:page", dir, code).then(setData, (e) => setErr(e.message)); }, [dir, code]);
  if (err) return <div className="cv-card cv-warn">{err}</div>;
  if (!data) return <p className="mute">{t("Načítám stránku…", "Loading the page…")}</p>;
  const { page, sections } = data;
  return (
    <article className="bk-page">
      <h2 className="bk-title"><StateDot state={page.state} size={10} /> {lsiText(page.name, lang) || page.code}</h2>
      {page.desc && page.desc.replace(/<uu5string\s*\/>/g, "").trim() && <div className="bk-desc"><Uu5 text={page.desc} /></div>}
      {sections.length === 0 && <p className="mute">{t("Stránka nemá žádné sekce.", "The page has no sections.")}</p>}
      {sections.map((s) => (
        <section key={s.code} className="bk-section" data-code={s.code}>
          <div className="bk-section-meta mute">{s.meta?.uuIdentityName ? t(`naposledy ${s.meta.uuIdentityName}`, `last by ${s.meta.uuIdentityName}`) : ""}{s.meta?.rev != null ? ` · rev ${s.meta.rev}` : ""}{s.meta?.locked ? t(` · zamknuto (${s.meta.locked.by})`, ` · locked (${s.meta.locked.by})`) : ""}</div>
          <Uu5 text={s.content} />
        </section>
      ))}
    </article>
  );
}

/**
 * A uu5string rendered by uu5g05 (the components are loaded by the uu5 loader). A component that fails (a parse error, or a uuBookKit
 * brick that needs the context of the book app, e.g. UuBookKit.References.Caption) shows the source of its section instead, and never
 * takes the window down.
 */
function Uu5({ text }) {
  let children;
  try { children = new Utils.Uu5String(text).toChildren(); } catch (e) { return <Source text={text} error={e} />; }
  return <SectionBoundary text={text}><div className="bk-uu5">{children}</div></SectionBoundary>;
}

function Source({ text, error }) {
  return (
    <div className="bk-fallback">
      <div className="mute">{t("Sekci se nepodařilo vykreslit, zobrazuji zdroj", "The section could not be rendered, showing its source")}: {String(error?.message ?? error)}</div>
      <pre className="bk-src">{text}</pre>
    </div>
  );
}

class SectionBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.warn("[section]", error?.message ?? error); }
  render() { return this.state.error ? <Source text={this.props.text} error={this.state.error} /> : this.props.children; }
}
