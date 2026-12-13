// The screen of one book (the layout of uuCourseKit Studio): the header with the book and ↓ Stáhnout, the tree of pages on the left
// (states, indent, hidden pages, right click = state), the page in the middle: its sections one under another as uuBookKit shows them.
// The page and its sections: PageView.jsx.
import React from "react";
import { useState, useEffect, useCallback, useMemo, useRef } from "uu5g05";
import { call, on, lsiText, formatTs } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { StateDot, StateMenu, stateLabel } from "@uun/uustudio-ui/states.jsx";
import AccountButton from "@uun/uustudio-ui/AccountButton.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import PageView from "./PageView.jsx";
import ChatPanel from "@uun/uustudio-ui/ChatPanel.jsx";
import PlanCanvas from "@uun/uustudio-ui/PlanCanvas.jsx";
import { useAgentAvailable } from "@uun/uustudio-ui/agentAvailability.js";
import { bookChatProfile } from "./chatProfile.js";
import { bookPlanModel } from "./BookPlanStructure.jsx";
import SourcesPanel from "./SourcesPanel.jsx";
import PublishPanel, { CommentsToBook } from "./PublishPanel.jsx";
import TranslationPanel from "./TranslationPanel.jsx";
import BookReader from "./BookReader.jsx";
import { useAnnotations, ReviewPanel, askText, isOpen } from "./Review.jsx";

const STEP = { comments: t("komentáře", "comments"), book: t("kniha", "book"), structure: t("struktura", "structure"), pages: t("stránky", "pages"), write: t("ukládám", "saving"), done: t("hotovo", "done") };

export default function BookScreen({ project, account, onAccountChange, onBack }) {
  const dir = project.dir;
  const [book, setBook] = useState(null);
  const [current, setCurrent] = useState(null); // page code
  const [pulling, setPulling] = useState(null); // { step, done, total }
  const [menu, setMenu] = useState(null); // StateMenu at the mouse
  const [hist, setHist] = useState({ undo: null, redo: null });
  const [rev, setRev] = useState(0);
  const toast = useToast();
  const [view, setView] = useState("page"); // page | sources | review | publish | translation
  const [reading, setReading] = useState(null); // { start } while the book is read over the whole window
  const [editLang, setEditLang] = useState(() => { try { return localStorage.getItem(`bkstudio.lang:${dir}`); } catch { return null; } });
  const ann = useAnnotations(dir);
  const [focus, setFocus] = useState(null); // { id, n }: an annotation to show on the page
  const [sendReq, setSendReq] = useState(null); // a message for the chat (an annotation for the agent, a language review)
  const openByPage = useMemo(() => ann.items.filter(isOpen).reduce((m, a) => { m[a.page] = (m[a.page] ?? 0) + 1; return m; }, {}), [ann.items]);
  const agentsNow = useAgentAvailable();
  const hasAgent = Boolean(agentsNow?.any);
  const [chatOpen, setChatOpen] = useState(() => { try { return localStorage.getItem("bkstudio.chat") !== "0"; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem("bkstudio.chat", chatOpen ? "1" : "0"); } catch { /* per viewer */ } }, [chatOpen]);
  const [planHandle, setPlanHandle] = useState(null); // the plan of the agent open over the canvas (ChatPanel owns it)
  const [planReq, setPlanReq] = useState(null);
  const [waiting, setWaiting] = useState(null); // a proposed plan waiting for the author
  const refreshPlans = useCallback(() => call("agent:plans", dir).then((l) => setWaiting(l.find((p) => p.state === "proposed") ?? null), () => {}), [dir]);
  useEffect(() => { refreshPlans(); }, [refreshPlans]);

  const load = useCallback(() => call("book:open", dir).then((b) => { setBook(b); setCurrent((c) => c ?? b.pages[0]?.code ?? null); }, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load]);
  // an edit made in this window only refreshes the tree (the open editors keep their state); undo, a pull or the agent re-open the page
  useEffect(() => on("book:changed", (e) => { if (e.dir === dir) { load(); if (e.origin !== "edit") setRev((r) => r + 1); call("book:history", dir).then(setHist, () => {}); } }), [dir, load]);
  useEffect(() => on("pull:progress", (p) => { if (p.dir === dir) setPulling(p.step === "done" ? null : p); }), [dir]);

  const pull = useCallback(async () => {
    setPulling({ step: "book" });
    try {
      const r = await call("book:pull", dir);
      toast(t(`Kniha je stažená: ${r.counts.pages} stránek, ${r.counts.sections} sekcí.`, `The book is downloaded: ${r.counts.pages} pages, ${r.counts.sections} sections.`) + (r.comments?.added ? t(` Nové komentáře z uuBookKit: ${r.comments.added}.`, ` New comments from uuBookKit: ${r.comments.added}.`) : "") + (r.commentsError ? t(` Komentáře se nepodařilo načíst: ${r.commentsError}`, ` Comments could not be loaded: ${r.commentsError}`) : "") + (r.localChangesKept ? t(` Vaše lokální změny (${r.localChangesKept}) jsou uložené ve verzi.`, ` Your local changes (${r.localChangesKept}) are kept in a version.`) : "") + (r.issues.length ? t(` ${r.issues.length} položek neodpovídá modelu.`, ` ${r.issues.length} items don’t match the model.`) : ""));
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

  const languages = book?.book?.languages ?? [];
  // the editing language: the editors, the preview and the agent work in it (the primary language unless the author picks another)
  const lang = editLang && languages.includes(editLang) ? editLang : book?.book?.primaryLanguage ?? languages[0] ?? "en";
  const pickLang = (l) => { setEditLang(l); try { localStorage.setItem(`bkstudio.lang:${dir}`, l); } catch { /* per viewer */ } };
  const name = lsiText(book?.book?.name, lang) || project.name;
  const pulled = Boolean(book?.remote);
  const changes = book?.localChanges?.length ?? 0;
  const pageOf = useMemo(() => Object.fromEntries((book?.pages ?? []).map((p) => [p.code, p])), [book]);

  // selection (⌘ click adds, ⇧ click a range) and drag & drop: the upper / lower half of a row says where the page goes, moving the
  // mouse left or right while dragging how deep; it takes the pages under it along
  const [sel, setSel] = useState(new Set());
  const anchor = useRef(null);
  useEffect(() => { if (current && !sel.has(current)) setSel(new Set([current])); }, [current]);
  const pick = (code, j, e) => {
    if (e.metaKey || e.ctrlKey) { setSel((x) => { const n = new Set(x); n.has(code) ? n.delete(code) : n.add(code); return n; }); anchor.current = j; return; }
    if (e.shiftKey && anchor.current != null) { const [a, b] = [Math.min(anchor.current, j), Math.max(anchor.current, j)]; setSel(new Set(book.pages.slice(a, b + 1).map((p) => p.code))); return; }
    anchor.current = j; setSel(new Set([code])); setCurrent(code);
  };
  const [drag, setDrag] = useState(null);
  const [drop, setDrop] = useState(null);
  const subtreeEnd = (j) => { const ps = book.pages; let k = j + 1; while (k < ps.length && ps[k].indent > ps[j].indent) k++; return k; };
  const dropAt = (e, j) => {
    const ps = book.pages, from = drag.from, end = subtreeEnd(from);
    const r = e.currentTarget.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
    let pos = after ? j + 1 : j; // a position in the whole list
    if (pos > from && pos < end) return null; // into itself
    const prev = ps[pos - 1 >= from && pos - 1 < end ? from - 1 : pos - 1];
    // the depth: as it was, moved by how far the mouse went left or right since the drag started
    const indent = Math.max(0, Math.min(ps[from].indent + Math.round((e.clientX - drag.x) / 20), prev ? prev.indent + 1 : 0, 5));
    const index = pos > from ? pos - (end - from) : pos;
    if (index === from && indent === ps[from].indent) return null;
    return { row: j, after, index, indent };
  };
  const selected = [...sel].filter((c) => pageOf[c]);
  // what the agent is told the author has open
  const context = view === "sources" ? "the materials of the book" : view === "review" ? "the list of review annotations of the book" : view === "translation" ? "the translation overview of the book (languages, what is translated)" : current && pageOf[current] ? `the page ${current} „${lsiText(pageOf[current].name, lang)}“${selected.length > 1 ? ` (selected pages: ${selected.join(", ")})` : ""}` : "";
  const withChat = chatOpen && pulled && hasAgent;
  // an annotation for the agent: it answers in the thread (and may change the text)
  const askAgent = hasAgent ? (a, pageName, question) => {
    setChatOpen(true);
    const quote = a.anchor?.exact ?? a.lastAnchor?.exact ?? "";
    setSendReq({ n: Date.now(), text: askText(a, pageName, question), display: `@agent · „${quote.slice(0, 80)}${quote.length > 80 ? "…" : ""}“${question ? ` — ${question}` : ""}` });
  } : null;
  const languageReview = (code, pageName) => {
    setChatOpen(true);
    setSendReq({ n: Date.now(), text: `Do a language review of the page ${code} „${pageName}“: spelling, grammar, punctuation, style, terminology and consistency with the rules of the book. Read it with page_get (text: true). Do NOT change the sections: add one suggestion per finding with annotation_add (kind suggestion, quote = the exact wrong text, replacement = the corrected text, body = a short reason in the author's language). Skip findings that are already open suggestions (annotations_list). At the end say how many suggestions you added.`, display: t(`Jazyková kontrola stránky „${pageName}“`, `Language review of the page “${pageName}”`) });
  };
  const translate = ({ lang: to, from, pages }) => {
    setChatOpen(true);
    const list = pages.map((p) => `${p.code} „${p.name}“ (${p.status})`).join(", ");
    setSendReq({ n: Date.now(), text: `Translate ${pages.length === 1 ? "the page" : `these ${pages.length} pages`} from ${from} into ${to} inside the book (Lsi): ${list}. For each page: translation_status (lang ${to}, page) → for every section that is missing or stale translation_get and translation_set block by block; translate the page name with page_name_set and the perex (code "desc") when it is missing. Follow glossary_get and the rules; keep the structure, components, links, codes and pictures exactly as in the source; do not change ${from}. ${pages.length > 3 ? "Work page by page and say after each how far you are. " : ""}At the end list what you translated and terms worth adding to the glossary.`, display: t(`Překlad do ${to}: ${pages.length === 1 ? `„${pages[0].name}“` : `${pages.length} stránek`}`, `Translation into ${to}: ${pages.length === 1 ? `“${pages[0].name}”` : `${pages.length} pages`}`) });
  };
  /** The language review of many pages: the agent in the chat, page by page, suggestions only. */
  const bookReview = (scope) => {
    const list = (book?.pages ?? []).filter((p) => scope === "all" || !ann.reviewed?.[p.code]).filter((p) => p.sections > 0);
    if (!list.length) return;
    setChatOpen(true);
    setSendReq({ n: Date.now(), text: `Do a language review of ${list.length} pages of the book, one page at a time, in this order: ${list.map((p) => `${p.code} „${lsiText(p.name, lang) || p.code}“`).join(", ")}. For each page: page_get (text: true), then one annotation_add (kind suggestion, quote = the exact wrong text, replacement = the corrected text, body = a short reason in the author's language) per finding: spelling, grammar, punctuation, style, terminology (glossary_get) and consistency with the rules of the book. Do NOT change the sections. Skip findings that are already open suggestions (annotations_list). After every page say in one line how many suggestions it got; at the end give the totals and the pages with the most findings.`, display: t(`Jazyková kontrola knihy (${list.length} stránek)`, `Language review of the book (${list.length} pages)`) });
  };
  const review = { items: ann.items, labels: ann.labels, reviewed: ann.reviewed, focus, onAsk: askAgent, onLanguageReview: languageReview };

  return (
    <div id="dash" className={`cs with-tree${withChat ? " with-chat" : ""}`}>
      {reading && <BookReader dir={dir} book={book} lang={lang} start={reading.start} review={review} onClose={(c) => { setReading(null); if (c && pageOf[c]) setCurrent(c); }} onEdit={(c) => { setReading(null); setCurrent(c); setView("page"); }} />}
      {withChat && <ChatPanel profile={bookChatProfile} onPlan={setPlanHandle} onPlansChanged={refreshPlans} openPlanRequest={planReq} sendRequest={sendReq} dir={dir} context={context} lang={lang} onClose={() => setChatOpen(false)} onOpenSources={() => { planHandle?.close(); setView("sources"); }} onOpenHistory={() => planHandle?.close()} />}
      <section id="dash-pane">
        <header id="dash-top" className="drag">
          <button type="button" className="icon" title={t("Zpět na knihy", "Back to books")} aria-label={t("Zpět na knihy", "Back to books")} onClick={onBack}><Ico name="back" /></button>
          <h1 style={{ marginLeft: 8 }}>{name}</h1>
          <span className="grow" />
          <div className="dash-tools">
            {waiting && !planHandle && <button type="button" className="secondary" onClick={() => { setChatOpen(true); setPlanReq({ chatId: waiting.chatId, index: waiting.index, n: Date.now() }); }}><Ico name="list" /><span>{t("Plán čeká na schválení", "A plan is waiting")}</span></button>}
            <div className="tbgroup" role="group" aria-label={t("Pohled", "View")}>
              <button type="button" className={view === "page" ? "on" : ""} aria-pressed={view === "page"} onClick={() => setView("page")}><Ico name="file" /><span>{t("Stránka", "Page")}</span></button>
              <button type="button" className={view === "review" ? "on" : ""} aria-pressed={view === "review"} onClick={() => setView("review")}><Ico name="comment" /><span>{t("Revize", "Review")}</span>{ann.items.some(isOpen) ? <span className="pubcount">{ann.items.filter(isOpen).length}</span> : null}</button>
              <button type="button" className={view === "translation" ? "on" : ""} aria-pressed={view === "translation"} onClick={() => setView("translation")}><Ico name="book" /><span>{t("Překlad", "Translation")}</span></button>
              <button type="button" className={view === "sources" ? "on" : ""} aria-pressed={view === "sources"} onClick={() => setView("sources")}><Ico name="layers" /><span>{t("Podklady", "Materials")}</span></button>
            </div>
            {pulled && <button type="button" className="secondary" title={t("Číst a revidovat knihu přes celé okno (←/→ stránky, B záložka, R zrevidováno a další)", "Read and review the book over the whole window (←/→ pages, B bookmark, R reviewed and next)")} onClick={() => setReading({ start: current })}><Ico name="eye" /><span>{t("Číst", "Read")}</span></button>}
            {languages.length > 1 && <select className="langpick" value={lang} onChange={(e) => pickLang(e.target.value)} title={t("Jazyk úprav: v něm se stránky zobrazují, upravují a v něm píše agent", "Editing language: pages are shown and edited in it, and the agent writes in it")} aria-label={t("Jazyk úprav", "Editing language")}>{languages.map((l) => <option key={l} value={l}>{l.toUpperCase()}{l === book?.book?.primaryLanguage ? " ★" : ""}</option>)}</select>}
            {!withChat && agentsNow && pulled && <button type="button" disabled={!hasAgent} title={hasAgent ? t("Zobrazit agenta", "Show agent") : t("Agent není k dispozici: nainstalujte a přihlaste Claude Code nebo Codex", "No agent available: install and sign in to Claude Code or Codex")} onClick={() => setChatOpen(true)}><Ico name="sparkle" /><span>Agent</span></button>}
            <div className="tbgroup" role="group" aria-label={t("Úpravy", "Edits")}>
              <button type="button" disabled={!hist.undo} title={hist.undo ? t(`Zpět: ${hist.undo} (⌘Z)`, `Undo: ${hist.undo} (⌘Z)`) : t("Není co vrátit", "Nothing to undo")} onClick={() => travel("undo")}><Ico name="undo" /></button>
            </div>
            <div className="tbgroup" role="group" aria-label="uuBookKit">
              <button id="syncbtn" type="button" className={pulling ? "spin" : ""} disabled={Boolean(pulling) || !account?.signedIn} title={account?.signedIn ? t("Stáhnout aktuální stav knihy z uuBookKit", "Download the current state of the book from uuBookKit") : t("Nejdřív se přihlaste do Plus4U", "Sign in to Plus4U first")} onClick={pull}>
                <Ico name={pulling ? "sync" : "cloudDown"} /><span>{pulled ? t("Stáhnout", "Download") : t("Stáhnout knihu", "Download book")}</span>
              </button>
              <button type="button" className={`pubbtn${changes ? " has" : ""}${view === "publish" ? " on" : ""}`} disabled={!pulled || Boolean(pulling) || !account?.signedIn} title={!account?.signedIn ? t("Nejdřív se přihlaste do Plus4U", "Sign in to Plus4U first") : changes ? t(`Porovnat s uuBookKit a publikovat lokální změny (${changes})`, `Compare with uuBookKit and publish the local changes (${changes})`) : t("Porovnat s uuBookKit", "Compare with uuBookKit")} onClick={() => setView("publish")}><Ico name="cloudUp" /><span>{t("Publikovat", "Publish")}</span>{changes ? <span className="pubcount">{changes}</span> : null}</button>
            </div>
            <div id="acctgrp"><AccountButton account={account} onChange={onAccountChange} /></div>
          </div>
        </header>
        <div className="cs-body">
          {planHandle && <PlanCanvas handle={planHandle} model={bookPlanModel} />}
          <aside className="cs-tree" aria-label={t("Struktura knihy", "Book structure")}>
            <div className="cs-tree-head">
              <span className="ct-head">{t("Struktura knihy", "Book structure")}</span>
              {pulled && <button type="button" className="icon" title={t("Přidat stránku za vybranou", "Add a page after the selected one")} onClick={async () => { const r = await mutate("addPage", { after: current, lang }); if (r) setCurrent(r.result); }}><Ico name="plus" /></button>}
            </div>
            <div id="course-tree" role="tree">
              {!book ? <p className="mute" style={{ padding: "4px 10px" }}>{t("Načítám…", "Loading…")}</p> : !pulled ? <p className="mute" style={{ padding: "4px 10px" }}>{t("Strom se zobrazí po stažení knihy.", "The tree appears once the book is downloaded.")}</p> : book.pages.map((p, j) => (
                <button key={p.code} type="button" role="treeitem" aria-selected={sel.has(p.code)} draggable
                  className={`ct-row${p.code === current ? " on" : ""}${sel.has(p.code) && sel.size > 1 ? " sel" : ""}${p.visible ? "" : " mute"}${drag?.code === p.code ? " dragging" : ""}`} style={{ paddingLeft: 10 + p.indent * 14 }}
                  title={`${p.code} · ${stateLabel(p.state)}${p.visible ? "" : t(" · skrytá", " · hidden")}`}
                  onClick={(e) => { pick(p.code, j, e); setView("page"); }}
                  onContextMenu={(e) => { e.preventDefault(); const codes = sel.has(p.code) ? [...sel] : [p.code]; if (!sel.has(p.code)) setSel(new Set([p.code])); setMenu({ x: e.clientX, y: e.clientY, key: p.code, codes, state: p.state, name: codes.length > 1 ? t(`${codes.length} stránek`, `${codes.length} pages`) : lsiText(p.name, lang), count: codes.length > 1 ? codes.length : 0 }); }}
                  onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.code); setDrag({ code: p.code, from: j, x: e.clientX }); }}
                  onDragEnd={() => { setDrag(null); setDrop(null); }}
                  onDragOver={(e) => { if (!drag) return; const d = dropAt(e, j); if (d) { e.preventDefault(); setDrop(d); } else setDrop(null); }}
                  onDrop={(e) => { e.preventDefault(); const d = drop; setDrag(null); setDrop(null); if (d) mutate("movePage", drag.code, { index: d.index, indent: d.indent }); }}
                  onKeyDown={(e) => { if (e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); mutate("indentPage", p.code, e.key === "ArrowRight" ? 1 : -1); } }}>
                  {drop?.row === j && <span className={`ct-drop ${drop.after ? "after" : "before"}`} style={{ left: 10 + drop.indent * 14 }} />}
                  <StateDot state={p.state} />
                  <span className="ct-label">{lsiText(p.name, lang) || p.code}</span>
                  {!p.visible && <Ico name="hidden" />}
                  {ann.reviewed?.[p.code] && <span className="ct-reviewed" title={t("Zrevidováno", "Reviewed")}><Ico name="check" /></span>}
                  {openByPage[p.code] ? <span className="ct-ann" title={t(`Otevřené komentáře: ${openByPage[p.code]}`, `Open comments: ${openByPage[p.code]}`)}>{openByPage[p.code]}</span> : <span className="ct-n">{p.sections}</span>}
                </button>
              ))}
            </div>
            {selected.length > 1 && (
              <div className="ct-selbar" role="toolbar" aria-label={t("Vybrané stránky", "Selected pages")}>
                <span>{t(`${selected.length} stránek`, `${selected.length} pages`)}</span>
                <span className="grow" />
                <button type="button" className="link" title={t("Stav vybraných stránek", "State of the selected pages")} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.top - 8, key: selected[0], codes: selected, state: pageOf[selected[0]].state, name: t(`${selected.length} stránek`, `${selected.length} pages`), count: selected.length }); }}>{t("Stav…", "State…")}</button>
                <button type="button" className="link" onClick={() => mutate("setVisible", selected, false)}>{t("Skrýt", "Hide")}</button>
                <button type="button" className="link" onClick={() => mutate("setVisible", selected, true)}>{t("Zobrazit", "Show")}</button>
                <button type="button" className="icon" title={t("Zrušit výběr", "Clear the selection")} onClick={() => setSel(new Set(current ? [current] : []))}><Ico name="cross" /></button>
              </div>
            )}
          </aside>
          <div id="dash-scroll"><div className="cv-main">
            <div className="cv-sub cv-row"><span className="grow">
              {pulled ? <>{t(`staženo ${formatTs(book.remote.pulledAt)}`, `downloaded ${formatTs(book.remote.pulledAt)}`)} · {book.pages.length} {t("stránek", "pages")}{changes ? <> · {t(`lokální změny: ${changes}`, `local changes: ${changes}`)}</> : null}</> : t("Kniha zatím není stažená.", "The book is not downloaded yet.")}
              {" · "}<a className="link" href={book?.project?.book?.url} target="_blank" rel="noreferrer">{t("otevřít v uuBookKit ↗", "open in uuBookKit ↗")}</a>
            </span></div>
            {pulling && <div className="cv-progress"><span className="st run" />{STEP[pulling.step] ?? pulling.step}{pulling.total ? ` ${pulling.done}/${pulling.total}` : ""}…</div>}
            {view === "translation" ? <TranslationPanel dir={dir} signedIn={Boolean(account?.signedIn)} mutate={mutate} onTranslate={hasAgent ? translate : null} onOpenPage={(c) => { setCurrent(c); setView("page"); }} /> : view === "publish" ? <PublishPanel key={`pub:${dir}`} dir={dir} lang={lang} onOpenPage={(c) => { if (pageOf[c]) { setCurrent(c); setView("page"); } }} onDone={(r) => { load(); setRev((x) => x + 1); if (r.remap && current && r.remap[current]) setCurrent(r.remap[current]); }} /> : view === "review" ? <><CommentsToBook dir={dir} signedIn={Boolean(account?.signedIn)} /><ReviewPanel ann={ann} pages={book?.pages ?? []} lang={lang} onBookReview={hasAgent ? bookReview : null} onOpen={(c, id) => { setCurrent(c); setView("page"); if (id) setFocus({ id, n: Date.now() }); }} /></> : view === "sources" ? <SourcesPanel dir={dir} pages={book?.pages ?? []} lang={lang} onOpenPage={(c) => { setCurrent(c); setView("page"); }} /> : pulled && current && pageOf[current] && <PageView key={`${current}:${rev}`} dir={dir} code={current} lang={lang} book={book} mutate={mutate} review={review} />}
          </div></div>
        </div>
      </section>
      {menu && <StateMenu at={menu} onClose={() => setMenu(null)} onPick={(state) => { setMenu(null); mutate("setStates", menu.codes ?? [menu.key], state); }} />}
    </div>
  );
}
