// The materials of the book (sources/ of the project): files the agent writes pages from (pptx, docx, md, html, txt) and links (a book
// of uuBookKit, a document of uuManagementKit, a web page). Added here, or dropped into the chat.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import LinkPreview from "@uun/uustudio-ui/LinkPreview.jsx";

/** A book of uuBookKit or a document of uuManagementKit: first the structure to pick pages from. */
const isDoc = (u) => /uu-bookkit-maing\d+|uu-managementkit-maing\d+|uu-coursekit-maing\d+/i.test(u);

const KIND = { file: t("soubor", "file"), bookkit: "uuBookKit", managementkit: "uuManagementKit", coursekit: "uuCourseKit", web: t("web", "web") };

export default function SourcesPanel({ dir, pages = [], lang, onOpenPage }) {
  const [list, setList] = useState(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null); // the url being picked from
  const [progress, setProgress] = useState({}); // id → { done, total }
  useEffect(() => on("sources:progress", (e) => { if (e.dir === dir) setProgress((p) => ({ ...p, [e.id]: e })); }), [dir]);
  const toast = useToast();
  const load = useCallback(() => call("sources:list", dir).then(setList, (e) => toast(e.message, { err: true })), [dir]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => on("sources:changed", (e) => { if (e.dir === dir) load(); }), [dir, load]);
  const nameOf = Object.fromEntries(pages.map((p) => [p.code, lsiText(p.name, lang) || p.code]));
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { toast(e.message, { err: true }); } setBusy(false); load(); };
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
        <input className="field grow" value={url} placeholder={t("Odkaz na knihu uuBookKit, kurz uuCourseKit (s ?bid= nebo ?id=), dokument uuManagementKit nebo webovou stránku", "Link to a uuBookKit book, a uuCourseKit course (with ?bid= or ?id=), a uuManagementKit document or a web page")} onChange={(e) => setUrl(e.target.value)} />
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
                {s.kind !== "file" && <button type="button" className="icon" title={t("Stáhnout znovu", "Download again")} disabled={busy} onClick={() => run(() => call("sources:refresh", dir, s.id))}><Ico name="sync" /></button>}
                <button type="button" className="icon" title={t("Odebrat", "Remove")} disabled={busy} onClick={() => run(() => call("sources:remove", dir, s.id))}><Ico name="trash" /></button>
              </div>
              {s.lessonOids?.length > 0 && <div className="bk-src-pages mute">{t("Použito na stránkách:", "Used on pages:")} {s.lessonOids.map((c, i) => <React.Fragment key={c}>{i > 0 && ", "}<button type="button" className="link" onClick={() => onOpenPage?.(c)}>{nameOf[c] ?? c}</button></React.Fragment>)}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
