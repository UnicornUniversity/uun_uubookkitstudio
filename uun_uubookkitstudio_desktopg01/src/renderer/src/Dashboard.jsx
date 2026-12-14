// The start screen (as in uuCourseKit Studio): the sidebar with the brand and the projects folder; the pane with the header (Add book,
// account) and the grid of linked books, whose order the author sets by dragging.
import React from "react";
import { useState, useEffect, useCallback, useMemo } from "uu5g05";
import { call, lsiText, formatTs } from "./api.js";
import { Ico, Dialog, useToast } from "@uun/uustudio-ui/ui.jsx";
import AccountButton from "@uun/uustudio-ui/AccountButton.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import UpdateStrips from "@uun/uustudio-ui/UpdateStrips.jsx";

/** The logo of the book (downloaded with the book), else its initial. */
function BookPic({ dir, name, signedIn }) {
  const [src, setSrc] = useState(null);
  // asked again after sign-in: a logo that could not be downloaded signed out comes then
  useEffect(() => { call("projects:logo", dir).then(setSrc, () => setSrc(null)); }, [dir, signedIn]);
  return <div className={`dc-pic${src ? " has-logo" : ""}`}>{src ? <img src={src} alt="" /> : <span className="dc-initial">{(name || "?").trim()[0]?.toUpperCase()}</span>}</div>;
}

export default function Dashboard({ account, onAccountChange, onOpen, onSettings, createRequest = 0 }) {
  const [projects, setProjects] = useState(null);
  const [root, setRoot] = useState("");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null); // the book whose removal is being confirmed
  const [query, setQuery] = useState("");
  const toast = useToast();

  useEffect(() => { if (createRequest) setAdding(true); }, [createRequest]);
  const load = useCallback(() => call("projects:list").then(setProjects, (e) => { setProjects([]); toast(e.message, { err: true }); }), [toast]);
  useEffect(() => { load(); call("app:info").then((i) => setRoot(i.root), () => {}); }, [load]);
  const shown = useMemo(() => (projects ?? []).filter((p) => !query || `${p.name} ${lsiText(p.bookName)}`.toLowerCase().includes(query.toLowerCase())), [projects, query]);
  // the order of the books (as in uuCourseKit Studio): drag a tile before or after another one, or ⌥← / ⌥→ on a focused tile;
  // the order is kept in the projects folder (projects:order) and the File menu follows it
  const [drag, setDrag] = useState(null); // { dir, over, after }
  const reorder = async (from, to, after) => {
    if (!projects || from === to) return;
    const list = projects.filter((p) => p.dir !== from), moved = projects.find((p) => p.dir === from);
    const i = list.findIndex((p) => p.dir === to); if (!moved || i < 0) return;
    list.splice(after ? i + 1 : i, 0, moved);
    setProjects(list);
    try { await call("projects:order", list.map((p) => p.dir)); call("app:menuContext", null).catch(() => {}); } catch (e) { toast(e.message, { err: true }); load(); }
  };
  const step = (p, d) => { const i = shown.indexOf(p), other = shown[i + d]; if (other) reorder(p.dir, other.dir, d > 0); };
  const dragProps = (p) => ({
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.name); setDrag({ dir: p.dir }); },
    onDragEnd: () => setDrag(null),
    onDragOver: (e) => {
      if (!drag || drag.dir === p.dir) return;
      e.preventDefault(); e.dataTransfer.dropEffect = "move";
      const r = e.currentTarget.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
      if (drag.over !== p.dir || drag.after !== after) setDrag({ ...drag, over: p.dir, after });
    },
    onDrop: (e) => { e.preventDefault(); if (drag) reorder(drag.dir, p.dir, drag.after); setDrag(null); },
  });
  const folderName = root.split(/[\\/]/).filter(Boolean).pop() || root;

  return (
    <div id="dash">
      <aside id="dash-side">
        <div id="dash-brand" className="drag"><img src="assets/icon.svg" alt="" /><b>uuBookKit Studio</b></div>
        <nav id="dash-nav"><button type="button" className="on"><Ico name="book" />{t("Všechny knihy", "All books")}</button></nav>
        <div id="dash-where">
          <span className="mute">{t("Složka projektů", "Projects folder")}</span>
          <b id="dash-path" title={root}>{folderName}</b>
          <div className="dw-row"><button type="button" onClick={() => call("projects:reveal").catch((e) => toast(e.message, { err: true }))}>{t("Zobrazit", "Show")}</button></div>
        </div>
      </aside>
      <section id="dash-pane">
        <header id="dash-top" className="drag">
          <h1>{t("Knihy", "Books")}</h1>
          <div className="dash-tools">
            <span id="dash-new" className="dash-split"><button id="dash-newbtn" type="button" className="primary" onClick={() => setAdding(true)}><Ico name="plus" />{t("Přidat knihu", "Add book")}</button></span>
            <AccountButton account={account} onChange={onAccountChange} />
          </div>
        </header>
        <div id="updates"><UpdateStrips /></div>
        <div id="dash-scroll"><main id="dash-main">
          <section id="dash-recent" style={{ marginTop: 8 }}>
            <div className="dash-head">
              <h2>{t("Vaše knihy", "Your books")}</h2>
              <input id="dash-search" type="search" placeholder={t("Hledat knihy…", "Search books…")} autoComplete="off" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div id="dash-grid">
              {projects == null ? <p className="dc-none mute">{t("Načítám…", "Loading…")}</p> : shown.length === 0 ? (
                <p className="dc-none mute">{projects.length ? t("Žádná kniha neodpovídá hledání.", "No book matches the search.") : t("Zatím tu není žádná kniha. Přidejte knihu z uuBookKit: vložte adresu knihy nebo kterékoli její stránky. Kniha se stáhne do počítače a můžete s ní pracovat i offline.", "No books yet. Add a book from uuBookKit: paste the address of the book or of any of its pages. The book is downloaded to your computer and you can work with it offline too.")}</p>
              ) : shown.map((p) => (
                <div key={p.dir} className={`dcw${drag?.dir === p.dir ? " dragging" : ""}${drag?.over === p.dir ? (drag.after ? " drop-after" : " drop-before") : ""}`} {...dragProps(p)}>
                  <button type="button" className="dc" onClick={() => onOpen({ dir: p.dir, name: p.name })} title={t(`${p.dir}\nPořadí změníte přetažením (nebo ⌥ + šipka).`, `${p.dir}\nDrag to change the order (or ⌥ + arrow).`)}
                    onKeyDown={(e) => { if (!e.altKey) return; const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); step(p, d); } }}>
                    <BookPic dir={p.dir} name={lsiText(p.bookName) || p.name} signedIn={Boolean(account?.signedIn)} />
                    <div className="dc-meta">
                      <b>{p.name}</b>
                      <span className="mute">{lsiText(p.bookName) || p.book?.awid}</span>
                      <div className="dc-tags">{p.pulledAt ? <span className="dc-tag">{t("staženo", "downloaded")} {formatTs(p.pulledAt)}</span> : <span className="dc-tag plan">{t("zatím nestaženo", "not downloaded yet")}</span>}</div>
                    </div>
                  </button>
                  <button type="button" className="dc-rm" title={t("Odebrat knihu ze Studia", "Remove the book from Studio")} aria-label={t(`Odebrat knihu ${p.name}`, `Remove the book ${p.name}`)} onClick={() => setRemoving(p)}><Ico name="trash" /></button>
                </div>
              ))}
            </div>
          </section>
        </main></div>
      </section>
      {removing && <RemoveProjectDialog project={removing} onClose={() => setRemoving(null)} onRemoved={() => { setRemoving(null); toast(t(`Kniha „${removing.name}“ je odebraná. Její složka je v Koši.`, `The book “${removing.name}” is removed. Its folder is in the Trash.`)); call("app:menuContext", null).catch(() => {}); load(); }} />}
      {adding && <AddBookDialog signedIn={Boolean(account?.signedIn)} onClose={() => setAdding(false)} onAdded={(p) => { setAdding(false); load(); onOpen({ dir: p.dir, name: p.name, autoPull: true }); }} />}
    </div>
  );
}

/** Removing a linked book from Studio: its folder goes to the trash; the book in uuBookKit stays as it is. */
function RemoveProjectDialog({ project, onClose, onRemoved }) {
  const [info, setInfo] = useState(null); // { unpublished, busy } | { error }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { call("projects:removeInfo", project.dir).then(setInfo, (e) => setInfo({ error: e.message })); }, [project.dir]);
  async function submit() {
    setBusy(true); setErr("");
    try { await call("projects:remove", project.dir); onRemoved(); } catch (e) { setErr(e.message); setBusy(false); }
  }
  const n = info?.unpublished;
  return (
    <Dialog boxId="dialog" as="form" title={t("Odebrat propojenou knihu", "Remove the linked book")} onClose={onClose} onSubmit={submit}>
      <p>{t(`Kniha „${project.name}“ zmizí ze Studia. Její složka se přesune do Koše, odkud ji můžete vrátit. Kniha v uuBookKit zůstane, jak je, a můžete ji kdykoli přidat znovu.`, `The book “${project.name}” disappears from Studio. Its folder goes to the Trash, from where you can put it back. The book in uuBookKit stays as it is, and you can add it again at any time.`)}</p>
      {info == null ? <p className="mute">{t("Zjišťuji nepublikované změny…", "Checking for unpublished changes…")}</p>
        : n > 0 ? <p className="warn"><b>{t(`Kniha má ${n} nepublikovaných změn.`, `The book has ${n} unpublished changes.`)}</b> {t("V uuBookKit nejsou; po odebrání zůstanou jen ve složce v Koši.", "They are not in uuBookKit; after the removal they stay only in the folder in the Trash.")}</p>
        : n == null && !info.error ? <p className="mute">{t("Nepublikované změny se nepodařilo zjistit (kniha možná ještě nebyla stažena).", "Unpublished changes could not be checked (the book may not be downloaded yet).")}</p> : null}
      {info?.busy && <p className="warn">{t("S knihou teď běží stahování, publikace nebo agent. Počkejte, až skončí.", "A download, publishing or the agent is running on the book now. Wait until it ends.")}</p>}
      <p id="dlg-err" className="mute">{err || info?.error || ""}</p>
      <div className="row"><button type="button" onClick={onClose} autoFocus>{t("Zrušit", "Cancel")}</button><button id="dlg-ok" type="submit" className="danger" disabled={busy || info == null || info.busy || Boolean(info.error)}>{busy ? t("Odebírám…", "Removing…") : t("Odebrat knihu", "Remove book")}</button></div>
    </Dialog>
  );
}

/** Add a book: paste its address; with the sign-in the studio reads its name first (and says when the book is linked already). */
function AddBookDialog({ signedIn, onClose, onAdded }) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [peek, setPeek] = useState(null); // { name, taken, error } | { invalid }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    setPeek(null); setErr("");
    if (!url.trim()) return;
    const id = setTimeout(() => call("projects:peek", url.trim()).then((p) => { setPeek(p); if (p.name && !name) setName(lsiText(p.name)); }, (e) => setPeek({ invalid: e.message })), 400);
    return () => clearTimeout(id);
  }, [url]);
  async function submit() {
    if (!peek || peek.invalid || peek.taken) return;
    setBusy(true); setErr("");
    try { onAdded(await call("projects:create", { bookUrl: url.trim(), name: name.trim() || lsiText(peek.name) || "" })); } catch (e) { setErr(e.message); setBusy(false); }
  }
  return (
    <Dialog boxId="dialog" as="form" title={t("Přidat knihu z uuBookKit", "Add a book from uuBookKit")} onClose={onClose} onSubmit={submit}>
      <label className="fld"><span>{t("Adresa knihy", "Address of the book")}</span>
        <input type="url" autoFocus required placeholder="https://uuapp.plus4u.net/uu-bookkit-maing01/…" value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} />
      </label>
      <label className="fld"><span>{t("Název v Studiu", "Name in the studio")}</span>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("podle názvu knihy", "the name of the book")} />
      </label>
      <p className="mute" role="status">
        {!url.trim() ? (signedIn ? t("Vložte adresu knihy nebo kterékoli její stránky.", "Paste the address of the book or of any of its pages.") : t("Ke stažení knihy se budete muset přihlásit do Plus4U.", "You will need to sign in to Plus4U to download the book."))
          : !peek ? t("Ověřuji adresu…", "Checking the address…")
          : peek.invalid ? <span className="warn-t">{peek.invalid}</span>
          : peek.taken ? <span className="warn-t">{t(`Kniha už je propojená jako „${peek.taken.name}“.`, `The book is linked already as “${peek.taken.name}”.`)}</span>
          : peek.name ? t(`Kniha „${lsiText(peek.name)}“ · jazyky ${(peek.languages ?? []).join(", ")}`, `Book “${lsiText(peek.name)}” · languages ${(peek.languages ?? []).join(", ")}`)
          : t(`Kniha ${peek.awid} (název se načte po přihlášení: ${peek.error ?? ""})`, `Book ${peek.awid} (its name loads after signing in: ${peek.error ?? ""})`)}
      </p>
      <p id="dlg-err" className="mute">{err}</p>
      <div className="row"><button type="button" onClick={onClose}>{t("Zrušit", "Cancel")}</button><button id="dlg-ok" type="submit" disabled={busy || !peek || Boolean(peek.invalid || peek.taken)}>{busy ? t("Přidávám…", "Adding…") : t("Přidat a stáhnout", "Add and download")}</button></div>
    </Dialog>
  );
}
