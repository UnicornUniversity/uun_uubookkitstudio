// Publikace (plan, "sync/publish.mjs"): what goes to uuBookKit, conflicts to decide, what came in uuBookKit meanwhile and what cannot be
// published; then the run with its progress and the result. CommentsToBook: the optional step "Odeslat do uuBookKit" of the review.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, Confirm } from "@uun/uustudio-ui/ui.jsx";
import { stateLabel } from "@uun/uustudio-ui/states.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { projectUu5 } from "./anchors.js";
import { sectionDiff } from "./textDiff.js";

const OP = {
  addPage: [t("Nové stránky", "New pages"), "plus"],
  trashPage: [t("Stránky do koše", "Pages to the trash"), "trash"],
  move: [t("Přesuny, odsazení a viditelnost", "Moves, indents and visibility"), "list"],
  pageFields: [t("Názvy stránek", "Page names"), "file"],
  states: [t("Stavy stránek", "Page states"), "check"],
  updateSection: [t("Upravené sekce", "Changed sections"), "file"],
  addSection: [t("Nové sekce", "New sections"), "plus"],
  trashSection: [t("Odebrané sekce", "Removed sections"), "trash"],
  orderSections: [t("Pořadí sekcí", "Order of sections"), "list"],
  pageDesc: [t("Perexy stránek", "Page perexes"), "file"],
  book: [t("Vlastnosti knihy", "Book properties"), "book"],
  bookText: [t("Texty knihy", "Texts of the book"), "book"],
};
const REASON = {
  invalidUu5: t("uu5string obsahuje chybu, kterou úprava přidala", "the uu5string has an error the edit added"),
};
const CONFLICT = {
  section: t("Sekci jste upravili vy i někdo v uuBookKit.", "The section was changed both here and in uuBookKit."),
  field: t("Hodnotu jste změnili vy i někdo v uuBookKit.", "The value was changed both here and in uuBookKit."),
  structure: t("Pořadí nebo odsazení stránek se změnilo tady i v uuBookKit.", "The order or indents of pages changed both here and in uuBookKit."),
  removedThere: t("V uuBookKit byla odstraněna, tady jste ji upravili.", "Removed in uuBookKit, edited here."),
  removedHereChangedThere: t("Tady jste ji odstranili, v uuBookKit ji někdo upravil.", "Removed here, edited in uuBookKit."),
  unknownBase: t("Studio nezná výchozí stav (stažení starší verzí aplikace).", "The studio does not know the base (downloaded by an older version)."),
};
const STEP = { book: t("čtu knihu", "reading the book"), structure: t("čtu strukturu", "reading the structure"), pages: t("čtu stránky", "reading pages"), item: t("publikuji", "publishing"), refresh: t("načítám výsledek", "reading the result"), comments: t("odesílám komentáře", "sending comments") };

/** Readable text of a value of a conflict. */
export function readable(v, lang) {
  if (v == null) return t("(odstraněno)", "(removed)");
  if (typeof v === "string") return v.startsWith("<uu5string/>") ? projectUu5(v, lang).text.replace(/[ \t\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim() : v;
  if (Array.isArray(v)) return v.length > 12 ? `${v.length} ${t("položek", "items")}` : v.map((x) => x.code ?? x).join(", ");
  if (typeof v === "object") return v.code ? lsiText(v.name, lang) || v.code : Object.entries(v).map(([k, x]) => `${k}: ${x}`).join(" · ");
  return String(v);
}

/**
 * The difference of two versions of a section: words of the text, or the changed places of the uu5string when the text is the same.
 * "-" is only in the first version (titleA), "+" only in the second (titleB).
 */
export function SectionDiff({ textA, textB, sourceA, sourceB, titleA, titleB }) {
  const d = sectionDiff(textA, textB, sourceA, sourceB);
  if (d.mode === "same") return <p className="mute pb-diff-note">{t("Obě verze jsou stejné.", "Both versions are the same.")}</p>;
  return (
    <>
      {d.mode === "source" && <p className="mute pb-diff-note">{t("Text je stejný, liší se zápis uu5 (vlastnosti komponent, diagram, obrázek). Změněná místa zdroje:", "The text is the same; the uu5 differs (properties of components, a diagram, a picture). The changed places of the source:")}</p>}
      <p className={`pb-diff${d.mode === "source" ? " src" : ""}`}>{d.parts.map((x, i) => (x.op === "=" ? <span key={i}>{x.text}</span> : x.op === "-" ? <del key={i} title={titleA}>{x.text}</del> : <ins key={i} title={titleB}>{x.text}</ins>))}</p>
    </>
  );
}

/** What the two versions of a conflict say (a BookKit addition to the row of uuCourseKit Studio, shown on request): both sides, or a word diff of a section. */
function ConflictDetail({ c, lang }) {
  const local = c.field === "state" ? stateLabel(c.local) : readable(c.local, lang), remote = c.field === "state" ? stateLabel(c.remote) : readable(c.remote, lang);
  const diff = c.what === "section" && c.local && c.remote;
  return (
    <div className="pub-cdetail">
      <p className="mute">{CONFLICT[c.what] ?? c.what}</p>
      {diff ? <SectionDiff textA={remote} textB={local} sourceA={c.remote} sourceB={c.local} titleA={t("jen v uuBookKit", "only in uuBookKit")} titleB={t("jen tady", "only here")} /> : (
        <div className="pb-sides">
          <div><span className="mute">{t("Moje", "Mine")}</span><p>{local.slice(0, 600)}{local.length > 600 ? "…" : ""}</p></div>
          <div><span className="mute">uuBookKit</span><p>{remote.slice(0, 600)}{remote.length > 600 ? "…" : ""}</p></div>
        </div>
      )}
    </div>
  );
}
const KIND_LABEL = { book: t("Kniha", "Book"), page: t("Stránka", "Page"), section: t("Sekce", "Section"), structure: t("Struktura", "Structure") };
const kindOf = (key) => { const k = String(key).split("#")[0]; return k === "book" ? "book" : k.startsWith("page/") ? "page" : k.startsWith("section/") ? "section" : "structure"; };
const FIELD_LABEL = { theme: t("barvy", "colours"), name: t("název", "name"), state: t("stav", "state"), languages: t("jazyky", "languages"), primaryLanguage: t("hlavní jazyk", "primary language"), home: t("úvodní stránka", "home page"), desc: t("popis", "description"), intro: t("úvod", "intro"), textPageTested: t("text testované stránky", "text of a tested page"), textPageUnderConstruction: t("text stránky v přípravě", "text of a page in preparation"), textPageClosed: t("text ukončené stránky", "text of a closed page"), textPageNotFound: t("text nenalezené stránky", "text of a page not found"), technologyType: t("technologie", "technology"), copyright: "copyright", isbn: "ISBN", tags: t("štítky", "tags"), leadingAuthorList: t("hlavní autoři", "lead authors"), otherAuthorList: t("další autoři", "other authors"), aboutDesc: t("text stránky O knize", "text of About the book"), useCustomMenu: t("vlastní menu", "custom menu"), captionTypes: t("typy titulků", "types of captions") };

const PICK_STATUS = { create: t("nová", "new"), update: t("změněná", "changed"), delete: t("odstraněná", "removed"), conflict: t("konflikt", "conflict") };

/**
 * The pages and the book with their changes and check boxes, as in uuCourseKit Studio: a page picks all its changes; a chapter
 * (a page with subpages under it) picks its subpages too.
 */
/** The flat tree (rows with indent) as nodes with children; the settings of the book first, as in uuCourseKit Studio. */
function nest(tree, bookFields) {
  const root = [], stack = [];
  const book = tree.find((n) => n.key === "book");
  if (book) root.push({ ...book, label: t("Nastavení knihy", "Book settings"), fields: bookFields, children: [] });
  for (const r of tree) {
    if (r.key === "book") continue;
    const n = { ...r, children: [] };
    while (stack.length && stack.at(-1).indent >= n.indent) stack.pop();
    (stack.length ? stack.at(-1).children : root).push(n);
    stack.push(n);
  }
  return root;
}
/** Every key with a change in a node and under it. */
const keysOf = (n) => [...(n.status ? [n.key] : []), ...n.children.flatMap(keysOf)];

/** One node of the tree: its check box picks everything under it; a page with no change is there for its place, greyed. */
function PickNode({ n, depth, set, toggle, open, setOpen, disabled }) {
  const keys = keysOf(n), on = keys.filter((k) => set.has(k)).length;
  const isOpen = open[n.key] ?? true;
  return (
    <li>
      <div className={`pk-row${keys.length ? "" : " pk-same"}`} style={{ paddingLeft: depth * 18 }}>
        {n.children.length ? <button type="button" className="pk-tw" aria-expanded={isOpen} aria-label={isOpen ? t("Sbalit", "Collapse") : t("Rozbalit", "Expand")} onClick={() => setOpen((o) => ({ ...o, [n.key]: !isOpen }))}>{isOpen ? "▾" : "▸"}</button> : <span className="pk-tw" />}
        <input type="checkbox" checked={keys.length > 0 && on === keys.length} ref={(el) => { if (el) el.indeterminate = on > 0 && on < keys.length; }} disabled={disabled || !keys.length} onChange={(e) => toggle(keys, e.target.checked)} aria-label={n.label} />
        <span className="grow">{n.label}{n.fields?.length > 0 && <span className="mute"> · {n.fields.map((f) => FIELD_LABEL[f] ?? f).join(", ")}</span>}</span>
        {n.status ? <span className={`pk-st ${n.status}`}>{PICK_STATUS[n.status]}{n.n > 1 ? ` · ${n.n}` : ""}</span> : keys.length ? <span className="mute pk-n">{keys.length}</span> : <span className="mute pk-n">{t("beze změny", "unchanged")}</span>}
      </div>
      {isOpen && n.children.length > 0 && <ul>{n.children.map((c) => <PickNode key={c.key} n={c} depth={depth + 1} set={set} toggle={toggle} open={open} setOpen={setOpen} disabled={disabled} />)}</ul>}
    </li>
  );
}

/** The changes in the tree of the book with check boxes, as in uuCourseKit Studio: the whole book, a node picks everything under it. */
function PickTree({ tree, bookFields = [], pick, onPick, added, disabled }) {
  const [open, setOpen] = useState({}); // expanded / collapsed chapters, kept while the plan is checked again
  const set = new Set(pick);
  const nodes = nest(tree, bookFields);
  const all = nodes.flatMap(keysOf);
  const toggle = (keys, on) => { const s2 = new Set(pick); for (const k of keys) { if (on) s2.add(k); else s2.delete(k); } onPick([...s2]); };
  const picked = pick.filter((k) => all.includes(k)).length;
  const label = (k) => tree.find((x) => x.key === k)?.label ?? k;
  return (
    <div className="cv-card pk-card">
      <div className="pub-ghead"><b>{t(`Co publikovat (vybráno ${picked} z ${all.length})`, `What to publish (${picked} of ${all.length} picked)`)}</b>
        <span className="pub-all"><button type="button" disabled={disabled} onClick={() => onPick(all)}>{t("Vybrat vše", "Pick all")}</button><button type="button" disabled={disabled || !pick.length} onClick={() => onPick([])}>{t("Zrušit výběr", "Clear")}</button></span>
      </div>
      <ul className="pk-tree">{nodes.map((n) => <PickNode key={n.key} n={n} depth={0} set={set} toggle={toggle} open={open} setOpen={setOpen} disabled={disabled} />)}</ul>
      {added.length > 0 && <p className="mute pk-added">{t(`Kvůli návaznosti se publikuje i: ${added.map(label).join(", ")}.`, `Published too, because the picked changes need it: ${added.map(label).join(", ")}.`)}</p>}
    </div>
  );
}

export default function PublishPanel({ dir, lang, onOpenPage, onDone, shareCard = null }) {
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [res, setRes] = useState({}); // the decided conflicts { key: "mine" | "theirs" }, applied when publishing (as in uuCourseKit Studio)
  const [opened, setOpened] = useState(() => new Set()); // conflicts with their two versions shown
  const [full, setFull] = useState(false); // the unchanged sections too (send again)
  const [partial, setPartial] = useState(false); // only the picked part
  const [pick, setPick] = useState([]); // picked "page/<code>" | "book"
  const [confirm, setConfirm] = useState(false);
  const [checkedAt, setCheckedAt] = useState(null);
  useEffect(() => on("publish:progress", (p) => { if (p.dir === dir) setProgress(p.step === "done" ? null : p); }), [dir]);
  const opts = (f = full, p = partial, k = pick) => ({ full: f, only: p ? k : null });

  const prepare = useCallback(async (o = { full: false, only: null }) => {
    setBusy(true); setError(null); setResult(null); setRes({});
    try { setPlan(await call("publish:prepare", dir, {}, o)); setCheckedAt(new Date()); } catch (e) { setError(e.message); }
    setBusy(false);
  }, [dir]);
  useEffect(() => { prepare(); }, [prepare]);
  // a switch of what goes: the plan again over what uuBookKit had (no new reading)
  const rescope = async (o) => { setBusy(true); try { setPlan(await call("publish:replan", dir, res, o)); } catch (e) { setError(e.message); } setBusy(false); };
  const toggleFull = (f) => { setFull(f); rescope(opts(f)); };
  const togglePartial = (p) => { setPartial(p); rescope(opts(full, p)); };
  const setPicked = (k) => { setPick(k); rescope(opts(full, partial, k)); };

  // a choice only: "Moje" is published, "Z uuBookKit" is taken into the studio when publishing
  const chooseAll = async (keys, v) => {
    const next = { ...res };
    for (const k of keys) next[k] = v;
    setRes(next); setBusy(true);
    try { setPlan(await call("publish:replan", dir, next, opts())); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const decide = (key, v) => chooseAll([key], v);
  const run = async () => {
    setConfirm(false); setBusy(true); setError(null);
    try { const r = await call("publish:run", dir); setResult(r); setPlan(null); setRes({}); setFull(false); setPartial(false); setPick([]); onDone?.(r); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const groups = plan ? Object.keys(OP).map((op) => [op, plan.items.filter((i) => i.op === op)]).filter(([, l]) => l.length) : [];
  const n = plan?.items.length ?? 0, nConf = plan?.conflicts.length ?? 0;
  // the conflicts, decided or not, in a steady order (a choice does not move the row)
  const allConf = plan ? [...plan.conflicts, ...(plan.decided ?? [])].sort((a, b) => a.key.localeCompare(b.key)) : [];
  const choiceOf = (c) => res[c.key] ?? c.choice ?? null;
  const nTheirs = (plan?.decided ?? []).filter((c) => c.choice === "theirs").length; // taken from uuBookKit when publishing
  const nothing = Boolean(plan && !busy && !n && !nConf && !nTheirs && !plan.total);
  const again = plan?.items.filter((i) => i.again).length ?? 0;
  const why = !plan || busy || nothing ? null
    : nConf ? (partial ? t(`Ve vybraném je ${nConf} nerozhodnutých konfliktů: u každého zvolte Moje, nebo Z uuBookKit.`, `The picked part has ${nConf} undecided conflicts: choose Mine or From uuBookKit for each.`) : t(`Nejdřív rozhodněte ${nConf} konfliktů: u každého zvolte Moje, nebo Z uuBookKit.`, `First decide ${nConf} conflicts: choose Mine or From uuBookKit for each.`))
    : !n && !nTheirs ? (partial ? (pick.length ? t("Vybrané nemá co odeslat.", "The picked part has nothing to send.") : t("Zaškrtněte ve stromu, co publikovat.", "Tick in the tree what to publish.")) : null)
    : null;
  const toConflicts = () => document.getElementById("pb-conflicts")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const count = (list, op) => list.filter((i) => i.op === op).length;
  return (
    <div className="bk-review pb">
      <div className="pb-head">
        <h2 className="grow">{t("Publikace do uuBookKit", "Publish to uuBookKit")}</h2>
        <button type="button" className="secondary" disabled={busy} onClick={() => prepare(opts())}><Ico name="sync" /><span>{t("Zkontrolovat znovu", "Check again")}</span></button>
        {plan && !nothing && <button type="button" className="primary" disabled={busy || (!n && !nTheirs) || nConf > 0} title={why ?? undefined} onClick={() => setConfirm(true)}><Ico name="cloudUp" /><span>{t("Publikovat", "Publish")}{n ? ` (${n})` : ""}</span></button>}
      </div>
      {why && <div className={`pub-why${nConf ? " warn" : ""}`} role="status"><Ico name={nConf ? "alert" : "clock"} /><span className="grow">{why}</span>{nConf > 0 && <button type="button" className="link" onClick={toConflicts}>{t("Ukázat konflikty", "Show the conflicts")}</button>}</div>}
      {plan && (
        // what goes: the changes or everything again, all of it or a picked part; switching changes only what is below. Shown also when
        // everything is published (as in uuCourseKit Studio): "I nezměněné" then sends the whole book or a picked part again
        <div className="pub-scope">
          <span className="ef-seg" role="radiogroup" aria-label={t("Co publikovat", "What to publish")}>
            <button type="button" role="radio" aria-checked={!partial} disabled={busy} onClick={() => partial && togglePartial(false)}>{full ? t("Vše", "Everything") : t(`Všechny změny${plan.total ? ` (${plan.total})` : ""}`, `All changes${plan.total ? ` (${plan.total})` : ""}`)}</button>
            <button type="button" role="radio" aria-checked={partial} disabled={busy || (!partial && !plan.total)} onClick={() => !partial && togglePartial(true)} title={t("Vyberte stránky (nebo vlastnosti knihy), které se publikují. Co vybrané potřebuje (např. nová stránka před vybranou novou stránkou), se přidá samo. Ostatní zůstane nepublikované.", "Pick the pages (or the book properties) to publish. What they need (e.g. a new page before a picked new page) is added by itself. The rest stays unpublished.")}>{t("Vybrat…", "Pick…")}</button>
          </span>
          <label className="pub-full" title={t("Pošle do uuBookKit znovu i sekce beze změny (např. po změně formátu). Změny jen v uuBookKit se nepřepíšou.", "Sends the sections without a change to uuBookKit again too (e.g. after a change of the format). Changes made only in uuBookKit are not overwritten.")}>
            <input type="checkbox" className="st-tog" checked={full} disabled={busy} onChange={(e) => toggleFull(e.target.checked)} />
            {t("I nezměněné (poslat znovu)", "Unchanged too (send again)")}
          </label>
        </div>
      )}
      {nothing && <div className="cv-card pub-done"><Ico name="check" /><span className="grow"><b>{t("Vše je publikované", "Everything is published")}</b>{checkedAt && <span className="mute">{t(" · ověřeno ", " · checked ")}{checkedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}<div className="mute">{t("Kniha je stejná jako v uuBookKit.", "The book is the same as in uuBookKit.")}</div></span></div>}
      {shareCard}
      {nConf > 0 && <div className="cv-card cv-warn pub-conf"><span className="grow"><b>{t(`Rozhodněte ${nConf} konfliktů`, `Resolve ${nConf} conflicts`)}</b><div className="mute">{t("Změněno tady i v uuBookKit. U každého zvolte, jestli platí vaše verze, nebo verze z uuBookKit. Vaše verze zůstane i ve verzi „Před publikací“.", "Changed here and in uuBookKit. For each, choose whether your version or the uuBookKit version applies. Your version is also kept in the “Before publishing” version.")}{partial ? t(" Konflikty mimo vybrané publikaci nebrání a počkají.", " Conflicts outside the picked part do not stop the publish and wait.") : ""}</div></span><button type="button" onClick={toConflicts}>{t("Ukázat konflikty", "Show the conflicts")}</button></div>}
      {progress && <div className="cv-progress"><span className="st run" />{STEP[progress.step] ?? progress.step}{progress.total ? ` ${progress.done}/${progress.total}` : ""}{progress.label ? ` — ${progress.label}` : ""}…</div>}
      {error && <p className="pb-error"><Ico name="alert" /> {error}</p>}
      {result && (
        <div className={`pb-result${result.failed.length ? " bad" : ""}`}>
          <strong>{result.failed.length ? t(`Publikováno ${result.done}, nepovedlo se ${result.failed.length}.`, `Published ${result.done}, failed ${result.failed.length}.`) : t(`Hotovo: publikované změny ${result.done}.`, `Done: ${result.done} changes published.`)}</strong>
          {result.failed.map((f) => <p key={f.id} className="pb-fail"><Ico name="alert" /><span><b>{f.label}</b>: {f.error.conflict ? t("mezitím změněno v uuBookKit — porovnejte znovu", "changed in uuBookKit meanwhile — compare again") : f.error.locked ? t("sekci má zamčenou někdo jiný", "someone else holds the lock") : f.error.message}</span></p>)}
          {result.share?.error && <p className="pb-fail"><Ico name="alert" /><span>{t(`Sdílená data se do knihy nenahrála: ${result.share.error}`, `The shared data was not uploaded to the book: ${result.share.error}`)}</span></p>}
          {result.share?.conflict && <p className="pb-fail"><Ico name="alert" /><span>{t("Sdílená data se nenahrála: v knize jsou novější od jiného autora (viz Sdílená data).", "The shared data was not uploaded: the book has newer data from another author (see Shared data).")}</span></p>}
          <p className="mute pb-foot">{result.failed.length ? t("Co se nepovedlo, zůstává mezi nepublikovanými změnami: zkuste Zkontrolovat znovu a publikovat. ", "What failed stays among the unpublished changes: Check again and publish. ") : ""}{t("Stav před publikací je uložený ve verzích.", "The state before publishing is kept in versions.")}</p>
        </div>
      )}
      {plan && (
        <>
          {allConf.length > 0 && (
            // as in uuCourseKit Studio: every conflict a row with the choice Moje | Z uuBookKit, applied when publishing
            <div id="pb-conflicts" className="cv-card pub-group conflict">
              <div className="pub-ghead"><b>{t(`Konflikty – změněno tady i v uuBookKit (${allConf.length})`, `Conflicts – changed here and in uuBookKit (${allConf.length})`)}</b>
                {allConf.length > 1 && (
                  <span className="pub-all">
                    {[["mine", t("Vše moje", "All mine")], ["theirs", t("Vše z uuBookKit", "All from uuBookKit")]].map(([v, l]) => (
                      <button key={v} type="button" disabled={busy} aria-pressed={allConf.every((c) => choiceOf(c) === v)} onClick={() => chooseAll(allConf.filter((c) => v === "theirs" || c.what !== "removedThere").map((c) => c.key), v)}>{l}</button>
                    ))}
                  </span>
                )}
              </div>
              {allConf.map((c) => {
                const isOpen = opened.has(c.key), field = c.key.includes("#") ? c.key.split("#")[1] : null;
                return (
                  <React.Fragment key={c.key}>
                    <div className="pub-row">
                      <span className="li-kind">{KIND_LABEL[kindOf(c.key)]}</span>
                      <span className="grow">{String(c.label).replace(/^Kniha — \w+$/, t("Nastavení knihy", "Book settings"))}{field ? <span className="mute"> · {FIELD_LABEL[field] ?? field}</span> : null}</span>
                      <button type="button" className="link pub-cmore" aria-expanded={isOpen} onClick={() => setOpened((o) => { const n = new Set(o); if (n.has(c.key)) n.delete(c.key); else n.add(c.key); return n; })}>{isOpen ? t("Skrýt", "Hide") : t("Porovnat", "Compare")}</button>
                      <span className="ef-seg" role="radiogroup" aria-label={t("Co platí", "What applies")}>
                        {[["mine", t("Moje", "Mine")], ["theirs", t("Z uuBookKit", "From uuBookKit")]].map(([v, l]) => (
                          <button key={v} type="button" role="radio" aria-checked={choiceOf(c) === v} disabled={busy || (v === "mine" && c.what === "removedThere")}
                            title={v === "mine" && c.what === "removedThere" ? t("V uuBookKit byla odstraněna; obnovit ji odtud nejde", "Removed in uuBookKit; it cannot be restored from here") : undefined}
                            onClick={() => decide(c.key, v)}>{l}</button>
                        ))}
                      </span>
                    </div>
                    {isOpen && <ConflictDetail c={c} lang={lang} />}
                  </React.Fragment>
                );
              })}
            </div>
          )}
          {partial && plan.tree?.length > 0 && <PickTree tree={plan.tree} bookFields={plan.bookFields} pick={pick} onPick={setPicked} added={plan.added ?? []} disabled={busy} />}
          {again > 0 && <p className="mute">{t(`Z toho ${again} sekcí beze změny se pošle znovu.`, `Of these, ${again} unchanged sections are sent again.`)}</p>}
          {groups.map(([op, list]) => (
            <section key={op} className="pb-sec">
              <h3><Ico name={OP[op][1]} /> {OP[op][0]} <span className="mute">{list.length}</span></h3>
              {list.map((it) => (
                <button key={it.id} type="button" className="bk-review-item" onClick={() => it.page && onOpenPage?.(it.page)}>
                  <span className="bk-review-text">
                    <span>{it.label}{it.again ? <span className="mute"> · {t("znovu", "again")}</span> : null}</span>
                    {op === "states" && <span className="mute">→ {stateLabel(it.state)}</span>}
                    {op === "pageFields" && it.from && <span className="mute">{it.from} → {lsiText(it.fields.name, lang)}</span>}
                    {op === "move" && <span className="mute">{[it.moved && t("přesun", "moved"), it.indent != null && t(`odsazení ${it.indent}`, `indent ${it.indent}`), it.visible != null && (it.visible ? t("zobrazit", "show") : t("skrýt", "hide"))].filter(Boolean).join(", ")}</span>}
                    {op === "addPage" && <span className="mute">{t(`${it.sections} sekcí`, `${it.sections} sections`)}</span>}
                  </span>
                </button>
              ))}
            </section>
          ))}
          {plan.blocked.length > 0 && <section className="pb-sec"><h3><Ico name="alert" /> {t("Nelze publikovat", "Cannot be published")} <span className="mute">{plan.blocked.length}</span></h3>
            {plan.blocked.map((b) => <p key={b.key} className="pb-line"><span>{b.label}</span> <span className="mute">— {REASON[b.reason] ?? b.reason}{b.errors?.length ? `: ${b.errors.join("; ")}` : ""}</span></p>)}
          </section>}
          {plan.incoming.length > 0 && <section className="pb-sec"><h3><Ico name="cloudDown" /> {t("Změny z uuBookKit", "Changes from uuBookKit")} <span className="mute">{plan.incoming.length}</span></h3>
            <p className="mute">{t("Někdo je mezitím udělal v uuBookKit; po publikaci se převezmou do studia.", "Someone made them in uuBookKit meanwhile; they come into the studio after publishing.")}</p>
            {plan.incoming.slice(0, 30).map((i) => <p key={i.key} className="pb-line">{i.label} <span className="mute">— {i.what === "added" ? t("nové", "new") : i.what === "removed" ? t("odstraněno", "removed") : t("změněno", "changed")}</span></p>)}
          </section>}
        </>
      )}
      {confirm && plan && (
        <Confirm title={t("Publikovat do uuBookKit?", "Publish to uuBookKit?")} okText={`${t("Publikovat", "Publish")} (${n})`} onCancel={() => setConfirm(false)} onOk={run}
          detail={t(`Do uuBookKit se zapíše ${n} změn${partial ? " (jen vybrané)" : ""}: nové stránky ${count(plan.items, "addPage")}, upravené sekce ${count(plan.items, "updateSection")}${again ? ` (z toho znovu ${again})` : ""}, stránky do koše ${count(plan.items, "trashPage")}. Před publikací se uloží verze „Před publikací“. S publikací se do knihy nahrají i sdílená data (pravidla, materiály, komentáře).${nTheirs ? ` Z uuBookKit se do studia převezme ${nTheirs} konfliktů.` : ""}`,
            `${n} changes will be written to uuBookKit${partial ? " (only the picked)" : ""}: new pages ${count(plan.items, "addPage")}, changed sections ${count(plan.items, "updateSection")}${again ? ` (${again} sent again)` : ""}, pages to the trash ${count(plan.items, "trashPage")}. A “Before publishing” version is saved first. The shared data (rules, materials, comments) goes to the book with it.`)} />
      )}
    </div>
  );
}

const SENT_REASON = {
  sectionChanged: t("sekce má nepublikované změny", "the section has unpublished changes"),
  notPublished: t("stránka nebo sekce ještě není v uuBookKit", "the page or section is not in uuBookKit yet"),
  orphaned: t("text komentáře už v sekci není", "the commented text is gone"),
  object: t("komentář k obrázku či diagramu zůstává jen ve Studiu", "a comment on a picture or diagram stays in the studio only"),
  empty: t("komentář nemá text", "the comment has no text"),
};

/** "Odeslat do uuBookKit": comments and tasks for the team become comment threads of uuBookKit. */
export function CommentsToBook({ dir, signedIn }) {
  const [plan, setPlan] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const refresh = useCallback(() => call("comments:plan", dir).then(setPlan, () => setPlan(null)), [dir]);
  useEffect(() => { refresh(); return on("annotations:changed", (e) => { if (e.dir === dir) refresh(); }); }, [refresh]);
  if (!plan) return null;
  const n = plan.create.length + plan.replies.length + plan.close.length;
  const send = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await call("comments:send", dir);
      setMsg(t(`Odesláno do uuBookKit — nová vlákna: ${r.created}, odpovědi: ${r.replied}, uzavřená vlákna: ${r.closed}.`, `Sent to uuBookKit — new threads: ${r.created}, replies: ${r.replied}, closed threads: ${r.closed}.`) + (r.failed.length ? t(` Nepovedlo se: ${r.failed.map((f) => `${f.label} (${f.error})`).join("; ")}`, ` Failed: ${r.failed.map((f) => `${f.label} (${f.error})`).join("; ")}`) : ""));
      setOpen(false);
    } catch (e) { setMsg(e.message); }
    setBusy(false); refresh();
  };
  return (
    <div className="pb-comments">
      <div className="pb-row">
        <Ico name="comment" />
        <span className="grow">{n ? `${t("Do uuBookKit lze odeslat", "Can be sent to uuBookKit")}: ${[plan.create.length && t(`nové komentáře ${plan.create.length}`, `new comments ${plan.create.length}`), plan.replies.length && t(`odpovědi ve vláknech ${plan.replies.length}`, `replies in threads ${plan.replies.length}`), plan.close.length && t(`vlákna k uzavření ${plan.close.length}`, `threads to close ${plan.close.length}`)].filter(Boolean).join(", ")}.` : t("Komentáře zůstávají ve studiu; do uuBookKit zatím není co odeslat.", "Comments stay in the studio; nothing to send to uuBookKit yet.")}</span>
        {n > 0 && <button type="button" className="secondary" onClick={() => setOpen(!open)}>{t("Odeslat do uuBookKit…", "Send to uuBookKit…")}</button>}
      </div>
      {open && (
        <div className="pb-sendbox">
          <p className="mute">{t("Ke každému novému komentáři se do textu sekce v uuBookKit vloží značka komentáře (za označený text) a založí se vlákno s citací. Zvýraznění bez komentáře, návrhy úprav a osobní poznámky zůstávají jen ve studiu.", "Each new comment puts a comment mark into the section in uuBookKit (after the selected text) and opens a thread with the quote. Highlights without a comment, suggested edits and personal notes stay in the studio only.")}</p>
          {[...plan.create.map((c) => [c.id, c.label, t("nové vlákno", "new thread")]), ...plan.replies.map((c) => [`r${c.id}`, c.label, t(`${c.messages} odpovědí`, `${c.messages} replies`)]), ...plan.close.map((c) => [`c${c.id}`, c.label, t("uzavřít", "close")])].map(([k, l, w]) => <p key={k} className="pb-line">{l} <span className="mute">— {w}</span></p>)}
          {plan.blocked.length > 0 && <p className="mute">{t("Neodejde", "Not sent")}: {plan.blocked.map((b) => `${b.label} (${SENT_REASON[b.reason] ?? b.reason})`).join("; ")}</p>}
          <div className="pb-row pb-end"><button type="button" className="secondary" onClick={() => setOpen(false)}>{t("Zrušit", "Cancel")}</button><button type="button" disabled={busy || !signedIn} onClick={send}>{busy ? t("Odesílám…", "Sending…") : t(`Odeslat (${n})`, `Send (${n})`)}</button></div>
        </div>
      )}
      {msg && <p className="mute">{msg}</p>}
    </div>
  );
}
