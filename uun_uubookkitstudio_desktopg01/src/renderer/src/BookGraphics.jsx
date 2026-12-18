// The view Graphics of a book (as the tab Graphics of uuCourseKit Studio): the logo of the book, then every picture of the book's sections
// grouped by page (book:pictures), with what misses a description (alt). A tile opens its page; the agent can fill the missing alts.
import React from "react";
import { ruleName, valueName, STATUS_HELP, partName, atName, levelName } from "./styleNames.js";
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { useBookImages } from "./useBookImages.js";
import LogoDesigner from "./LogoDesigner.jsx";
import PageTemplates from "./PageTemplates.jsx";
import CaptionTypesCard from "./CaptionTypesCard.jsx";
import { themeOf, themeFromDesign, dominantColor, toHex, parseColor, fontColorFor } from "./bookTheme.js";

const noAlt = (p) => !String(p.alt ?? "").trim();
const fileOf = (src) => decodeURIComponent(String(src).replace(/[?#].*$/, "").split("/").pop() || "");
const codeOf = (src) => /[?&](?:amp;)?code=([\w.-]+)/.exec(src)?.[1] ?? null;

/** The logo of the book as uuBookKit keeps it (projects:logo), or "bez loga". */
function LogoCard({ dir, name, onDesign }) {
  const [logo, setLogo] = useState(undefined);
  useEffect(() => {
    let live = true;
    const load = () => call("projects:logo", dir).then((l) => live && setLogo(l), () => live && setLogo(null));
    load();
    const off = on("logo:changed", (e) => { if (e.dir === dir) load(); });
    return () => { live = false; off(); };
  }, [dir]);
  return (
    <div className="cv-card bg-logo">
      <div className="gv-head"><b>{t("Logo knihy", "Book logo")}</b>{onDesign && <button type="button" style={{ marginLeft: "auto" }} onClick={onDesign}><Ico name="sparkle" />{t("Navrhnout logo", "Design the logo")}</button>}</div>
      <div className="bg-logo-body">
        <div className={`bg-logo-stage${logo ? "" : " empty"}`}>
          {logo === undefined ? <span className="mute">{t("Načítám…", "Loading…")}</span>
            : logo ? <img src={logo} alt={t(`Logo knihy ${name}`, `Logo of the book ${name}`)} />
              : <span className="mute">{t("bez loga", "no logo")}</span>}
        </div>
        <p className="mute">{logo
          ? t("Logo z vizuálního nastavení uuBookKit (16:9, jinak jiný poměr). Nové navrhnete tlačítkem Navrhnout logo.", "The logo from the uuBookKit visual settings (16:9, else another ratio). Design a new one with Design the logo.")
          : t("Kniha nemá v uuBookKit nastavené logo, nebo se ho nepodařilo stáhnout.", "The book has no logo set in uuBookKit, or it could not be downloaded.")}</p>
      </div>
    </div>
  );
}

/** The colour that covers most of a picture (a data: URL), drawn small into a canvas; null when it has none. */
function pictureColor(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = 160, h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w) || 90);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, w, h);
      try { resolve(dominantColor(ctx.getImageData(0, 0, w, h).data, { step: 1 })); } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** The colours of the book (uuBookKit settings → updateBook theme): the main colour of its bars and the text on it, taken from the logo. */
function ThemeCard({ dir, name, theme, mutate }) {
  const [fromLogo, setFromLogo] = useState(undefined); // { theme, from: "design" | "picture" } | null
  const [books, setBooks] = useState([]);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  useEffect(() => { call("projects:list").then((l) => setBooks((Array.isArray(l) ? l : []).filter((p) => p?.dir && p.dir !== dir)), () => {}); }, [dir]);
  const takeFrom = async (from) => {
    setBusy(true); setMsg(null);
    try {
      const r = await call("style:fromBook", dir, from);
      const parts = [r.theme && t("barvy knihy", "the book colours"), r.logo && (r.logo.style ? t("styl loga", "the logo style") : t("barvy loga", "the logo colours"))].filter(Boolean).join(t(" a ", " and "));
      setMsg({ ok: true, text: t(`Převzato z knihy „${r.name}“: ${parts}.`, `Taken from the book “${r.name}”: ${parts}.`) });
      setUrl("");
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };
  useEffect(() => {
    let live = true;
    const load = async () => {
      const src = await call("theme:logoSource", dir).catch(() => null);
      let th = src?.design ? themeFromDesign(src.design) : null, from = "design";
      if (!th && src?.logo) { const c = await pictureColor(src.logo); th = c ? themeOf(c) : null; from = "picture"; }
      if (live) setFromLogo(th ? { theme: th, from } : null);
    };
    load();
    const off = on("logo:changed", (e) => { if (e.dir === dir) load(); });
    return () => { live = false; off(); };
  }, [dir]);
  const cur = theme?.main ? theme : null;
  const shown = cur ?? fromLogo?.theme ?? null;
  const hex = shown ? toHex(shown.main) : "#888888";
  const same = cur && fromLogo?.theme && toHex(cur.main) === toHex(fromLogo.theme.main) && cur.fontColor === fromLogo.theme.fontColor;
  const set = (main, fontColor) => mutate?.("setBookTheme", { main, fontColor });
  return (
    <div className="cv-card bt-card">
      <div className="gv-head"><b>{t("Barvy knihy", "Book colours")}</b>
        {mutate && fromLogo && !same && <button type="button" className="primary" style={{ marginLeft: "auto" }} onClick={() => set(fromLogo.theme.main, fromLogo.theme.fontColor)}><Ico name="sparkle" />{t("Převzít z loga", "Take from the logo")}</button>}
      </div>
      <div className="bt-body">
        <div className={`bt-preview${shown ? "" : " empty"}`} style={shown ? { background: shown.main, color: shown.fontColor === "dark" ? "#1d1f24" : "#fff" } : undefined}>
          <span className="bt-menu" aria-hidden="true">☰</span><b>{name || t("Kniha", "Book")}</b>
        </div>
        <div className="bt-rows">
          <div className="bt-row">
            <span className="bt-k">{t("Hlavní barva", "Main colour")}</span>
            <label className="bt-sw" style={{ background: hex }} title={t("Vybrat barvu", "Pick a colour")}>
              <input type="color" value={hex} disabled={!mutate} onChange={(e) => set(e.target.value, fontColorFor(parseColor(e.target.value)))} aria-label={t("Hlavní barva knihy", "Main colour of the book")} />
            </label>
            <code className="bt-v">{cur ? cur.main : t("nenastaveno", "not set")}</code>
          </div>
          <div className="bt-row">
            <span className="bt-k">{t("Písmo na ní", "Text on it")}</span>
            <span className="ef-seg" role="radiogroup" aria-label={t("Barva písma", "Text colour")}>
              <button type="button" role="radio" aria-checked={shown?.fontColor !== "dark"} disabled={!mutate || !shown} onClick={() => set(shown.main, "light")}>{t("Světlé", "Light")}</button>
              <button type="button" role="radio" aria-checked={shown?.fontColor === "dark"} disabled={!mutate || !shown} onClick={() => set(shown.main, "dark")}>{t("Tmavé", "Dark")}</button>
            </span>
          </div>
          {mutate && (
            <div className="bt-row bt-from">
              <span className="bt-k">{t("Jako jiná kniha", "Like another book")}</span>
              <select disabled={busy || !books.length} value="" onChange={(e) => e.target.value && takeFrom({ book: e.target.value })} aria-label={t("Převzít barvy a styl loga z knihy ve Studiu", "Take the colours and logo style from a book in Studio")}>
                <option value="">{books.length ? t("Kniha ve Studiu…", "A book in Studio…") : t("Žádná jiná kniha", "No other book")}</option>
                {books.map((b) => <option key={b.dir} value={b.dir}>{b.name || b.dir.split(/[\\/]/).pop()}</option>)}
              </select>
              <form className="bt-url" onSubmit={(e) => { e.preventDefault(); if (url.trim()) takeFrom({ url: url.trim() }); }}>
                <input className="field" value={url} disabled={busy} placeholder={t("nebo odkaz na knihu uuBookKit", "or a link to a uuBookKit book")} onChange={(e) => setUrl(e.target.value)} aria-label={t("Odkaz na knihu uuBookKit", "Link to a uuBookKit book")} />
                <button type="submit" disabled={busy || !url.trim()}>{busy ? t("Přebírám…", "Taking…") : t("Převzít", "Take")}</button>
              </form>
            </div>
          )}
          {msg && <p className={`bt-msg${msg.ok ? "" : " err"}`}>{msg.text}</p>}
          <p className="mute bt-note">
            {fromLogo === undefined ? t("Zjišťuji barvu loga…", "Finding the colour of the logo…")
              : fromLogo ? <>{t(fromLogo.from === "design" ? "Logo navržené ve Studiu má barvu" : "Logo knihy má převážně barvu", fromLogo.from === "design" ? "The logo designed in Studio has the colour" : "The logo of the book is mostly")} <span className="bt-dot" style={{ background: fromLogo.theme.main }} /> <code>{toHex(fromLogo.theme.main)}</code>{same ? t(" — barvy knihy z něj vycházejí.", " — the book colours follow it.") : "."}</>
              : t("Kniha nemá logo, ze kterého by šla barva převzít; vyberte ji ručně.", "The book has no logo to take the colour from; pick it by hand.")}
            {" "}{t("V uuBookKit se změní s publikováním (nastavení knihy).", "It changes in uuBookKit when you publish (the settings of the book).")}
          </p>
        </div>
      </div>
    </div>
  );
}

/** One picture as the window shows the book's pictures (a uuBookKit binary through the main process, a project asset as it is). */
/**
 * The look of the book as the book itself writes it (styleProfile.mjs): the rules derived from its sections, each with how many uses
 * keep to it. The author confirms a rule (the agent then may not break it without a reason), leaves it automatic (the agent is told
 * when it breaks it and unifies) or turns it off; the sections that differ can be unified by the agent.
 */
/** The make-up of the pages of one level: its parts, the model page (the author can choose another), the pages that lack parts. */
function MakeUp({ dir, l, pages, lang, onAsk }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const run = (p) => p.catch((e) => toast(e.message, { err: true }));
  const level = (pages ?? []).filter((p) => Math.min(2, p.indent ?? 0) === l.level);
  const parts = [...(l.perex ? ["perex"] : []), ...l.slots.map((x) => x.kind)];
  const lacking = l.pages;
  const fix = (list) => onAsk(t(
    `Doplň stránkám skladbu, jakou mají ostatní ${levelName(l.level).toLowerCase()} této knihy (page_makeup): ${list.map((p) => `„${p.name}“ [${p.code}] – chybí ${p.missing.map(partName).join(", ")}`).join("; ")}. Části vezmi z modelové stránky „${l.modelName}“ a změň jen texty a hodnoty, které patří dané stránce (počet podstránek, čas, obtížnost, odkazy). Obsah stránek nech, jak je.`,
    `Give these pages the make-up the other ${levelName(l.level).toLowerCase()} of this book have (page_makeup): ${list.map((p) => `“${p.name}” [${p.code}] – lacks ${p.missing.map(partName).join(", ")}`).join("; ")}. Take the parts from the model page “${l.modelName}” and change only the texts and values that belong to each page (count of subpages, time, difficulty, links). Keep the content of the pages as it is.`));
  return (
    <div className="st-mk">
      <div className="st-mk-head">
        <b>{levelName(l.level)}</b>
        <span className="mute">{t(`podle ${l.built} hotových stránek`, `from ${l.built} built pages`)}</span>
      </div>
      <ol className="st-mk-parts">
        {parts.map((k) => { const s = l.slots.find((x) => x.kind === k); return <li key={k}>{partName(k)}{s && s.kind.includes("+") ? <span className="mute"> · {atName(s.at)}</span> : null}</li>; })}
      </ol>
      <div className="st-mk-model">
        <span className="mute">{t("Vzor", "Model")}</span>
        <select value={l.chosen ? l.model : ""} onChange={(e) => run(call("style:setPageModel", dir, l.level, e.target.value || null))} title={t("Stránka, podle které agent staví chybějící části", "The page the agent builds missing parts from")}>
          <option value="">{t(`Automaticky (${l.modelName ?? "—"})`, `Automatic (${l.modelName ?? "—"})`)}</option>
          {level.map((p) => <option key={p.code} value={p.code}>{lsiText(p.name, lang) || p.code}</option>)}
        </select>
      </div>
      {lacking.length > 0 && (
        <div className="st-mk-lack">
          <button type="button" className="link" onClick={() => setOpen(!open)}><Ico name={open ? "chevD" : "chevR"} />{t(`Liší se: ${lacking.length}`, `Differ: ${lacking.length}`)}</button>
          {onAsk && <button type="button" className="link st-fix" onClick={() => fix(lacking)} title={t("Požádat agenta, aby stránkám doplnil chybějící části", "Ask the agent to add the missing parts to the pages")}><Ico name="sparkle" />{t(`Doplnit ${lacking.length}`, `Complete ${lacking.length}`)}</button>}
          {open && (
            <ul>
              {lacking.map((p) => (
                <li key={p.code}>
                  <span className="st-mk-name">{p.name}</span>
                  <span className="mute"> – {t("chybí", "lacks")} {p.missing.map(partName).join(", ")}</span>
                  <button type="button" className="link mute" onClick={() => run(call("style:setPageApart", dir, p.code, true))} title={t("Tato stránka má být jiná: nehlídat u ní skladbu", "This page is meant to be different: do not check its make-up")}>{t("je jiná", "is different")}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function StyleCard({ dir, lang, onAsk, pages }) {
  const toast = useToast();
  const [prof, setProf] = useState(null);
  const [all, setAll] = useState(false);
  const [openEx, setOpenEx] = useState(null);
  const load = useCallback(() => call("style:profile", dir, lang).then(setProf, () => setProf(null)), [dir, lang]);
  useEffect(() => { load(); const a = on("book:changed", (e) => { if (e.dir === dir) load(); }), b = on("style:changed", (e) => { if (e.dir === dir) load(); }); return () => { a(); b(); }; }, [load]);
  if (!prof) return null;
  const val = valueName;
  const rules = prof.rules;
  const shown = all ? rules : rules.slice(0, 8);
  const set = (r, status) => call("style:setRule", dir, r, status).catch((e) => toast(e.message, { err: true }));
  const off = (r) => r.differ ?? Math.max(0, (r.total ?? 0) - (r.count ?? 0));
  const unallow = (r, x) => call("style:setAllowed", dir, r.id, x.key, "").catch((e) => toast(e.message, { err: true }));
  const pageName = (code) => lsiText(pages?.find((p) => p.code === code)?.name, lang) || code;
  const unify = (r) => onAsk(t(
    `Sjednoť v knize pravidlo vzhledu „${ruleName(r).title}“ (${r.label}): kniha ho většinou píše jako ${val(r.value)} (${r.count} z ${r.total}). Najdi místa, která se liší (style_usage), a uprav je jako zbytek knihy; nech jen ta, která výslovně povoluje pravidlo knihy, každé z nich zapiš jako výjimku (style_exception_set: pravidlo ${r.id}, sekce, důvod s id pravidla knihy) a řekni proč.`,
    `Unify the rule of the look “${ruleName(r).title}” (${r.label}) in the book: the book mostly writes it as ${val(r.value)} (${r.count} of ${r.total}). Find the places that differ (style_usage) and change them as the rest of the book; keep only those a rule of the book allows, record each of them as an exception (style_exception_set: the rule ${r.id}, the section, the reason with the id of the book rule), and say why.`));
  return (
    <div className="cv-card bt-card st-card">
      <div className="gv-head"><b>{t("Jednotný vzhled knihy", "One look for the book")}</b>
        <span className="mute st-sum">{t(`${rules.length} pravidel z ${prof.sections} sekcí`, `${rules.length} rules from ${prof.sections} sections`)}</span>
      </div>
      <p className="mute bt-note">{t("Jak kniha sama píše stejný obsah (komponenty a jejich nastavení), odvozeno ze sekcí, kde je kniha jednotná. Agent každou změnu sekce porovná s těmito pravidly a odchylku sjednotí. Automaticky = doporučení: agent odchylku sjednotí, nebo řekne proč, a pravidlo se mění s knihou. Hlídat = závazné: změnu, která ho porušuje, agent bez uvedeného důvodu neuloží. Vypnout = nekontroluje se.", "How the book itself writes the same content (components and their settings), derived from the sections where the book is consistent. The agent checks every change of a section against these rules and unifies a deviation. Auto = a recommendation: the agent unifies a deviation or says why, and the rule follows the book. Enforce = binding: a change that breaks it is not saved without a reason. Off = not checked.")}</p>
      {prof.pages?.length > 0 && (
        <div className="st-mks">
          <div className="st-sub"><b>{t("Skladba stránek", "Make-up of the pages")}</b>
            <span className="mute">{t("Z čeho se skládá každá kapitola a podstránka. Agent nové stránky staví stejně a chybějící části doplní sám.", "What each chapter and subpage is made of. The agent builds new pages the same way and adds missing parts by itself.")}</span>
          </div>
          {prof.pages.map((l) => <MakeUp key={l.level} dir={dir} l={l} pages={pages} lang={lang} onAsk={onAsk} />)}
          {prof.pageSkip?.length > 0 && <p className="mute st-mk-apart">{t("Jiné stránky (skladba se nehlídá):", "Different pages (make-up not checked):")} {prof.pageSkip.map((c) => <button key={c} type="button" className="link" title={t("Hlídat znovu", "Check again")} onClick={() => call("style:setPageApart", dir, c, false).catch((e) => toast(e.message, { err: true }))}>{lsiText(pages?.find((p) => p.code === c)?.name, lang) || c} ×</button>)}</p>}
        </div>
      )}
      {rules.length > 0 && <div className="st-sub"><b>{t("Komponenty a jejich nastavení", "Components and their settings")}</b></div>}
      {!rules.length && <p className="mute">{t("Kniha zatím nemá dost sekcí, ze kterých by šlo pravidla odvodit.", "The book does not have enough sections yet to derive rules from.")}</p>}
      {rules.length > 0 && (
        <div className="st-list">
          {shown.map((r) => (
            <div key={r.id} className={`st-row${r.status === "off" ? " off" : ""}`}>
              <div className="st-what">
                <span className="st-title">{ruleName(r).title}: <b>{ruleName(r).value}</b></span>
                <span className="st-val"><code className="mute" title={t("Technický název (tak ho zná agent)", "Technical name (as the agent knows it)")}>{ruleName(r).tech}</code>{r.status === "confirmed" && r.derived && r.derived !== r.value ? <span className="mute"> · {t("kniha teď", "the book now")} {val(r.derived)}</span> : null}
                  {r.exceptions?.length > 0 && <> · <button type="button" className="link mute" onClick={() => setOpenEx(openEx === r.id ? null : r.id)} title={t("Sekce, které mají podle pravidla knihy vypadat jinak: nepočítají se mezi místa ke sjednocení", "Sections a rule of the book wants different: not counted among the places to unify")}>{t(`výjimky: ${r.exceptions.length}`, `exceptions: ${r.exceptions.length}`)}</button></>}
                </span>
                {openEx === r.id && r.exceptions?.length > 0 && (
                  <ul className="st-ex">
                    {r.exceptions.map((x) => (
                      <li key={x.key}>
                        <span className="st-mk-name">{pageName(x.page)}</span>
                        <span className="mute"> – {x.reason}</span>
                        <button type="button" className="link mute" onClick={() => unallow(r, x)} title={t("Zrušit výjimku: sekce se znovu počítá mezi místa ke sjednocení", "Remove the exception: the section counts among the places to unify again")}>×</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <span className="mute st-n" title={t("Kolik výskytů v knize pravidlo dodržuje", "How many uses in the book keep to the rule")}>{r.total ? `${r.count}/${r.total}` : "—"}</span>
              {onAsk && off(r) > 0 && r.status !== "off" ? <button type="button" className="link st-fix" onClick={() => unify(r)} title={t("Požádat agenta, aby místa, která se liší, sjednotil", "Ask the agent to unify the places that differ")}><Ico name="sparkle" />{t(`Sjednotit ${off(r)}`, `Unify ${off(r)}`)}</button> : <span className="st-fix" />}
              <span className="ef-seg" role="radiogroup" aria-label={t("Pravidlo", "Rule")}>
                {[["confirmed", t("Hlídat", "Enforce")], ["auto", t("Automaticky", "Auto")], ["off", t("Vypnout", "Off")]].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={r.status === k} title={STATUS_HELP[k]()} onClick={() => r.status !== k && set(r, k)}>{l}</button>)}
              </span>
            </div>
          ))}
          {rules.length > 8 && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? t("Méně", "Less") : t(`Všechna pravidla (${rules.length})`, `All rules (${rules.length})`)}</button>}
        </div>
      )}
    </div>
  );
}

function Pic({ src, img, alt }) {
  // the hook reads pictures in a uu5string: the src goes in as an image of its own and comes back resolved
  const { shown: tag } = useBookImages(`<uu5string/><UU5.Bricks.Image src="${String(src).replace(/"/g, "&quot;")}"/>`, img);
  const shown = (/src="([^"]*)"/.exec(tag)?.[1] ?? src).replace(/&amp;/g, "&").replace(/#cd=.*$/, "");
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [shown]);
  if (broken) return <span className="bg-pic-none mute">{t("obrázek nelze zobrazit", "picture cannot be shown")}</span>;
  return <img src={shown} alt={alt ?? ""} loading="lazy" onError={() => setBroken(true)} />;
}

export default function BookGraphics({ dir, book, lang, page = null, onOpenPage, onAsk, onLookFromBooks = null, canPublish = false, mutate = null }) {
  const [designing, setDesigning] = useState(false);
  const pageRow = page ? (book?.pages ?? []).find((p) => p.code === page) : null;
  const [pics, setPics] = useState(null);
  const [err, setErr] = useState(null);
  const load = useCallback(() => call("book:pictures", dir).then((p) => { setPics(p); setErr(null); }, (e) => setErr(e.message)), [dir]);
  useEffect(() => { load(); return on("book:changed", (e) => { if (e.dir === dir) load(); }); }, [load]);

  const ref = book?.project?.book ?? {};
  const img = { baseUri: ref.baseUri, awid: ref.awid };
  const bookName = lsiText(book?.book?.name, lang);
  const pages = book?.pages ?? [];
  const byPage = new Map();
  for (const p of pics ?? []) { if (!byPage.has(p.page)) byPage.set(p.page, []); byPage.get(p.page).push(p); }
  const groups = [...byPage].map(([code, list]) => ({ code, page: pages.find((x) => x.code === code), list }));
  const missing = (pics ?? []).filter(noAlt);
  const missingPages = new Set(missing.map((p) => p.page));

  const ask = () => {
    const list = groups.filter((g) => g.list.some(noAlt)).map((g) => `- page ${g.code} "${lsiText(g.page?.name, "en") || lsiText(g.page?.name, lang)}": sections ${[...new Set(g.list.filter(noAlt).map((p) => p.section))].join(", ")}`).join("\n");
    onAsk(`Add the missing alt texts (picture descriptions) to the pictures of this book. Go page by page; for each page read the sections listed below, look at each picture without an alt (or with an empty one) and write a short, factual alt text in the language of the section text, then save it with a section edit (change only the alt attribute of the image component, keep everything else of the section as it is). ${missing.length} pictures on ${missingPages.size} pages miss an alt:\n${list}`);
  };

  return (
    <div className="graphics-view">
      {designing
        ? <LogoDesigner dir={dir} book={book} lang={lang} canPublish={canPublish} onAsk={onAsk} onClose={() => setDesigning(false)} />
        : <LogoCard dir={dir} name={bookName} onDesign={() => setDesigning(true)} />}
      {!designing && <ThemeCard dir={dir} name={bookName} theme={book?.book?.theme} mutate={mutate} />}
      {/* the types of captions (uuBookKit Rejstřík titulků): how the book numbers pictures, tables, diagrams, code samples… */}
      {!designing && <CaptionTypesCard dir={dir} book={book} mutate={mutate} />}
      {/* what the book shows outside its pages: the description, the intro, the name, copyright, ISBN, tags (…/aboutBook, …/book/intro) */}
      {/* the style of formatting from other books: the agent studies them and proposes rules of the look (Rules, "Look from a book") */}
      {!designing && onLookFromBooks && (
        <div className="cv-card bt-card">
          <div className="gv-head"><b>{t("Styl formátování z jiných knih", "Formatting style from other books")}</b>
            <button type="button" className="primary" style={{ marginLeft: "auto" }} onClick={onLookFromBooks}><Ico name="sparkle" />{t("Vybrat knihy", "Pick books")}</button>
          </div>
          <p className="mute bt-note">{t("Agent projde vybrané knihy (odkazem na uuBookKit nebo knihy ve Studiu), zjistí, jaké komponenty a nastavení používají pro který obsah a jak stavějí stránky, a navrhne z jejich společného stylu pravidla vzhledu. Rozdíly mezi knihami vám předloží k rozhodnutí; pravidla zapíše až podle vašeho výběru.", "The agent goes through the books you pick (a link to uuBookKit or books in Studio), finds which components and settings they use for which content and how they build pages, and proposes rules of the look from their common style. It puts the differences between the books to you; the rules are recorded only as you pick them.")}</p>
        </div>
      )}
      {/* one look for the book: the rules derived from its sections, which the agent checks every change against */}
      {!designing && <StyleCard dir={dir} lang={lang} onAsk={onAsk} pages={pages} />}
      {/* templates of how a page looks: the look of the book, not its content (they used to be among the materials) */}
      {!designing && <PageTemplates dir={dir} page={pageRow ? page : null} pageName={pageRow ? lsiText(pageRow.name, lang) || page : ""} onAsk={onAsk} />}

      <div className="gv-bar">
        <b>{t("Obrázky v knize", "Pictures in the book")}</b>
        {pics && <>
          <span className="bg-count"><b>{pics.length}</b> {t("obrázků", "pictures")}</span>
          <span className="bg-count"><b>{byPage.size}</b> {t("stránek s obrázky", "pages with pictures")}</span>
          <span className={`bg-count${missing.length ? " warn" : ""}`}><b>{missing.length}</b> {t("bez popisku (alt)", "without alt text")}</span>
        </>}
        <span className="grow" />
        {onAsk && <button type="button" className="primary" disabled={!missing.length} onClick={ask} title={t("Agent doplní chybějící popisky obrázků stránku po stránce", "The agent adds the missing picture descriptions page by page")}><Ico name="sparkle" />{t("Doplnit popisky (alt) agentem", "Add alt texts with the agent")}</button>}
      </div>

      {err && <p className="mute">{err}</p>}
      {!err && pics == null && <p className="mute">{t("Načítám…", "Loading…")}</p>}
      {pics?.length === 0 && <p className="mute">{t("Kniha nemá v sekcích žádné obrázky.", "The book has no pictures in its sections.")}</p>}

      {groups.map((g) => (
        <section key={g.code} className="bg-page">
          <div className="gv-bar">
            <button type="button" className="link bg-page-name" onClick={() => onOpenPage?.(g.code)} title={t("Otevřít stránku", "Open the page")}>{lsiText(g.page?.name, lang) || g.code}</button>
            <span className="mute">{g.list.length} {t(g.list.length === 1 ? "obrázek" : g.list.length < 5 ? "obrázky" : "obrázků", g.list.length === 1 ? "picture" : "pictures")}</span>
          </div>
          <div className="gv-grid">
            {g.list.map((p) => (
              <div key={`${p.section}/${p.index}`} className={`gv-tile${noAlt(p) ? " missing" : ""}`}>
                <button type="button" className="gv-pic bg-pic" onClick={() => onOpenPage?.(p.page)} title={t("Otevřít stránku s obrázkem", "Open the page with the picture")}>
                  <Pic src={p.src} img={img} alt={p.alt} />
                  {noAlt(p) && <span className="ans-badge bg-warn" title={t("Obrázek nemá popisek (alt)", "The picture has no alt text")}><Ico name="alert" />{t("bez alt", "no alt")}</span>}
                </button>
                <div className="gv-name">
                  <b title={p.alt ?? ""}>{noAlt(p) ? <span className="mute">{t("(bez popisku)", "(no alt text)")}</span> : p.alt}</b>
                  <small className="mute" title={p.src}>{codeOf(p.src) ?? fileOf(p.src)} · {p.tag}</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
