// The page as uuBookKit shows it, and its editing: the name and the perex, then the sections one under another. Each section has three
// views: Náhled (rendered by uu5), Upravit (the texts and headers of the section, each in the rich-text editor, in the language of the
// book being edited; the components around them stay as they are) and Zdroj (the uu5string, checked before it is saved).
// Every change is saved into the project at once (undo ⌘Z); nothing goes to uuBookKit until Publikovat.
import React from "react";
import { useState, useEffect, useRef, useMemo, useCallback, Utils, BackgroundProvider } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { StateDot } from "@uun/uustudio-ui/states.jsx";
import { RichEditor } from "@uun/uustudio-ui/RichEditor.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { forDisplay } from "./display.js";
import { useBookImages } from "./useBookImages.js";
import { textParts, setPart, setPartRich, plainText } from "./textBlocks.js";
import { emptySection, languagesOf, splitLsi, lsiGet, lsiSet } from "./lsi.js";
import { inLanguage } from "./translation.js";
import { ReviewLayer } from "./Review.jsx";
import { projectUu5, fingerprint } from "./anchors.js";
import PictureDialog from "./PictureDialog.jsx";
import { textSegments, align, applyTexts } from "./wysiwyg.js";

const MODES = [["view", t("Náhled", "Preview")], ["edit", t("Upravit", "Edit")], ["source", t("Zdroj", "Source")]];

/** Saves the last value after `ms` of quiet (and when the component goes away). */
function useDebouncedSave(save, ms = 600) {
  const timer = useRef(null), pending = useRef(null);
  const flush = useCallback(() => { clearTimeout(timer.current); if (pending.current != null) { const v = pending.current; pending.current = null; save(v); } }, [save]);
  const push = useCallback((v) => { pending.current = v; clearTimeout(timer.current); timer.current = setTimeout(flush, ms); }, [flush, ms]);
  useEffect(() => () => flush(), [flush]);
  return push;
}

/** The fingerprint of the text of a page (as the main process counts it for "zrevidováno"). */
export const pageFingerprint = (sections, lang) => fingerprint(sections.map((s) => projectUu5(s.content ?? "", lang).text).join("\n"));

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

  return (
    <div className={`bk-page-wrap${review ? " with-review" : ""}`}>
    <Paper><article className="bk-page bk-paper" ref={rootRef}>
      {review && (
        <div className="bk-page-tools">
          <button type="button" className={`link${reviewed ? (fresh ? " bk-ok" : " bk-stale") : ""}`} title={reviewed ? (fresh ? t(`Zrevidováno ${reviewed.by ?? ""} ${new Date(reviewed.at).toLocaleString()}`, `Reviewed by ${reviewed.by ?? ""} ${new Date(reviewed.at).toLocaleString()}`) : t("Stránka se od revize změnila", "The page changed since the review")) : t("Označit stránku jako zrevidovanou", "Mark the page reviewed")}
            onClick={() => call("annotations:reviewed", dir, code, !fresh).catch((e) => toast(e.message, { err: true }))}>
            <Ico name="check" /> {reviewed ? (fresh ? t("Zrevidováno", "Reviewed") : t("Změněno od revize", "Changed since review")) : t("Označit jako zrevidované", "Mark reviewed")}
          </button>
          {review.onAsk && <button type="button" className="link" title={t("Agent projde text stránky a navrhne opravy pravopisu, stylu a terminologie jako návrhy úprav", "The agent reads the page and suggests fixes of spelling, style and terminology as suggested edits")} onClick={() => review.onLanguageReview(code, pageName)}><Ico name="sparkle" /> {t("Jazyková kontrola", "Language review")}</button>}
        </div>
      )}
      <h2 className="bk-title">
        <StateDot state={page.state} size={10} />
        {readOnly ? <span className="bk-name">{pageName}</span> : <PageName key={page.code} value={lsiText(page.name, lang) || ""} placeholder={page.code} onSave={(name) => mutate("updatePage", code, { name, lang })} />}
      </h2>
      {readOnly ? <>
        {(plainText(page.desc ?? "") || textParts(page.desc ?? "").some((p) => plainText(p.value))) && <div className="bk-desc"><Shown text={page.desc} img={img} lang={lang} fallback={book?.book?.primaryLanguage} /></div>}
        {sections.map((s) => <section key={s.code} className="bk-section bk-view bk-ro"><div className="bk-shown" data-annot-section={s.code}><Shown text={s.content ?? ""} img={img} lang={lang} fallback={book?.book?.primaryLanguage} /></div></section>)}
      </> : <>
      <Desc value={page.desc ?? ""} img={img} lang={lang} fallback={book?.book?.primaryLanguage} onSave={(desc) => mutate("updatePage", code, { desc })} />
      {sections.length === 0 && <p className="mute">{t("Stránka nemá žádné sekce.", "The page has no sections.")}</p>}
      {sections.map((s, i) => (
        <React.Fragment key={s.code}>
          <SectionView page={code} section={s} lang={lang} fallback={book?.book?.primaryLanguage} img={img} mode={modes[s.code] ?? "view"} setMode={(m) => setModes((x) => ({ ...x, [s.code]: m }))}
            first={i === 0} last={i === sections.length - 1} onMove={(d) => moveSection(s, d)} onRemove={() => removeSection(s)} onImage={() => setPicFor(s)}
            onSave={async (content) => { const r = await mutate("updateSection", code, s.code, content); if (r) s.content = content; return r; }} toast={toast} />
          <div className="bk-add"><button type="button" className="link" onClick={() => addSection(i + 1)}><Ico name="plus" /> {t("Sekce", "Section")}</button></div>
        </React.Fragment>
      ))}
      {sections.length === 0 && <div className="bk-add"><button type="button" className="link" onClick={() => addSection(0)}><Ico name="plus" /> {t("Sekce", "Section")}</button></div>}
      </>}
    </article></Paper>
    {picFor && <PictureDialog dir={dir} onClose={() => setPicFor(null)} onPicture={async (p) => { const s = picFor; if (await mutate("updateSection", code, s.code, `${s.content ?? "<uu5string/>"}${p.tag}`)) reload(); }} />}
    {review && <ReviewLayer dir={dir} page={code} pageName={pageName} lang={lang} rootRef={rootRef} items={review.items.filter((a) => a.page === code)} labels={review.labels} focus={review.focus} onAsk={review.onAsk ? (a, q) => review.onAsk(a, pageName, q) : null} mutateDone={() => reload()} />}
    </div>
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
  const empty = !plainText(value) && !textParts(value).some((p) => plainText(p.value)) && !/<(img|UU5\.Bricks\.Image|Uu5Elements\.Image)/i.test(value);
  const open = () => {
    // an empty perex starts as uuBookKit writes it: an Lsi item of the language with one text block
    if (empty && !splitLsi(value)) { latest.current = emptySection(lang); setContent(latest.current); }
    setEdit(true);
  };
  if (!edit) return empty
    ? <div className="bk-desc"><button type="button" className="link mute" onClick={open}>{t("+ Perex stránky", "+ Page perex")}</button></div>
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

function SectionView({ page, section, lang, fallback, img, mode, setMode, first, last, onMove, onRemove, onImage, onSave, toast }) {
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
      {mode === "view" && <div className="bk-shown" data-annot-section={section.code}><Shown text={content} img={img} lang={lang} fallback={fallback} /></div>}
      {mode === "edit" && (rich
        ? <><PartsEditor content={content} latest={latest} lang={lang} img={img} onChange={change} toEdit={() => setMode("source")} />
          <div className="bk-ip-foot"><button type="button" className="link" onClick={() => setRich(false)}>{t("Upravovat na místě", "Edit in place")}</button></div></>
        : <InPlace content={content} img={img} lang={lang} fallback={fallback} onChange={change} onRich={() => setRich(true)} />)}
      {mode === "source" && <SourceEditor original={section.content ?? ""} content={content} onChange={change} toast={toast} />}
    </section>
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

const ALLOWED_INPUT = /^(insertText|insertReplacementText|insertCompositionText|deleteContentBackward|deleteContentForward|deleteWordBackward|deleteWordForward|deleteSoftLineBackward|deleteSoftLineForward|deleteHardLineBackward|deleteHardLineForward|deleteByCut)$/;

/**
 * The section edited where it stands (WYSIWYG): rendered as the book shows it (rows, columns, cards, colours), its texts typed into in
 * place. Each text the reader sees is paired with its piece of the uu5string (wysiwyg.js); a change writes only that piece back, so
 * the components around it stay as they are. A text a component makes itself (a number, a rating, a table of contents) is not
 * editable. What is rendered is kept while the author types (the browser holds the text); it is rendered again when the section
 * changes from elsewhere (undo, the agent, the source).
 */
function InPlace({ content, img, lang, fallback, onChange, onRich }) {
  const [frozen, setFrozen] = useState(content);
  const emitted = useRef(content);
  const box = useRef(null);
  const map = useRef(null);
  const [count, setCount] = useState(null); // how many texts can be edited (null = not counted yet)
  useEffect(() => { if (content !== emitted.current) { emitted.current = content; map.current = null; setFrozen(content); } }, [content]);
  const shown = useMemo(() => <Shown text={frozen} img={img} lang={lang} fallback={fallback} />, [frozen, img.baseUri, img.awid, lang, fallback]);

  // pairs the text nodes shown with the pieces of the source (again whenever uu5 renders something more, until the author types)
  const build = useCallback(() => {
    const root = box.current;
    if (!root) return null;
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.data.trim()) nodes.push(n);
    const segs = textSegments(frozen);
    const pairs = align(nodes.map((n) => n.data), segs);
    const items = [];
    nodes.forEach((n, i) => { if (pairs[i] >= 0) items.push({ node: n, k: pairs[i], orig: n.data, parent: n.parentNode }); });
    // a text the source does not have is not typed into: its highest element without an editable text is closed for editing
    root.querySelectorAll("[data-ip-ro]").forEach((e) => { e.removeAttribute("contenteditable"); e.removeAttribute("data-ip-ro"); });
    const paired = new Set(items.map((x) => x.node));
    nodes.forEach((n, i) => {
      if (pairs[i] >= 0) return;
      let el = n.parentElement;
      while (el && el.parentElement && el.parentElement !== root && ![...paired].some((p) => el.parentElement.contains(p))) el = el.parentElement;
      if (el && el !== root && ![...paired].some((p) => el.contains(p))) { el.setAttribute("contenteditable", "false"); el.setAttribute("data-ip-ro", ""); }
    });
    root.querySelectorAll("img, svg, canvas, iframe").forEach((e) => { if (!e.closest("[data-ip-ro]")) { e.setAttribute("contenteditable", "false"); e.setAttribute("data-ip-ro", ""); } });
    map.current = { segs, items, other: new Set(nodes.filter((n, i) => pairs[i] < 0)), typed: false };
    setCount(items.length);
    return map.current;
  }, [frozen]);

  useEffect(() => {
    const root = box.current;
    if (!root) return;
    let timer = null;
    const again = () => { if (map.current?.typed) return; clearTimeout(timer); timer = setTimeout(build, 120); };
    again();
    const mo = new MutationObserver(again);
    mo.observe(root, { childList: true, subtree: true });
    const before = (e) => {
      if (!ALLOWED_INPUT.test(e.inputType)) { e.preventDefault(); return; }
      if (!map.current) build();
      map.current.typed = true;
    };
    root.addEventListener("beforeinput", before);
    return () => { mo.disconnect(); clearTimeout(timer); root.removeEventListener("beforeinput", before); };
  }, [build]);

  const input = () => {
    const m = map.current;
    if (!m) return;
    m.typed = true; // from now on the pairs stay (what the browser shows is the author's text)
    const texts = new Map();
    // a text typed over the whole of a text node: the browser drops the node and puts a new one (often outside its element); the new
    // node is the next text not shown before, after the previous text still in place
    const used = new Set(m.items.filter((x) => x.node.isConnected).map((x) => x.node));
    const fresh = [];
    const walker = document.createTreeWalker(box.current, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.data.trim() && !used.has(n) && !m.other.has(n) && !n.parentElement?.closest("[data-ip-ro]")) fresh.push(n);
    let prev = null;
    for (const it of m.items) {
      if (!it.node.isConnected) {
        const i = fresh.findIndex((c) => !prev || prev.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING);
        if (i >= 0) { it.node = fresh[i]; fresh.splice(i, 1); }
      }
      if (it.node.isConnected) prev = it.node;
      let v = it.node.isConnected ? it.node.data : "";
      if (it.node.isConnected) used.add(it.node);
      if (/^\s/.test(it.orig)) v = v.replace(/^\s+/, "");
      if (/\s$/.test(it.orig)) v = v.replace(/\s+$/, "");
      texts.set(it.k, texts.has(it.k) ? `${texts.get(it.k)} ${v}` : v);
    }
    const next = applyTexts(frozen, m.segs, texts);
    if (next !== emitted.current) { emitted.current = next; onChange(next); }
  };
  const key = (e) => {
    if (e.key === "Enter") e.preventDefault(); // a new paragraph or block: in the formatting editor or the source
    if ((e.metaKey || e.ctrlKey) && /^[biu]$/i.test(e.key)) e.preventDefault();
  };
  const paste = (e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s+/g, " ")); };

  return (
    <div className="bk-inplace">
      <div ref={box} className="bk-shown bk-ip" contentEditable suppressContentEditableWarning spellCheck onInput={input} onKeyDown={key} onPaste={paste} onDrop={(e) => e.preventDefault()}>{shown}</div>
      <div className="bk-ip-foot mute">
        {count === 0 ? t("Sekce nemá text, který jde upravit na místě.", "The section has no text to edit in place.") : t("Pište přímo do textu. Nový odstavec, formátování a komponenty:", "Type into the text. A new paragraph, formatting and components:")}
        {" "}<button type="button" className="link" onClick={onRich}>{t("editor formátování", "formatting editor")}</button>
      </div>
    </div>
  );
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
export function Shown({ text, img, lang, fallback }) {
  const { shown } = useBookImages(text, img);
  return <Uu5 text={forDisplay(inLanguage(shown, lang, fallback), { lang })} />;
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
  componentDidUpdate(prev) { if (prev.text !== this.props.text && this.state.error) this.setState({ error: null }); }
  render() { return this.state.error ? <Source text={this.props.text} error={this.state.error} /> : this.props.children; }
}
