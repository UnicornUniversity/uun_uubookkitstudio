// The types of captions of the book (uuBookKit …/book/captionManager, "Rejstřík titulků"): the defaults figure, table and diagram and the
// types the book adds (e.g. "code" = Ukázka kódu). uuBookKit numbers the captions of each type on its own and lists them in its index of
// captions; the studio keeps them in book.captionTypes and publishes them with setCaptionTypeMap. A card of the tab Vzhled.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { call, on } from "./api.js";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { captionTypesOf, CAPTION_TYPE_CODE } from "./bookRefs.js";

const count = (n) => t(`${n} ${n === 1 ? "titulek" : n > 1 && n < 5 ? "titulky" : "titulků"}`, `${n} caption${n === 1 ? "" : "s"}`);

export default function CaptionTypesCard({ dir, book, mutate }) {
  const types = captionTypesOf(book?.book);
  const langs = book?.book?.languages?.length ? book.book.languages : [book?.book?.primaryLanguage ?? "cs"];
  const [used, setUsed] = useState({});
  const [draft, setDraft] = useState({}); // { "<code>|<lang>": text } while typing
  const [add, setAdd] = useState({ code: "", names: {} });
  const load = () => call("book:refs", dir).then((r) => {
    const n = {};
    for (const c of Object.values(r?.captions ?? {})[0] ?? []) n[c.type] = (n[c.type] ?? 0) + 1;
    setUsed(n);
  }, () => {});
  useEffect(() => { load(); return on("book:changed", (e) => { if (e.dir === dir) load(); }); }, [dir]);

  const unknown = Object.keys(used).filter((c) => !(c in types));
  const rename = async (code, lang) => {
    const k = `${code}|${lang}`;
    if (!(k in draft)) return;
    const v = draft[k].trim();
    setDraft((d) => { const x = { ...d }; delete x[k]; return x; });
    if (v && v !== types[code]?.[lang]) await mutate?.("setCaptionType", code, { ...types[code], [lang]: v });
  };
  const codeOk = CAPTION_TYPE_CODE.test(add.code.trim()) && !(add.code.trim() in types);
  const namesOk = langs.every((l) => String(add.names[l] ?? "").trim());
  const create = async () => {
    const r = await mutate?.("setCaptionType", add.code.trim(), add.names);
    if (r) setAdd({ code: "", names: {} });
  };

  return (
    <div className="cv-card bt-card ct-card">
      <div className="gv-head"><b>{t("Typy titulků", "Types of captions")}</b></div>
      <table className="ct-table">
        <thead>
          <tr><th>{t("Kód", "Code")}</th>{langs.map((l) => <th key={l}>{t("Název", "Name")} ({l.toUpperCase()})</th>)}<th>{t("Počet výskytů", "Occurrences")}</th><th /></tr>
        </thead>
        <tbody>
          {Object.entries(types).map(([code, names]) => (
            <tr key={code}>
              <td><code>{code}</code></td>
              {langs.map((l) => (
                <td key={l}>
                  <input className="field" value={draft[`${code}|${l}`] ?? names?.[l] ?? ""} disabled={!mutate} placeholder={t("chybí", "missing")}
                    aria-label={t(`Název typu ${code} (${l})`, `Name of the type ${code} (${l})`)}
                    onChange={(e) => setDraft((d) => ({ ...d, [`${code}|${l}`]: e.target.value }))}
                    onBlur={() => rename(code, l)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                </td>
              ))}
              <td className="mute">{count(used[code] ?? 0)}</td>
              <td>
                {mutate && (
                  <button type="button" className="icon" disabled={Boolean(used[code])} onClick={() => mutate("removeCaptionType", code)}
                    title={used[code] ? t("Typ mají titulky v knize; nejdřív je změňte.", "Captions of the book have the type; change them first.") : t("Odebrat typ", "Remove the type")}
                    aria-label={t(`Odebrat typ ${code}`, `Remove the type ${code}`)}><Ico name="trash" /></button>
                )}
              </td>
            </tr>
          ))}
          {mutate && (
            <tr className="ct-add">
              <td><input className="field" value={add.code} placeholder={t("např. code", "e.g. code")} aria-label={t("Kód nového typu", "Code of the new type")} onChange={(e) => setAdd((a) => ({ ...a, code: e.target.value }))} /></td>
              {langs.map((l) => (
                <td key={l}><input className="field" value={add.names[l] ?? ""} placeholder={l === "cs" ? "Ukázka kódu" : "Code sample"} aria-label={t(`Název nového typu (${l})`, `Name of the new type (${l})`)} onChange={(e) => setAdd((a) => ({ ...a, names: { ...a.names, [l]: e.target.value } }))} /></td>
              ))}
              <td colSpan={2}>
                <button type="button" className="primary" disabled={!codeOk || !namesOk} onClick={create}
                  title={!codeOk && add.code.trim() ? (add.code.trim() in types ? t("Typ s tímto kódem kniha už má.", "The book already has a type with this code.") : t("Kód má 3 až 64 písmen bez diakritiky, číslic nebo _.", "The code has 3 to 64 letters, digits or _.")) : !namesOk ? t("Vyplňte název ve všech jazycích knihy.", "Fill in the name in every language of the book.") : ""}>
                  <Ico name="plus" />{t("Přidat typ", "Add a type")}
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {unknown.length > 0 && <p className="bt-msg err">{t(`Titulky knihy používají typy, které kniha nemá (${unknown.join(", ")}): uuBookKit je ukáže bez názvu. Přidejte je.`, `Captions of the book use types the book does not have (${unknown.join(", ")}): uuBookKit shows them without a name. Add them.`)}</p>}
      <p className="mute bt-note">{t("Jako Rejstřík titulků v uuBookKit: každý typ čísluje uuBookKit zvlášť („Ukázka kódu 2“) a vypíše ho v seznamu titulků. Agent používá jen typy knihy, nový typ si přidá sám (např. pro ukázky kódu). Kód typu se nemění, titulky na něj odkazují. V uuBookKit se změní s publikováním.", "As the index of captions in uuBookKit: uuBookKit numbers each type on its own (“Code sample 2”) and lists it among the captions. The agent uses only the types of the book and adds a new one itself (e.g. for code samples). The code of a type does not change, the captions point at it. It changes in uuBookKit when you publish.")}</p>
    </div>
  );
}
