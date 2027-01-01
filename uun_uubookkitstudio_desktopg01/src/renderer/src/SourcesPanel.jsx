// The materials of the book (sources/ of the project): files the agent writes pages from (pptx, docx, md, html, txt) and links (a book
// of uuBookKit, a document of uuManagementKit, a web page). Added here, or dropped into the chat.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import LinkPreview from "@uun/uustudio-ui/LinkPreview.jsx";
import DiagramShot from "./DiagramShot.jsx";

/** A book of uuBookKit or a document of uuManagementKit: first the structure to pick pages from. */
const isDoc = (u) => /uu-bookkit-maing\d+|uu-managementkit-maing\d+|uu-coursekit-maing\d+/i.test(u);

const KIND = { file: t("soubor", "file"), bookkit: "uuBookKit", managementkit: "uuManagementKit", coursekit: "uuCourseKit", web: t("web", "web") };

const PictureIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="9" cy="10" r="1.6" fill="currentColor" /><path d="M4 17l5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
const DiagramIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="7" height="5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.8" /><rect x="14" y="4" width="7" height="5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.8" /><rect x="8.5" y="15" width="7" height="5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M6.5 9v3h11V9M12 12v3" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>;
const EyeIco = () => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3 8.5h18" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="6" cy="6.3" r=".8" fill="currentColor" /><circle cx="8.6" cy="6.3" r=".8" fill="currentColor" /></svg>;
const plural = (n, cs, en) => t(`${n} ${n === 1 ? cs[0] : n < 5 ? cs[1] : cs[2]}`, `${n} ${n === 1 ? en[0] : en[1]}`);

/** The pictures and diagrams kept from a material: two chips, and under them a gallery the agent takes them over from. */
function Figures({ dir, src, open, onToggle, progress = null }) {
  const [list, setList] = useState(null);
  useEffect(() => { if (open) call("sources:figures", dir, src.id).then(setList, () => setList([])); }, [open, dir, src.id, src.fetchedAt]);
  const { images = 0, diagrams = 0 } = src.figures ?? {};
  const [big, setBig] = useState(null); // a picture shown large
  return (
    <div className="bk-figs">
      <button type="button" className={`bk-figs-head${open ? " on" : ""}`} aria-expanded={open} onClick={onToggle} title={t("Agent je převezme do knihy tak, jak jsou", "The agent takes them over into the book as they are")}>
        {src.look && <span className="bk-fig-chip"><EyeIco />{t("vzhled stránky", "how the page looks")}</span>}
        {images > 0 && <span className="bk-fig-chip"><PictureIco />{plural(images, ["obrázek", "obrázky", "obrázků"], ["picture", "pictures"])}</span>}
        {diagrams > 0 && <span className="bk-fig-chip"><DiagramIco />{plural(diagrams, ["diagram", "diagramy", "diagramů"], ["diagram", "diagrams"])}</span>}
        <Ico name={open ? "chevU" : "chevD"} />
      </button>
      {open && (!list ? <p className="mute bk-figs-wait">{t("Načítám…", "Loading…")}{progress && progress.done < progress.total ? ` ${progress.done}/${progress.total}` : ""}</p> : (
        <ul className="bk-fig-grid">
          {list.map((f) => (
            <li key={f.id} className={`bk-fig ${f.kind}${f.look ? " look" : ""}`} title={[f.label, f.page].filter(Boolean).join(" — ")}>
              <div className={`bk-fig-pic${f.thumb || f.tag ? " zoom" : ""}`} onClick={f.thumb || f.tag ? () => setBig(f) : undefined}>
                {f.kind === "picture" ? (f.thumb || f.src ? <img src={f.thumb ?? f.src} alt={f.label} loading="lazy" /> : <PictureIco />) : f.tag ? <DiagramShot tag={f.tag} fallback={<DiagramIco />} /> : <DiagramIco />}
                <span className="bk-fig-id">{f.look ? t("Vzhled", "Look") : f.id}</span>
              </div>
              <div className="bk-fig-cap">
                <span className="bk-fig-label">{f.label || (f.kind === "picture" ? t("Obrázek bez popisu", "Picture without a description") : t("Diagram", "Diagram"))}</span>
                {f.page && <span className="mute">{f.page}</span>}
              </div>
            </li>
          ))}
        </ul>
      ))}
      {big && <div className="pic-zoom" role="dialog" aria-label={big.label} tabIndex={-1} ref={(el) => el?.focus()} onClick={() => setBig(null)} onKeyDown={(e) => e.key === "Escape" && setBig(null)}>
        {big.tag
          ? <div className="bk-dia-big" onClick={(e) => e.stopPropagation()}>
              <div className="cv-row"><b className="grow">{big.id} · {big.label || t("Diagram", "Diagram")}</b><button type="button" className="icon" aria-label={t("Zavřít", "Close")} onClick={() => setBig(null)}><Ico name="cross" /></button></div>
              <div className="bk-dia-big-pic"><DiagramShot tag={big.tag} /></div>
            </div>
          : <img src={big.thumb} alt={big.label} />}
      </div>}
    </div>
  );
}

export default function SourcesPanel({ dir, pages = [], lang, onOpenPage, page = null, onAsk = null }) {
  const [list, setList] = useState(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null); // the url being picked from
  const [progress, setProgress] = useState({}); // id → { done, total }
  const [open, setOpen] = useState(null); // the material whose pictures and diagrams are shown
  useEffect(() => on("sources:progress", (e) => { if (e.dir === dir) setProgress((p) => ({ ...p, [e.id]: e })); }), [dir]);
  const toast = useToast();
  const load = useCallback(() => call("sources:list", dir).then(setList, (e) => toast(e.message, { err: true })), [dir]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => on("sources:changed", (e) => { if (e.dir === dir) load(); }), [dir, load]);
  const nameOf = Object.fromEntries(pages.map((p) => [p.code, lsiText(p.name, lang) || p.code]));
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { toast(e.message, { err: true }); } setBusy(false); load(); };
  /** Loads a material again and says what came: a file from its copy in the project, a link from its address. */
  const reload = async (s) => {
    const r = await call("sources:refresh", dir, s.id), n = r.figures?.images ?? 0, bad = r.figures?.failed ?? 0;
    if (s.kind !== "file") return;
    toast(`${t(`Načteno: ${s.title}`, `Loaded: ${s.title}`)}${r.figures ? ` (${n ? plural(n, ["obrázek", "obrázky", "obrázků"], ["picture", "pictures"]) : t("bez obrázků", "no pictures")})` : ""}.${bad ? ` ${t(`Nepodařilo se vykreslit: ${bad}.`, `Could not be drawn: ${bad}.`)}` : ""}`, bad ? { err: true } : undefined);
  };
  const addFiles = () => run(async () => { const r = await call("sources:addFiles", dir); if (r.failed.length) toast(r.failed.map((f) => `${f.file.split("/").pop()}: ${f.error}`).join("\n"), { err: true }); });
  const addLink = (picked = null) => {
    const u = url.trim();
    if (!picked && isDoc(u)) { setPreview(u); return; }
    return run(async () => {
      const s = await call("sources:addLink", dir, u, picked?.title, picked?.pages ?? undefined); setUrl("");
      if (s.kind !== "web") { await call("sources:refresh", dir, s.id); toast(t(`Staženo do projektu: ${s.title}.`, `Downloaded into the project: ${s.title}.`)); }
    });
  };

  return (
    <div className="bk-sources">
      <div className="cv-row"><h2 className="grow">{t("Podklady knihy", "Materials of the book")}</h2>
        <button type="button" className="primary" disabled={busy} onClick={addFiles}><Ico name="upload" />{t("Přidat soubory…", "Add files…")}</button></div>
      <p className="mute">{t("Agent z nich píše stránky a ověřuje fakta. Prezentace (pptx) čte po snímcích i s poznámkami. Soubory můžete také přetáhnout do chatu.", "The agent writes pages from them and checks facts. A presentation (pptx) is read slide by slide with its notes. You can also drop files into the chat.")}</p>
      {preview && <LinkPreview url={preview} onCancel={() => setPreview(null)} onAdd={(picked) => { setPreview(null); addLink(picked); }} />}
      <form className="cv-row" onSubmit={(e) => { e.preventDefault(); if (url.trim()) addLink(); }}>
        <input className="field grow" value={url} placeholder={t("Odkaz na knihu uuBookKit, kurz uuCourseKit, dokument uuManagementKit nebo webovou stránku", "Link to a uuBookKit book, a uuCourseKit course, a uuManagementKit document or a web page")} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" disabled={busy || !url.trim()}>{t("Přidat odkaz", "Add link")}</button>
      </form>
      {!list ? <p className="mute">{t("Načítám…", "Loading…")}</p> : list.length === 0 ? <p className="mute">{t("Zatím žádné podklady.", "No materials yet.")}</p> : (
        <ul className="bk-src-list">
          {list.map((s) => (
            <li key={s.id}>
              <div className="cv-row">
                <Ico name={s.kind === "file" ? "file" : "open"} />
                <button type="button" className="link grow" title={t("Otevřít originál", "Open the original")} onClick={() => call("sources:open", dir, s.id).catch((e) => toast(e.message, { err: true }))}>{s.title}</button>
                <span className="mute">{KIND[s.kind] ?? s.kind}{s.chars ? ` · ${s.chars < 1000 ? t(`${s.chars} znaků`, `${s.chars} characters`) : t(`${Math.round(s.chars / 1000)} tis. znaků`, `${Math.round(s.chars / 1000)}k characters`)}` : ""}{Array.isArray(s.pages) && s.bookPages ? t(` · ${s.pages.length} z ${s.bookPages} stránek`, ` · ${s.pages.length} of ${s.bookPages} pages`) : s.pageCount ? t(` · ${s.pageCount} stránek`, ` · ${s.pageCount} pages`) : ""}{busy && progress[s.id] && progress[s.id].done < progress[s.id].total ? ` · ${progress[s.id].done}/${progress[s.id].total}` : ""}{s.error ? ` · ${s.error}` : ""}</span>
                <button type="button" className="icon" title={s.kind === "file" ? t("Načíst znovu: text i obrázky ze souboru", "Load again: the text and pictures of the file") : t("Stáhnout znovu", "Download again")} aria-label={s.kind === "file" ? t(`Načíst znovu ${s.title}`, `Load ${s.title} again`) : t(`Stáhnout znovu ${s.title}`, `Download ${s.title} again`)} disabled={busy} onClick={() => run(() => reload(s))}><Ico name="sync" /></button>
                <button type="button" className="icon" title={t("Odebrat", "Remove")} disabled={busy} onClick={() => run(() => call("sources:remove", dir, s.id))}><Ico name="trash" /></button>
              </div>
              {(s.look || s.figures?.images > 0 || s.figures?.diagrams > 0) && <Figures dir={dir} src={s} progress={progress[s.id]} open={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)} />}
              {s.lessonOids?.length > 0 && <div className="bk-src-pages mute">{t("Použito na stránkách:", "Used on pages:")} {s.lessonOids.map((c, i) => <React.Fragment key={c}>{i > 0 && ", "}<button type="button" className="link" onClick={() => onOpenPage?.(c)}>{nameOf[c] ?? c}</button></React.Fragment>)}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
