// The page as uuBookKit shows it, and its editing: the name and the perex, then the sections one under another. Each section has three
// views: Náhled (rendered by uu5 as uuBookKit renders it), Upravit (Ecc: the components of the section edited where they stand, as in
// uuManagementKit; or the texts one by one in the formatting editor) and Zdroj (the uu5string, checked before it is saved).
// Every change is saved into the project at once (undo ⌘Z); nothing goes to uuBookKit until Publikovat.
import React from "react";
import { useState, useEffect, useRef, useMemo, useCallback, Utils, BackgroundProvider, LevelProvider } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { StateDot } from "@uun/uustudio-ui/states.jsx";
import { RichEditor } from "@uun/uustudio-ui/RichEditor.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { forDisplay } from "./display.js";
import { markObjects } from "./sectionObjects.js";
import { useBookImages } from "./useBookImages.js";
import { textParts, setPart, setPartRich, plainText, hasText } from "./textBlocks.js";
import { emptySection, languagesOf, splitLsi, lsiGet, lsiSet } from "./lsi.js";
import { inLanguage } from "./translation.js";
import { ReviewLayer } from "./Review.jsx";
import { projectUu5, fingerprint } from "./anchors.js";
import PictureDialog from "./PictureDialog.jsx";
import EccSection, { EccToolbarProvider, EccToolbar } from "./EccSection.jsx";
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
const SpellIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16 7 5l4 11M4.4 12.5h5.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /><path d="M13.5 9.5c0-1.4 1-2.2 2.4-2.2 1.5 0 2.4.8 2.4 2.3V16m0-3.6c-.6-.5-1.4-.8-2.4-.8-1.5 0-2.5.8-2.5 2.1 0 1.2.9 2.1 2.3 2.1 1.2 0 2-.6 2.6-1.6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /><path d="m12 19.5 2.2 2 4.3-4.3" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>;
/** Citation check: quotation marks with a magnifier. */
const CiteIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5V9.8C4 7.6 5.2 6.2 7.2 5.6M4 10h3.2v3.6H4M10 12.5V9.8c0-2.2 1.2-3.6 3.2-4.2M10 10h3.2v3.6H10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><circle cx="16.5" cy="15.5" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="m19.2 18.2 2.6 2.6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>;

export default function PageView({ dir, code, lang, book, mutate, review = null, readOnly = false }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [modes, setModes] = useState({}); // section code → mode
  const [picFor, setPicFor] = useState(null); // the section a picture goes into
  const toast = useToast();
  const rootRef = useRef(null);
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
  const fresh = reviewed && reviewed.fingerprint === pageFingerprint(sections, lang);
  const pageName = lsiText(page.name, lang) || page.code;
  const bookKitUrl = pageInBookKit(book, data.meta, code);

  return (
    <BookRefsScope page={code}>
    <div className={`bk-page-wrap${review ? " with-review" : ""}${review?.wide ? " bk-wide" : ""}`}>
    <Paper><EccToolbarProvider><article className="bk-page bk-paper" ref={rootRef}>
      {!readOnly && <EccToolbar />}
      {review ? (
        // the review tools: the state of the page on the left, the agent checks as one group, the view as quiet icons on the right
        <div className="bk-page-tools bk-pt">
          <button type="button" className={`bk-pt-btn bk-pt-state${reviewed ? (fresh ? " bk-ok" : " bk-stale") : ""}`} aria-pressed={Boolean(reviewed && fresh)} title={reviewed ? (fresh ? t(`Zrevidováno ${reviewed.by ?? ""} ${new Date(reviewed.at).toLocaleString()} · kliknutím zrušíte`, `Reviewed by ${reviewed.by ?? ""} ${new Date(reviewed.at).toLocaleString()} · click to undo`) : t("Stránka se od revize změnila · kliknutím ji označíte znovu", "The page changed since the review · click to mark it again")) : t("Označit stránku jako zrevidovanou", "Mark the page reviewed")}
            onClick={() => call("annotations:reviewed", dir, code, !fresh).catch((e) => toast(e.message, { err: true }))}>
            <Ico name={reviewed && !fresh ? "alert" : "check"} /><span className="bk-pt-long">{reviewed ? (fresh ? t("Zrevidováno", "Reviewed") : t("Změněno od revize", "Changed since review")) : t("Označit jako zrevidované", "Mark reviewed")}</span><span className="bk-pt-short">{reviewed ? (fresh ? t("Zrevidováno", "Reviewed") : t("Změněno", "Changed")) : t("Zrevidovat", "Review done")}</span>
          </button>
          <span className="grow" />
          {review.onAsk && (
            <span className="bk-pt-group" role="group" aria-label={t("Kontroly agentem", "Agent checks")}>
              <button type="button" className="bk-pt-btn" title={t("Agent projde text stránky a navrhne opravy pravopisu, stylu a terminologie jako návrhy úprav", "The agent reads the page and suggests fixes of spelling, style and terminology as suggested edits")} onClick={() => review.onLanguageReview(code, pageName)}><SpellIco /><span className="bk-pt-long">{t("Jazyková kontrola", "Language review")}</span><span className="bk-pt-short">{t("Jazyk", "Language")}</span></button>
              {review.onCitationCheck && <button type="button" className="bk-pt-btn" title={t("Agent vyhledá pasáže stránky na internetu, zkontroluje zdroje obrázků, tabulek a diagramů a nálezy zapíše jako komentáře", "The agent searches the internet for passages of the page, checks the sources of pictures, tables and diagrams and writes the findings as comments")} onClick={() => review.onCitationCheck(code, pageName)}><CiteIco /><span className="bk-pt-long">{t("Kontrola citací", "Citation check")}</span><span className="bk-pt-short">{t("Citace", "Citations")}</span></button>}
            </span>
          )}
          <span className="bk-pt-icons">
            {bookKitUrl && <button type="button" className="icon bk-pt-icon" title={t("Otevřít stránku v uuBookKit", "Open the page in uuBookKit")} aria-label={t("Otevřít v uuBookKit", "Open in uuBookKit")} onClick={() => call("help:openUrl", bookKitUrl).catch(() => {})}><Ico name="open" /></button>}
            {review.onWide && <button type="button" className={`icon bk-pt-icon${review.wide ? " on" : ""}`} aria-pressed={review.wide} title={review.wide ? t("Zúžit: vrátit agenta a strukturu knihy vedle stránky", "Narrow: bring back the agent and the book structure next to the page") : t("Na celou šířku: agent a struktura knihy ustoupí stranou (struktura zůstane jako lišta u okraje)", "Full width: the agent and the book structure step aside (the structure stays as a rail at the edge)")} aria-label={review.wide ? t("Zúžit", "Narrow") : t("Na celou šířku", "Full width")} onClick={() => review.onWide(!review.wide)}><WideIco on={review.wide} /></button>}
          </span>
        </div>
      ) : (
        <div className="bk-page-tools">
          <PageLink url={bookKitUrl} className="bk-open-left" />
        </div>
      )}
      <h2 className="bk-title">
        <StateDot state={page.state} size={10} />
        {readOnly ? <span className="bk-name">{pageName}</span> : <PageName key={page.code} value={lsiText(page.name, lang) || ""} placeholder={page.code} onSave={(name) => mutate("updatePage", code, { name, lang })} />}
      </h2>
      {readOnly ? <>
        {hasText(page.desc) && <div className="bk-desc"><Shown text={page.desc} img={img} lang={lang} fallback={book?.book?.primaryLanguage} /></div>}
        {sections.map((s) => <section key={s.code} className="bk-section bk-view bk-ro"><div className="bk-shown" data-annot-section={s.code}><Shown text={s.content ?? ""} img={img} lang={lang} fallback={book?.book?.primaryLanguage} objects={Boolean(review)} /></div></section>)}
      </> : <>
      <Desc value={page.desc ?? ""} img={img} lang={lang} fallback={book?.book?.primaryLanguage} onSave={(desc) => mutate("updatePage", code, { desc })} />
      {sections.length === 0 && <p className="mute">{t("Stránka nemá žádné sekce.", "The page has no sections.")}</p>}
      {sections.map((s, i) => (
        <React.Fragment key={s.code}>
          <SectionView page={code} section={s} objects={Boolean(review)} lang={lang} fallback={book?.book?.primaryLanguage} img={img} mode={modes[s.code] ?? "view"} setMode={(m) => setModes((x) => ({ ...x, [s.code]: m }))}
            first={i === 0} last={i === sections.length - 1} onMove={(d) => moveSection(s, d)} onRemove={() => removeSection(s)} onImage={() => setPicFor(s)}
            onSave={async (content) => { const r = await mutate("updateSection", code, s.code, content); if (r) s.content = content; return r; }} toast={toast} />
          <div className="bk-add"><button type="button" className="link" onClick={() => addSection(i + 1)}><Ico name="plus" /> {t("Sekce", "Section")}</button></div>
        </React.Fragment>
      ))}
      {sections.length === 0 && <div className="bk-add"><button type="button" className="link" onClick={() => addSection(0)}><Ico name="plus" /> {t("Sekce", "Section")}</button></div>}
      </>}
    </article></EccToolbarProvider></Paper>
    {picFor && <PictureDialog dir={dir} onClose={() => setPicFor(null)} onPicture={async (p) => { const s = picFor; if (await mutate("updateSection", code, s.code, `${s.content ?? "<uu5string/>"}${p.tag}`)) reload(); }} />}
    {review && <ReviewLayer dir={dir} page={code} pageName={pageName} lang={lang} rootRef={rootRef} items={review.items.filter((a) => a.page === code)} labels={review.labels} focus={review.focus} onAsk={review.onAsk ? (a, q) => review.onAsk(a, pageName, q) : null} mutateDone={() => reload()} />}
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

function SectionView({ page, section, objects = false, lang, fallback, img, mode, setMode, first, last, onMove, onRemove, onImage, onSave, toast }) {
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
  const info = [m?.uuIdentityName ? t(`Naposledy upravil(a) ${m.uuIdentityName}`, `Last edited by ${m.uuIdentityName}`) : t("Nová sekce", "New section"), m?.rev != null ? `rev ${m.rev}` : "", m?.locked ? t(`zamknuto (${m.locked.by})`, `locked (${m.locked.by})`) : "", langs.length > 1 ? langs.join(", ") : ""].filter(Boolean).join(" · ");

  return (
    <section className={`bk-section bk-${mode}`} data-code={section.code}>
      {/* the tools of the section show on hover (and while it is edited), the details in the tooltip of the mode switch */}
      <div className="bk-section-bar">
        <div className="seg" role="tablist" aria-label={t("Zobrazení sekce", "Section view")} title={info}>
          {MODES.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>{label}</button>)}
        </div>
        {m?.locked && <span className="bk-lock" title={info}><Ico name="shield" /></span>}
        <button type="button" className="icon" disabled={first} title={t("Posunout výš", "Move up")} onClick={() => onMove(-1)}><Ico name="chevU" /></button>
        <button type="button" className="icon" disabled={last} title={t("Posunout níž", "Move down")} onClick={() => onMove(1)}><Ico name="chevD" /></button>
        {onImage && <button type="button" className="icon" title={t("Vložit obrázek na konec sekce", "Insert a picture at the end of the section")} onClick={onImage}><Ico name="crop" /></button>}
        <button type="button" className="icon" title={t("Odstranit sekci", "Remove the section")} onClick={onRemove}><Ico name="trash" /></button>
      </div>
      {mode === "view" && <div className="bk-shown" data-annot-section={section.code}><Shown text={content} img={img} lang={lang} fallback={fallback} objects={objects} /></div>}
      {mode === "edit" && (rich
        ? <><PartsEditor content={content} latest={latest} lang={lang} img={img} onChange={change} toEdit={() => setMode("source")} />
          <div className="bk-ip-foot"><button type="button" className="link" onClick={() => setRich(false)}>{t("Upravovat komponenty na místě", "Edit the components in place")}</button></div></>
        : <><EccSection content={content} img={img} lang={lang} onChange={change} />
          <div className="bk-ip-foot mute">{t("Klikněte na komponentu, nástroje má lišta nahoře. Texty jeden po druhém:", "Click a component, its tools are in the bar at the top. The texts one by one:")}{" "}
            <button type="button" className="link" onClick={() => setRich(true)}>{t("editor formátování", "formatting editor")}</button></div></>)}
      {mode === "source" && <SourceEditor original={section.content ?? ""} content={content} onChange={change} toast={toast} />}
    </section>
  );
}

/** Arrows out (full width) or in (back). */
function WideIco({ on }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
      {on ? <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" /> : <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />}
    </svg>
  );
}

/** The texts and headers of the section in `lang` (or of no language), each with the components it sits in; columns of a row side by side. */
function PartsEditor({ content, latest, lang, img, onChange, toEdit }) {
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
export function Paper({ children }) {
  return <div className="bk-paper-box"><BackgroundProvider background="light">{children}</BackgroundProvider></div>;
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
export function Shown({ text, img, lang, fallback, objects = false }) {
  const { shown } = useBookImages(text, img);
  const ctx = useBookRefs();
  const refs = ctx ? { pages: ctx.pages, captions: captionsIn(ctx, lang), lang, fallback: fallback ?? ctx.fallback } : null;
  const one = inLanguage(shown, lang, fallback);
  return <Uu5 text={forDisplay(objects ? markObjects(one) : one, { lang, refs })} />;
}

/** The rich-text editor over a text of the book: its pictures shown, what it gives out with the addresses of uuBookKit. */
function BookEditor({ value, img, onChange, ...rest }) {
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
