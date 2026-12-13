// The history of the book, as the history of uuCourseKit Studio (HistoryView + SnapshotsPanel): a switch "Změny" / "Verze". Changes:
// who changed what and when (the author's edits, the agent, undo / redo, downloads, publishing, restores) by days, with the versions as
// milestones; an item can be opened and a change put back (journal:revert). Versions: the saved versions of the whole book, read only.
import React from "react";
import { useState, useEffect, useCallback, useMemo } from "uu5g05";
import { call, on, lsiText, formatTs } from "./api.js";
import { Ico, Confirm, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t, plural, locale } from "@uun/uustudio-ui/i18n.js";

const SOURCE = {
  edit: { label: t("Úprava", "Edit"), icon: "file" },
  undo: { label: t("Zpět", "Undo"), icon: "undo" },
  redo: { label: t("Znovu", "Redo"), icon: "undo" },
  agent: { label: t("Agent", "Agent"), icon: "sparkle" },
  pull: { label: t("Stažení", "Download"), icon: "download" },
  publish: { label: t("Publikace", "Publish"), icon: "upload" },
  take: { label: t("Převzetí", "Taken over"), icon: "copy" },
  restore: { label: t("Obnova", "Restore"), icon: "history" },
};
const KIND_LABEL = { book: t("Kniha", "Book"), structure: t("Struktura", "Structure"), page: t("Stránka", "Page"), section: t("Sekce", "Section") };
const CHANGE = { added: t("nové", "new"), removed: t("odebráno", "removed"), changed: t("změněno", "changed"), published: t("publikováno", "published") };
const FIELD = { name: t("název", "name"), desc: t("perex", "perex"), state: t("stav", "state"), sectionOrderList: t("pořadí sekcí", "order of sections"), content: t("obsah", "content"), languages: t("jazyky", "languages") };
const SNAP = {
  manual: t("Ruční verze", "Manual version"),
  pull: t("Stažení z uuBookKit", "Download from uuBookKit"),
  "before-pull": t("Před stažením", "Before download"),
  "before-restore": t("Před obnovením", "Before restore"),
  "before-publish": t("Před publikací", "Before publishing"),
  publish: t("Publikace do uuBookKit", "Published to uuBookKit"),
  "before-take": t("Před převzetím změn", "Before taking over changes"),
  backup: t("Ze zálohy", "From a backup"),
};
const ITEMS = [["položka", "položky", "položek"], ["item", "items"]];

const time = (iso) => new Date(iso).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
function dayLabel(iso) {
  const d = new Date(iso), today = new Date(), y = new Date(); y.setDate(today.getDate() - 1);
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, today)) return t("Dnes", "Today");
  if (same(d, y)) return t("Včera", "Yesterday");
  return d.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}
const who = (by) => (by?.agent ? `${by.agent}${by.name ? ` · ${t("pro", "for")} ${by.name}` : ""}` : by?.name || t("Bez přihlášení", "Not signed in"));
const authorKey = (by) => (by?.agent ? `agent:${by.agent}` : by?.uuIdentity ?? "-");
const fieldsText = (it) => {
  if (!it.fields?.length) return "";
  const names = [...new Set(it.fields.map((f) => { const k = f.split(".")[0]; return FIELD[k] ?? k; }))];
  return names.slice(0, 4).join(", ") + (names.length > 4 ? "…" : "");
};
/** "page/<code>" → code, "section/<page>/<code>" → page, otherwise "". */
const pageOfKey = (key) => { const [kind, page] = key.split("/"); return kind === "page" || kind === "section" ? page ?? "" : ""; };
const mine = (dir) => (p) => p?.dir?.split(/[\\/]/).pop() === dir.split(/[\\/]/).pop();

/** The journal, the versions and the page names (book:open) of the book; loads again when the book or the journal changes. */
function useHistoryData(dir, limit) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const load = useCallback(() => Promise.all([
    call("journal:list", dir, { limit }),
    call("snapshots:list", dir).catch(() => []),
    call("book:open", dir).then((b) => b.pages ?? [], () => []),
  ]).then(([j, snapshots, pages]) => { setData({ ...j, snapshots, pages: Object.fromEntries(pages.map((p) => [p.code, p])) }); setErr(null); }, (e) => setErr(e.message)), [dir, limit]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const m = mine(dir);
    const a = on("journal:changed", (p) => { if (m(p)) load(); }), b = on("book:changed", (p) => { if (m(p)) load(); });
    return () => { a(); b(); };
  }, [dir, load]);
  return { data, err, load };
}

function Who({ by, size = 22 }) {
  if (by?.agent) return <span className="hj-agent" style={{ width: size, height: size }} aria-hidden="true"><Ico name="sparkle" /></span>;
  const ini = String(by?.name ?? "").split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return <span className="hj-av" style={{ width: size, height: size }} aria-hidden="true">{ini || <Ico name="person" />}</span>;
}

/**
 * Putting items back as an entry had them (`which` "before" | "after"): asks first, then asks again before overwriting what changed
 * since (conflicts). `onDone` after a restore.
 */
function useRevert(dir, onDone) {
  const toast = useToast();
  const [ask, setAsk] = useState(null); // { id, keys, which, n, conflicts? }
  const run = useCallback(async (id, keys, which, force = false) => {
    try {
      const r = await call("journal:revert", dir, id, keys, { which, force });
      if (r.conflicts?.length && !force) return setAsk((a) => ({ ...a, id, keys, which, conflicts: r.conflicts }));
      setAsk(null);
      toast(r.restored ? t(`Hotovo: ${plural(r.restored, ...ITEMS)}. Předchozí stav je v historii i ve verzích.`, `Done: ${plural(r.restored, ...ITEMS)}. The previous state is in the history and among the versions.`) : t("Položky už tuto podobu mají.", "The items already look like this."));
      if (r.restored) onDone?.();
    } catch (e) { setAsk(null); toast(e.message, { err: true }); }
  }, [dir, toast, onDone]);
  const start = (id, keys, which, n) => setAsk({ id, keys, which, n });
  const confirm = ask && (ask.conflicts ? (
    <Confirm danger title={t("Přepsat pozdější změny?", "Overwrite later changes?")}
      detail={t(`${plural(ask.conflicts.length, ["položka se", "položky se", "položek se"], [])} od té doby změnil${ask.conflicts.length === 1 ? "a" : ask.conflicts.length < 5 ? "y" : "o"} (${ask.conflicts.slice(0, 5).join(", ")}${ask.conflicts.length > 5 ? "…" : ""}). Vrácením se tyto pozdější změny přepíšou. Aktuální stav se předtím uloží jako verze a zůstane v historii.`, `${plural(ask.conflicts.length, [], ["item has", "items have"])} changed since (${ask.conflicts.slice(0, 5).join(", ")}${ask.conflicts.length > 5 ? "…" : ""}). Putting the change back overwrites those later changes. The current state is saved as a version first and stays in the history.`)}
      okText={t("Přepsat", "Overwrite")} onOk={() => run(ask.id, ask.keys, ask.which, true)} onCancel={() => setAsk(null)} />
  ) : (
    <Confirm title={ask.which === "after" ? t("Obnovit tuto verzi?", "Restore this version?") : t("Vrátit změnu?", "Undo the change?")}
      detail={ask.which === "after"
        ? t(`${plural(ask.n, ...ITEMS)} dostane podobu, jakou měla po této změně. Aktuální stav se předtím uloží jako verze, takže jde obnovu vrátit.`, `${plural(ask.n, ...ITEMS)} will get the content it had after this change. The current state is saved as a version first, so the restore can be undone.`)
        : t(`${plural(ask.n, ...ITEMS)} se vrátí do stavu před touto změnou. Aktuální stav se předtím uloží jako verze, takže jde vrácení zase vrátit.`, `${plural(ask.n, ...ITEMS)} will be put back as before this change. The current state is saved as a version first, so this can be undone too.`)}
      okText={ask.which === "after" ? t("Obnovit", "Restore") : t("Vrátit", "Undo")} onOk={() => run(ask.id, ask.keys, ask.which)} onCancel={() => setAsk(null)} />
  ));
  return { start, confirm };
}

/** One changed item of an entry: kind, name, what changed; opened: Open the page / Put back. */
function ItemRow({ entry, it, lang, pages, open, onToggle, onOpenPage, revert }) {
  const [kind, ...rest] = it.key.split("/");
  const page = pageOfKey(it.key), exists = Boolean(page && pages[page]);
  const name = kind === "page" ? lsiText(it.name, lang) || lsiText(pages[page]?.name, lang) || page
    : kind === "section" ? rest.slice(1).join("/")
    : kind === "book" ? lsiText(it.name, lang) || KIND_LABEL.book : "";
  const canRevert = it.change !== "published" && entry.source !== "publish";
  return (
    <div className={`hj-item${open ? " open" : ""}`}>
      <button type="button" className="hj-ihead" aria-expanded={open} onClick={onToggle}>
        <Ico name={open ? "chevD" : "chevR"} />
        <span className="hj-iname"><span className="mute">{KIND_LABEL[kind] ?? kind}{name ? ":" : ""}</span> {name}</span>
        <span className={`hj-ch ${it.change}`}>{CHANGE[it.change] ?? it.change}</span>
        {fieldsText(it) && <span className="mute hj-f">{fieldsText(it)}</span>}
      </button>
      {open && (
        <div className="hj-body">
          {it.change === "published" && <p className="mute">{t("Tato podoba položky odešla do uuBookKitu.", "This version of the item went to uuBookKit.")}</p>}
          <div className="cv-row hj-acts">
            {exists && onOpenPage && <button type="button" onClick={() => onOpenPage(page)}><Ico name="open" />{t("Otevřít stránku", "Open the page")}</button>}
            {canRevert && <button type="button" onClick={() => revert.start(entry.id, [it.key], "before", 1)} title={t("Vrátí položku do stavu před touto změnou", "Puts the item back as it was before this change")}><Ico name="undo" />{t("Vrátit tuto změnu", "Undo this change")}</button>}
            {canRevert && it.after && <button type="button" onClick={() => revert.start(entry.id, [it.key], "after", 1)} title={t("Položka dostane podobu, jakou měla po této změně", "The item gets the content it had after this change")}><Ico name="history" />{t("Obnovit tuto verzi", "Restore this version")}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** One entry of the timeline: when, who, what kind of change, its name; opened: its items grouped by page. */
function EntryRow({ e, lang, pages, open, onToggle, onOpenPage, revert }) {
  const [openItem, setOpenItem] = useState(null);
  const groups = useMemo(() => {
    const m = new Map();
    for (const it of e.items) { const p = pageOfKey(it.key); if (!m.has(p)) m.set(p, []); m.get(p).push(it); }
    return [...m.entries()];
  }, [e]);
  const src = SOURCE[e.source] ?? { label: e.source, icon: "clock" };
  const undoable = e.source !== "publish" && e.items.some((i) => i.change !== "published");
  const groupName = (p, items) => lsiText(pages[p]?.name, lang) || lsiText(items.find((i) => i.key === `page/${p}`)?.name, lang) || p;
  return (
    <div className={`hj-entry${open ? " open" : ""}`}>
      <button type="button" className="hj-head" aria-expanded={open} onClick={onToggle}>
        <span className="hj-time">{time(e.updatedAt ?? e.at)}</span>
        <Who by={e.by} />
        <span className={`hj-src ${e.source}`}><Ico name={src.icon} />{src.label}</span>
        <span className="hj-label">{e.label || src.label}</span>
        <span className="mute hj-who">{who(e.by)}</span>
        <span className="hj-n">{plural(e.items.length, ...ITEMS)}</span>
      </button>
      {open && (
        <div className="hj-items">
          {e.updatedAt && e.updatedAt !== e.at && <p className="mute hj-span">{t(`Od ${time(e.at)} do ${time(e.updatedAt)}`, `From ${time(e.at)} to ${time(e.updatedAt)}`)}</p>}
          {groups.map(([p, items]) => (
            <div key={p || "-"} className="hj-group">
              {p && <div className="hj-glabel">{t("Stránka", "Page")} {pages[p] && onOpenPage ? <button type="button" className="link" onClick={() => onOpenPage(p)}>{groupName(p, items)}</button> : groupName(p, items)}</div>}
              {items.map((it) => <ItemRow key={it.key} entry={e} it={it} lang={lang} pages={pages} open={openItem === it.key} onToggle={() => setOpenItem(openItem === it.key ? null : it.key)} onOpenPage={onOpenPage} revert={revert} />)}
            </div>
          ))}
          {undoable && e.items.length > 1 && <div className="hj-acts"><button type="button" onClick={() => revert.start(e.id, null, "before", e.items.length)}><Ico name="undo" />{t(`Vrátit celou změnu (${e.items.length})`, `Undo the whole change (${e.items.length})`)}</button></div>}
        </div>
      )}
    </div>
  );
}

function Changes({ dir, lang, onOpenPage, onChanged }) {
  const [limit, setLimit] = useState(200);
  const { data, err, load } = useHistoryData(dir, limit);
  const [source, setSource] = useState("");
  const [author, setAuthor] = useState("");
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [unpublished, setUnpublished] = useState(false);
  const [open, setOpen] = useState(null);
  const revert = useRevert(dir, useCallback(() => { load(); onChanged?.(); }, [load, onChanged]));

  const authors = useMemo(() => {
    const m = new Map();
    for (const e of data?.entries ?? []) { const k = authorKey(e.by); if (!m.has(k)) m.set(k, e.by?.agent ?? e.by?.name ?? t("Bez přihlášení", "Not signed in")); }
    return [...m.entries()];
  }, [data]);
  const shown = useMemo(() => {
    if (!data) return [];
    // unpublished: what happened since the last publish or download
    const cut = unpublished ? data.entries.findIndex((e) => e.source === "publish" || e.source === "pull") : -1;
    const list = cut >= 0 ? data.entries.slice(0, cut) : data.entries;
    const needle = q.trim().toLowerCase();
    return list.map((e) => {
      if (source && e.source !== source) return null;
      if (author && authorKey(e.by) !== author) return null;
      const items = e.items.filter((it) => {
        if (kind && it.key.split("/")[0] !== kind) return false;
        if (!needle) return true;
        const p = pageOfKey(it.key);
        return [lsiText(it.name, lang), lsiText(data.pages[p]?.name, lang), it.key, e.label ?? ""].some((s) => String(s).toLowerCase().includes(needle));
      });
      return items.length ? { ...e, items } : null;
    }).filter(Boolean);
  }, [data, source, author, kind, q, unpublished, lang]);

  if (err) return <p className="cv-warn cv-card">{err}</p>;
  if (!data) return <p className="mute">{t("Načítám…", "Loading…")}</p>;

  // the timeline: the entries and the versions (milestones) by time, in days
  const filtered = Boolean(source || author || kind || q.trim() || unpublished);
  const oldest = shown.at(-1)?.at;
  const milestones = filtered ? [] : data.snapshots.filter((s) => !data.more || !oldest || s.createdAt >= oldest).map((s) => ({ mile: true, ...s, at: s.createdAt }));
  const rows = [...shown, ...milestones].sort((a, b) => String(b.updatedAt ?? b.at).localeCompare(String(a.updatedAt ?? a.at)));
  const days = [];
  for (const r of rows) { const d = new Date(r.updatedAt ?? r.at).toDateString(); if (days.at(-1)?.d !== d) days.push({ d, label: dayLabel(r.updatedAt ?? r.at), rows: [] }); days.at(-1).rows.push(r); }

  return (
    <div className="hj">
      <div className="cv-row hj-filters" role="search">
        <select className="field" value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("Druh změny", "Kind of change")}>
          <option value="">{t("Všechny změny", "All changes")}</option>
          {Object.entries(SOURCE).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
        <select className="field" value={author} onChange={(e) => setAuthor(e.target.value)} aria-label={t("Kdo", "Who")}>
          <option value="">{t("Všichni autoři", "All authors")}</option>
          {authors.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
        <select className="field" value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t("Druh položky", "Kind of item")}>
          <option value="">{t("Všechny položky", "All items")}</option>
          {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input className="field grow" type="search" placeholder={t("Hledat v názvech…", "Search the names…")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Hledat", "Search")} />
        <label className="hj-check"><input type="checkbox" checked={unpublished} onChange={(e) => setUnpublished(e.target.checked)} />{t("Jen od poslední publikace", "Only since the last publish")}</label>
      </div>
      {!data.entries.length ? (
        <div className="cv-card mute">{t("Historie je zatím prázdná. Zapisuje se sem každá úprava knihy – vaše i agenta – a každé stažení, publikace a obnova.", "The history is empty so far. Every change of the book is recorded here – yours and the agent's – and every download, publish and restore.")}</div>
      ) : !rows.length ? (
        <div className="cv-card mute">{t("Filtru neodpovídá žádná změna.", "No change matches the filter.")}</div>
      ) : days.map((d) => (
        <section key={d.d} className="hj-day">
          <h3>{d.label}</h3>
          <div className="hj-list">
            {d.rows.map((r) => r.mile ? (
              <div key={`s:${r.id}`} className="hj-mile">
                <span className="hj-time">{time(r.at)}</span>
                <Ico name="layers" />
                <span className="grow">{r.kind === "manual" && r.label ? r.label : SNAP[r.kind] ?? r.kind}</span>
              </div>
            ) : <EntryRow key={r.id} e={r} lang={lang} pages={data.pages} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} onOpenPage={onOpenPage} revert={revert} />)}
          </div>
        </section>
      ))}
      {data.more && <div className="hj-more"><button type="button" onClick={() => setLimit((n) => n + 500)}>{t("Načíst starší", "Load older")}</button></div>}
      {revert.confirm}
    </div>
  );
}

/** The saved versions of the book (read only: restoring a version is not offered here). */
function Versions({ dir }) {
  const [list, setList] = useState(null);
  const toast = useToast();
  const load = useCallback(() => call("snapshots:list", dir).then(setList, (e) => toast(e.message, { err: true })), [dir, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const m = mine(dir); return on("journal:changed", (p) => { if (m(p)) load(); }); }, [dir, load]);
  if (!list) return <p className="mute">{t("Načítám…", "Loading…")}</p>;
  if (!list.length) return <p className="mute">{t("Zatím žádné verze. Verze vzniká automaticky při každém stažení, publikaci a obnově.", "No versions yet. A version is created automatically on every download, publish and restore.")}</p>;
  return (
    <div className="cv-list">
      {list.map((s) => {
        const c = s.counts ?? {};
        const what = [c.pages != null && plural(c.pages, ["stránka", "stránky", "stránek"], ["page", "pages"]), c.sections != null && plural(c.sections, ["sekce", "sekce", "sekcí"], ["section", "sections"])].filter(Boolean).join(", ");
        return (
          <div key={s.id} className="cv-card">
            <div className="cv-row">
              <Ico name="layers" />
              <div className="grow">
                <b>{s.label && s.kind === "manual" ? s.label : SNAP[s.kind] ?? s.kind}{s.kind !== "manual" && s.label && !SNAP[s.kind] ? <span className="mute"> · {s.label}</span> : null}</b>
                <div className="mute" style={{ fontSize: 12 }}>{formatTs(s.createdAt)}{what ? ` · ${what}` : ""}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The history of the book: `onOpenPage(code)` opens a page, `onChanged()` after a change was put back. */
export default function BookHistory({ dir, lang, onOpenPage, onChanged }) {
  const [mode, setMode] = useState("changes");
  return (
    <>
      <span className="ef-seg hj-mode" role="radiogroup" aria-label={t("Historie", "History")}>
        <button type="button" role="radio" aria-checked={mode === "changes"} onClick={() => setMode("changes")}>{t("Změny", "Changes")}</button>
        <button type="button" role="radio" aria-checked={mode === "versions"} onClick={() => setMode("versions")}>{t("Verze", "Versions")}</button>
      </span>
      {mode === "changes" ? <Changes dir={dir} lang={lang} onOpenPage={onOpenPage} onChanged={onChanged} /> : <Versions dir={dir} />}
    </>
  );
}
