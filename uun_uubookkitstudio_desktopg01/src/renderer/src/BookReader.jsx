// Reading the book over the whole window (as the preview of uuCourseKit Studio): the pages one by one as a reader meets them, the
// contents on the left, ← / → between pages. In the Review mode the text can be marked (comments, colours, suggested edits: the
// review layer of the page), a page marked as reviewed (R = reviewed and next) and the place is remembered. Bookmarks (B) mark pages to
// come back to, in both modes; they stay in this computer, per book.
import React from "react";
import { useState, useEffect, useRef, useCallback, useMemo } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { Shown, pageFingerprint } from "./PageView.jsx";
import { ReviewLayer, isOpen } from "./Review.jsx";

const bookmarksKey = (dir) => `bkstudio.bookmarks:${dir}`;
const placeKey = (dir) => `bkstudio.readAt:${dir}`;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* per viewer */ } };

export default function BookReader({ dir, book, lang, start, review, onClose, onEdit }) {
  const toast = useToast();
  const pages = useMemo(() => (book?.pages ?? []).filter((p) => p.visible !== false || true), [book]);
  const [code, setCode] = useState(() => start ?? load(placeKey(dir), null)?.code ?? pages[0]?.code);
  const [mode, setMode] = useState(() => load("bkstudio.readMode", "view"));
  const [toc, setToc] = useState(() => load("bkstudio.readToc", true));
  const [marks, setMarks] = useState(() => load(bookmarksKey(dir), []));
  const [data, setData] = useState(null);
  const rootRef = useRef(null), bodyRef = useRef(null);
  const ref = book?.project?.book ?? {};
  const img = { baseUri: ref.baseUri, awid: ref.awid };
  const fallback = book?.book?.primaryLanguage;

  useEffect(() => save("bkstudio.readMode", mode), [mode]);
  useEffect(() => save("bkstudio.readToc", toc), [toc]);
  useEffect(() => save(bookmarksKey(dir), marks), [dir, marks]);
  useEffect(() => { if (code) save(placeKey(dir), { code }); }, [dir, code]);
  const reload = useCallback(() => call("book:page", dir, code).then(setData, (e) => { setData(null); toast(e.message, { err: true }); }), [dir, code]);
  useEffect(() => { setData(null); reload(); bodyRef.current?.scrollTo(0, 0); }, [reload]);

  const at = pages.findIndex((p) => p.code === code);
  const go = (d) => { const p = pages[at + d]; if (p) setCode(p.code); };
  const marked = marks.some((m) => m.code === code);
  const toggleMark = () => setMarks(marked ? marks.filter((m) => m.code !== code) : [...marks, { code, at: new Date().toISOString() }]);
  const reviewed = review?.reviewed?.[code];
  const fresh = Boolean(reviewed && data && reviewed.fingerprint === pageFingerprint(data.sections, lang));
  const markReviewed = async (ok) => { try { await call("annotations:reviewed", dir, code, ok); } catch (e) { toast(e.message, { err: true }); } };
  const okAndNext = async () => { if (!fresh) await markReviewed(true); go(1); };
  const nameOf = (p) => lsiText(p?.name, lang) || lsiText(p?.name, fallback) || p?.code;
  const openOf = (c) => (review?.items ?? []).filter((a) => a.page === c && isOpen(a)).length;
  const done = pages.filter((p) => review?.reviewed?.[p.code]).length;

  useEffect(() => {
    const k = (e) => {
      if (e.target.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("[aria-modal=true]")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") { e.stopPropagation(); onClose(code); }
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key.toLowerCase() === "b") toggleMark();
      else if (mode === "review" && e.key.toLowerCase() === "r") okAndNext();
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", k, true);
    return () => document.removeEventListener("keydown", k, true);
  });

  const page = data?.page;
  return (
    <section id="bookreader" className={`mode-${mode}${toc ? " with-toc" : ""}`} aria-label={mode === "review" ? t("Revize knihy", "Book review") : t("Čtení knihy", "Reading the book")}>
      <div id="rd-ctl">
        {mode === "review" && <span className="rd-total" title={t("Zrevidované stránky", "Reviewed pages")}>{done} / {pages.length}</span>}
        <button type="button" className={`rd-btn${marked ? " on" : ""}`} data-tip={marked ? t("Odebrat záložku (B)", "Remove the bookmark (B)") : t("Přidat záložku (B)", "Add a bookmark (B)")} aria-pressed={marked} onClick={toggleMark}>
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" fill={marked ? "currentColor" : "none"} /></svg>
        </button>
        <button type="button" className={`rd-btn${mode === "review" ? " on" : ""}`} data-tip={mode === "review" ? t("Jen číst", "Read only") : t("Revidovat", "Review")} aria-pressed={mode === "review"} onClick={() => setMode(mode === "review" ? "view" : "review")}>
          {mode === "review" ? <Ico name="comment" /> : <Ico name="eye" />}
        </button>
        <button type="button" className="rd-btn" data-tip={t("Ukončit (Esc)", "Exit (Esc)")} onClick={() => onClose(code)}><Ico name="cross" /></button>
      </div>

      {toc ? (
        <nav className="rd-toc" aria-label={t("Obsah knihy", "Contents")}>
          <div className="rd-toc-head"><strong className="grow">{lsiText(book?.book?.name, lang) || book?.project?.name}</strong><button type="button" className="icon" title={t("Skrýt obsah", "Hide the contents")} onClick={() => setToc(false)}><Ico name="back" /></button></div>
          {marks.length > 0 && (
            <div className="rd-marks">
              <div className="rd-sub">{t("Záložky", "Bookmarks")}</div>
              {marks.map((m) => { const p = pages.find((x) => x.code === m.code); return p ? <button key={m.code} type="button" className={`rd-item${m.code === code ? " on" : ""}`} onClick={() => setCode(m.code)}><span className="rd-mk">▮</span>{nameOf(p)}</button> : null; })}
            </div>
          )}
          <div className="rd-sub">{t("Stránky", "Pages")}</div>
          <div className="rd-list">
            {pages.map((p) => {
              const r = review?.reviewed?.[p.code], n = openOf(p.code);
              return (
                <button key={p.code} type="button" className={`rd-item${p.code === code ? " on" : ""}`} style={{ paddingLeft: 10 + (p.indent ?? 0) * 14 }} onClick={() => setCode(p.code)}>
                  <span className="grow">{nameOf(p)}</span>
                  {marks.some((m) => m.code === p.code) && <span className="rd-mk" title={t("Záložka", "Bookmark")}>▮</span>}
                  {mode === "review" && n > 0 && <span className="rd-n">{n}</span>}
                  {mode === "review" && r && <span className="rd-ok" title={t("Zrevidováno", "Reviewed")}>✓</span>}
                </button>
              );
            })}
          </div>
        </nav>
      ) : <button type="button" className="rd-tocbtn" title={t("Obsah knihy", "Contents")} onClick={() => setToc(true)}><Ico name="list" /></button>}

      <div className="rd-body" ref={bodyRef}>
        <div className={`rd-wrap${mode === "review" ? " with-review" : ""}`}>
          <article className="rd-page" ref={rootRef}>
            {!page ? <p className="mute">{t("Načítám…", "Loading…")}</p> : <>
              {mode === "review" && (
              <div className="rd-rev">
                <div className={`rd-state ${fresh ? "ok" : reviewed ? "stale" : ""}`}>{fresh ? t("✓ Zrevidováno", "✓ Reviewed") : reviewed ? t("Změněno od revize", "Changed since the review") : t("Zatím nezrevidováno", "Not reviewed yet")}</div>
                <div className="row">
                  {fresh ? <button type="button" onClick={() => markReviewed(false)}>{t("Zrušit značku", "Remove the mark")}</button>
                    : <button type="button" className="primary" onClick={okAndNext} title={t("Označit jako zrevidované a jít na další (R)", "Mark reviewed and go to the next one (R)")}>{t("✓ V pořádku", "✓ OK")} <kbd>R</kbd></button>}
                  <button type="button" onClick={() => onEdit(code)}><Ico name="file" />{t("Upravit", "Edit")}</button>
                </div>
                {review.onLanguageReview && <button type="button" className="link" onClick={() => review.onLanguageReview(code, nameOf(page))}><Ico name="sparkle" /> {t("Jazyková kontrola stránky", "Language review of the page")}</button>}
              </div>
              )}
              <h1 className="rd-title">{nameOf(page)}</h1>
              {page.desc && page.desc.replace(/<uu5string\s*\/>/g, "").trim() && <div className="rd-desc"><Shown text={page.desc} img={img} lang={lang} fallback={fallback} /></div>}
              {data.sections.map((s) => <div key={s.code} className="rd-sec" data-annot-section={mode === "review" ? s.code : undefined}><Shown text={s.content ?? ""} img={img} lang={lang} fallback={fallback} /></div>)}
              {data.sections.length === 0 && <p className="mute">{t("Stránka nemá žádné sekce.", "The page has no sections.")}</p>}
            </>}
            <div className="rd-nav">
              <button type="button" disabled={at <= 0} onClick={() => go(-1)}><Ico name="back" /><span>{at > 0 ? nameOf(pages[at - 1]) : ""}</span></button>
              <span className="mute">{at + 1} / {pages.length}</span>
              <button type="button" disabled={at >= pages.length - 1} onClick={() => go(1)}><span>{at < pages.length - 1 ? nameOf(pages[at + 1]) : ""}</span><Ico name="chevR" /></button>
            </div>
          </article>
          {mode === "review" && page && (
            <div className="rd-side">
              <ReviewLayer dir={dir} page={code} pageName={nameOf(page)} lang={lang} rootRef={rootRef} items={review.items.filter((a) => a.page === code)} labels={review.labels} focus={null} onAsk={review.onAsk ? (a, q) => review.onAsk(a, nameOf(page), q) : null} mutateDone={() => reload()} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
