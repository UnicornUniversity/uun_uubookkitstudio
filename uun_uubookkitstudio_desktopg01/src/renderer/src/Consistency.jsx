// Revize → Konzistence: the consistency of the whole book (consistency.mjs) — the look of its sections, the make-up of its pages, its
// facts and its terms. Built like the upkeep of uuCourseKit Studio (Kontrola → Report → Údržba kurzu): a card per kind with what is off,
// the button "Zobrazit které" for the list (over the whole width of the card), and on the right what fixes it — the app itself for the props of the look (picked, one step of undo),
// the agent for the rest.
import React from "react";
import { useState, useEffect, useCallback, useRef } from "uu5g05";
import { call, on } from "./api.js";
import { Ico, Dialog, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { ruleName, componentName, partName, levelName } from "./styleNames.js";

/** The report of the book, kept fresh (after a change of the book, of its look or of its facts; a burst of saves is read once). */
export function useConsistency(dir, lang) {
  const [rep, setRep] = useState(null);
  const timer = useRef(null);
  const load = useCallback(() => call("consistency:report", dir, lang).then(setRep, () => setRep(null)), [dir, lang]);
  useEffect(() => {
    load();
    const later = (e) => { if (e.dir !== dir) return; clearTimeout(timer.current); timer.current = setTimeout(load, 700); };
    const offs = ["book:changed", "style:changed", "facts:changed"].map((ev) => on(ev, later));
    return () => { offs.forEach((f) => f()); clearTimeout(timer.current); };
  }, [load]);
  return rep;
}

/** What one page has off, as a tooltip of its mark in the tree: "2 odchylky vzhledu · chybí části skladby". */
export function pageIssueText(p) {
  if (!p) return "";
  return [
    p.look ? plural(p.look, ["odchylka vzhledu", "odchylky vzhledu", "odchylek vzhledu"], ["deviation of the look", "deviations of the look"]) : "",
    p.makeUp ? t("chybí části skladby", "parts of the make-up missing") : "",
    p.facts ? plural(p.facts, ["fakt k vyjasnění", "fakta k vyjasnění", "faktů k vyjasnění"], ["fact to settle", "facts to settle"]) : "",
    p.terms ? plural(p.terms, ["jiný tvar termínu", "jiné tvary termínů", "jiných tvarů termínů"], ["other form of a term", "other forms of terms"]) : "",
  ].filter(Boolean).join(" · ");
}

/** A deviation of the look in words: the component and its setting, what the book has and what this place has. */
function devText(d) {
  if (d.id === "outer") return t(`sekce začíná komponentou ${componentName(d.found)}, kniha má ${componentName(d.expected)}`, `the section starts with ${componentName(d.found)}, the book has ${componentName(d.expected)}`);
  if (String(d.id).startsWith("family:")) return t(`${d.found} místo ${d.expected}, které používá kniha`, `${d.found} instead of ${d.expected} the book uses`);
  const i = d.id.lastIndexOf(":"), r = ruleName({ key: d.id.slice(0, i), prop: d.id.slice(i + 1), value: d.expected });
  const none = (v) => (v === "(none)" ? t("bez nastavení", "not set") : v);
  return `${r.title}: ${t("kniha", "book")} ${none(d.expected)}, ${t("tady", "here")} ${none(d.found)}`;
}

/** A card of one kind: what is off, the buttons under it (the list, more), on the right what fixes it; the list over the whole card. */
function UpCard({ icon, title, text, list, more = null, actions }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cv-card au-upkeep" role="status">
      <div className="au-upkeep-head">
        <Ico name={icon} />
        <div className="grow">
          <b>{title}</b>
          <div className="mute">{text}</div>
          {(list || more) && (
            <div className="au-upkeep-btns">
              {list && <button type="button" className="secondary sm" aria-expanded={open} onClick={() => setOpen(!open)}><Ico name={open ? "chevU" : "chevD"} />{open ? t("Skrýt seznam", "Hide the list") : t("Zobrazit které", "Show which")}</button>}
              {more}
            </div>
          )}
        </div>
        {actions}
      </div>
      {open && list}
    </div>
  );
}
/** A row of a list: what (it may wrap) and where under it; a click opens the page. */
const Row = ({ onClick, main, sub }) => (
  <li><button type="button" onClick={onClick} title={t("Otevřít stránku", "Open the page")}><span className="grow cs-row"><span className="cs-main">{main}</span>{sub && <span className="mute cs-sub">{sub}</span>}</span><Ico name="chevR" /></button></li>
);

export default function ConsistencyPanel({ dir, lang, rep, nameOf = {}, onOpen, onAsk = null, onFacts = null, canEdit = false }) {
  const toast = useToast();
  const [pick, setPick] = useState(null); // the rules of the look offered to unify: { [id]: on }
  const [busy, setBusy] = useState(false);
  if (!rep) return <div className="cv-card"><p className="mute">{t("Načítám…", "Loading…")}</p></div>;
  const { look, makeUp, facts, terms } = rep;
  const name = (c) => nameOf[c] ?? c;
  const lookPages = new Set(look.items.map((x) => x.page)).size;
  const other = look.items.map((it) => ({ ...it, deviations: it.deviations.filter((d) => !d.fixable) })).filter((it) => it.deviations.length);
  const nOther = other.reduce((n, it) => n + it.deviations.length, 0);
  const nFacts = facts.conflicts.length + facts.stale.length;

  async function unify() {
    const ids = Object.entries(pick).filter(([, v]) => v).map(([k]) => k);
    setPick(null); setBusy(true);
    try {
      const n = await call("consistency:unifyLook", dir, lang, ids);
      toast(t(`Vzhled sjednocen v ${plural(n, ["sekci", "sekcích", "sekcích"], [])}. Zpět vrátí změnu, do uuBookKit se dostane publikací.`, `Look unified in ${plural(n, [], ["section", "sections"])}. Undo takes it back; it reaches uuBookKit when you publish.`), { ms: 6000 });
    } catch (e) { toast(e.message, { err: true }); }
    finally { setBusy(false); }
  }
  const askLook = () => onAsk(t(
    `Sjednoť vzhled těchto sekcí se zbytkem knihy (style_usage ukáže, jak to kniha píše jinde); obsah neměň: ${other.map((it) => `„${name(it.page)}“ [${it.page}] sekce ${it.section}: ${it.deviations.map(devText).join("; ")}`).join(" | ")}. Kde má místo zůstat jiné, protože to tak chci, napiš to v odpovědi.`,
    `Unify the look of these sections with the rest of the book (style_usage shows how the book writes it); do not change their content: ${other.map((it) => `“${name(it.page)}” [${it.page}] section ${it.section}: ${it.deviations.map(devText).join("; ")}`).join(" | ")}. Where a place should stay different because I want it so, say it in your answer.`));
  const askMakeUp = () => onAsk(t(
    `Doplň stránkám skladbu, jakou mají ostatní stránky jejich úrovně (page_makeup): ${makeUp.map((p) => `„${p.name}“ [${p.page}] – chybí ${p.missing.map((k) => (k === "perex" ? "perex" : partName(k))).join(", ")}`).join("; ")}. Části vezmi z modelové stránky úrovně a změň jen texty a hodnoty, které patří dané stránce. Obsah stránek jinak neměň.`,
    `Give these pages the make-up the other pages of their level have (page_makeup): ${makeUp.map((p) => `“${p.name}” [${p.page}] – lacks ${p.missing.map((k) => (k === "perex" ? "perex" : partName(k))).join(", ")}`).join("; ")}. Take the parts from the model page of the level and change only the texts and values that belong to each page. Do not change the content otherwise.`));
  const askFacts = () => onAsk(t(
    `Vyjasni fakta knihy (facts_list): ${[...facts.conflicts.map((c) => `„${c.subject}“ má dvě hodnoty: ${c.values.map((v) => `${v.value} (${v.pages.map((p) => `„${name(p)}“ [${p}]`).join(", ")})`).join(" × ")}`), ...facts.stale.map((f) => `„${f.subject}“ = ${f.value} stránka „${f.name}“ [${f.page}] už neuvádí`)].join("; ")}. U rozporů rozhodni podle materiálů a primárních zdrojů (když to nejde poznat, zeptej se mě), oprav stránky s druhou hodnotou a zapiš správnou s fact_record supersede. Fakta, která stránka už neuvádí, zapiš znovu podle stránky, nebo odeber.`,
    `Settle the facts of the book (facts_list): ${[...facts.conflicts.map((c) => `“${c.subject}” has two values: ${c.values.map((v) => `${v.value} (${v.pages.map((p) => `“${name(p)}” [${p}]`).join(", ")})`).join(" vs ")}`), ...facts.stale.map((f) => `“${f.subject}” = ${f.value} is no longer on the page “${f.name}” [${f.page}]`)].join("; ")}. For contradictions decide by the materials and primary sources (ask me when you cannot tell), fix the pages with the other value and record the right one with fact_record supersede. Record the facts a page no longer states again from the page, or remove them.`));
  const askTerms = () => onAsk(t(
    `Sjednoť v textu knihy tvary termínů: ${terms.map((x) => `piš „${x.preferred}“ místo ${x.forms.filter((f) => f.form !== x.preferred).map((f) => `„${f.form}“ (${f.pages.map((p) => `„${name(p)}“`).join(", ")})`).join(", ")}`).join("; ")}. Měň jen běžný text: ne adresy, kód, názvy souborů a citované názvy. Kde je jiný tvar správně, napiš to v odpovědi.`,
    `Unify the forms of terms in the text of the book: ${terms.map((x) => `write “${x.preferred}” instead of ${x.forms.filter((f) => f.form !== x.preferred).map((f) => `“${f.form}” (${f.pages.map((p) => `“${name(p)}”`).join(", ")})`).join(", ")}`).join("; ")}. Change only running text: not addresses, code, file names and quoted titles. Where the other form is right, say so in your answer.`));

  const nothing = !rep.count;
  return (
    <>
      {pick && (
        <Dialog boxId="confirm" role="alertdialog" title={t("Sjednotit vzhled knihy?", "Unify the look of the book?")} onClose={() => setPick(null)}>
          <p className="mute">{t("Aplikace nastaví u vybraných komponent stejnou hodnotu, jakou má většina knihy, ve všech sekcích, kde se liší. Texty se nemění. Zpět vrátí všechno najednou; do uuBookKit se změna dostane publikací.", "The app sets the picked components to the value most of the book has, in every section where it differs. Texts do not change. Undo takes it all back at once; it reaches uuBookKit when you publish.")}</p>
          <ul className="cs-pick">
            {look.rules.map((r) => {
              const i = r.id.lastIndexOf(":"), n = ruleName({ key: r.id.slice(0, i), prop: r.id.slice(i + 1), value: r.expected });
              return (
                <li key={r.id}><label>
                  <input type="checkbox" checked={Boolean(pick[r.id])} onChange={(e) => setPick({ ...pick, [r.id]: e.target.checked })} />
                  <span className="grow"><span className="cs-pt">{n.title}</span><span className="mute cs-pv">{r.expected === "(none)" ? t("odebrat nastavení", "remove the setting") : `→ ${n.value}`} · {plural(r.sections, ["sekce", "sekce", "sekcí"], ["section", "sections"])} · {t("teď", "now")} {Object.keys(r.values).map((v) => (v === "(none)" ? "—" : v)).join(", ")}</span></span>
                </label></li>
              );
            })}
          </ul>
          <div className="row">
            <button type="button" onClick={() => setPick(null)}>{t("Zrušit", "Cancel")}</button>
            <button type="button" id="cf-ok" disabled={!Object.values(pick).some(Boolean)} onClick={unify}>{t("Sjednotit", "Unify")}</button>
          </div>
        </Dialog>
      )}

      <section className="cv-card rr-sum">
        <div className="rr-head">
          <h3 className="od-h">{t("Konzistence knihy", "Consistency of the book")}</h3>
        </div>
        <p className="mute cs-intro">{nothing
          ? t("Kniha je jednotná: stránky vypadají jako zbytek knihy, mají skladbu své úrovně, fakta nemají dvě hodnoty a termíny se píšou jedním tvarem.", "The book is consistent: its pages look like the rest of the book, have the make-up of their level, no fact has two values and every term is written one way.")
          : t("Co se v knize liší od zbytku knihy. Hlídá se to i při psaní a po každém požadavku agenta; tady je přehled celé knihy, včetně toho, co vzniklo dřív nebo ručně.", "What differs from the rest of the book. It is checked when writing and after every request of the agent too; here is the whole book, including what was made earlier or by hand.")}</p>
      </section>

      {look.deviations > 0 && (
        <UpCard icon="layers" title={t("Vzhled", "Look")}
          text={t(`${plural(look.deviations, ["odchylka", "odchylky", "odchylek"], [])} od vzhledu knihy na ${plural(lookPages, ["stránce", "stránkách", "stránkách"], [])}${look.fixable ? `; ${look.fixable} z nich (nastavení komponent) sjednotí aplikace sama` : ""}.`, `${plural(look.deviations, [], ["deviation", "deviations"])} from the look of the book on ${plural(lookPages, [], ["page", "pages"])}${look.fixable ? `; ${look.fixable} of them (settings of components) the app unifies itself` : ""}.`)}
          list={<ul className="au-upkeep-list">{look.items.map((it) => <Row key={it.key} onClick={() => onOpen(it.page)} main={name(it.page)} sub={it.deviations.map(devText).join(" · ")} />)}</ul>}
          actions={<div className="cs-acts">
            {canEdit && look.fixable > 0 && <button type="button" className="primary" disabled={busy} onClick={() => setPick(Object.fromEntries(look.rules.map((r) => [r.id, true])))} title={t("Vybrat, která nastavení komponent sjednotit podle většiny knihy", "Pick which settings of components to unify by the most of the book")}>{busy ? t("Sjednocuji…", "Unifying…") : t("Sjednotit vzhled", "Unify the look")}</button>}
            {onAsk && nOther > 0 && <button type="button" onClick={askLook} title={t("Jiné komponenty a začátky sekcí sjednotí agent", "Other components and starts of sections are unified by the agent")}><Ico name="sparkle" />{t(`Ostatní s agentem (${nOther})`, `The rest with the agent (${nOther})`)}</button>}
          </div>} />
      )}

      {makeUp.length > 0 && (
        <UpCard icon="grid" title={t("Skladba stránek", "Make-up of the pages")}
          text={t(`${plural(makeUp.length, ["stránce chybí", "stránkám chybí", "stránkám chybí"], [])} části, které mají ostatní stránky stejné úrovně.`, `${plural(makeUp.length, [], ["page lacks", "pages lack"])} parts the other pages of their level have.`)}
          list={<ul className="au-upkeep-list">{makeUp.map((p) => <Row key={p.page} onClick={() => onOpen(p.page)} main={p.name} sub={`${levelName(p.level)} · ${t("chybí", "lacks")} ${p.missing.map((k) => (k === "perex" ? "perex" : partName(k))).join(", ")}`} />)}</ul>}
          actions={onAsk && <button type="button" className="primary" onClick={askMakeUp}><Ico name="sparkle" />{t("Doplnit s agentem", "Complete with the agent")}</button>} />
      )}

      {nFacts > 0 && (
        <UpCard icon="check" title={t("Fakta", "Facts")}
          text={<>{[facts.conflicts.length ? plural(facts.conflicts.length, ["fakt má v knize dvě hodnoty", "fakta mají v knize dvě hodnoty", "faktů má v knize dvě hodnoty"], ["fact has two values in the book", "facts have two values in the book"]) : "", facts.stale.length ? plural(facts.stale.length, ["fakt už stránka neuvádí", "fakta už stránky neuvádějí", "faktů už stránky neuvádějí"], ["fact is no longer on its page", "facts are no longer on their pages"]) : ""].filter(Boolean).join(", ")}.</>}
          more={onFacts && <button type="button" className="secondary sm" onClick={onFacts} title={t("Všechna fakta knihy (Revize → Věcná revize)", "All facts of the book (Review → Fact review)")}><Ico name="check" />{t("Fakta knihy", "Facts of the book")}</button>}
          list={<ul className="au-upkeep-list">
            {facts.conflicts.map((c) => <Row key={c.subject} onClick={() => onOpen(c.values[0].pages[0])} main={c.subject} sub={c.values.map((v) => `${v.value} (${v.pages.map(name).join(", ")})`).join(" × ")} />)}
            {facts.stale.map((f) => <Row key={f.id} onClick={() => onOpen(f.page)} main={`${f.subject} = ${f.value}`} sub={t(`stránka „${f.name}“ to už neuvádí`, `no longer on the page “${f.name}”`)} />)}
          </ul>}
          actions={onAsk && <button type="button" className="primary" onClick={askFacts}><Ico name="sparkle" />{t("Vyjasnit s agentem", "Settle with the agent")}</button>} />
      )}

      {terms.length > 0 && (
        <UpCard icon="book" title={t("Terminologie", "Terms")}
          text={t(`${plural(terms.length, ["termín se píše", "termíny se píšou", "termínů se píše"], [])} různými tvary (velká písmena uvnitř, spojovník, termín glosáře a jeho překlad).`, `${plural(terms.length, [], ["term is", "terms are"])} written in different forms (capitals inside, a hyphen, a term of the glossary and its translation).`)}
          list={<ul className="au-upkeep-list">{terms.map((x) => {
            const other = x.forms.find((f) => f.form !== x.preferred) ?? x.forms[1];
            return <Row key={x.forms.map((f) => f.form).join("|")} onClick={() => onOpen(other.pages[0])} main={x.forms.map((f) => `${f.form} (${f.count})`).join(" · ")} sub={`${x.kind === "glossary" ? t("glosář", "glossary") : ""}${x.kind === "glossary" ? " · " : ""}${t("jinak na", "otherwise on")} ${other.pages.slice(0, 3).map(name).join(", ")}${other.pages.length > 3 ? "…" : ""}`} />;
          })}</ul>}
          actions={onAsk && <button type="button" className="primary" onClick={askTerms}><Ico name="sparkle" />{t("Sjednotit s agentem", "Unify with the agent")}</button>} />
      )}
    </>
  );
}
