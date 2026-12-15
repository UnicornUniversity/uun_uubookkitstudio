// Publikace (plan, "sync/publish.mjs"): what goes to uuBookKit, conflicts to decide, what came in uuBookKit meanwhile and what cannot be
// published; then the run with its progress and the result. CommentsToBook: the optional step "Odeslat do uuBookKit" of the review.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, Confirm } from "@uun/uustudio-ui/ui.jsx";
import { stateLabel } from "@uun/uustudio-ui/states.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { projectUu5 } from "./anchors.js";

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

/** A word diff (LCS) of two texts: [{ op: "=" | "-" | "+", text }]; long texts are not diffed. */
export function wordDiff(a, b) {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/);
  if (A.length * B.length > 4e6) return [{ op: "-", text: a }, { op: "+", text: b }];
  const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  const add = (op, text) => { const last = out.at(-1); if (last?.op === op) last.text += text; else out.push({ op, text }); };
  let i = 0, j = 0;
  while (i < n && j < m) { if (A[i] === B[j]) { add("=", A[i]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) add("-", A[i++]); else add("+", B[j++]); }
  while (i < n) add("-", A[i++]);
  while (j < m) add("+", B[j++]);
  return out;
}

function Conflict({ c, lang, busy, onMine, onTheirs }) {
  const [open, setOpen] = useState(false);
  const local = c.field === "state" ? stateLabel(c.local) : readable(c.local, lang), remote = c.field === "state" ? stateLabel(c.remote) : readable(c.remote, lang);
  const diff = open && c.what === "section" && c.local && c.remote ? wordDiff(remote, local) : null;
  return (
    <div className="pb-conflict">
      <div className="pb-row"><Ico name="alert" /><strong className="grow">{c.label}</strong>
        <button type="button" className="secondary" disabled={busy} onClick={onTheirs} title={t("Převzít verzi z uuBookKit do studia", "Take the uuBookKit version into the studio")}>{t("Vzít z uuBookKit", "Take theirs")}</button>
        <button type="button" disabled={busy} onClick={onMine} title={t("Publikovat moji verzi přes změnu v uuBookKit", "Publish my version over the change in uuBookKit")}>{t("Ponechat moje", "Keep mine")}</button>
      </div>
      <p className="mute">{CONFLICT[c.what] ?? c.what}</p>
      {diff ? <p className="pb-diff">{diff.map((d, i) => (d.op === "=" ? <span key={i}>{d.text}</span> : d.op === "-" ? <del key={i} title={t("jen v uuBookKit", "only in uuBookKit")}>{d.text}</del> : <ins key={i} title={t("jen tady", "only here")}>{d.text}</ins>))}</p> : (
        <div className="pb-sides">
          <div><span className="mute">{t("Tady", "Here")}</span><p>{local.slice(0, 600)}{local.length > 600 ? "…" : ""}</p></div>
          <div><span className="mute">uuBookKit</span><p>{remote.slice(0, 600)}{remote.length > 600 ? "…" : ""}</p></div>
        </div>
      )}
      {c.what === "section" && c.local && c.remote && <button type="button" className="link" onClick={() => setOpen(!open)}>{open ? t("Skrýt rozdíly", "Hide differences") : t("Ukázat rozdíly po slovech", "Show word differences")}</button>}
    </div>
  );
}

const PICK_STATUS = { create: t("nová", "new"), update: t("změněná", "changed"), delete: t("odstraněná", "removed"), conflict: t("konflikt", "conflict") };

/**
 * The pages and the book with their changes and check boxes, as in uuCourseKit Studio: a page picks all its changes; a chapter
 * (a page with subpages under it) picks its subpages too.
 */
function PickTree({ tree, pick, onPick, added, disabled }) {
  const set = new Set(pick);
  const withChanges = tree.filter((n) => n.status);
  // the subpages of a node: the following rows with a greater indent
  const under = (i) => { const out = []; for (let j = i + 1; j < tree.length && tree[j].indent > tree[i].indent && tree[i].key !== "book"; j++) out.push(tree[j]); return out; };
  const toggle = (keys, on) => { const s2 = new Set(pick); for (const k of keys) { if (on) s2.add(k); else s2.delete(k); } onPick([...s2]); };
  const picked = withChanges.filter((n) => set.has(n.key)).length;
  const label = (n) => tree.find((x) => x.key === n)?.label ?? n;
  return (
    <div className="cv-card pk-card">
      <div className="pub-ghead"><b>{t(`Co publikovat (vybráno ${picked} z ${withChanges.length})`, `What to publish (${picked} of ${withChanges.length} picked)`)}</b>
        <span className="pub-all"><button type="button" disabled={disabled} onClick={() => onPick(withChanges.map((n) => n.key))}>{t("Vybrat vše", "Pick all")}</button><button type="button" disabled={disabled || !pick.length} onClick={() => onPick([])}>{t("Zrušit výběr", "Clear")}</button></span>
      </div>
      <ul className="pk-tree">
        {tree.map((n, i) => {
          const keys = [n, ...under(i)].filter((x) => x.status).map((x) => x.key), on = keys.filter((k) => set.has(k)).length;
          if (!keys.length) return null; // a page with no change and none under it: nothing to pick
          return (
            <li key={n.key}>
              <label className="pk-row" style={{ paddingLeft: n.indent * 18 }}>
                <input type="checkbox" checked={on === keys.length} ref={(el) => { if (el) el.indeterminate = on > 0 && on < keys.length; }} disabled={disabled} onChange={(e) => toggle(keys, e.target.checked)} />
                <span className="grow">{n.label}</span>
                {n.status ? <span className={`pk-st ${n.status}`}>{PICK_STATUS[n.status]}{n.n > 1 ? ` · ${n.n}` : ""}</span> : <span className="mute pk-n">{keys.length}</span>}
              </label>
            </li>
          );
        })}
      </ul>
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
  const [mine, setMine] = useState({});
  const [full, setFull] = useState(false); // the unchanged sections too (send again)
  const [partial, setPartial] = useState(false); // only the picked part
  const [pick, setPick] = useState([]); // picked "page/<code>" | "book"
  const [confirm, setConfirm] = useState(false);
  const [checkedAt, setCheckedAt] = useState(null);
  useEffect(() => on("publish:progress", (p) => { if (p.dir === dir) setProgress(p.step === "done" ? null : p); }), [dir]);
  const opts = (f = full, p = partial, k = pick) => ({ full: f, only: p ? k : null });

  const prepare = useCallback(async (o = { full: false, only: null }) => {
    setBusy(true); setError(null); setResult(null); setMine({});
    try { setPlan(await call("publish:prepare", dir, {}, o)); setCheckedAt(new Date()); } catch (e) { setError(e.message); }
    setBusy(false);
  }, [dir]);
  useEffect(() => { prepare(); }, [prepare]);
  // a switch of what goes: the plan again over what uuBookKit had (no new reading)
  const rescope = async (o) => { setBusy(true); try { setPlan(await call("publish:replan", dir, mine, o)); } catch (e) { setError(e.message); } setBusy(false); };
  const toggleFull = (f) => { setFull(f); rescope(opts(f)); };
  const togglePartial = (p) => { setPartial(p); rescope(opts(full, p)); };
  const setPicked = (k) => { setPick(k); rescope(opts(full, partial, k)); };

  const decide = async (key, how) => {
    setBusy(true);
    try {
      if (how === "mine") { const next = { ...mine, [key]: "mine" }; setMine(next); setPlan(await call("publish:replan", dir, next, opts())); }
      else setPlan(await call("publish:takeTheirs", dir, key));
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const run = async () => {
    setConfirm(false); setBusy(true); setError(null);
    try { const r = await call("publish:run", dir); setResult(r); setPlan(null); setFull(false); setPartial(false); setPick([]); onDone?.(r); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const groups = plan ? Object.keys(OP).map((op) => [op, plan.items.filter((i) => i.op === op)]).filter(([, l]) => l.length) : [];
  const n = plan?.items.length ?? 0, nConf = plan?.conflicts.length ?? 0;
  const nothing = Boolean(plan && !busy && !n && !nConf && !plan.total);
  const again = plan?.items.filter((i) => i.again).length ?? 0;
  const why = !plan || busy || nothing ? null
    : nConf ? (partial ? t(`Ve vybraném je ${nConf} nerozhodnutých konfliktů: u každého zvolte Ponechat moje, nebo Vzít z uuBookKit.`, `The picked part has ${nConf} undecided conflicts: choose Keep mine or Take theirs for each.`) : t(`Nejdřív rozhodněte ${nConf} konfliktů: u každého zvolte Ponechat moje, nebo Vzít z uuBookKit.`, `First decide ${nConf} conflicts: choose Keep mine or Take theirs for each.`))
    : !n ? (partial ? (pick.length ? t("Vybrané nemá co odeslat.", "The picked part has nothing to send.") : t("Zaškrtněte ve stromu, co publikovat.", "Tick in the tree what to publish.")) : null)
    : null;
  const toConflicts = () => document.getElementById("pb-conflicts")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const count = (list, op) => list.filter((i) => i.op === op).length;
  return (
    <div className="bk-review pb">
      <div className="pb-head">
        <h2 className="grow">{t("Publikace do uuBookKit", "Publish to uuBookKit")}</h2>
        <button type="button" className="secondary" disabled={busy} onClick={() => prepare(opts())}><Ico name="sync" /><span>{t("Znovu porovnat", "Compare again")}</span></button>
        {plan && !nothing && <button type="button" className="primary" disabled={busy || !n || nConf > 0} title={why ?? undefined} onClick={() => setConfirm(true)}><Ico name="cloudUp" /><span>{t("Publikovat", "Publish")}{n ? ` (${n})` : ""}</span></button>}
      </div>
      {why && <div className={`pub-why${nConf ? " warn" : ""}`} role="status"><Ico name={nConf ? "alert" : "clock"} /><span className="grow">{why}</span>{nConf > 0 && <button type="button" className="link" onClick={toConflicts}>{t("Ukázat konflikty", "Show the conflicts")}</button>}</div>}
      {plan && !nothing && (
        // what goes: the changes or everything again, all of it or a picked part; switching changes only what is below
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
      {progress && <div className="cv-progress"><span className="st run" />{STEP[progress.step] ?? progress.step}{progress.total ? ` ${progress.done}/${progress.total}` : ""}{progress.label ? ` — ${progress.label}` : ""}…</div>}
      {error && <p className="pb-error"><Ico name="alert" /> {error}</p>}
      {result && (
        <div className={`pb-result${result.failed.length ? " bad" : ""}`}>
          <strong>{result.failed.length ? t(`Publikováno ${result.done}, nepovedlo se ${result.failed.length}.`, `Published ${result.done}, failed ${result.failed.length}.`) : t(`Hotovo: publikované změny ${result.done}.`, `Done: ${result.done} changes published.`)}</strong>
          {result.failed.map((f) => <p key={f.id} className="mute"><Ico name="alert" /> {f.label}: {f.error.conflict ? t("mezitím změněno v uuBookKit — porovnejte znovu", "changed in uuBookKit meanwhile — compare again") : f.error.locked ? t("sekci má zamčenou někdo jiný", "someone else holds the lock") : f.error.message}</p>)}
          {result.share?.error && <p className="mute"><Ico name="alert" /> {t(`Sdílená data se do knihy nenahrála: ${result.share.error}`, `The shared data was not uploaded to the book: ${result.share.error}`)}</p>}
          {result.share?.conflict && <p className="mute"><Ico name="alert" /> {t("Sdílená data se nenahrála: v knize jsou novější od jiného autora (viz Sdílená data).", "The shared data was not uploaded: the book has newer data from another author (see Shared data).")}</p>}
          <p className="mute">{t("Stav před publikací je uložený ve verzích.", "The state before publishing is kept in versions.")}</p>
        </div>
      )}
      {plan && (
        <>
          {nConf > 0 && <section className="pb-sec" id="pb-conflicts"><h3>{t(`Konflikty (${nConf})`, `Conflicts (${nConf})`)}</h3>
            {partial && <p className="mute">{t("Konflikty mimo vybrané publikaci nebrání a počkají.", "Conflicts outside the picked part do not stop the publish and wait.")}</p>}
            {plan.conflicts.map((c) => <Conflict key={c.key} c={c} lang={lang} busy={busy} onMine={() => decide(c.key, "mine")} onTheirs={() => decide(c.key, "theirs")} />)}
          </section>}
          {partial && plan.tree?.length > 0 && <PickTree tree={plan.tree} pick={pick} onPick={setPicked} added={plan.added ?? []} disabled={busy} />}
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
          detail={t(`Do uuBookKit se zapíše ${n} změn${partial ? " (jen vybrané)" : ""}: nové stránky ${count(plan.items, "addPage")}, upravené sekce ${count(plan.items, "updateSection")}${again ? ` (z toho znovu ${again})` : ""}, stránky do koše ${count(plan.items, "trashPage")}. Před publikací se uloží verze „Před publikací“. S publikací se do knihy nahrají i sdílená data (pravidla, materiály, komentáře).`,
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
