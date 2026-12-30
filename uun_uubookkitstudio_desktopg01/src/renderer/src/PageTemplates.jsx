// Templates of how a page looks (shared by all books): made from a link to a model page of a uuBookKit book or from a page here;
// the agent builds a page from the exact uu5strings of the template and changes only its texts and values.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { Uu5 } from "./PageView.jsx";

/** The sections of a template drawn as on the page of the book, and the author's instructions for the agent. */
function TemplateBody({ tp, onNote }) {
  const [full, setFull] = useState(null);
  const [note, setNote] = useState(tp.note ?? "");
  useEffect(() => { call("templates:get", tp.id).then(setFull, () => setFull({ sections: [] })); }, [tp.id]);
  useEffect(() => { setNote(tp.note ?? ""); }, [tp.note]);
  const save = () => { if (note.trim() !== (tp.note ?? "").trim()) onNote(note.trim()); };
  return (
    <div className="bk-tpl-body">
      <label className="bk-tpl-note">
        <span>{t("Pokyny pro agenta", "Instructions for the agent")}</span>
        <textarea className="field" rows={2} value={note} placeholder={t("Např. šablona pro úvodní stránku kapitoly; hodnocení = náročnost stránky 1–5, čas v minutách podle délky textu, počet lekcí = počet podstránek; osnovu podstránek ponech.", "E.g. template for the first page of a chapter; rating = difficulty 1–5, time in minutes by the length of the text, lessons = the number of subpages; keep the outline of subpages.")} onChange={(e) => setNote(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.blur(); }} />
      </label>
      <div className="bk-tpl-preview" aria-label={t("Náhled šablony", "Preview of the template")}>
        {!full ? <p className="mute">{t("Načítám…", "Loading…")}</p> : full.sections.map((x) => <div key={x.index} className="bk-tpl-sec"><Uu5 text={x.content} /></div>)}
      </div>
    </div>
  );
}

const short = (c) => c.replace(/^(UU5|Uu5\w*|Uu\w+Kit)\.(Bricks\.)?/, "");

export default function PageTemplates({ dir, page = null, pageName = "", onAsk = null }) {
  const [list, setList] = useState(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); // { id, name }
  const [open, setOpen] = useState(null); // the template shown with its preview
  const toast = useToast();
  const load = useCallback(() => call("templates:list").then(setList, (e) => toast(e.message, { err: true })), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => on("templates:changed", load), [load]);
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { toast(e.message, { err: true, ms: 8000 }); } setBusy(false); };
  const fromLink = () => run(async () => { const r = await call("templates:fromLink", url.trim()); setUrl(""); toast(t(`Šablona „${r.name}“ je připravená.`, `The template “${r.name}” is ready.`)); });
  const fromPage = () => run(async () => { const r = await call("templates:fromPage", dir, page); toast(t(`Šablona „${r.name}“ je připravená.`, `The template “${r.name}” is ready.`)); });
  const apply = (tp) => onAsk?.(t(
    `Uprav stránku ${page} „${pageName}“ podle šablony vzhledu „${tp.name}“ (${tp.id}): přečti ji nástrojem template_get, převezmi přesně její sekce (komponenty, vlastnosti, ikony, barvy, rozložení) a změň jen texty a hodnoty tak, aby odpovídaly této stránce. Vlastní text stránky ponech; pořadí částí a komponenty určují pravidla knihy, jinak text patří za části šablony. Část, kterou už stránka má, nezdvojuj.`,
    `Rework the page ${page} “${pageName}” after the look template “${tp.name}” (${tp.id}): read it with template_get, take its sections over exactly (components, props, icons, colours, layout) and change only the texts and values to fit this page. Keep the page's own text; the rules of the book decide the order of the parts and the components, otherwise the text goes after the parts of the template. Do not double a part the page already has.`));
  const rename = (e) => { e.preventDefault(); const { id, name } = editing; setEditing(null); if (name.trim()) run(() => call("templates:rename", id, name.trim())); };

  return (
    <div className="bk-tpl">
      <div className="cv-row"><h2 className="grow">{t("Šablony vzhledu stránek", "Page look templates")}</h2>
        {page && <button type="button" disabled={busy} title={t("Uložit sekce otevřené stránky jako šablonu", "Keep the sections of the open page as a template")} onClick={fromPage}><Ico name="plus" />{t("Z otevřené stránky", "From the open page")}</button>}</div>
      <p className="mute">{t("Šablona si uloží přesný kód sekcí vzorové stránky. Agent podle ní postaví jinou stránku stejně a změní jen texty a hodnoty. Šablony jsou společné pro všechny knihy. Napište do pokynů, pro které stránky šablona je, a agent ji u nich použije sám; v chatu stačí napsat „jako vzor“ a vložit odkaz.", "A template keeps the exact code of the sections of a model page. The agent builds another page the same way and changes only its texts and values. Templates are shared by all books. Say in the instructions which pages a template is for and the agent uses it for them by itself; in the chat it is enough to say “like the model” with a link.")}</p>
      <form className="cv-row" onSubmit={(e) => { e.preventDefault(); if (url.trim()) fromLink(); }}>
        <input className="field grow" value={url} placeholder={t("Odkaz na vzorovou stránku knihy uuBookKit (…/book/page?code=…)", "Link to a model page of a uuBookKit book (…/book/page?code=…)")} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" disabled={busy || !url.trim()}>{busy ? t("Vytvářím…", "Creating…") : t("Vytvořit šablonu", "Create template")}</button>
      </form>
      {!list ? null : list.length === 0 ? <p className="mute">{t("Zatím žádné šablony.", "No templates yet.")}</p> : (
        <ul className="bk-tpl-list">
          {list.map((tp) => (
            <li key={tp.id}>
              <div className="cv-row">
                <Ico name="file" />
                {editing?.id === tp.id
                  ? <form className="grow" onSubmit={rename}><input className="field" autoFocus value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} onBlur={rename} onKeyDown={(e) => e.key === "Escape" && setEditing(null)} /></form>
                  : <b className="grow" title={t("Dvojklikem přejmenujete", "Double-click to rename")} onDoubleClick={() => setEditing({ id: tp.id, name: tp.name })}>{tp.name}</b>}
                <button type="button" className={`link bk-tpl-toggle${open === tp.id ? " on" : ""}`} aria-expanded={open === tp.id} onClick={() => setOpen(open === tp.id ? null : tp.id)}>{tp.note && <span className="bk-tpl-hasnote" title={t("Má pokyny pro agenta", "Has instructions for the agent")} />}{t("Náhled a pokyny", "Preview and instructions")}<Ico name={open === tp.id ? "chevU" : "chevD"} /></button>
                <span className="mute">{t(`${tp.sections} ${tp.sections === 1 ? "sekce" : tp.sections < 5 ? "sekce" : "sekcí"}`, `${tp.sections} section${tp.sections === 1 ? "" : "s"}`)}</span>
                {onAsk && page && <button type="button" disabled={busy} title={t(`Upravit otevřenou stránku „${pageName}“ podle této šablony`, `Rework the open page “${pageName}” after this template`)} onClick={() => apply(tp)}><Ico name="sparkle" />{t("Použít na stránku", "Apply to the page")}</button>}
                {tp.url && <button type="button" className="icon" title={t("Otevřít vzorovou stránku", "Open the model page")} onClick={() => call("help:openUrl", tp.url).catch(() => {})}><Ico name="open" /></button>}
                <button type="button" className="icon" title={t("Odebrat šablonu", "Remove the template")} disabled={busy} onClick={() => run(() => call("templates:remove", tp.id))}><Ico name="trash" /></button>
              </div>
              <div className="bk-tpl-meta mute">
                {tp.from?.title && <span>{tp.from.kind === "book" ? t(`ze stránky „${tp.from.title}“`, `from the page “${tp.from.title}”`) : t(`vzor „${tp.from.title}“`, `model “${tp.from.title}”`)}</span>}
                {tp.components.slice(0, 8).map((c) => <code key={c} className="bk-tpl-c" title={c}>{short(c)}</code>)}
                {tp.components.length > 8 && <span>+{tp.components.length - 8}</span>}
              </div>
              {open === tp.id && <TemplateBody tp={tp} onNote={(note) => run(() => call("templates:setNote", tp.id, note))} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
