// Překlad (plan, phase 7): the languages of the book, the matrix page × language (translated, partly, missing, stale), one page side by
// side in two languages, the glossary of the book, and the copy of the book in one language into another uuBookKit book. Translating
// itself is the agent's work (translation_* tools): the panel sends it the request.
import React from "react";
import { useState, useEffect, useCallback, useMemo } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { pageStatus } from "./translation.js";

const STATUS = {
  source: [t("zdroj", "source"), "src"],
  done: [t("přeloženo", "translated"), "ok"],
  partial: [t("částečně", "partly"), "part"],
  stale: [t("zastaralé", "stale"), "stale"],
  missing: [t("chybí", "missing"), "miss"],
};
const SECTION = { done: t("přeloženo", "translated"), missing: t("chybí", "missing"), stale: t("zdroj se od překladu změnil", "the source changed since"), neutral: t("bez jazyka (stejné pro všechny)", "no language (the same for all)"), source: t("zdroj", "source") };

function Compare({ dir, code, from, to, onClose }) {
  const [data, setData] = useState(null);
  const load = useCallback(() => call("translation:compare", dir, code, from, to).then(setData, () => setData(null)), [dir, code, from, to]);
  useEffect(() => { load(); }, [load]);
  if (!data) return <p className="mute">{t("Načítám…", "Loading…")}</p>;
  return (
    <div className="tl-compare">
      <div className="pb-row"><strong className="grow">{lsiText(data.name, from)} → {lsiText(data.name, to) || <em className="mute">{t("název chybí", "no name")}</em>}</strong><button type="button" className="icon" title={t("Zavřít", "Close")} onClick={onClose}><Ico name="cross" /></button></div>
      <div className="tl-sides tl-head"><span>{from.toUpperCase()}</span><span>{to.toUpperCase()}</span></div>
      {data.sections.map((s, i) => (
        <div key={s.code} className={`tl-sec tl-${s.status}`}>
          <div className="tl-sec-meta mute">{t(`Sekce ${i + 1}`, `Section ${i + 1}`)} · {SECTION[s.status] ?? s.status}
            {s.status === "stale" && <button type="button" className="link" onClick={async () => { await call("translation:markDone", dir, code, s.code, to, from); load(); }}>{t("Překlad je v pořádku", "The translation is fine")}</button>}
          </div>
          <div className="tl-sides"><p>{s.from ?? ""}</p><p>{s.to || (s.status === "neutral" ? "" : <em className="mute">—</em>)}</p></div>
        </div>
      ))}
    </div>
  );
}

function Glossary({ dir, languages }) {
  const [terms, setTerms] = useState([]);
  const [draft, setDraft] = useState({});
  useEffect(() => { call("glossary:list", dir).then(setTerms, () => {}); }, [dir]);
  const save = async (term) => setTerms(await call("glossary:set", dir, term));
  return (
    <section className="pb-sec">
      <h3><Ico name="book" /> {t("Slovník knihy", "Glossary of the book")} <span className="mute">{terms.length}</span></h3>
      <p className="mute">{t("Termíny, které agent při překladu a jazykové kontrole dodržuje. „Nepřekládat“ = název nebo termín zůstává v originále.", "Terms the agent keeps when translating and reviewing. “Keep” = the name or term is not translated.")}</p>
      <table className="tl-gloss">
        <thead><tr>{languages.map((l) => <th key={l}>{l}</th>)}<th>{t("Poznámka", "Note")}</th><th>{t("Nepřekládat", "Keep")}</th><th /></tr></thead>
        <tbody>
          {terms.map((x) => (
            <tr key={x.id}>{languages.map((l) => <td key={l}><input defaultValue={x.text[l] ?? ""} onBlur={(e) => e.target.value !== (x.text[l] ?? "") && save({ id: x.id, text: { [l]: e.target.value } })} /></td>)}
              <td><input defaultValue={x.note ?? ""} onBlur={(e) => e.target.value !== (x.note ?? "") && save({ id: x.id, note: e.target.value })} /></td>
              <td><input type="checkbox" checked={Boolean(x.keep)} onChange={(e) => save({ id: x.id, keep: e.target.checked })} /></td>
              <td><button type="button" className="icon" title={t("Odebrat", "Remove")} onClick={() => save({ id: x.id, remove: true })}><Ico name="trash" /></button></td></tr>
          ))}
          <tr className="tl-new">{languages.map((l) => <td key={l}><input placeholder={l} value={draft[l] ?? ""} onChange={(e) => setDraft({ ...draft, [l]: e.target.value })} /></td>)}
            <td><input placeholder={t("poznámka", "note")} value={draft.note ?? ""} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></td>
            <td><input type="checkbox" checked={Boolean(draft.keep)} onChange={(e) => setDraft({ ...draft, keep: e.target.checked })} /></td>
            <td><button type="button" className="icon" title={t("Přidat termín", "Add the term")} disabled={!languages.some((l) => draft[l]?.trim())} onClick={async () => { const { note, keep, ...text } = draft; await save({ text, note, keep }); setDraft({}); }}><Ico name="plus" /></button></td></tr>
        </tbody>
      </table>
    </section>
  );
}

function CopyToBook({ dir, languages, signedIn, onCreated }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [lang, setLang] = useState(languages[0] ?? "en");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const run = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await call("translation:copyToBook", dir, { url: url.trim(), name: name.trim() || undefined, lang });
      setMsg(t(`Hotovo: projekt „${r.name}“ má ${r.pages} nových stránek (${r.sections} sekcí) v jazyce ${lang}. Otevřete ho z nástěnky, zkontrolujte a publikujte.`, `Done: the project “${r.name}” has ${r.pages} new pages (${r.sections} sections) in ${lang}. Open it from the dashboard, check it and publish it.`));
      setOpen(false); onCreated?.(r);
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  return (
    <section className="pb-sec">
      <h3><Ico name="copy" /> {t("Kopie do nové knihy", "Copy into a new book")}</h3>
      <p className="mute">{t("Kniha v jednom jazyce do jiné knihy uuBookKit (např. nové, prázdné). Vznikne nový projekt studia propojený s ní; stránky se do ní dostanou až publikací. Obrázky zůstávají uložené v této knize.", "The book in one language into another uuBookKit book (e.g. a new, empty one). A new studio project linked with it is created; the pages get there when you publish. Pictures stay stored in this book.")}</p>
      {!open ? <div><button type="button" className="secondary" onClick={() => setOpen(true)}>{t("Vytvořit kopii…", "Create a copy…")}</button></div> : (
        <div className="tl-form">
          <label>{t("Adresa cílové knihy", "Address of the target book")}<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://uuapp.plus4u.net/uu-bookkit-maing01/…" /></label>
          <label>{t("Jazyk kopie", "Language of the copy")}<select value={lang} onChange={(e) => setLang(e.target.value)}>{languages.map((l) => <option key={l} value={l}>{l}</option>)}</select></label>
          <label>{t("Název projektu", "Project name")}<input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("nepovinné", "optional")} /></label>
          <div className="pb-row pb-end"><button type="button" className="secondary" onClick={() => setOpen(false)}>{t("Zrušit", "Cancel")}</button><button type="button" disabled={busy || !signedIn || !/uu-bookkit-maing\d+\//.test(url)} onClick={run}>{busy ? t("Stahuji cílovou knihu…", "Downloading the target book…") : t("Vytvořit kopii", "Create the copy")}</button></div>
        </div>
      )}
      {msg && <p className="mute">{msg}</p>}
    </section>
  );
}

export default function TranslationPanel({ dir, signedIn, mutate, onTranslate, onOpenPage }) {
  const [data, setData] = useState(null);
  const [target, setTarget] = useState(null);
  const [compare, setCompare] = useState(null);
  const [newLang, setNewLang] = useState("");
  const load = useCallback(() => call("translation:status", dir).then(setData, () => {}), [dir]);
  useEffect(() => { load(); return on("book:changed", (e) => { if (e.dir === dir) load(); }); }, [load]);
  const others = data ? data.languages.filter((l) => l !== data.source) : [];
  const to = target && others.includes(target) ? target : others[0] ?? null;
  const rows = useMemo(() => (data && to ? data.rows.map((r) => ({ ...r, status: pageStatus(r.langs[to], to, data.source), c: r.langs[to] })) : []), [data, to]);
  if (!data) return <p className="mute">{t("Načítám…", "Loading…")}</p>;
  const todo = rows.filter((r) => r.status !== "done");
  const count = (k) => rows.filter((r) => r.status === k).length;
  const addLang = async () => { const l = newLang.trim().toLowerCase(); if (!l) return; if (await mutate("setBookLanguages", [...data.languages, l])) { setNewLang(""); setTarget(l); load(); } };
  const nameOf = (r) => lsiText(r.name, data.source) || r.code;

  return (
    <div className="bk-review pb tl">
      <div className="pb-head"><h2 className="grow">{t("Překlad", "Translation")}</h2></div>
      <div className="tl-langs">
        <span className="mute">{t("Jazyky knihy", "Languages of the book")}:</span>
        {data.languages.map((l) => <span key={l} className={`tl-chip${l === data.source ? " src" : ""}`} title={l === data.source ? t("Hlavní jazyk (zdroj překladu)", "Primary language (the source)") : ""}>{l}{l === data.source ? " ★" : ""}</span>)}
        <input className="tl-newlang" value={newLang} onChange={(e) => setNewLang(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addLang()} placeholder={t("např. de", "e.g. de")} maxLength={5} aria-label={t("Nový jazyk", "New language")} />
        <button type="button" className="secondary" disabled={!/^[a-z]{2}(-[a-z]{2})?$/i.test(newLang.trim())} onClick={addLang}><Ico name="plus" /><span>{t("Přidat jazyk", "Add a language")}</span></button>
      </div>
      {!to ? <p className="mute">{t("Kniha má jen jeden jazyk. Přidejte jazyk, do kterého ji chcete přeložit: překlad bude uvnitř stránek (Lsi) a přidání jazyka se publikuje do uuBookKit. Pro samostatnou knihu v jiném jazyce použijte kopii níže.", "The book has one language. Add the language to translate it into: the translation lives inside the pages (Lsi) and the new language is published to uuBookKit. For a separate book in another language use the copy below.")}</p> : <>
        <div className="pb-row">
          <span>{data.source} →</span>
          <div className="seg">{others.map((l) => <button key={l} type="button" className={to === l ? "on" : ""} onClick={() => { setTarget(l); setCompare(null); }}>{l}</button>)}</div>
          <span className="grow" />
          {onTranslate && todo.length > 0 && <button type="button" onClick={() => onTranslate({ lang: to, from: data.source, pages: todo.map((r) => ({ code: r.code, name: nameOf(r), status: r.status })) })}><Ico name="sparkle" /><span>{t(`Přeložit chybějící (${todo.length} stránek)`, `Translate what is missing (${todo.length} pages)`)}</span></button>}
        </div>
        <div className="bk-review-stats">
          <div><strong>{count("done")} / {rows.length}</strong><span className="mute">{t("stránek přeloženo", "pages translated")}</span></div>
          <div><strong>{count("partial")}</strong><span className="mute">{t("částečně", "partly")}</span></div>
          <div><strong>{count("missing")}</strong><span className="mute">{t("bez překladu", "not translated")}</span></div>
          <div><strong>{count("stale")}</strong><span className="mute">{t("zastaralých", "stale")}</span></div>
        </div>
        <section className="pb-sec">
          {rows.map((r) => (
            <React.Fragment key={r.code}>
              <div className="tl-row">
                <span className={`tl-badge tl-${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span>
                <button type="button" className="link tl-name" onClick={() => onOpenPage?.(r.code)}>{nameOf(r)}</button>
                <span className="mute tl-count">{r.c.total ? `${r.c.done}/${r.c.total}` : ""}{r.c.stale ? t(` · ${r.c.stale} zastar.`, ` · ${r.c.stale} stale`) : ""}{!r.c.name ? t(" · název chybí", " · no name") : ""}</span>
                <span className="grow" />
                <button type="button" className="link" onClick={() => setCompare(compare === r.code ? null : r.code)}>{compare === r.code ? t("Skrýt", "Hide") : t("Porovnat", "Compare")}</button>
                {onTranslate && r.status !== "done" && <button type="button" className="link" onClick={() => onTranslate({ lang: to, from: data.source, pages: [{ code: r.code, name: nameOf(r), status: r.status }] })}>{t("Přeložit", "Translate")}</button>}
              </div>
              {compare === r.code && <Compare dir={dir} code={r.code} from={data.source} to={to} onClose={() => setCompare(null)} />}
            </React.Fragment>
          ))}
        </section>
      </>}
      <Glossary dir={dir} languages={data.languages} />
      <CopyToBook dir={dir} languages={data.languages} signedIn={signedIn} />
    </div>
  );
}
