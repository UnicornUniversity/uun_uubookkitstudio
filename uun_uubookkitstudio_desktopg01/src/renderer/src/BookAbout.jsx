// The view "O knize" (its own tab next to Struktura): what the book shows outside its pages — the description (…/aboutBook and the tile of the book),
// the intro (…/book/intro), the name, the copyright, the ISBN, the tags and the authors (getAboutBook / setAboutBook). Laid out as the course settings of uuCourseKit Studio
// (Frame of editors.jsx: Discard + Save in the head, "Saved ✓" when there is nothing to save; cv-card ed-form; a field per language with
// its language badge; a uu5string field with Visual / Source / Preview). A book of several languages has a switch of the language with
// "!" at a language that lacks a text. Saving goes through book:mutate (setBookInfo, setBookText): undo, the journal, published as the
// rest of the settings of the book.
import React from "react";
import { useState, useEffect, useRef, useMemo } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { PartsEditor, BookEditor, Shown, Paper } from "./PageView.jsx";
import { splitLsi, lsiGet, lsiSet } from "./lsi.js";
import { hasText, textParts } from "./textBlocks.js";
import PersonPicker from "./PersonPicker.jsx";
import { feedbackOf, withFeedback, flsBase, validProduct } from "./feedbackButton.js";

const TEXTS = [
  ["desc", t("Popis v nastavení knihy", "Description in the settings of the book"), t("Popis z nastavení knihy v uuBookKit (sekce desc knihy); na stránce O knize se neukazuje.", "The description from the settings of the book in uuBookKit (the desc section of the book); the page About the book does not show it.")],
  ["aboutDesc", t("Popis", "Description"), t("„Popis“ na stránce O knize, nad autory (často s tlačítkem pro nahlášení požadavku). Jiný text než popis v nastavení knihy.", "“Description” on the page About the book, above the authors (often with a button to report a request). Another text than the description in the settings of the book.")],
  ["intro", t("Úvod knihy", "Intro of the book"), t("Úvodní stránka knihy: co v knize je, pro koho, jak získat přístup. Vidí ji i čtenář bez přístupu.", "The intro page of the book: what the book holds, for whom, how to get access. A reader without access sees it too.")],
];
const TEXT = Object.fromEntries(TEXTS.map(([k, label, help]) => [k, [label, help]]));
const EMPTY_BLOCK = `<Uu5RichTextBricks.Block uu5String="<uu5string/>"/>`;

/** The text of one language of a book text (null: none); a text without Lsi belongs to the primary language. */
function textOf(content, lang, primary) {
  if (!content) return null;
  if (splitLsi(content)) return lsiGet(content, lang);
  return lang === primary ? content : null;
}
/**
 * The book text with the text of `lang` replaced; a text without Lsi gets one (what it had stays the primary language), except in a
 * book of one language, where it stays without (as uuBookKit writes the page About the book).
 */
function withText(content, lang, primary, text, multi = true) {
  const body = String(text ?? "").replace(/^\s*<uu5string\s*\/>/, "");
  if (content && splitLsi(content)) return lsiSet(content, lang, `<uu5string/>${body}`);
  if (!multi) return `<uu5string/>${body}`;
  const old = String(content ?? "").replace(/^\s*<uu5string\s*\/>/, "").trim();
  const item = (l, inner) => `<UU5.Bricks.Lsi.Item language="${l}">${inner}</UU5.Bricks.Lsi.Item>`;
  return `<uu5string/><UU5.Bricks.Lsi>${old && primary !== lang ? item(primary, old) : ""}${item(lang, body)}</UU5.Bricks.Lsi>`;
}

const AUTHORS = [["leadingAuthorList", t("Hlavní autoři", "Lead authors")], ["otherAuthorList", t("Další autoři", "Other authors")]];
const fromBook = (b) => ({
  name: { ...(b?.name ?? {}) }, copyright: { ...(b?.copyright ?? {}) }, isbn: b?.isbn ?? "", tags: (b?.tags ?? []).join(", "),
  desc: b?.desc ?? "", intro: b?.intro ?? "", aboutDesc: b?.aboutDesc ?? null,
  ...Object.fromEntries(AUTHORS.map(([k]) => [k, b?.[k] ? JSON.parse(JSON.stringify(b[k])) : null])),
  colophon: b?.colophon ? JSON.parse(JSON.stringify(b.colophon)) : null,
  // the uuFls of the button for feedback in the description of the page (UuFls.Bricks.CreateIssueButton)
  fls: b?.aboutDesc != null ? feedbackOf(b.aboutDesc) ?? { flsBaseUri: "", productCode: "" } : null,
});
const cleanFls = (f) => (f ? { flsBaseUri: String(f.flsBaseUri ?? "").trim(), productCode: String(f.productCode ?? "").trim() } : null);
/** The role of an author in one language (uuBookKit keeps it as a text or as { <lang>: text }; a text belongs to the primary language). */
const roleIn = (role, lang, primary) => (role && typeof role === "object" ? role[lang] ?? "" : lang === primary ? role ?? "" : "");
const withRole = (role, lang, primary, v) => ({ ...(role && typeof role === "object" ? role : role ? { [primary]: role } : {}), [lang]: v });

/** A list editor: rows with move up / down / remove, an add button (ListEditor of uuCourseKit Studio, fields.jsx). */
function ListEditor({ items, onChange, render, make, max = 99, addLabel = t("Přidat", "Add") }) {
  const move = (i, d) => { const l = [...items]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; onChange(l); };
  return (
    <div className="le">
      {items.map((it, i) => (
        <div key={i} className="le-row">
          <span className="le-n">{`${i + 1}.`}</span>
          <div className="le-body">{render(it, (v) => onChange(items.map((x, n) => (n === i ? v : x))), i)}</div>
          <span className="le-tools">
            <button type="button" className="icon" title={t("Nahoru", "Up")} aria-label={t("Nahoru", "Up")} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" className="icon" title={t("Dolů", "Down")} aria-label={t("Dolů", "Down")} disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button type="button" className="icon" title={t("Odebrat", "Remove")} aria-label={t("Odebrat", "Remove")} onClick={() => onChange(items.filter((_, n) => n !== i))}><Ico name="cross" /></button>
          </span>
        </div>
      ))}
      <button type="button" className="quiet sm" disabled={items.length >= max} onClick={() => onChange([...items, make()])}><Ico name="plus" />{addLabel}</button>
    </div>
  );
}
/** An author as it is saved: no empty roles, uuIdentity or code (cleanAuthors drops a row without a name). */
const cleanAuthors = (list) => (list ?? []).filter((a) => String(a.name ?? "").trim()).map((a) => {
  const role = a.role && typeof a.role === "object" ? Object.fromEntries(Object.entries(a.role).filter(([, v]) => String(v ?? "").trim())) : a.role;
  const { code, uuIdentity, desc } = a;
  return { name: a.name, ...(role && (typeof role === "string" || Object.keys(role).length) ? { role } : {}), ...(desc ? { desc } : {}), ...(uuIdentity ? { uuIdentity } : code ? { code } : {}) };
});
const cleanColo = (c) => (c ? { publisher: String(c.publisher ?? "").trim(), yearOfPublishing: c.yearOfPublishing ? Number(c.yearOfPublishing) : null, edition: Object.fromEntries(Object.entries(c.edition ?? {}).filter(([, v]) => String(v ?? "").trim())), isbn: Object.fromEntries(Object.entries(c.isbn ?? {}).filter(([, v]) => String(v ?? "").trim())) } : null);
const normal = (x) => ({ ...x, tags: tagList(x.tags), isbn: String(x.isbn ?? "").trim(), leadingAuthorList: x.leadingAuthorList && cleanAuthors(x.leadingAuthorList), otherAuthorList: x.otherAuthorList && cleanAuthors(x.otherAuthorList), colophon: cleanColo(x.colophon), fls: cleanFls(x.fls) });
const tagList = (s) => [...new Set(String(s).split(",").map((x) => x.trim()).filter(Boolean))];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A uu5string text of the book in one language: Visual (its texts in the rich-text editor) / Source / Preview, as Uu5Field of uuCourseKit Studio. */
function BookTextField({ label, help, content, lang, primary, img, onChange, readOnly, multi }) {
  const text = textOf(content, lang, primary);
  // the texts open as the preview (as the book shows them); Visual or Source is the author's choice
  const [mode, setMode] = useState("preview");
  const latest = useRef(content);
  latest.current = content;
  const shown = text ?? "";
  // a text of plain text and formatting only (no rich-text blocks, no components): the rich-text editor over the whole text
  const plain = text != null && !textParts(text).length && !/<(?!\/?(uu5string|strong|em|b|i|u|s|br|a|span|code|sup|sub|p)\b)\w/.test(text);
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
          ? <div className="ab-empty mute">{t(`Text v jazyce ${lang} zatím není.`, `There is no text in ${lang} yet.`)} <button type="button" className="link" onClick={() => onChange(withText(content, lang, primary, EMPTY_BLOCK, multi))}><Ico name="plus" />{t("Začít psát", "Start writing")}</button></div>
          : plain ? <BookEditor value={/^\s*<uu5string\s*\/>/.test(shown) ? shown : `<uu5string/>${shown}`} img={img} onChange={(v) => onChange(withText(content, lang, primary, v, multi))} />
          : <PartsEditor content={splitLsi(content) ? content : `<uu5string/>${shown.replace(/^\s*<uu5string\s*\/>/, "")}`} latest={latest} lang={lang} img={img}
              onChange={(v) => onChange(splitLsi(content) ? v : withText(content, lang, primary, v, multi))} toEdit={() => setMode("split")} />)
        : <div className={`ef-uu5 ${mode === "split" && !readOnly ? "split" : "preview"}`}>
          {mode === "split" && !readOnly && <textarea className="field mono" rows={8} spellCheck={false} value={shown} placeholder="<uu5string/>…" onChange={(e) => onChange(withText(content, lang, primary, e.target.value, multi))} aria-label={t(`${label} — zdroj (uu5string)`, `${label} — source (uu5string)`)} />}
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

  const saved = useMemo(() => fromBook(b), [b]);
  const [d, setD] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState(null);
  // compared as it would be saved: an author row without a person, an empty role of a language, spaces in the tags are no change
  const dirty = !same(normal(d), normal(saved));
  // what came from elsewhere (the agent, a pull) shows in every field the author has not changed here; their own changes stay
  const prev = useRef(saved);
  useEffect(() => {
    const was = prev.current;
    prev.current = saved;
    setD((cur) => Object.fromEntries(Object.keys(saved).map((k) => [k, same(cur[k], was[k]) ? saved[k] : cur[k]])));
  }, [saved]);
  const set = (patch) => { setD((x) => ({ ...x, ...patch })); setErrors(null); };
  const setLsiField = (k, v) => set({ [k]: { ...d[k], [lng]: v } });
  const colo = d.colophon ?? { publisher: "", yearOfPublishing: null, edition: {}, isbn: {} };
  const setColo = (patch) => set({ colophon: { ...colo, ...patch } });
  const fls = d.fls ?? { flsBaseUri: "", productCode: "" };
  const setFls = (patch) => set({ fls: { ...fls, ...patch } });
  const flsEmpty = !fls.flsBaseUri.trim() && !fls.productCode.trim();
  const flsBad = !flsEmpty && !flsBase(fls.flsBaseUri), productBad = !flsEmpty && !validProduct(fls.productCode);

  const missing = Object.fromEntries(languages.map((l) => [l, [
    !String(d.name[l] ?? "").trim() && t("název", "name"),
    ...TEXTS.filter(([k]) => d[k] != null && (() => { const x = textOf(d[k], l, primary); return !x || !hasText(x) && !/<\w/.test(x.replace(/^\s*<uu5string\s*\/>/, "")); })()).map(([k]) => ({ desc: t("popis", "description"), intro: t("úvod", "intro"), aboutDesc: t("text O knize", "text of About the book") }[k])),
    AUTHORS.some(([k]) => (d[k] ?? []).some((a) => a.name && !String(roleIn(a.role, l, primary)).trim())) && t("role autora", "role of an author"),
  ].filter(Boolean)]).filter(([, m]) => m.length));
  const pulled = AUTHORS.some(([k]) => b[k] != null);
  const authors = (key, title) => (
    <div className="ef wide">
      <span className="ef-label">{title}</span>
      {mutate ? <ListEditor items={d[key] ?? []} onChange={(v) => set({ [key]: v })} make={() => ({ name: "", role: { [lng]: "" } })} addLabel={t("Přidat autora", "Add author")}
        render={(a, put) => <div className="ef-author"><PersonPicker value={a} placeholder={a.name && !a.uuIdentity ? t(`${a.name} — vyhledat v Plus4U People…`, `${a.name} — search Plus4U People…`) : undefined} onPick={(p) => put({ ...a, ...p, code: undefined })} /><input className="field" placeholder={`Role (${lng})`} value={roleIn(a.role, lng, primary)} onChange={(e) => put({ ...a, role: withRole(a.role, lng, primary, e.target.value) })} aria-label={t("Role", "Role")} /></div>} />
        : (d[key] ?? []).length ? <ul className="ab-authors">{d[key].map((a, i) => <li key={i}><b>{a.name}</b>{roleIn(a.role, lng, primary) ? <span className="mute"> · {roleIn(a.role, lng, primary)}</span> : null}</li>)}</ul> : <span className="mute">—</span>}
    </div>
  );
  const multi = languages.length > 1;

  const save = async () => {
    if (!mutate || saving) return;
    const draft = d;
    setSaving(true); setErrors(null);
    try {
      // the uuFls goes into the button of the description (the description is then saved as the text it is)
      let d = draft;
      if (d.aboutDesc != null && !same(cleanFls(d.fls), cleanFls(saved.fls))) {
        try { d = { ...d, aboutDesc: withFeedback(d.aboutDesc, cleanFls(d.fls), primary) }; }
        catch { setErrors([t("Zpětná vazba: zadejte adresu uuFls (https://uuapp.plus4u.net/uu-flsg01-main/…) i kód produktu (např. support/bkbacsys), nebo nechte obě pole prázdná.", "Feedback: give the address of uuFls (https://uuapp.plus4u.net/uu-flsg01-main/…) and the code of the product (e.g. support/bkbacsys), or leave both empty.")]); return; }
      }
      // the texts first checked as a section edit is (the uu5string must stay valid)
      const errs = [];
      for (const [k, label] of TEXTS) {
        if (d[k] === saved[k]) continue;
        const r = await call("uu5:check", saved[k] ?? "", d[k]).catch((e) => ({ ok: false, errors: [{ message: e.message }] }));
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
      // the colophon: only the items the author changed here (what the agent wrote meanwhile in the others stays)
      const now = cleanColo(d.colophon), was = cleanColo(saved.colophon) ?? { publisher: "", yearOfPublishing: null, edition: {}, isbn: {} };
      if (now && !same(now, was)) {
        const patch = {};
        if (now.publisher !== was.publisher) patch.publisher = now.publisher;
        if (now.yearOfPublishing !== was.yearOfPublishing) patch.yearOfPublishing = now.yearOfPublishing;
        for (const k of ["edition", "isbn"]) {
          const langs = [...new Set([...Object.keys(now[k]), ...Object.keys(was[k])])].filter((l) => (now[k][l] ?? "") !== (was[k][l] ?? ""));
          if (langs.length) patch[k] = Object.fromEntries(langs.map((l) => [l, now[k][l] ?? ""]));
        }
        if (!(await mutate("setBookColophon", patch))) return;
      }
      // a row without a person picked is left out; the roles of the languages left empty go
      const authorsChanged = AUTHORS.filter(([k]) => d[k] != null && !same(cleanAuthors(d[k]), saved[k] == null ? null : cleanAuthors(saved[k])));
      if (authorsChanged.length && !(await mutate("setBookAuthors", Object.fromEntries(authorsChanged.map(([k]) => [k, cleanAuthors(d[k])]))))) return;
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

  // ⌘S saves the card, as the editors of uuCourseKit Studio
  const saveRef = useRef(save);
  saveRef.current = dirty && !saving ? save : null;
  useEffect(() => {
    const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && saveRef.current) { e.preventDefault(); saveRef.current(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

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
                <button type="button" className="primary" onClick={save} title={t("Uložit (⌘S)", "Save (⌘S)")}>{t("Uložit", "Save")}</button>
              </>
              : <span className="ed-state saved" title={t("Všechny změny jsou uložené", "All changes are saved")}><Ico name="check" />{t("Uloženo", "Saved")}</span>}
          </div>
        )}
      </div>
      {multi && Object.keys(missing).length > 0 && <p className="mute ab-note">{Object.entries(missing).map(([l, m]) => `${l}: ${t("chybí", "lacks")} ${m.join(", ")}`).join(" · ")}</p>}
      {errors && <div className="cv-card cv-warn"><b>{t("Neuloženo", "Not saved")}</b>{errors.map((e, i) => <div key={i} className="mute">{e}</div>)}</div>}
      <h3 className="ab-part">{t("Stránka O knize", "The page About the book")}</h3>
      <p className="mute bt-note">{t("Tak, jak ji uuBookKit ukazuje na …/aboutBook: popis, autoři a tiráž.", "As uuBookKit shows it on …/aboutBook: the description, the authors and the colophon.")}</p>
      {d.aboutDesc != null
        ? <div className="ed-form ab-text"><BookTextField key={`aboutDesc-${lng}`} label={TEXT['aboutDesc'][0]} help={TEXT['aboutDesc'][1]} content={d['aboutDesc']} lang={lng} primary={primary} img={img} readOnly={!mutate} multi={multi} onChange={(v) => set({ aboutDesc: v })} /></div>
        : <p className="mute">{t("Popis stránky O knize se načte se stažením knihy z uuBookKit (Stáhnout).", "The description of the page About the book comes with the download of the book from uuBookKit (Download).")}</p>}
      {d.aboutDesc != null && (
        <div className="ed-form ab-text">
          <h3 className="od-h wide">{t("Zpětná vazba", "Feedback")}</h3>
          <label className="ef">
            <span className="ef-label">{t("Adresa uuFls", "Address of uuFls")}</span>
            <input className={"field" + (flsBad ? " bad" : "")} value={fls.flsBaseUri} readOnly={!mutate} placeholder="https://uuapp.plus4u.net/uu-flsg01-main/…" onChange={(e) => setFls({ flsBaseUri: e.target.value })} />
          </label>
          <label className="ef">
            <span className="ef-label">{t("Kód produktu", "Code of the product")}</span>
            <input className={"field" + (productBad ? " bad" : "")} value={fls.productCode} readOnly={!mutate} placeholder={t("např. support/bkbacsys", "e.g. support/bkbacsys")} onChange={(e) => setFls({ productCode: e.target.value })} />
          </label>
          <span className="ef-help wide">
            {t("Tlačítko v popisu stránky O knize posílá připomínky čtenářů do tohoto uuFls. Když v popisu tlačítko není, přidá se na jeho konec; prázdná pole tlačítko odeberou.", "The button in the description of the page About the book sends the readers' comments to this uuFls. When the description has no button, one is added at its end; empty fields remove the button.")}
            {flsBad && <b> {t("Adresa není uuFls (https://…/uu-flsg01-main/<awid>).", "The address is not uuFls (https://…/uu-flsg01-main/<awid>).")}</b>}
            {productBad && <b> {t("Kód produktu má tvar skupina/kód, např. support/bkbacsys.", "The code of the product is group/code, e.g. support/bkbacsys.")}</b>}
          </span>
        </div>
      )}
      <div className="ed-form ab-text">
        <h3 className="od-h wide">{t("Autoři", "Authors")}</h3>
        {AUTHORS.map(([k, title]) => <React.Fragment key={k}>{authors(k, title)}</React.Fragment>)}
        <span className="ef-help wide">{t("Osobu vyhledáte v Plus4U People; role se píše v každém jazyce knihy.", "Find the person in Plus4U People; write the role in each language of the book.")}
          {!pulled && t(" Autory z uuBookKit Studio zatím nenačetlo (načtou se se stažením knihy); když tam žádní nejsou, publikace zapíše ty zadané tady, jinak se zeptá.", " Studio has not read the authors from uuBookKit yet (they come with the download of the book); when there are none, the publish writes these, else it asks.")}</span>
      </div>
      <div className="ed-form ab-text">
        <h3 className="od-h wide">{t("Tiráž", "Colophon")}</h3>
        <label className="ef">
          <span className="ef-label">{t("Vydavatel", "Publisher")}</span>
          <input className="field" value={colo.publisher ?? ""} readOnly={!mutate} placeholder={t("název vydavatele", "name of the publisher")} onChange={(e) => setColo({ publisher: e.target.value })} />
        </label>
        <label className="ef">
          <span className="ef-label">{t("Rok vydání", "Year of publishing")}</span>
          <input className="field" inputMode="numeric" value={colo.yearOfPublishing ?? ""} readOnly={!mutate} placeholder={t("rok", "year")} onChange={(e) => setColo({ yearOfPublishing: e.target.value.replace(/\D/g, "").slice(0, 4) || null })} />
        </label>
        <label className="ef">
          <span className="ef-label">{t("Vydání", "Edition")} <span className="ef-lang">{lng}</span></span>
          <input className="field" value={colo.edition?.[lng] ?? ""} readOnly={!mutate} placeholder={t("např. první", "e.g. first")} onChange={(e) => setColo({ edition: { ...(colo.edition ?? {}), [lng]: e.target.value } })} />
        </label>
        <label className="ef">
          <span className="ef-label">ISBN <span className="ef-lang">{lng}</span></span>
          <input className="field" value={colo.isbn?.[lng] ?? ""} readOnly={!mutate} placeholder="978-…" onChange={(e) => setColo({ isbn: { ...(colo.isbn ?? {}), [lng]: e.target.value } })} />
        </label>
        <span className="ef-help wide">{t("Tiráž na stránce O knize; ISBN pro každý jazyk zvlášť (ISBN-10 nebo ISBN-13).", "The colophon on the page About the book; an ISBN for each language (ISBN-10 or ISBN-13).")}</span>
      </div>

      <h3 className="ab-part">{t("Nastavení knihy", "Settings of the book")}</h3>
      <div className="ed-form">
        <label className="ef wide">
          <span className="ef-label">{t("Název knihy", "Book name")} <span className="ef-lang">{lng}</span></span>
          <input className="field" value={d.name[lng] ?? ""} readOnly={!mutate} placeholder={lsiText(d.name, primary)} onChange={(e) => setLsiField("name", e.target.value)} />
        </label>
        <span className="ef-help wide">
          {t("Copyright a ISBN v nastavení knihy se vyplňují z tiráže", "The copyright and the ISBN of the settings come from the colophon")}: <b className="ab-derived">{d.copyright[lng] || "—"}</b>{d.isbn ? <> · ISBN <b className="ab-derived">{d.isbn}</b></> : null}
        </span>
        <label className="ef wide">
          <span className="ef-label">{t("Štítky", "Tags")}</span>
          <input className="field" value={d.tags} readOnly={!mutate} placeholder={t("oddělené čárkou", "separated by commas")} onChange={(e) => set({ tags: e.target.value })} />
          <span className="ef-help">{t("Nejvýše 20, oddělené čárkou.", "At most 20, separated by commas.")}</span>
        </label>
      </div>
      <div className="ed-form ab-text"><BookTextField key={`desc-${lng}`} label={TEXT['desc'][0]} help={TEXT['desc'][1]} content={d['desc']} lang={lng} primary={primary} img={img} readOnly={!mutate} multi={multi} onChange={(v) => set({ desc: v })} /></div>
      <div className="ed-form ab-text"><BookTextField key={`intro-${lng}`} label={TEXT['intro'][0]} help={TEXT['intro'][1]} content={d['intro']} lang={lng} primary={primary} img={img} readOnly={!mutate} multi={multi} onChange={(v) => set({ intro: v })} /></div>
      {mutate && (dirty || saving) && (
        // unsaved changes stay in sight wherever the author is in the card (its head with Save may be scrolled away)
        <div className="ab-savebar" role="status" aria-live="polite">
          <Ico name="alert" />
          <span className="grow">{saving ? t("Ukládám…", "Saving…") : t("Karta O knize má neuložené změny.", "The card About the book has unsaved changes.")}</span>
          {!saving && <>
            <button type="button" className="quiet" onClick={() => { setD(saved); setErrors(null); }}>{t("Zahodit", "Discard")}</button>
            <button type="button" className="primary" onClick={save} title={t("Uložit (⌘S)", "Save (⌘S)")}>{t("Uložit", "Save")}</button>
          </>}
        </div>
      )}
      <p className="mute bt-note">{t("V uuBookKit se změní s publikováním (nastavení knihy). Agent je umí napsat podle obsahu knihy.", "They change in uuBookKit when you publish (the settings of the book). The agent can write them from the content of the book.")}</p>
    </div>
  );
}
