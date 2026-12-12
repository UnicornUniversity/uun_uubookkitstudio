// The materials of the book (sources/ of the project): files the agent writes pages from (pptx, docx, md, html, txt) and links (a book
// of uuBookKit, a document of uuManagementKit, a web page). Added here, or dropped into the chat.
import React from "react";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

const KIND = { file: t("soubor", "file"), bookkit: "uuBookKit", managementkit: "uuManagementKit", web: t("web", "web") };

export default function SourcesPanel({ dir, pages = [], lang, onOpenPage }) {
  const [list, setList] = useState(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const load = useCallback(() => call("sources:list", dir).then(setList, (e) => toast(e.message, { err: true })), [dir]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => on("sources:changed", (e) => { if (e.dir === dir) load(); }), [dir, load]);
  const nameOf = Object.fromEntries(pages.map((p) => [p.code, lsiText(p.name, lang) || p.code]));
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { toast(e.message, { err: true }); } setBusy(false); load(); };
  const addFiles = () => run(async () => { const r = await call("sources:addFiles", dir); if (r.failed.length) toast(r.failed.map((f) => `${f.file.split("/").pop()}: ${f.error}`).join("\n"), { err: true }); });
  const addLink = () => run(async () => { const s = await call("sources:addLink", dir, url.trim()); setUrl(""); if (s.kind !== "web") await call("sources:refresh", dir, s.id); });

  return (
    <div className="bk-sources">
      <div className="cv-row"><h2 className="grow">{t("Podklady knihy", "Materials of the book")}</h2>
        <button type="button" className="primary" disabled={busy} onClick={addFiles}><Ico name="upload" />{t("Přidat soubory…", "Add files…")}</button></div>
      <p className="mute">{t("Agent z nich píše stránky a ověřuje fakta. Prezentace (pptx) čte po snímcích i s poznámkami. Soubory můžete také přetáhnout do chatu.", "The agent writes pages from them and checks facts. A presentation (pptx) is read slide by slide with its notes. You can also drop files into the chat.")}</p>
      <form className="cv-row" onSubmit={(e) => { e.preventDefault(); if (url.trim()) addLink(); }}>
        <input className="field grow" value={url} placeholder={t("Odkaz na knihu uuBookKit, dokument uuManagementKit nebo webovou stránku", "Link to a uuBookKit book, a uuManagementKit document or a web page")} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" disabled={busy || !url.trim()}>{t("Přidat odkaz", "Add link")}</button>
      </form>
      {!list ? <p className="mute">{t("Načítám…", "Loading…")}</p> : list.length === 0 ? <p className="mute">{t("Zatím žádné podklady.", "No materials yet.")}</p> : (
        <ul className="bk-src-list">
          {list.map((s) => (
            <li key={s.id}>
              <div className="cv-row">
                <Ico name={s.kind === "file" ? "file" : "open"} />
                <button type="button" className="link grow" title={t("Otevřít originál", "Open the original")} onClick={() => call("sources:open", dir, s.id).catch((e) => toast(e.message, { err: true }))}>{s.title}</button>
                <span className="mute">{KIND[s.kind] ?? s.kind}{s.chars ? ` · ${s.chars < 1000 ? t(`${s.chars} znaků`, `${s.chars} characters`) : t(`${Math.round(s.chars / 1000)} tis. znaků`, `${Math.round(s.chars / 1000)}k characters`)}` : ""}{s.error ? ` · ${s.error}` : ""}</span>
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
