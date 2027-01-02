// The page as uuBookKit shows it, and its editing: the name and the perex, then the sections one under another. Each section has three
// views: Náhled (rendered by uu5 as uuBookKit renders it), Upravit (Ecc: the components of the section edited where they stand, as in
// uuManagementKit; or the texts one by one in the formatting editor) and Zdroj (the uu5string, checked before it is saved).
// Every change is saved into the project at once (undo ⌘Z); nothing goes to uuBookKit until Publikovat.
import React from "react";
import { useState, useEffect, useRef, useMemo, useCallback, Utils, BackgroundProvider, LevelProvider } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { StateDot } from "@uun/uustudio-ui/states.jsx";
import { RichEditor } from "@uun/uustudio-ui/RichEditor.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { forDisplay, plainImages, streamServices, withoutStreams } from "./display.js";
import { markObjects } from "./sectionObjects.js";
import { videoAccess } from "./videoAccess.js";
import { useBookImages } from "./useBookImages.js";
import { textParts, setPart, setPartRich, plainText, hasText } from "./textBlocks.js";
import { emptySection, languagesOf, splitLsi, lsiGet, lsiSet } from "./lsi.js";
import { inLanguage } from "./translation.js";
import { ReviewLayer } from "./Review.jsx";
import { projectUu5, fingerprint } from "./anchors.js";
import PictureDialog from "./PictureDialog.jsx";
import { useComment } from "./BookComment.jsx";
import { dragProps } from "./dragItem.js";
import EccSection, { EccToolbarProvider, EccToolbar, EccBoundary } from "./EccSection.jsx";
import { useBookRefs, captionsIn, BookRefsScope } from "./BookRefsUi.jsx";

const MODES = [["view", t("Náhled", "Preview")], ["edit", t("Upravit", "Edit")], ["source", t("Zdroj", "Source")]];

/** Saves the last value after `ms` of quiet (and when the component goes away). */
function useDebouncedSave(save, ms = 600) {
  const timer = useRef(null), pending = useRef(null);
  const flush = useCallback(() => { clearTimeout(timer.current); if (pending.current != null) { const v = pending.current; pending.current = null; save(v); } }, [save]);
  const push = useCallback((v) => { pending.current = v; clearTimeout(timer.current); timer.current = setTimeout(flush, ms); }, [flush, ms]);
  useEffect(() => () => flush(), [flush]);
  return push;
}

/**
 * The address of the page in uuBookKit when the page is there already (it was downloaded or published: its meta has the id of uuBookKit),
 * else null: a page made in the studio gets it with the publish.
 */
export function pageInBookKit(book, meta, code) {
  const baseUri = book?.project?.book?.baseUri;
  if (!baseUri || !meta?.id || !code) return null;
  const u = new URL(`${baseUri}/book/page`);
  u.searchParams.set("code", code);
  return u.toString();
}

/** "Otevřít v uuBookKit ↗" for a page that is in uuBookKit; a note for a page that gets there with the publish. */
export function PageLink({ url, className = "" }) {
  return url
    ? <button type="button" className={`link bk-open${className ? ` ${className}` : ""}`} title={url} onClick={() => call("help:openUrl", url).catch(() => {})}><Ico name="open" />{t("Otevřít v uuBookKit", "Open in uuBookKit")}</button>
    : <span className={`mute bk-open-none${className ? ` ${className}` : ""}`} title={t("Stránka vznikla ve Studiu, v uuBookKit bude po publikování.", "The page was made in the studio; it gets to uuBookKit with the publish.")}>{t("V uuBookKit bude po publikování", "In uuBookKit after the publish")}</span>;
}

/** The fingerprint of the text of a page (as the main process counts it for "zrevidováno"). */
export const pageFingerprint = (sections, lang) => fingerprint(sections.map((s) => projectUu5(s.content ?? "", lang).text).join("\n"));

/** Language review: letters with a tick (spelling, style). */
const SpellIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 12 5l7 14M7.8 14h8.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
/** Citation check: quotation marks with a magnifier. */
const CiteIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 7C6.5 8 5 10.3 5 13.5V17h4.5v-4.5H6.2M19 7c-3 1-4.5 3.3-4.5 6.5V17H19v-4.5h-3.3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** Fact review: a flag (a statement checked against the facts). */
const FactIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4m0 0h11l-2 4 2 4H5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
/** Persona check: a reader. */
const PersonaIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;

export default function PageView({ dir, code, lang, book, mutate, review = null, readOnly = false, onUnpublish = null }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [modes, setModes] = useState({}); // section code → mode
  const [picFor, setPicFor] = useState(null); // the section a picture goes into
  const toast = useToast();
  const rootRef = useRef(null);
  // the comment of the page for the agent (sent with the next chat message); the name from the tree, as the page may still be loading
  const treeName = lsiText((book?.pages ?? []).find((p) => p.code === code)?.name, lang) || code;
  // in Revize the comment on the whole page lies in the margin next to the page (the page itself holds only the text of the book)
  const pageNote = useComment(dir, `page/${code}`, { label: treeName }, review
    ? { className: "bk-pt-btn bk-pt-note", head: t("Komentář k celé stránce", "Comment on the whole page"), placeholder: t("Co má agent na stránce změnit: doplnit, zkrátit, přeuspořádat…", "What should the agent change on the page: add, shorten, reorder…") }
    : { className: "bk-note-btn" });
  const reload = useCallback(() => call("book:page", dir, code).then(setData, (e) => setErr(e.message)), [dir, code]);
  useEffect(() => { reload(); }, [reload]);
  const ref = book?.project?.book ?? {};
  const img = { baseUri: ref.baseUri, awid: ref.awid };

  if (err) return <div className="cv-card cv-warn">{err}</div>;
  if (!data) return <p className="mute">{t("Načítám stránku…", "Loading the page…")}</p>;
  const { page, sections } = data;

  const addSection = async (index) => {
    const r = await mutate("addSection", code, { content: emptySection(lang), index });
    if (r) { await reload(); setModes((m) => ({ ...m, [r.result]: "edit" })); }
  };
  const moveSection = async (s, delta) => {
    const i = page.sectionOrderList.indexOf(s.code), to = i + delta;
    if (to < 0 || to >= page.sectionOrderList.length) return;
    if (await mutate("moveSection", code, s.code, to)) reload();
  };
  const removeSection = async (s) => {
    const words = plainText(s.content).split(" ").filter(Boolean).length;
    if (words > 3 && !window.confirm(t(`Odstranit sekci (${words} slov)? Jde to vrátit přes Zpět (⌘Z).`, `Remove the section (${words} words)? Undo (⌘Z) brings it back.`))) return;
    if (await mutate("removeSection", code, s.code)) reload();
  };

  const reviewed = review?.reviewed?.[code];
  // the mark as the main process counts it (the text in the primary language): stale once the page changed since the review
  const fresh = reviewed && (review.state ? review.state(code) === "checked" : reviewed.fingerprint === pageFingerprint(sections, lang));
  const pageName = lsiText(page.name, lang) || page.code;
  const bookKitUrl = pageInBookKit(book, data.meta, code);

  return (
    <BookRefsScope page={code}>
    <div className={`bk-page-wrap${review ? " with-review" : ""}${review?.wide ? " bk-wide" : ""}`}>
    <Paper zoomable={Boolean(review)}><EccToolbarProvider><article className="bk-page bk-paper" ref={rootRef}>
      {!readOnly && <EccToolbar />}
      {review ? (
        // the review tools: the state of the page on the left, the agent checks as one group, the view as quiet icons on the right
        <div className="bk-page-tools bk-pt">
          <button type="button" className={`bk-pt-btn bk-pt-state${reviewed ? (fresh ? " bk-ok" : " bk-stale") : ""}`} aria-pressed={Boolean(reviewed && fresh)} title={reviewed ? (fresh ? t(`Zrevidováno ${reviewed.by ?? ""} ${new Date(reviewed.at).toLocaleString()} · kliknutím zrušíte`, `Reviewed by ${reviewed.by ?? ""} ${new Date(reviewed.at).toLocaleString()} · click to undo`) : t("Stránka se od revize změnila · kliknutím ji označíte znovu", "The page changed since the review · click to mark it again")) : t("Označit stránku jako zrevidovanou", "Mark the page reviewed")}
            onClick={() => call("annotations:reviewed", dir, code, !fresh).catch((e) => toast(e.message, { err: true }))}>
            <Ico name={reviewed && !fresh ? "alert" : "check"} /><span className="bk-pt-long">{reviewed ? (fresh ? t("Zrevidováno", "Reviewed") : t("Změněno od revize", "Changed since review")) : t("Označit jako zrevidované", "Mark reviewed")}</span><span className="bk-pt-short">{reviewed ? (fresh ? t("Zrevidováno", "Reviewed") : t("Změněno", "Changed")) : t("Zrevidovat", "Review done")}</span>
          </button>
          {!readOnly && pageNote.button}
          <span className="grow" />
          {review.onAsk && (
            <span className="bk-pt-group" role="group" aria-label={t("Kontroly agentem", "Agent checks")}>
              <button type="button" className="bk-pt-btn" title={t("Agent projde text stránky a navrhne opravy pravopisu, stylu a terminologie jako návrhy úprav", "The agent reads the page and suggests fixes of spelling, style and terminology as suggested edits")} onClick={() => review.onLanguageReview(code, pageName)}><SpellIco /><span className="bk-pt-long">{t("Jazyková kontrola", "Language review")}</span><span className="bk-pt-short">{t("Jazyk", "Language")}</span></button>
              {review.onCitationCheck && <button type="button" className="bk-pt-btn" title={t("Agent vyhledá pasáže stránky na internetu, zkontroluje zdroje obrázků, tabulek a diagramů a nálezy zapíše jako komentáře", "The agent searches the internet for passages of the page, checks the sources of pictures, tables and diagrams and writes the findings as comments")} onClick={() => review.onCitationCheck(code, pageName)}><CiteIco /><span className="bk-pt-long">{t("Kontrola citací", "Citation check")}</span><span className="bk-pt-short">{t("Citace", "Citations")}</span></button>}
              {review.onFactCheck && <button type="button" className="bk-pt-btn" title={t("Agent ověří tvrzení, čísla, verze norem a data stránky proti materiálům a internetu; chyby, zastaralé a nepřesné údaje zapíše jako komentáře a návrhy úprav (⚑)", "The agent verifies the statements, numbers, versions of standards and dates of the page against the materials and the internet; errors, outdated and imprecise facts become comments and suggested edits (⚑)")} onClick={() => review.onFactCheck(code, pageName)}><FactIco /><span className="bk-pt-long">{t("Věcná kontrola", "Fact review")}</span><span className="bk-pt-short">{t("Fakta", "Facts")}</span></button>}
              {review.onPersonaCheck && <button type="button" className="bk-pt-btn" title={t(`Agent si stránku přečte jako čtenář (${review.persona ?? "podle pravidel knihy"}) a řekne, co je těžké, co lehké a co chybí (👤). Personu vyberete v Revizi.`, `The agent reads the page as a reader (${review.persona ?? "by the rules of the book"}) and says what is hard, what is easy and what is missing (👤). Pick the persona in Review.`)} onClick={() => review.onPersonaCheck(code, pageName)}><PersonaIco /><span className="bk-pt-long">{t("Persona", "Persona")}</span><span className="bk-pt-short">{t("Persona", "Persona")}</span></button>}
            </span>
          )}
          <span className="bk-pt-icons">
            {bookKitUrl && <button type="button" className="icon bk-pt-icon" title={t("Otevřít stránku v uuBookKit", "Open the page in uuBookKit")} aria-label={t("Otevřít v uuBookKit", "Open in uuBookKit")} onClick={() => call("help:openUrl", bookKitUrl).catch(() => {})}><Ico name="open" /></button>}
            {bookKitUrl && onUnpublish && !String(code).startsWith("local:") && <button type="button" className="icon bk-pt-icon" title={t("Zrušit publikaci: stránka (i s podstránkami) půjde v uuBookKit do koše a tady zůstane jako nepublikovaná", "Unpublish: the page (with its subpages) goes to the trash of uuBookKit and stays here unpublished")} aria-label={t("Zrušit publikaci", "Unpublish")} onClick={() => onUnpublish(code)}><Ico name="trash" /></button>}
            {review.onWide && <button type="button" className={`icon bk-pt-icon${review.wide ? " on" : ""}`} aria-pressed={review.wide} title={review.wide ? t("Zúžit: vrátit agenta a strukturu knihy vedle stránky (← → listují stránkami)", "Narrow: bring back the agent and the book structure next to the page (← → turn the pages)") : t("Na celou šířku: agent a struktura knihy ustoupí stranou (struktura zůstane jako lišta u okraje); šipkami ← → pak listujete stránkami", "Full width: the agent and the book structure step aside (the structure stays as a rail at the edge); then ← → turn the pages")} aria-label={review.wide ? t("Zúžit", "Narrow") : t("Na celou šířku", "Full width")} onClick={() => review.onWide(!review.wide)}><WideIco on={review.wide} /></button>}
          </span>
        </div>
      ) : (
        <div className="bk-page-tools">
          <PageLink url={bookKitUrl} className="bk-open-left" />
          {!readOnly && pageNote.button}
        </div>
      )}
      <h2 className="bk-title">
        <StateDot state={page.state} size={10} />
        {readOnly ? <span className="bk-name">{pageName}</span> : <PageName key={page.code} value={lsiText(page.name, lang) || ""} placeholder={page.code} onSave={(name) => mutate("updatePage", code, { name, lang })} />}
      </h2>
      {!readOnly && !review && pageNote.box}
      {readOnly ? <>
        {hasText(page.desc) && <div className="bk-desc"><Shown text={page.desc} img={img} lang={lang} fallback={book?.book?.primaryLanguage} /></div>}
        {sections.map((s) => <section key={s.code} className="bk-section bk-view bk-ro"><div className="bk-shown" data-annot-section={s.code}><Shown text={s.content ?? ""} img={img} lang={lang} fallback={book?.book?.primaryLanguage} objects={Boolean(review)} /></div></section>)}
      </> : <>
      <Desc value={page.desc ?? ""} img={img} lang={lang} fallback={book?.book?.primaryLanguage} onSave={(desc) => mutate("updatePage", code, { desc })} />
      {sections.length === 0 && <p className="mute">{t("Stránka nemá žádné sekce.", "The page has no sections.")}</p>}
      {sections.map((s, i) => (
        <React.Fragment key={s.code}>
          <SectionView dir={dir} pageName={pageName} page={code} section={s} objects={Boolean(review)} lang={lang} fallback={book?.book?.primaryLanguage} img={img} mode={modes[s.code] ?? "view"} setMode={(m) => setModes((x) => ({ ...x, [s.code]: m }))}
            first={i === 0} last={i === sections.length - 1} onMove={(d) => moveSection(s, d)} onRemove={() => removeSection(s)} onImage={() => setPicFor(s)}
            onSave={async (content) => { const r = await mutate("updateSection", code, s.code, content); if (r) s.content = content; return r; }} toast={toast} />
          <div className="bk-add"><button type="button" className="link" onClick={() => addSection(i + 1)}><Ico name="plus" /> {t("Sekce", "Section")}</button></div>
        </React.Fragment>
      ))}
      {sections.length === 0 && <div className="bk-add"><button type="button" className="link" onClick={() => addSection(0)}><Ico name="plus" /> {t("Sekce", "Section")}</button></div>}
      </>}
    </article></EccToolbarProvider></Paper>
    {picFor && <PictureDialog dir={dir} onClose={() => setPicFor(null)} onPicture={async (p) => { const s = picFor; if (await mutate("updateSection", code, s.code, `${s.content ?? "<uu5string/>"}${p.tag}`)) reload(); }} />}
    {review && <ReviewLayer dir={dir} page={code} pageName={pageName} lang={lang} rootRef={rootRef} items={review.items.filter((a) => a.page === code)} labels={review.labels} focus={review.focus} pageNote={readOnly ? null : pageNote.box} onAsk={review.onAsk ? (a, q) => review.onAsk(a, pageName, q) : null} mutateDone={() => reload()} />}
    </div>
    </BookRefsScope>
  );
}

function PageName({ value, placeholder, onSave }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const done = () => { const x = v.trim(); if (x && x !== value) onSave(x); else setV(value); };
  return <input className="bk-name" value={v} placeholder={placeholder} aria-label={t("Název stránky", "Page name")} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setV(value); e.currentTarget.blur(); } }} />;
}

/**
 * The perex of the page: shown as uuBookKit shows it, a click opens it in the editor. The editor gets what is inside the Lsi item of the
 * language (its text blocks, WYSIWYG), never the Lsi wrapper; the other languages stay as they were.
 */
function Desc({ value, img, lang, fallback, onSave }) {
  const [edit, setEdit] = useState(false);
  const [content, setContent] = useState(value);
  const latest = useRef(value);
  useEffect(() => { if (!edit) { latest.current = value; setContent(value); } }, [value, edit]);
  const save = useDebouncedSave(onSave);
  const change = (v) => { latest.current = v; setContent(v); save(v); };
  const empty = !hasText(value) && !/<(img|UU5\.Bricks\.Image|Uu5Elements\.Image)/i.test(value);
  const open = () => {
    // an empty perex starts as uuBookKit writes it: an Lsi item of the language with one text block
    if (empty && !splitLsi(value)) { latest.current = emptySection(lang); setContent(latest.current); }
    setEdit(true);
  };
  if (!edit) return empty
    ? <div className="bk-desc-add"><button type="button" className="link mute" onClick={open}>{t("+ Perex stránky", "+ Page perex")}</button></div>
    : <div className="bk-desc bk-click" title={t("Upravit perex", "Edit the perex")} onClick={open}><Shown text={value} img={img} lang={lang} fallback={fallback} /></div>;
  const hasParts = textParts(content).some((p) => !p.lang || p.lang === lang);
  const item = !hasParts && splitLsi(content) ? lsiGet(content, lang) ?? "<uu5string/>" : null;
  return (
    <div className="bk-desc">
      {hasParts
        ? <PartsEditor content={content} latest={latest} lang={lang} img={img} onChange={change} toEdit={() => setEdit(false)} />
        : item != null
          ? <BookEditor value={item} img={img} onChange={(v) => change(lsiSet(latest.current, lang, v || "<uu5string/>"))} placeholder={t("Perex stránky", "Page perex")} autoFocus />
          : <BookEditor value={content} img={img} onChange={change} placeholder={t("Perex stránky", "Page perex")} autoFocus />}
      <div className="bk-done"><button type="button" className="btn" onClick={() => setEdit(false)}>{t("Hotovo", "Done")}</button></div>
    </div>
  );
}

function SectionView({ dir, pageName, page, section, objects = false, lang, fallback, img, mode, setMode, first, last, onMove, onRemove, onImage, onSave, toast }) {
  const [content, setContent] = useState(section.content ?? "");
  const [rich, setRich] = useState(false); // the texts one by one in the formatting editor instead of in place
  const latest = useRef(content);
  useEffect(() => { latest.current = section.content ?? ""; setContent(section.content ?? ""); }, [section.content]);
  const save = useDebouncedSave(useCallback(async (text) => {
    const r = await onSave(text);
    if (!r) { latest.current = section.content ?? ""; setContent(latest.current); }
  }, [onSave]));
  const change = (text) => { latest.current = text; setContent(text); save(text); };
  const m = section.meta;
  const langs = useMemo(() => languagesOf(content), [content]);
  // a short name of the section (its first words) for the comment and for a drag into the chat
  const secName = useMemo(() => { const w = plainText(section.content ?? "").split(" ").filter(Boolean); return w.slice(0, 7).join(" ") + (w.length > 7 ? "…" : ""); }, [section.content]);
  const note = useComment(dir, `section/${page}/${section.code}`, { label: secName, where: pageName }, { className: "icon", label: false });
  const info = [m?.uuIdentityName ? t(`Naposledy upravil(a) ${m.uuIdentityName}`, `Last edited by ${m.uuIdentityName}`) : t("Nová sekce", "New section"), m?.rev != null ? `rev ${m.rev}` : "", m?.locked ? t(`zamknuto (${m.locked.by})`, `locked (${m.locked.by})`) : "", langs.length > 1 ? langs.join(", ") : ""].filter(Boolean).join(" · ");

  return (
    <section className={`bk-section bk-${mode}`} data-code={section.code}>
      {/* the tools of the section show on hover (and while it is edited), the details in the tooltip of the mode switch */}
      <div className="bk-section-bar">
        <div className="seg" role="tablist" aria-label={t("Zobrazení sekce", "Section view")} title={info}>
          {MODES.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>{label}</button>)}
        </div>
        {m?.locked && <span className="bk-lock" title={info}><Ico name="shield" /></span>}
        <span className="bk-grip" title={t("Přetáhněte sekci do chatu: agent bude vědět, kterou myslíte", "Drag the section into the chat: the agent will know which one you mean")} {...dragProps({ kind: "section", page, section: section.code, name: secName, where: pageName })}><GripIco /></span>
        {note.button}
        <button type="button" className="icon" disabled={first} title={t("Posunout výš", "Move up")} onClick={() => onMove(-1)}><Ico name="chevU" /></button>
        <button type="button" className="icon" disabled={last} title={t("Posunout níž", "Move down")} onClick={() => onMove(1)}><Ico name="chevD" /></button>
        {onImage && <button type="button" className="icon" title={t("Vložit obrázek na konec sekce", "Insert a picture at the end of the section")} onClick={onImage}><Ico name="crop" /></button>}
        <button type="button" className="icon" title={t("Odstranit sekci", "Remove the section")} onClick={onRemove}><Ico name="trash" /></button>
      </div>
      {note.box}
      {mode === "view" && <div className="bk-shown" data-annot-section={section.code}><Shown text={content} img={img} lang={lang} fallback={fallback} objects={objects} /></div>}
      {mode === "edit" && (rich
        ? <><PartsEditor content={content} latest={latest} lang={lang} img={img} onChange={change} toEdit={() => setMode("source")} />
          <div className="bk-ip-foot"><button type="button" className="link" onClick={() => setRich(false)}>{t("Upravovat komponenty na místě", "Edit the components in place")}</button></div></>
        : <><EccBoundary content={content} toSource={() => setMode("source")}><EccSection content={content} img={img} lang={lang} onChange={change} /></EccBoundary>
          <div className="bk-ip-foot mute">{t("Klikněte na komponentu, nástroje má lišta nahoře. Texty jeden po druhém:", "Click a component, its tools are in the bar at the top. The texts one by one:")}{" "}
            <button type="button" className="link" onClick={() => setRich(true)}>{t("editor formátování", "formatting editor")}</button></div></>)}
      {mode === "source" && <SourceEditor original={section.content ?? ""} content={content} onChange={change} toast={toast} />}
    </section>
  );
}

/** Six dots: a handle to drag by. */
const GripIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></g></svg>;

/** Arrows out (full width) or in (back). */
function WideIco({ on }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
      {on ? <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" /> : <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />}
    </svg>
  );
}

/** The texts and headers of the section in `lang` (or of no language), each with the components it sits in; columns of a row side by side. */
export function PartsEditor({ content, latest, lang, img, onChange, toEdit }) {
  const all = textParts(content);
  const langs = [...new Set(all.map((p) => p.lang).filter(Boolean))];
  const shownLang = langs.includes(lang) ? lang : langs[0] ?? null;
  const idx = all.map((p, i) => [p, i]).filter(([p]) => !p.lang || p.lang === shownLang);
  // positions move as the text changes: a part is found again by its index in the latest text
  const set = (i, value) => { const p = textParts(latest.current)[i]; if (p) onChange(setPart(latest.current, p, value)); };
  // the editor gets the text as the book shows it (a line break in the source is a space there); a change only in white space is none
  const ws = (x) => String(x ?? "").replace(/^\s*<uu5string\s*\/>/, "").replace(/\s+/g, " ").trim();
  const setRich = (i, uu5) => { const p = textParts(latest.current)[i]; if (p && ws(uu5) !== ws(p.raw)) onChange(setPartRich(latest.current, p, uu5)); };
  if (!idx.length) return (
    <div className="bk-noparts mute">{t("Sekce nemá text, který jde upravit tady (obsah, rejstřík, seznam z komponent). Upravte ji ve zdroji.", "The section has no text to edit here (contents, an index, a list made of components). Edit it in the source.")} <button type="button" className="link" onClick={toEdit}>{t("Zdroj", "Source")}</button></div>
  );
  const one = ([p, i], inRow) => (
    <div key={i} className={`bk-part bk-part-${p.kind}`}>
      {!inRow && p.path.length > 0 && <div className="bk-path mute">{p.path.join(" › ")}</div>}
      {p.kind === "header"
        ? <input className="bk-header" value={p.value} aria-label={t("Nadpis", "Header")} onChange={(e) => set(i, e.target.value)} />
        : p.kind === "plain"
          ? <BookEditor value={`<uu5string/>${ws(p.raw)}`} img={img} inline onChange={(v) => setRich(i, v)} />
          : <BookEditor value={p.value} img={img} onChange={(v) => set(i, v)} />}
    </div>
  );
  // consecutive parts of one row: the columns side by side, each with its icon (as the book shows them)
  const groups = [];
  for (const x of idx) {
    const g = groups[groups.length - 1];
    if (x[0].row != null && g?.row === x[0].row) g.items.push(x);
    else groups.push({ row: x[0].row ?? null, items: [x] });
  }
  return (
    <div className="bk-parts">
      {shownLang && shownLang !== lang && <div className="bk-note mute">{t(`Sekce nemá jazyk ${lang}, zobrazuji ${shownLang}.`, `The section has no ${lang}, showing ${shownLang}.`)}</div>}
      {groups.map((g, gi) => g.row == null ? g.items.map((x) => one(x, false)) : (
        <div key={`r${gi}`} className="bk-row">
          {[...new Set(g.items.map(([p]) => p.col))].map((col) => {
            const items = g.items.filter(([p]) => p.col === col);
            const icon = items[0][0].icon;
            return <div key={col} className="bk-col">{icon && <span className={`bk-col-icon ${icon.startsWith("mdi-") ? `mdi ${icon}` : icon}`} aria-hidden="true" />}{items.map((x) => one(x, true))}</div>;
          })}
        </div>
      ))}
    </div>
  );
}

/**
 * The content of the book on a light sheet, as uuBookKit shows it: the uu5 components get a light background (their colours, the text
 * on coloured blocks) also when the app is dark.
 */
export function Paper({ children, zoomable = false }) {
  const [zoom, setZoom, box, base] = usePinchZoom(zoomable);
  // zoomed as a picture inside its own column: the page keeps its layout (its width at 100 %) and scrolls sideways in the column; the
  // columns next to it (the comments of the review) stay where they are
  // a kept zoom applies once the width at 100 % is known (the first drawing is at 100 %)
  const zoomed = zoomable && zoom !== 1 && Boolean(base);
  // what the controls need to stay in the visible part of the column while the page scrolls sideways: its width, the margin of the
  // page (zoomed) and how far it is scrolled
  useEffect(() => {
    const el = box.current;
    if (!zoomed || !el) return undefined;
    const paper = el.querySelector(".bk-paper");
    const pad = paper ? parseFloat(getComputedStyle(paper).paddingLeft) || 0 : 0;
    el.style.setProperty("--bk-vis", `${el.clientWidth}px`);
    el.style.setProperty("--bk-pad", `${pad * zoom}px`);
    const scroll = () => el.style.setProperty("--bk-scroll", `${el.scrollLeft}px`);
    scroll();
    el.addEventListener("scroll", scroll, { passive: true });
    return () => { el.removeEventListener("scroll", scroll); for (const v of ["--bk-vis", "--bk-pad", "--bk-scroll"]) el.style.removeProperty(v); };
  }, [zoomed, zoom, base]);
  return (
    <>
      <div className={`bk-paper-box${zoomed ? ` bk-zoomed${zoom > 1 ? " bk-zoomed-in" : ""}` : ""}`} ref={box}>
        <div className="bk-paper-zoom" style={zoomed ? { zoom, width: `${base}px`, "--bk-zoom": zoom } : undefined}>
          <BackgroundProvider background="light">{children}</BackgroundProvider>
        </div>
      </div>
      {zoomed && (
        <button type="button" className="bk-zoom" title={t("Zpět na skutečnou velikost", "Back to the actual size")} onClick={() => setZoom(1)}>
          {Math.round(zoom * 100)} %<span aria-hidden="true">×</span>
        </button>
      )}
    </>
  );
}

const ZOOM_MIN = 0.5, ZOOM_MAX = 3, ZOOM_KEY = "bk-zoom";
const clampZoom = (z) => Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;
/**
 * The zoom of the content of a page by gestures: a pinch on the trackpad (Chromium sends it as a wheel with ctrlKey) and ⌘/Ctrl + the
 * wheel. The point under the fingers stays where it is. Kept for the next pages.
 */
function usePinchZoom(on) {
  const [zoom, setZoomState] = useState(() => { try { return clampZoom(Number(localStorage.getItem(ZOOM_KEY)) || 1); } catch { return 1; } });
  const box = useRef(null);
  const zoomRef = useRef(zoom);
  // the width of the column at 100 %: the page is laid out to it, whatever the zoom
  const [base, setBase] = useState(null);
  useEffect(() => {
    const el = box.current;
    if (!on || !el) return undefined;
    // the column is as wide as its place, never as its content (.bk-paper-box), so its width is right at any zoom and while the page loads
    const measure = () => { const w = el.clientWidth; if (w) setBase(w); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [on]);
  const setZoom = useCallback((next, at = null) => {
    const el = box.current, inner = el?.firstElementChild, z0 = zoomRef.current, z = clampZoom(typeof next === "function" ? next(z0) : next);
    if (z === z0) return;
    // sideways the column scrolls, down the page its scrolling container: keep the point under the cursor in place
    let sc = el?.parentElement;
    while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    const r = inner?.getBoundingClientRect(), b = el?.getBoundingClientRect();
    const px = at ? at.x : b ? b.left + b.width / 2 : 0, py = at ? at.y : b ? b.top + b.height / 2 : 0;
    const fx = r ? (px - r.left) / r.width : 0, fy = r ? (py - r.top) / r.height : 0;
    zoomRef.current = z; setZoomState(z);
    try { localStorage.setItem(ZOOM_KEY, String(z)); } catch { /* full */ }
    if (r) requestAnimationFrame(() => {
      const r2 = inner.getBoundingClientRect();
      el.scrollLeft += r2.left + fx * r2.width - px;
      if (sc) sc.scrollTop += r2.top + fy * r2.height - py;
    });
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!on || !el) return undefined;
    const wheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      // a pinch sends small deltas often, a wheel large ones: the same feel for both
      const d = Math.max(-50, Math.min(50, e.deltaY));
      setZoom((z) => z * Math.exp(-d / 100), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [on, setZoom]);
  return [on ? zoom : 1, setZoom, box, base];
}

/** The uu5string of the section; saved only when the check finds nothing the edit broke. */
function SourceEditor({ original, content, onChange }) {
  const [text, setText] = useState(content);
  const [check, setCheck] = useState(null);
  const seq = useRef(0);
  useEffect(() => { setText(content); }, []); // the source is the author's while it is open
  const edit = async (v) => {
    setText(v);
    const n = ++seq.current;
    const r = await call("uu5:check", original, v).catch((e) => ({ ok: false, errors: [{ message: e.message }] }));
    if (n !== seq.current) return;
    setCheck(r);
    if (r.ok) onChange(v);
  };
  return (
    <div className="bk-source">
      <textarea className="bk-src-edit" spellCheck={false} value={text} onChange={(e) => edit(e.target.value)} rows={Math.min(30, Math.max(6, text.split("\n").length + 1))} aria-label={t("Zdroj sekce (uu5string)", "Section source (uu5string)")} />
      {check && !check.ok && <div className="bk-errs" role="alert"><strong>{t("Neuloženo — ", "Not saved — ")}</strong>{check.errors.map((e, i) => <div key={i}>{String(e.message).split("\n")[0]}</div>)}</div>}
      {check?.ok && check.known?.length > 0 && <div className="bk-note mute">{t(`Sekce má z uuBookKit ${check.known.length} známých nesrovnalostí, uložení nebrání.`, `The section has ${check.known.length} known issues from uuBookKit; they do not stop saving.`)}</div>}
    </div>
  );
}

/** A text of the book as uuBookKit shows it: its pictures loaded, captions and indexes as text (display.js). */
/** `objects`: the pictures, diagrams, tables… wrapped for the review layer, which can comment on them (sectionObjects.js). */
export function Shown({ text, img, lang, fallback, objects = false, signIn = true }) {
  const { shown } = useBookImages(plainImages(text, img), img);
  const ctx = useBookRefs();
  const refs = ctx ? { pages: ctx.pages, captions: captionsIn(ctx, lang), types: ctx.types, lang, fallback: fallback ?? ctx.fallback } : null;
  const one = inLanguage(shown, lang, fallback);
  const video = useVideoAccess(one, signIn);
  const ready = video.ok ? one : withoutStreams(one, lang);
  return <>{video.missing && <VideoSignIn base={video.missing} waiting={video.waiting} failed={video.error} />}<Uu5 text={forDisplay(objects ? markObjects(ready) : ready, { lang, refs })} /></>;
}

/** Whether the videos of uuMediaStreamingService in the text can be played: { ok, missing: the service without a token, waiting, error }. */
function useVideoAccess(text, auto) {
  const key = streamServices(text).join(" ");
  const [state, setState] = useState({ key: "", missing: null });
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const set = (s) => { if (live) setState({ key, ...s }); };
    const look = async () => {
      const r = await videoAccess(key.split(" "), call, { auto, onWait: (base) => set({ missing: base, waiting: true }) });
      set({ missing: r?.base ?? null, error: r?.error ?? null });
    };
    look();
    const off = on("account:changed", look); // signed in (here or elsewhere): the video appears by itself
    return () => { live = false; off?.(); };
  }, [key, auto]);
  const known = state.key === key;
  return { ok: !key || (known && !state.missing), missing: key && known ? state.missing : null, waiting: state.waiting, error: state.error };
}

/** The video needs a sign-in to its own service: the token of the book does not serve it. */
function VideoSignIn({ base, waiting, failed }) {
  const [clicked, setBusy] = useState(false);
  const busy = clicked || waiting;
  const [error, setError] = useState(null);
  const signIn = async (e) => {
    e.stopPropagation();
    setBusy(true); setError(null);
    try { await call("video:signIn", base); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <div className="bk-video-ask" role="status" onClick={(e) => e.stopPropagation()}>
      <span>{busy
        ? t("Video se načte, jakmile v prohlížeči projde přihlášení ke službě uuMediaStreaming.", "The video loads as soon as the sign-in to uuMediaStreaming passes in the browser.")
        : t("Video se zobrazí po přihlášení ke službě uuMediaStreaming.", "The video shows after you sign in to uuMediaStreaming.")}{!busy && (error ?? failed) ? ` (${error ?? failed})` : ""}</span>
      <button type="button" className="btn" disabled={busy} onClick={signIn}>{busy ? t("Čekám na přihlášení…", "Waiting for the sign-in…") : t("Přihlásit a zobrazit video", "Sign in and show the video")}</button>
    </div>
  );
}

/** The rich-text editor over a text of the book: its pictures shown, what it gives out with the addresses of uuBookKit. */
export function BookEditor({ value, img, onChange, ...rest }) {
  const { shown, back } = useBookImages(value, img);
  return <RichEditor value={shown} onChange={(v) => onChange(back(v))} {...rest} />;
}

/**
 * A uu5string rendered by uu5g05 (the components are loaded by the uu5 loader). A component that fails shows the source of its
 * section instead, and never takes the window down.
 */
export function Uu5({ text }) {
  const ctx = useBookRefs();
  let children;
  try { children = new Utils.Uu5String(text).toChildren(); } catch (e) { return <Source text={text} error={e} />; }
  // level 1 as the page of uuBookKit gives it (the name of the page): a UU5.Bricks.Section of the section is h2 there, not h1
  return <SectionBoundary text={text}><div className="bk-uu5" onClickCapture={(e) => openPageLink(e, ctx)}><LevelProvider level={1}>{children}</LevelProvider></div></SectionBoundary>;
}

/** A click on a link to a page of the book (#bk-page=<code>, display.js): the page opens in the studio, nothing navigates. */
function openPageLink(e, ctx) {
  const a = e.target.closest?.("a[href^='#bk-page=']");
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  const code = decodeURIComponent(a.getAttribute("href").slice("#bk-page=".length));
  if (code) ctx?.openPage?.(code);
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
  componentDidUpdate(prev) { if (prev.text !== this.props.text && this.state.error) this.setState({ error: null }); }
  render() { return this.state.error ? <Source text={this.props.text} error={this.state.error} /> : this.props.children; }
}
