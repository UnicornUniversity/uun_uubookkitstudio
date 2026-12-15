// The studio data of a book shared with the other authors through uuBookKit (main/bookShare.mjs), as in uuCourseKit Studio: the rules,
// the materials, the review comments, the comments for the agent, the personas, the translations and the glossary travel as one file of
// the book. They go up with every publish and come down with every download of the book by themselves when that loses nothing here.
// ShareCard on the Publish and Review tabs only when there is something to do (Upload, Load); ShareOffer as a strip over the book when
// the book has data of another author that this project has not taken and taking it would replace rules or materials changed here.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call } from "./api.js";
import { Ico, Confirm, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

const when = (iso) => (iso ? new Date(iso).toLocaleString() : "");
const kb = (n) => (n == null ? "" : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} kB`);
const fromText = (r) => [r?.name, when(r?.mts)].filter(Boolean).join(", ");
const ABOUT = () => t("Pravidla knihy, materiály, komentáře revize, komentáře pro agenta, persony, překlady a glosář jsou jen ve Studiu. Ostatním autorům je předáte přes uuBookKit: jako jeden soubor knihy (kód bkstudio-data). Nahrávají se i s každou publikací. Osobní poznámky se nesdílí.",
  "Book rules, materials, review comments, comments for the agent, personas, translations and the glossary live only in the Studio. You pass them to the other authors through uuBookKit: as one file of the book (code bkstudio-data). They are also uploaded with every publication. Personal notes are not shared.");

/** Upload / download with the conflict asked about; returns the functions and the dialog to render. */
function useShareActions(dir, onDone) {
  const toast = useToast();
  const [busy, setBusy] = useState(null); // "up" | "down"
  const [ask, setAsk] = useState(null); // { kind: "up" | "down", info }
  const up = async (force = false) => {
    setBusy("up"); setAsk(null);
    try {
      const r = await call("share:upload", dir, { force });
      if (r.conflict) setAsk({ kind: "up", info: r.conflict });
      else toast(r.unchanged ? t("Sdílená data jsou v knize aktuální.", "The shared data in the book is up to date.") : t("Sdílená data jsou nahraná do knihy v uuBookKit. Kolegové je dostanou při příštím stažení knihy.", "The shared data is uploaded to the book in uuBookKit. Colleagues get it with their next download of the book."));
    } catch (e) { toast(t(`Nahrání se nepodařilo: ${e.message}`, `Upload failed: ${e.message}`), { err: true, ms: 8000 }); }
    finally { setBusy(null); onDone?.(); }
  };
  const down = async (force = false) => {
    setBusy("down"); setAsk(null);
    try {
      const r = await call("share:download", dir, { force });
      if (r.missing) toast(t("Kniha zatím žádná sdílená data nemá.", "The book has no shared data yet."));
      else if (r.conflict) setAsk({ kind: "down", info: r.conflict });
      else toast(t(`Načtena sdílená data z knihy (${r.files} souborů).${r.merged?.length ? " Komentáře se sloučily s vašimi – nahrajte je zpět do knihy." : ""}${r.backup ? " Předchozí stav je zálohovaný v .studio/backups." : ""}`, `Shared data loaded from the book (${r.files} files).${r.merged?.length ? " Comments were merged with yours – upload them back to the book." : ""}${r.backup ? " The previous state is backed up in .studio/backups." : ""}`), { ms: 7000 });
      return r;
    } catch (e) { toast(t(`Načtení se nepodařilo: ${e.message}`, `Loading failed: ${e.message}`), { err: true, ms: 8000 }); }
    finally { setBusy(null); onDone?.(); }
  };
  // someone uploaded meanwhile: take theirs (the comments merge with mine), then upload the result
  const sync = async () => { setAsk(null); const r = await down(); if (r?.ok) await up(); };
  const dialog = ask && (ask.kind === "up"
    ? <Confirm title={t("V knize jsou novější sdílená data", "The book has newer shared data")} okText={t("Načíst, sloučit a nahrát", "Load, merge and upload")} onCancel={() => setAsk(null)} onOk={sync}
      detail={t(`Od vašeho posledního nahrání nebo stažení je nahrál někdo jiný (${fromText(ask.info)}). Nejdřív se načtou: komentáře se sloučí s vašimi, pravidla a materiály se vezmou z knihy (váš stav se zálohuje). Pak se výsledek nahraje.`, `Someone else uploaded them since your last upload or download (${fromText(ask.info)}). They are loaded first: comments merge with yours, the rules and materials are taken from the book (your state is backed up). Then the result is uploaded.`)} />
    : <Confirm danger title={t("Máte lokální změny", "You have local changes")} okText={t("Načíst a přepsat", "Load and replace")} onCancel={() => setAsk(null)} onOk={() => down(true)}
      detail={t("Vaše pravidla nebo materiály se od posledního nahrání změnily a v knize nic nového není. Načtením se nahradí verzí z knihy (komentáře se sloučí; předchozí stav se zálohuje do .studio/backups).", "Your rules or materials changed since the last upload, and the book has nothing new. Loading replaces them with the version from the book (comments merge; the previous state is backed up to .studio/backups).")} />);
  return { up, down, busy, dialog };
}

/** A compact bar: what is in the book, what is here, Load / Upload (the detail on hover); nothing when in sync. */
export function ShareCard({ dir, revision, onChanged }) {
  const [st, setSt] = useState(null);
  const load = useCallback(() => call("share:state", dir).then(setSt, (e) => setSt({ error: e.message })), [dir]);
  useEffect(() => { load(); }, [load, revision]);
  const { up, down, busy, dialog } = useShareActions(dir, () => { load(); onChanged?.(); });
  const status = !st ? t("zjišťuji stav v knize…", "checking the book…")
    : st.error ? st.error
    : st.newer ? t(`v knize novější od ${fromText(st.remote)} · načtěte je`, `newer in the book from ${fromText(st.remote)}`)
    : !st.remote ? t(`v knize zatím nejsou · u vás ${st.local.files} souborů · předejte je kolegům`, `not in the book yet · ${st.local.files} files here · hand them to colleagues`)
    : st.local.changed ? t(`změny od nahrání ${when(st.remote.mts)} se nahrají s příští publikací`, `changes since the upload ${when(st.remote.mts)} go up with the next publication`)
    : t(`aktuální v knize · ${kb(st.remote.size)} · ${when(st.remote.mts)}`, `up to date in the book · ${kb(st.remote.size)} · ${when(st.remote.mts)}`);
  const tone = st?.error ? "err" : st?.newer ? "new" : st && (!st.remote ? st.local.files > 0 : st.local.changed) ? "todo" : "ok";
  if (!st || tone === "ok") return dialog || null;
  return (
    <div className={`cv-card sh-bar ${tone}`} title={ABOUT()}>
      <span className={`sh-dot ${tone}`} aria-hidden="true" />
      <b>{t("Sdílená data", "Shared data")}</b>
      <span className="mute sh-status">{status}</span>
      <span className="grow" />
      <button type="button" className={tone === "new" ? "primary" : "sh-quiet"} disabled={Boolean(busy) || !st?.remote || Boolean(st.error)} onClick={() => down()} title={t("Načíst pravidla, materiály a komentáře z knihy", "Load the rules, materials and comments from the book")}>{busy === "down" ? t("Načítám…", "Loading…") : t("Načíst z knihy", "Load from the book")}</button>
      <button type="button" className={tone === "todo" ? "primary" : "sh-quiet"} disabled={Boolean(busy) || Boolean(st.error)} onClick={() => up()} title={ABOUT()}>{busy === "up" ? t("Nahrávám…", "Uploading…") : t("Předat kolegům", "Hand to colleagues")}</button>
      {dialog}
    </div>
  );
}

/** The strip over the book: the book has shared data this project has not taken (and the author has not said no to). */
export function ShareOffer({ dir, signedIn, pulled }) {
  const [st, setSt] = useState(null);
  const load = useCallback(() => { if (signedIn && pulled) call("share:state", dir).then(setSt, () => setSt(null)); }, [dir, signedIn, pulled]);
  useEffect(() => { load(); }, [load]);
  const { down, busy, dialog } = useShareActions(dir, load);
  if (!st?.newer || st.dismissed) return dialog || null;
  return (
    <div className="cv-card sh-offer" role="status">
      <Ico name="sync" />
      <span className="grow">{t(`V knize jsou sdílená pravidla, materiály a komentáře od jiného autora (${fromText(st.remote)}).`, `The book has shared rules, materials and comments from another author (${fromText(st.remote)}).`)}</span>
      <button type="button" onClick={() => call("share:dismiss", dir).then(load, () => {})}>{t("Teď ne", "Not now")}</button>
      <button type="button" className="primary" disabled={Boolean(busy)} onClick={() => down()}>{busy ? t("Načítám…", "Loading…") : t("Načíst", "Load")}</button>
      {dialog}
    </div>
  );
}
