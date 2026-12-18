// Preview and review of the book over the whole window, as the preview of uuCourseKit Studio: the overview of the book (its logo,
// name and description, the bookmarks, the chapters with their pages), a page as the reader meets it (← / → between pages, Esc one
// level up) and, in the Review mode, a panel where the author marks the page as reviewed (R = reviewed and next), opens the editor
// and comments on the selected text. Bookmarks (B) mark pages to come back to, in both modes; they stay in this computer, per book.
import React from "react";
import { useState, useEffect, useRef, useCallback, useMemo } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { Shown, Paper, pageInBookKit, PageLink } from "./PageView.jsx";
import { hasText } from "./textBlocks.js";
import { BookRefsScope } from "./BookRefsUi.jsx";
import { ReviewLayer, isOpen } from "./Review.jsx";
import { CommentBox } from "./BookComment.jsx";
import { useNotes, notesList } from "./bookNotes.js";

const bookmarksKey = (dir) => `bkstudio.bookmarks:${dir}`;
const placeKey = (dir) => `bkstudio.readAt:${dir}`;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* per viewer */ } };

function Progress({ ok, all, changed = 0, open = 0, small }) {
  if (!all) return null;
  return (
    <span className={`cp-prog${small ? " small" : ""}`} title={t(`Zrevidováno ${ok} z ${all}${changed ? `, ${changed} změněno po revizi` : ""}`, `Reviewed ${ok} of ${all}${changed ? `, ${changed} changed after review` : ""}`)}>
      <i style={{ "--p": `${(100 * ok) / all}%` }} /><span>{ok}/{all}</span>{open > 0 && <b className="cp-nc">💬 {open}</b>}
    </span>
  );
}

const BookmarkIco = ({ on }) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" fill={on ? "currentColor" : "none"} /></svg>;

/** `start` = the page to open (null: the overview); `onClose(code)`, `onEdit(code)` opens the page in the editor. */
export default function BookReader({ dir, book, lang, languages = [], onLang, start, review, onClose, onEdit }) {
  const toast = useToast();
  const pages = book?.pages ?? [];
  const [code, setCode] = useState(() => start ?? null); // null: the overview of the book
  const [mode, setMode] = useState(() => (review ? load("bkstudio.readMode", "view") : "view"));
  const [marks, setMarks] = useState(() => load(bookmarksKey(dir), []));
  const [logo, setLogo] = useState(null);
  const [data, setData] = useState(null);
  const pageRef = useRef(null), bodyRef = useRef(null);
  const ref = book?.project?.book ?? {};
  const img = { baseUri: ref.baseUri, awid: ref.awid };
  const fallback = book?.book?.primaryLanguage;

  useEffect(() => save("bkstudio.readMode", mode), [mode]);
  useEffect(() => save(bookmarksKey(dir), marks), [dir, marks]);
  useEffect(() => { if (code) save(placeKey(dir), { code }); }, [dir, code]);
  useEffect(() => { call("projects:logo", dir).then(setLogo, () => {}); }, [dir]);
  const reload = useCallback(() => { if (!code) { setData(null); return; } call("book:page", dir, code).then(setData, (e) => { setData(null); toast(e.message, { err: true }); }); }, [dir, code]);
  useEffect(() => { setData(null); reload(); bodyRef.current?.scrollTo?.(0, 0); }, [reload]);

  // a link to a page (a table of contents, GoToPageLink) opens it here in the reader
  const openInReader = useCallback((c) => { if (pages.some((p) => p.code === c)) setCode(c); }, [pages]);
  const at = pages.findIndex((p) => p.code === code);
  const go = (d) => { const p = pages[at + d]; if (p) setCode(p.code); };
  const marked = Boolean(code) && marks.some((m) => m.code === code);
  const toggleMark = () => { if (code) setMarks(marked ? marks.filter((m) => m.code !== code) : [...marks, { code, at: new Date().toISOString() }]); };
  const reviewed = code ? review?.reviewed?.[code] : null;
  // the mark as the main process counts it (the text in the primary language): "checked", or "changed" when the page changed since
  const rvOf = (c) => (review?.state ? review.state(c) : review?.reviewed?.[c] ? "checked" : null);
  const fresh = Boolean(code && rvOf(code) === "checked");
  const notes = useNotes(dir); // the comments for the agent (a comment on the whole page here, as on the lesson in uuCourseKit Studio)
  const markReviewed = async (ok) => { try { await call("annotations:reviewed", dir, code, ok); } catch (e) { toast(e.message, { err: true }); } };
  const okAndNext = async () => { if (!code) return; if (!fresh) await markReviewed(true); go(1); };
  const nameOf = (p) => lsiText(p?.name, lang) || lsiText(p?.name, fallback) || p?.code;
  const openOf = (c) => (review?.items ?? []).filter((a) => a.page === c && isOpen(a)).length;
  const doneOf = (list) => list.filter((p) => rvOf(p.code) === "checked").length;
  const changedOf = (list) => list.filter((p) => rvOf(p.code) === "changed").length;
  const openAll = (review?.items ?? []).filter(isOpen).length;

  // the chapters: a page without indent and the pages under it
  const chapters = useMemo(() => {
    const out = [];
    for (const p of pages) { if (!out.length || (p.indent ?? 0) === 0) out.push({ head: p, pages: [] }); else out.at(-1).pages.push(p); }
    return out;
  }, [pages]);
  const chapterOf = (c) => chapters.find((ch) => ch.head.code === c || ch.pages.some((p) => p.code === c));

  useEffect(() => {
    const k = (e) => {
      if (e.target.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("[aria-modal=true]")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") { e.stopPropagation(); if (code) setCode(null); else onClose(null); }
      else if (code && e.key === "ArrowRight") go(1);
      else if (code && e.key === "ArrowLeft") go(-1);
      else if (code && e.key.toLowerCase() === "b") toggleMark();
      else if (code && mode === "review" && e.key.toLowerCase() === "r") okAndNext();
      else if (code && mode === "review" && e.key.toLowerCase() === "c") document.querySelector(".br-side .cp-review textarea")?.focus();
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  });

  const bookName = lsiText(book?.book?.name, lang) || lsiText(book?.book?.name, fallback) || book?.project?.name;
  const page = data?.page;
  const bookKitUrl = code && data ? pageInBookKit(book, data.meta, code) : null;
  const chapter = code ? chapterOf(code) : null;
  const crumbs = (
    <nav className="cp-crumbs" aria-label={t("Kde jste", "You are here")}>
      <button type="button" onClick={() => setCode(null)}>{t("Přehled knihy", "Book overview")}</button>
      {chapter && chapter.head.code !== code && <><span>›</span><button type="button" onClick={() => setCode(chapter.head.code)}>{nameOf(chapter.head)}</button></>}
      {code && <><span>›</span><b>{nameOf(pages[at])}</b></>}
    </nav>
  );
  const PageTile = ({ p }) => (
    <button type="button" className={`br-item${mode === "review" && rvOf(p.code) ? (rvOf(p.code) === "checked" ? " done" : " changed") : ""}`} onClick={() => setCode(p.code)}>
      <span className="grow">{nameOf(p)}</span>
      {marks.some((m) => m.code === p.code) && <span className="br-mk" title={t("Záložka", "Bookmark")}><BookmarkIco on /></span>}
      {mode === "review" && openOf(p.code) > 0 && <b className="cp-nc">💬 {openOf(p.code)}</b>}
      {mode === "review" && rvOf(p.code) === "checked" && <span className="br-ok" title={t("Zrevidováno", "Reviewed")}>✓</span>}
      {mode === "review" && rvOf(p.code) === "changed" && <span className="br-ok changed" title={t("Změněno po revizi: projděte znovu", "Changed after review: check again")}>⚠</span>}
    </button>
  );

  return (
    <BookRefsScope page={code} openPage={openInReader}>
    <section id="bookreader" className={`mode-${mode}`} aria-label={mode === "review" ? t("Revize knihy", "Book review") : t("Náhled knihy", "Book preview")}>
      {/* as uuCourseKit Studio: the whole window, the controls float in the top right corner */}
      <div id="fsctl">
        <span className="cp-total" title={t("Zrevidované stránky knihy", "Reviewed pages of the book")}><Progress ok={doneOf(pages)} all={pages.length} changed={changedOf(pages)} open={openAll} /></span>
        {languages.length > 1 && <select className="cp-lang" value={lang} onChange={(e) => onLang(e.target.value)} aria-label={t("Jazyk", "Language")}>{languages.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}</select>}
        {code && <button id="fsmark" type="button" className={`fsbtn${marked ? " on" : ""}`} aria-pressed={marked} aria-label={marked ? t("Odebrat záložku", "Remove the bookmark") : t("Přidat záložku", "Add a bookmark")} data-tip={marked ? t("Odebrat záložku (B)", "Remove the bookmark (B)") : t("Přidat záložku (B)", "Add a bookmark (B)")} onClick={toggleMark}><BookmarkIco on={marked} /></button>}
        {mode !== "review" && bookKitUrl && <button id="fsbookkit" type="button" className="fsbtn" aria-label={t("Otevřít stránku v uuBookKit", "Open the page in uuBookKit")} data-tip={t("Otevřít stránku v uuBookKit", "Open the page in uuBookKit")} onClick={() => call("help:openUrl", bookKitUrl).catch(() => {})}><Ico name="open" /></button>}
        {review && <button id="fsmode" type="button" className={`fsbtn${mode === "review" ? " on" : ""}`} aria-pressed={mode === "review"} aria-label={mode === "review" ? t("Jen prohlížet", "View only") : t("Revidovat", "Review")} data-tip={mode === "review" ? t("Jen prohlížet", "View only") : t("Revidovat", "Review")} onClick={() => setMode(mode === "review" ? "view" : "review")}>
          {mode === "review" ? <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg> : <Ico name="eye" />}
        </button>}
        <button id="fsclose" type="button" className="fsbtn" aria-label={t("Ukončit náhled", "Exit preview")} data-tip={t("Ukončit náhled (Esc)", "Exit preview (Esc)")} onClick={() => onClose(code)}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" /><line x1="14" y1="10" x2="21" y2="3" /><line x1="3" y1="21" x2="10" y2="14" /></svg></button>
      </div>

      <div className="cp-body" ref={bodyRef}>
        {!code && (
          <div className="cp-home">
            <div className="cp-hero" style={book?.book?.theme?.main ? { "--hero": book.book.theme.main, "--hero2": book.book.theme.main } : undefined}>
              {logo && <div className="br-logo"><img src={logo} alt="" /></div>}
              <div className="cp-hero-t"><span>{t("Kniha", "Book")}</span><h1>{bookName}</h1>{hasText(book?.book?.desc) && <div className="br-desc"><Shown text={book.book.desc} img={img} lang={lang} fallback={fallback} /></div>}</div>
            </div>
            {marks.length > 0 && (
              <section className="cp-block">
                <h3>{t("Záložky", "Bookmarks")}<small className="mute">{plural(marks.length, ["stránka", "stránky", "stránek"], ["page", "pages"])}</small></h3>
                <div className="br-list">{marks.map((m) => pages.find((p) => p.code === m.code)).filter(Boolean).map((p) => <PageTile key={p.code} p={p} />)}</div>
              </section>
            )}
            {chapters.map((ch) => {
              const all = [ch.head, ...ch.pages];
              return (
                <section key={ch.head.code} className="cp-block">
                  <h3><button type="button" className="link" onClick={() => setCode(ch.head.code)}>{nameOf(ch.head)}</button>{ch.pages.length > 0 && <small className="mute">{plural(ch.pages.length, ["stránka", "stránky", "stránek"], ["page", "pages"])}</small>}{mode === "review" && <Progress ok={doneOf(all)} all={all.length} changed={changedOf(all)} small />}</h3>
                  {ch.pages.length > 0 && <div className="br-list">{ch.pages.map((p) => <PageTile key={p.code} p={p} />)}</div>}
                </section>
              );
            })}
            {!pages.length && <p className="mute">{t("Kniha zatím nemá stránky.", "The book has no pages yet.")}</p>}
          </div>
        )}

        {code && (
          <div className="cp-lessonview">
            <div className="cp-stagecol">
              {crumbs}
              <div className="cp-nav">
                <button type="button" className="icon" aria-label={t("Předchozí", "Previous")} title={at > 0 ? `${t("Předchozí", "Previous")}: ${nameOf(pages[at - 1])} (←)` : ""} disabled={at <= 0} onClick={() => go(-1)}><Ico name="back" /></button>
                <span>{at + 1} / {pages.length}</span>
                <button type="button" className="icon" aria-label={t("Další", "Next")} title={at < pages.length - 1 ? `${t("Další", "Next")}: ${nameOf(pages[at + 1])} (→)` : ""} disabled={at >= pages.length - 1} onClick={() => go(1)}><Ico name="chevR" /></button>
              </div>
              <Paper zoomable><article className="br-sheet bk-paper" ref={pageRef}>
                {!page ? <p className="mute">{t("Načítám stránku…", "Loading the page…")}</p> : <>
                  <h1 className="br-title">{nameOf(page)}</h1>
                  {hasText(page.desc) && <div className="br-perex"><Shown text={page.desc} img={img} lang={lang} fallback={fallback} /></div>}
                  {data.sections.map((s) => <div key={s.code} className="br-sec" data-annot-section={mode === "review" ? s.code : undefined}><Shown text={s.content ?? ""} img={img} lang={lang} fallback={fallback} objects={mode === "review"} /></div>)}
                  {data.sections.length === 0 && <p className="mute">{t("Stránka nemá žádné sekce.", "The page has no sections.")}</p>}
                </>}
              </article></Paper>
              <div className="br-next">
                {at > 0 && <button type="button" onClick={() => go(-1)}><Ico name="back" /><span>{nameOf(pages[at - 1])}</span></button>}
                <span className="grow" />
                {at < pages.length - 1 && <button type="button" onClick={() => go(1)}><span>{nameOf(pages[at + 1])}</span><Ico name="chevR" /></button>}
              </div>
            </div>
            {mode === "review" && page && (
              <div className="br-side">
                <aside className="cp-review" aria-label={t("Revize stránky", "Page review")}>
                  <div className="cp-rk mute">{t("Stránka", "Page")}</div>
                  <h3>{nameOf(page)}</h3>
                  <div className={`cp-state ${fresh ? "ok" : reviewed ? "changed" : "none"}`}>{fresh ? t("✓ Zrevidováno", "✓ Reviewed") : reviewed ? t("⚠ Změněno po revizi: projděte znovu", "⚠ Changed after review: check again") : t("Zatím nezrevidováno", "Not reviewed yet")}</div>
                  <div className="cp-ract">
                    {fresh ? <button type="button" onClick={() => markReviewed(false)}>{t("Zrušit značku", "Remove mark")}</button>
                      : <button type="button" className="primary" onClick={okAndNext} title={t("Označit jako v pořádku a jít na další (R)", "Mark as OK and go to the next one (R)")}>{t("✓ V pořádku", "✓ OK")} <kbd>R</kbd></button>}
                    {onEdit && <button type="button" onClick={() => onEdit(code)} title={t("Otevřít stránku v editoru", "Open the page in the editor")}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>{t("Upravit", "Edit")}</button>}
                  </div>
                  <label className="cp-lab">{t("Komentář pro agenta", "Comment for the agent")} <kbd>C</kbd></label>
                  <CommentBox dir={dir} k={`page/${code}`} meta={{ label: nameOf(page) }} note={notes[`page/${code}`]?.note} placeholder={t("Komentář k celé stránce: co doplnit, zkrátit, přeuspořádat…", "Comment on the whole page: what to add, shorten, reorder…")} />
                  <p className="cp-hint mute">{notesList(notes).length ? t(`${plural(notesList(notes).length, ["komentář", "komentáře", "komentářů"], ["comment", "comments"])} čeká na odeslání agentovi: napište mu v chatu.`, `${plural(notesList(notes).length, ["comment", "comments"], ["comment", "comments"])} waiting to be sent to the agent: write to it in the chat.`) : t("Komentáře se pošlou agentovi s příští zprávou v chatu.", "Comments are sent to the agent with your next chat message.")}</p>
                  <hr />
                  {review.onLanguageReview && <button type="button" className="link br-lang" onClick={() => review.onLanguageReview(code, nameOf(page))}><Ico name="sparkle" />{t("Jazyková kontrola stránky", "Language review of the page")}</button>}
                  {review.onCitationCheck && <button type="button" className="link br-lang" onClick={() => review.onCitationCheck(code, nameOf(page))}><Ico name="search" />{t("Zkontroluj citace", "Check citations")}</button>}
                  {review.onFactCheck && <button type="button" className="link br-lang" onClick={() => review.onFactCheck(code, nameOf(page))}><Ico name="check" />{t("Věcná kontrola stránky", "Fact review of the page")}</button>}
                  {review.onPersonaCheck && <button type="button" className="link br-lang" onClick={() => review.onPersonaCheck(code, nameOf(page))}><Ico name="user" />{review.persona ? t(`Přečíst jako persona: ${review.persona}`, `Read as the persona: ${review.persona}`) : t("Přečíst jako čtenář knihy", "Read as the reader of the book")}</button>}
                  <PageLink url={bookKitUrl} className="br-lang" />
                </aside>
                <ReviewLayer dir={dir} page={code} pageName={nameOf(page)} lang={lang} rootRef={pageRef} items={review.items.filter((a) => a.page === code)} labels={review.labels} focus={null} onAsk={review.onAsk ? (a, q) => review.onAsk(a, nameOf(page), q) : null} mutateDone={() => reload()} />
              </div>
            )}
          </div>
        )}
      </div>
    </section>
    </BookRefsScope>
  );
}
