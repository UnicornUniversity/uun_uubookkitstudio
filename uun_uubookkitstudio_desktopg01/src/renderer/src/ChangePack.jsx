// Handing unpublished changes to a colleague through the book in uuBookKit (main/changePack.mjs), as in uuCourseKit Studio:
// HandOverCard (the Publish tab: upload the changes with a note, see whether the colleague published them) and TakeOffer (a strip
// over the book: a colleague handed changes over → take them, with the conflicts decided item by item).
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, lsiText } from "./api.js";
import { Ico, Dialog, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural } from "@uun/uustudio-ui/i18n.js";
import { readable, wordDiff } from "./PublishPanel.jsx";

const when = (iso) => (iso ? new Date(iso).toLocaleString() : "");
const who = (p) => p?.name || t("autor bez přihlášení", "an author not signed in");
const KIND = { book: t("Kniha", "Book"), structure: t("Struktura", "Structure"), page: t("Stránka", "Page"), section: t("Sekce", "Section") };
const itemLabel = (x) => (x.kind === "book" || x.kind === "structure" ? KIND[x.kind] : `${KIND[x.kind]}: ${lsiText(x.name, "cs") || x.name || x.key}`);
const CHANGE = { added: t("Nové", "New"), removed: t("Odebráno", "Removed"), changed: t("Změněno", "Changed") };
const ACTION = { apply: t("Převezme se", "Taken over"), same: t("Už je stejné", "Already the same"), conflict: t("Konflikt – změněno i u vás", "Conflict – changed here too") };

/** The Publish tab, one line: how many changes are unpublished, "Hand over" (a note, then upload to the book) and the state of a hand-over. */
export function HandOverCard({ dir, revision }) {
  const toast = useToast();
  const [st, setSt] = useState(null);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => call("changes:packState", dir).then(setSt, () => setSt(null)), [dir]);
  useEffect(() => { load(); }, [load, revision]);
  const upload = async () => {
    setBusy(true);
    try {
      const r = await call("changes:packUpload", dir, { note });
      toast(t(`Předáno kolegovi: ${plural(r.items, ["změna", "změny", "změn"], ["change", "changes"])}. Kolega je uvidí po stažení knihy a může je publikovat.`, `Handed over: ${r.items} changes. The colleague sees them after downloading the book and can publish them.`), { ms: 7000 });
      setOpen(false); setNote(""); load();
    } catch (e) { toast(t(`Předání se nepodařilo: ${e.message}`, `Hand-over failed: ${e.message}`), { err: true, ms: 8000 }); }
    finally { setBusy(false); }
  };
  const total = st?.local ?? 0, m = st?.manifest;
  if (!total && !(st?.mine && m)) return null;
  const sent = m && st.mine ? (m.publishedAt ? t(`${who(m.publishedBy)} vaše předané změny publikoval(a) – stáhněte knihu.`, `${who(m.publishedBy)} published your changes – download the book.`) : t(`Předáno ${when(m.at)}, čeká na publikaci kolegou.`, `Handed over ${when(m.at)}, waiting for a colleague to publish.`)) : null;
  return (
    <div className="cv-card hp-card">
      <div className="cv-row">
        <Ico name="share" />
        <div className="grow">
          {total > 0 && <b>{plural(total, ["nepublikovaná změna", "nepublikované změny", "nepublikovaných změn"], ["unpublished change", "unpublished changes"])}</b>}
          {sent && <div className="mute hp-sub">{sent}</div>}
        </div>
        {total > 0 && <button type="button" onClick={() => setOpen(!open)} title={t("Kolega změny převezme, zkontroluje a publikuje sám (když nemůžete nebo nechcete publikovat vy)", "A colleague takes the changes over, checks and publishes them (when you cannot or do not want to)")}>{open ? t("Zrušit", "Cancel") : t("Předat kolegovi", "Hand over")}</button>}
      </div>
      {open && (
        <div className="hp-form">
          <textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Poznámka pro kolegu (nepovinná)", "A note for the colleague (optional)")} />
          {m && !st.mine && !m.publishedAt && <p className="hp-sub hp-warn">{t(`V knize čekají změny od ${who(m.from)} – předáním je nahradíte.`, `Changes from ${who(m.from)} are waiting in the book – handing over replaces them.`)}</p>}
          <p className="mute hp-sub">{t("Změny se uloží jako soubor knihy v uuBookKit; s nimi i sdílená data (komentáře, pravidla, materiály). Publikované nic není, dokud je kolega nepublikuje.", "The changes are saved as a file of the book in uuBookKit, with the shared data (comments, rules, materials). Nothing is published until the colleague publishes it.")}</p>
          <div className="row"><button type="button" className="primary" disabled={busy} onClick={upload}>{busy ? t("Předávám…", "Handing over…") : t("Předat", "Hand over")}</button></div>
        </div>
      )}
    </div>
  );
}

/** The strip over the book: a colleague handed unpublished changes over through the book. */
export function TakeOffer({ dir, signedIn, pulled, onTaken }) {
  const [st, setSt] = useState(null);
  const [dlg, setDlg] = useState(false);
  const load = useCallback(() => { if (signedIn && pulled) call("changes:packState", dir).then(setSt, () => setSt(null)); }, [dir, signedIn, pulled]);
  useEffect(() => { load(); }, [load]);
  const m = st?.manifest;
  if (!m || st.mine || st.taken || st.dismissed || m.publishedAt) return null;
  return (
    <div className="cv-card sh-offer" role="status">
      <Ico name="download" />
      <span className="grow">{t(`${who(m.from)} předal(a) nepublikované změny knihy (${m.count}, ${when(m.at)}) ke kontrole a publikaci.`, `${who(m.from)} handed over unpublished changes of the book (${m.count}, ${when(m.at)}) to check and publish.`)}{m.note ? <><br /><span className="mute">💬 {m.note}</span></> : null}</span>
      <button type="button" onClick={() => call("changes:packDismiss", dir).then(load, () => {})}>{t("Teď ne", "Not now")}</button>
      <button type="button" className="primary" onClick={() => setDlg(true)}>{t("Převzít", "Take over")}</button>
      {dlg && <TakeDialog dir={dir} onClose={() => setDlg(false)} onDone={() => { setDlg(false); load(); onTaken?.(); }} />}
    </div>
  );
}

function ConflictItem({ x, pick, onPick }) {
  const [diff, setDiff] = useState(false);
  const text = (v) => (x.kind === "section" ? readable(v?.content ?? null, "cs") : readable(v, "cs"));
  const mine = text(x.mine), theirs = text(x.theirs);
  return (
    <div className="tk-conf">
      <div className="cv-row"><b className="grow">{itemLabel(x)}</b>
        <label className="tr-inl"><input type="radio" checked={pick === "mine"} onChange={() => onPick("mine")} />{t("Moje", "Mine")}</label>
        <label className="tr-inl"><input type="radio" checked={pick === "theirs"} onChange={() => onPick("theirs")} />{t("Převzaté", "Theirs")}</label>
      </div>
      {diff ? <p className="pb-diff">{wordDiff(mine, theirs).map((d, i) => (d.op === "=" ? <span key={i}>{d.text}</span> : d.op === "-" ? <del key={i} title={t("jen u vás", "only yours")}>{d.text}</del> : <ins key={i} title={t("jen v převzatých", "only theirs")}>{d.text}</ins>))}</p> : (
        <div className="pb-sides">
          <div><span className="mute">{t("Moje", "Mine")}</span><p>{mine.slice(0, 600)}{mine.length > 600 ? "…" : ""}</p></div>
          <div><span className="mute">{t("Převzaté", "Theirs")}</span><p>{theirs.slice(0, 600)}{theirs.length > 600 ? "…" : ""}</p></div>
        </div>
      )}
      {x.kind === "section" && x.mine && x.theirs && <button type="button" className="link" onClick={() => setDiff(!diff)}>{diff ? t("Skrýt rozdíly", "Hide differences") : t("Ukázat rozdíly po slovech", "Show word differences")}</button>}
    </div>
  );
}

function TakeDialog({ dir, onClose, onDone }) {
  const toast = useToast();
  const [plan, setPlan] = useState(null);
  const [res, setRes] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { call("changes:packPlan", dir).then((p) => { setPlan(p); setRes(Object.fromEntries(p.items.filter((x) => x.action === "conflict").map((x) => [x.key, "theirs"]))); }, (e) => { toast(e.message, { err: true }); onClose(); }); }, [dir]);
  const take = async () => {
    setBusy(true);
    try { const r = await call("changes:packTake", dir, res); toast(t(`Převzato: ${r.applied} změn${r.kept ? `, ${r.kept} ponecháno vašich` : ""}. Zkontrolujte je a publikujte. Předchozí stav je ve verzi „Před převzetím změn“.`, `Taken over: ${r.applied} changes${r.kept ? `, ${r.kept} kept yours` : ""}. Check and publish them. The previous state is in the version “Before taking changes”.`), { ms: 8000 }); onDone(); }
    catch (e) { toast(e.message, { err: true }); setBusy(false); }
  };
  const n = (a) => plan?.items.filter((x) => x.action === a).length ?? 0;
  return (
    <Dialog boxId="takedlg" title={t("Převzít předané změny", "Take over the handed-over changes")} onClose={onClose}>
      {!plan ? <p className="mute">{t("Načítám změny…", "Loading the changes…")}</p> : (
        <>
          <p className="mute">{t(`Od ${who(plan.manifest.from)}, ${when(plan.manifest.at)}. Převezme se ${n("apply")}, stejných ${n("same")}, konfliktů ${n("conflict")}. Před převzetím se uloží verze; vrátit to jde v Historii.`, `From ${who(plan.manifest.from)}, ${when(plan.manifest.at)}. ${n("apply")} taken over, ${n("same")} the same, ${n("conflict")} conflicts. A version is saved first; undo in History.`)}</p>
          {plan.newerBase && <div className="cv-card cv-warn">{t("Kolega vycházel z novějšího stavu knihy v uuBookKit, než máte vy. Doporučujeme nejdřív knihu stáhnout, pak převzít.", "The colleague worked on a newer state of the book in uuBookKit than yours. Download the book first, then take over.")}</div>}
          {plan.manifest.note && <div className="cv-card">💬 {plan.manifest.note}</div>}
          <div className="tk-list">
            {plan.items.filter((x) => x.action === "conflict").map((x) => <ConflictItem key={x.key} x={x} pick={res[x.key]} onPick={(v) => setRes({ ...res, [x.key]: v })} />)}
            {plan.items.filter((x) => x.action !== "conflict").map((x) => (
              <div key={x.key} className="tk-row"><span className={`tk-ch ${x.change}`}>{CHANGE[x.change]}</span><span className="grow">{itemLabel(x)}</span><span className="mute">{ACTION[x.action]}</span></div>
            ))}
          </div>
          <div className="row">
            <button type="button" onClick={onClose}>{t("Zrušit", "Cancel")}</button>
            <button type="button" className="primary" disabled={busy || !(n("apply") + n("conflict"))} onClick={take}>{busy ? t("Přebírám…", "Taking over…") : t("Převzít změny", "Take over")}</button>
          </div>
        </>
      )}
    </Dialog>
  );
}
