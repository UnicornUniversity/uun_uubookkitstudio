// The card "O knize" of the view Look: what the book shows outside its pages — the description (…/aboutBook and the tile of the book),
// the intro (…/book/intro), the name, the copyright, the ISBN and the tags. Laid out as the course settings of uuCourseKit Studio
// (Frame of editors.jsx: Discard + Save in the head, "Saved ✓" when there is nothing to save; cv-card ed-form; a field per language with
// its language badge; a uu5string field with Visual / Source / Preview). A book of several languages has a switch of the language with
// "!" at a language that lacks a text. Saving goes through book:mutate (setBookInfo, setBookText): undo, the journal, published as the
// rest of the settings of the book.
import React from "react";
import { useState, useEffect, useRef, useMemo } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { PartsEditor, Shown, Paper } from "./PageView.jsx";
import { splitLsi, lsiGet, lsiSet } from "./lsi.js";
import { hasText } from "./textBlocks.js";

const TEXTS = [
  ["desc", t("Popis knihy", "Description of the book"), t("Na stránce O knize a na dlaždici knihy.", "On the page About the book and on the tile of the book.")],
  ["intro", t("Úvod knihy", "Intro of the book"), t("Úvodní stránka knihy: co v knize je, pro koho, jak získat přístup. Vidí ji i čtenář bez přístupu.", "The intro page of the book: what the book holds, for whom, how to get access. A reader without access sees it too.")],
];
const EMPTY_BLOCK = `<Uu5RichTextBricks.Block uu5String="<uu5string/>"/>`;

/** The text of one language of a book text (null: none); a text without Lsi belongs to the primary language. */
function textOf(content, lang, primary) {
  if (!content) return null;
  if (splitLsi(content)) return lsiGet(content, lang);
  return lang === primary ? content : null;
}
/** The book text with the text of `lang` replaced; a text without Lsi gets one (what it had stays the primary language). */
function withText(content, lang, primary, text) {
  const body = String(text ?? "").replace(/^\s*<uu5string\s*\/>/, "");
  if (content && splitLsi(content)) return lsiSet(content, lang, `<uu5string/>${body}`);
  const old = String(content ?? "").replace(/^\s*<uu5string\s*\/>/, "").trim();
  const item = (l, inner) => `<UU5.Bricks.Lsi.Item language="${l}">${inner}</UU5.Bricks.Lsi.Item>`;
  return `<uu5string/><UU5.Bricks.Lsi>${old && primary !== lang ? item(primary, old) : ""}${item(lang, body)}</UU5.Bricks.Lsi>`;
}

const fromBook = (b) => ({
  name: { ...(b?.name ?? {}) }, copyright: { ...(b?.copyright ?? {}) }, isbn: b?.isbn ?? "", tags: (b?.tags ?? []).join(", "),
  desc: b?.desc ?? "", intro: b?.intro ?? "",
});
const tagList = (s) => [...new Set(String(s).split(",").map((x) => x.trim()).filter(Boolean))];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A uu5string text of the book in one language: Visual (its texts in the rich-text editor) / Source / Preview, as Uu5Field of uuCourseKit Studio. */
function BookTextField({ label, help, content, lang, primary, img, onChange, readOnly }) {
  const text = textOf(content, lang, primary);
  const [mode, setMode] = useState(readOnly ? "preview" : "visual");
  const latest = useRef(content);
  latest.current = content;
  const shown = text ?? "";
  return (
    <div className="ef wide">
      <div className="ef-head">
        <span className="ef-label">{label} <span className="ef-lang">{lang}</span></span>
        <span className="grow" />
        {!readOnly && (
          <span className="ef-seg" role="radiogroup" aria-label={t("Zobrazení", "View")}>
            {[["visual", t("Vizuálně", "Visual")], ["split", t("Zdroj", "Source")], ["preview", t("Náhled", "Preview")]].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)}>{l}</button>)}
          </span>
        )}
      </div>
      {mode === "visual" && !readOnly
        ? (text == null || !text.replace(/^\s*<uu5string\s*\/>/, "").trim()
          ? <div className="ab-empty mute">{t(`Text v jazyce ${lang} zatím není.`, `There is no text in ${lang} yet.`)} <button type="button" className="link" onClick={() => onChange(withText(content, lang, primary, EMPTY_BLOCK))}><Ico name="plus" />{t("Začít psát", "Start writing")}</button></div>
          : <PartsEditor content={splitLsi(content) ? content : `<uu5string/>${shown.replace(/^\s*<uu5string\s*\/>/, "")}`} latest={latest} lang={lang} img={img}
              onChange={(v) => onChange(splitLsi(content) ? v : withText(content, lang, primary, v))} toEdit={() => setMode("split")} />)
        : <div className={`ef-uu5 ${mode === "split" && !readOnly ? "split" : "preview"}`}>
          {mode === "split" && !readOnly && <textarea className="field mono" rows={8} spellCheck={false} value={shown} placeholder="<uu5string/>…" onChange={(e) => onChange(withText(content, lang, primary, e.target.value))} aria-label={t(`${label} — zdroj (uu5string)`, `${label} — source (uu5string)`)} />}
          <div className="ab-preview">{text ? <Paper><Shown text={text} img={img} lang={lang} /></Paper> : <span className="mute">—</span>}</div>
        </div>}
      {help && <span className="ef-help">{help}</span>}
    </div>
  );
}

export default function BookAbout({ book, lang, mutate }) {
  const b = book?.book ?? {};
  const languages = b.languages?.length ? b.languages : [b.primaryLanguage ?? lang ?? "cs"];
  const primary = b.primaryLanguage ?? languages[0];
  const ref = book?.project?.book ?? {};
  const img = { baseUri: ref.baseUri, awid: ref.awid };
  const [lng, setLng] = useState(languages.includes(lang) ? lang : primary);
  useEffect(() => { if (!languages.includes(lng)) setLng(languages.includes(lang) ? lang : primary); }, [languages.join(","), lang]);

  const saved = useMemo(() => fromBook(b), [b.name, b.copyright, b.isbn, b.tags, b.desc, b.intro]);
  const [d, setD] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState(null);
  const dirty = !same(d, saved);
  // what came from elsewhere (the agent, a pull) shows while the author has nothing of their own to save
  const prev = useRef(saved);
  useEffect(() => { if (same(d, prev.current)) setD(saved); prev.current = saved; }, [saved]);
  const set = (patch) => { setD((x) => ({ ...x, ...patch })); setErrors(null); };
  const setLsiField = (k, v) => set({ [k]: { ...d[k], [lng]: v } });

  const missing = Object.fromEntries(languages.map((l) => [l, [
    !String(d.name[l] ?? "").trim() && t("název", "name"),
    ...TEXTS.filter(([k]) => { const x = textOf(d[k], l, primary); return !x || !hasText(x); }).map(([k]) => (k === "desc" ? t("popis", "description") : t("úvod", "intro"))),
  ].filter(Boolean)]).filter(([, m]) => m.length));
  const multi = languages.length > 1;

  const save = async () => {
    if (!mutate || saving) return;
    setSaving(true); setErrors(null);
    try {
      // the texts first checked as a section edit is (the uu5string must stay valid)
      const errs = [];
      for (const [k, label] of TEXTS) {
        if (d[k] === saved[k]) continue;
        const r = await call("uu5:check", saved[k], d[k]).catch((e) => ({ ok: false, errors: [{ message: e.message }] }));
        if (!r.ok) errs.push(...r.errors.map((e) => `${label}: ${String(e.message).split("\n")[0]}`));
      }
      if (errs.length) { setErrors(errs); return; }
      const info = {};
      for (const k of ["name", "copyright"]) {
        if (same(d[k], saved[k])) continue;
        const keys = new Set([...Object.keys(d[k]), ...Object.keys(saved[k])]);
        info[k] = Object.fromEntries([...keys].map((l) => [l, String(d[k][l] ?? "").trim()]));
      }
      if (d.isbn.trim() !== saved.isbn) info.isbn = d.isbn.trim();
      if (!same(tagList(d.tags), tagList(saved.tags))) info.tags = tagList(d.tags);
      if (Object.keys(info).length && !(await mutate("setBookInfo", info))) return;
      for (const [k] of TEXTS) {
        if (d[k] === saved[k]) continue;
        // one language at a time (as the agent writes them), the whole text when it has no Lsi the editor reads
        if (splitLsi(d[k])) {
          for (const l of languages) {
            const now = textOf(d[k], l, primary), was = textOf(saved[k], l, primary);
            if (now != null && now !== was && !(await mutate("setBookText", k, l, now))) return;
          }
        } else if (!(await mutate("setBookText", k, null, d[k]))) return;
      }
    } finally { setSaving(false); }
  };

  return (
    <div className="cv-card bt-card ab">
      <div className="gv-head ed-head">
        <b>{t("O knize", "About the book")}</b>
        {multi && (
          <span className="ef-seg ab-langs" role="radiogroup" aria-label={t("Jazyk", "Language")}>
            {languages.map((l) => <button key={l} type="button" role="radio" aria-checked={l === lng} onClick={() => setLng(l)}
              title={missing[l] ? t(`V jazyce ${l} chybí: ${missing[l].join(", ")}`, `${l} lacks: ${missing[l].join(", ")}`) : t(`Údaje v jazyce ${l}`, `The texts in ${l}`)}>{l}{missing[l] && <span className="ab-miss" aria-label={t("chybí text", "text missing")}>!</span>}</button>)}
          </span>
        )}
        <span className="grow" />
        {mutate && (
          <div className="ed-save" aria-live="polite">
            {saving ? <span className="ed-state mute">{t("Ukládám…", "Saving…")}</span>
              : dirty ? <>
                <button type="button" className="quiet" onClick={() => { setD(saved); setErrors(null); }}>{t("Zahodit", "Discard")}</button>
                <button type="button" className="primary" onClick={save}>{t("Uložit", "Save")}</button>
              </>
              : <span className="ed-state saved" title={t("Všechny změny jsou uložené", "All changes are saved")}><Ico name="check" />{t("Uloženo", "Saved")}</span>}
          </div>
        )}
      </div>
      {multi && Object.keys(missing).length > 0 && <p className="mute ab-note">{Object.entries(missing).map(([l, m]) => `${l}: ${t("chybí", "lacks")} ${m.join(", ")}`).join(" · ")}</p>}
      {errors && <div className="cv-card cv-warn"><b>{t("Neuloženo", "Not saved")}</b>{errors.map((e, i) => <div key={i} className="mute">{e}</div>)}</div>}
      <div className="ed-form">
        <h3 className="od-h wide">{t("Základní údaje", "Basics")}</h3>
        <label className="ef wide">
          <span className="ef-label">{t("Název knihy", "Book name")} <span className="ef-lang">{lng}</span></span>
          <input className="field" value={d.name[lng] ?? ""} readOnly={!mutate} placeholder={lsiText(d.name, primary)} onChange={(e) => setLsiField("name", e.target.value)} />
        </label>
        <label className="ef wide">
          <span className="ef-label">Copyright <span className="ef-lang">{lng}</span></span>
          <input className="field" value={d.copyright[lng] ?? ""} readOnly={!mutate} placeholder="© 2026 …" onChange={(e) => setLsiField("copyright", e.target.value)} />
        </label>
        <label className="ef">
          <span className="ef-label">ISBN</span>
          <input className="field" value={d.isbn} readOnly={!mutate} placeholder="978-…" onChange={(e) => set({ isbn: e.target.value })} />
          <span className="ef-help">{t("ISBN-10 nebo ISBN-13; prázdné = bez ISBN.", "ISBN-10 or ISBN-13; empty = no ISBN.")}</span>
        </label>
        <label className="ef">
          <span className="ef-label">{t("Štítky", "Tags")}</span>
          <input className="field" value={d.tags} readOnly={!mutate} placeholder={t("oddělené čárkou", "separated by commas")} onChange={(e) => set({ tags: e.target.value })} />
          <span className="ef-help">{t("Nejvýše 20, oddělené čárkou.", "At most 20, separated by commas.")}</span>
        </label>
      </div>
      {TEXTS.map(([k, label, help]) => (
        <div key={k} className="ed-form ab-text">
          <BookTextField key={`${k}-${lng}`} label={label} help={help} content={d[k]} lang={lng} primary={primary} img={img} readOnly={!mutate} onChange={(v) => set({ [k]: v })} />
        </div>
      ))}
      <p className="mute bt-note">{t("V uuBookKit se změní s publikováním (nastavení knihy). Agent je umí napsat podle obsahu knihy.", "They change in uuBookKit when you publish (the settings of the book). The agent can write them from the content of the book.")}</p>
    </div>
  );
}
