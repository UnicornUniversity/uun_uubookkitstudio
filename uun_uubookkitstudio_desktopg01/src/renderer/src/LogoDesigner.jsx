// The designer of the book logo (tab Graphics): the design (bookLogoDesign.mjs, kept in .studio/logo of the book) drawn live in all six
// formats uuBookKit keeps (logoDraw.js). The author saves the pictures to the folder of the book or uploads them to uuBookKit; the agent
// can change the design too (logo_set), the window follows "logo:changed".
import React from "react";
import { useState, useEffect, useRef, useCallback } from "uu5g05";
import { call, on, lsiText } from "./api.js";
import { Ico, Confirm, useToast } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { TYPES, drawLogo, loadImages, fontsReady, renderAll } from "./logoDraw.js";
import css from "./logoDesigner.css?inline";

// the window is built as a library (no CSS file is linked): the styles of the designer go in once as a <style> of their own
if (typeof document !== "undefined" && !document.getElementById("ld-style")) {
  const el = document.createElement("style"); el.id = "ld-style"; el.textContent = css; document.head.appendChild(el);
}

const COLORS = ["green", "blue", "blueMD", "orange", "pink", "purple", "grey", "steel", "gold", "brown"];
const COLOR_HEX = { blue: ["#00216B", "#025BB8"], blueMD: ["#1975d2", "#2194f3"], green: ["#006279", "#00B3C8"], orange: ["#B85400", "#E47600"], pink: ["#79003B", "#C80077"], purple: ["#4A148C", "#6A1B9A"], grey: ["#8c8c8c", "#b0b0b0"], steel: ["#2a2f31", "#647c8a"], gold: ["#8A5F00", "#B98200"], brown: ["#7F2825", "#9D4936"] };
const MOTIFS = [["hexagons", t("Šestiúhelníky", "Hexagons")], ["circles", t("Kruhy", "Circles")], ["waves", t("Vlny", "Waves")], ["dots", t("Tečky", "Dots")], ["none", t("Bez motivu", "None")]];
const LABEL = { "16x9": "16:9", "3x2": "3:2", "4x3": "4:3", "2x3": "2:3", "10x1": "10:1", "1x10": "1:10" };

const textOf = (v, l) => (v && typeof v === "object" ? String(v[l] ?? "").trim() : "");
const usedLsi = (v) => v && typeof v === "object" && Object.values(v).some((x) => String(x ?? "").trim());
const FIELD = { title: t("název", "title"), subtitle: t("podtitul", "subtitle"), author: t("autor", "author"), badge: t("štítek", "badge") };
/** One logo per language: what the logo of each language lacks (else it shows the text of another language), as bookLogoDesign.missingTexts. */
export function missingTexts(d, languages) {
  const out = {};
  for (const l of languages) {
    const miss = [];
    if (!textOf(d?.title, l)) miss.push("title");
    if (d?.style === "plus4u") for (const k of ["subtitle", "author"]) if (usedLsi(d?.[k]) && !textOf(d[k], l)) miss.push(k);
    if (d?.style !== "plus4u" && usedLsi(d?.badge) && !textOf(d.badge, l)) miss.push("badge");
    if (miss.length) out[l] = miss;
  }
  return out;
}

/** One format of the logo drawn into the page (a canvas scaled by CSS). */
function Preview({ type, design, images, lang, fontsOk, big = false }) {
  const box = useRef(null);
  useEffect(() => {
    if (!box.current || !design || !fontsOk) return;
    const c = drawLogo(type, design, images, lang);
    if (big) c.style.width = "100%"; else c.style.width = `${Math.round(c.width * 0.2)}px`; // the small ones: one scale, as their real sizes compare
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", t(`Logo ${LABEL[type]}`, `Logo ${LABEL[type]}`));
    box.current.replaceChildren(c);
  }, [type, design, images, lang, fontsOk, big]);
  return <figure className={`ld-prev ld-${type}${big ? " ld-big" : ""}`}><div ref={box} className="ld-canvas" /><figcaption>{LABEL[type]}</figcaption></figure>;
}

const TAKES = () => [["colors", t("Barvy", "Colours")], ["style", t("Styl", "Style")], ["motif", t("Motiv", "Motif")], ["icon", t("Obrázek", "Picture")]];

/** The model logos (all books): from a file, a pasted picture (⌘V), a course of uuCourseKit Studio or another book. A click opens what
 *  to take from it; "Combine" builds the logo from what each model gives. The agent follows them when it designs the logo. */
function ModelStrip({ dir, models, busy, run, take }) {
  const [menu, setMenu] = useState(null); // { courses, books }
  const [open, setOpen] = useState(null); // the id of the model with its panel
  const paste = (e) => {
    const f = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"))?.getAsFile();
    if (!f) return;
    e.preventDefault();
    const r = new FileReader();
    r.onload = () => run(() => call("logo:modelAddPicture", String(r.result).split(",")[1], t("Vložený vzor", "Pasted model")));
    r.readAsDataURL(f);
  };
  const openMenu = async () => {
    if (menu) return setMenu(null);
    const [courses, books] = await Promise.all([call("logo:modelCourses").catch(() => []), call("logo:modelBooks", dir).catch(() => [])]);
    setMenu({ courses: courses.filter((c) => !models.some((m) => m.source?.course === c.course)), books: books.filter((b) => !models.some((m) => m.source?.book === b.book)) });
  };
  const pick = (fn) => { setMenu(null); run(fn); };
  const cur = models.find((m) => m.id === open);
  const setTake = (m, k) => run(() => call("logo:modelUpdate", m.id, { take: m.take.includes(k) ? m.take.filter((x) => x !== k) : [...m.take, k] }));
  return (
    <div className="ld-models-wrap">
      <div className="ld-models" tabIndex={0} onPaste={paste} title={t("Vzor vložíte i schránkou: klikněte sem a stiskněte ⌘V", "Paste a model too: click here and press ⌘V")}>
        {models.map((m) => (
          <span key={m.id} className="ld-model-w">
            <button type="button" className={`ld-model${open === m.id ? " on" : ""}`} disabled={busy} title={`${m.name}${m.note ? ` — ${m.note}` : ""}\n${t("Klikem nastavíte, co z něj převzít", "Click to choose what to take from it")}`} aria-expanded={open === m.id} onClick={() => setOpen(open === m.id ? null : m.id)}>
              {m.thumb ? <img src={m.thumb} alt={m.name} /> : <Ico name="layers" />}
              {m.colors?.length > 0 && <span className="ld-model-cs">{m.colors.slice(0, 4).map((c) => <i key={c} style={{ background: c }} />)}</span>}
              <span className="ld-model-tk">{TAKES().filter(([k]) => m.take.includes(k)).map(([, l]) => l).join(" · ")}</span>
            </button>
            <button type="button" className="ld-model-x" disabled={busy} title={t("Odebrat vzor", "Remove the model")} aria-label={t(`Odebrat vzor ${m.name}`, `Remove the model ${m.name}`)} onClick={() => { if (open === m.id) setOpen(null); run(() => call("logo:modelRemove", m.id)); }}><Ico name="cross" /></button>
          </span>
        ))}
        <span className="ld-model-add">
          <button type="button" disabled={busy} onClick={openMenu} aria-haspopup="menu" aria-expanded={!!menu}><Ico name="plus" />{models.length ? "" : t("Přidat vzor", "Add a model")}</button>
          {menu && <span className="ld-menu" role="menu" onMouseLeave={() => setMenu(null)}>
            <button type="button" role="menuitem" onClick={() => pick(() => call("logo:modelPick"))}><Ico name="upload" />{t("Obrázek ze souboru…", "A picture from a file…")}</button>
            {menu.books.length > 0 && <span className="ld-menu-h">{t("Logo jiné knihy", "The logo of another book")}</span>}
            {menu.books.map((b) => <button key={b.book} type="button" role="menuitem" onClick={() => pick(() => call("logo:modelAddBook", dir, b.book))}><Ico name="book" />{b.name}</button>)}
            {menu.courses.length > 0 && <span className="ld-menu-h">{t("Logo kurzu z uuCourseKit Studia", "A course logo from uuCourseKit Studio")}</span>}
            {menu.courses.map((c) => <button key={c.course} type="button" role="menuitem" onClick={() => pick(() => call("logo:modelAddCourse", c.course))}><Ico name="layers" />{c.name}</button>)}
          </span>}
        </span>
        {models.length > 1 && <button type="button" className="ld-combine" disabled={busy} title={t("Poskládat logo ze všech vzorů: z každého to, co je u něj zaškrtnuté (pozdější vyhrává)", "Build the logo from all models: of each what is ticked (a later one wins)")} onClick={() => take(models.map((m) => m.id))}><Ico name="sparkle" />{t("Zkombinovat", "Combine")}</button>}
        {!models.length && <span className="mute ld-models-hint">{t("obrázek, snímek (⌘V), logo knihy nebo kurzu; i přes chat", "a picture, a screenshot (⌘V), a book or course logo; the chat too")}</span>}
      </div>
      {cur && <div className="ld-model-panel">
        <div className="ld-row"><b className="grow">{cur.name}</b><button type="button" className="icon" aria-label={t("Zavřít", "Close")} onClick={() => setOpen(null)}><Ico name="cross" /></button></div>
        <div className="ld-row ld-takes" role="group" aria-label={t("Co převzít", "What to take")}>
          <span className="ld-lbl">{t("Převzít", "Take")}</span>
          {TAKES().map(([k, label]) => <button key={k} type="button" className={`ld-take${cur.take.includes(k) ? " on" : ""}`} aria-pressed={cur.take.includes(k)} disabled={busy} onClick={() => setTake(cur, k)}>{label}</button>)}
        </div>
        <NoteField key={cur.id} value={cur.note} onSave={(note) => run(() => call("logo:modelUpdate", cur.id, { note }))} />
        <div className="ld-row">
          <button type="button" className="primary" disabled={busy || !cur.take.length} onClick={() => take([cur.id])}>{t("Převzít do loga", "Take into the logo")}</button>
          <span className="grow" />
          <button type="button" disabled={busy} onClick={() => { setOpen(null); run(() => call("logo:modelRemove", cur.id)); }}><Ico name="trash" />{t("Odebrat vzor", "Remove the model")}</button>
        </div>
      </div>}
    </div>
  );
}

function NoteField({ value, onSave }) {
  const [v, setV] = useState(value ?? "");
  return <textarea className="ld-model-note" rows={2} value={v} placeholder={t("Poznámka pro agenta: co se vám na vzoru líbí", "A note for the agent: what you like about the model")} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v.trim() !== (value ?? "").trim()) onSave(v.trim()); }} />;
}

/** What the logo took from which model, for a short message. */
function appliedText(from = {}) {
  const parts = TAKES().filter(([k]) => from[k]).map(([k, l]) => `${l}: ${from[k]}`);
  return parts.length ? t(`Převzato — ${parts.join(" · ")}`, `Taken — ${parts.join(" · ")}`) : t("Ze vzorů nebylo co převzít: u vzoru zaškrtněte, co z něj vzít.", "Nothing to take from the models: tick what to take from a model.");
}

/** A text field that writes the design when it loses focus or after a short pause (not on every key). */
function Field({ label, value, onSave, placeholder, multiline, maxLength }) {
  const [v, setV] = useState(value ?? "");
  const timer = useRef(null);
  useEffect(() => setV(value ?? ""), [value]);
  const change = (x) => { setV(x); clearTimeout(timer.current); timer.current = setTimeout(() => onSave(x), 500); };
  const El = multiline ? "textarea" : "input";
  return (
    <label className="ld-field"><span>{label}</span>
      <El value={v} placeholder={placeholder} maxLength={maxLength} rows={multiline ? 2 : undefined} onChange={(e) => change(e.target.value)} onBlur={() => { clearTimeout(timer.current); if (v !== (value ?? "")) onSave(v); }} />
    </label>
  );
}

export default function LogoDesigner({ dir, book, lang, canPublish, onAsk, onClose }) {
  const toast = useToast();
  const [design, setDesign] = useState(null);
  const [images, setImages] = useState({});
  const [fontsOk, setFontsOk] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [showGen, setShowGen] = useState(false);
  const [genForLang, setGenForLang] = useState(false);
  const languages = book?.book?.languages?.length ? book.book.languages : [book?.book?.primaryLanguage ?? lang ?? "en"];
  const [lng, setLng] = useState(languages.includes(lang) ? lang : languages[0]);
  const importInput = useRef(null);
  const [models, setModels] = useState([]);
  const loadModels = useCallback(() => { call("logo:models").then(setModels, () => {}); }, []);
  useEffect(() => { loadModels(); return on("logo:models", loadModels); }, [loadModels]);

  const take = useCallback((d) => { if (d) setDesign(d); }, []);
  const load = useCallback(() => call("logo:design", dir).then(take, (e) => setErr(e.message)), [dir, take]);
  useEffect(() => { load(); fontsReady().then(() => setFontsOk(true)); return on("logo:changed", (e) => { if (e.dir === dir) load(); }); }, [load]);
  useEffect(() => { let live = true; loadImages(design).then((i) => live && setImages(i)); return () => { live = false; }; }, [design?.pictureUrl, design?.companyUrl, JSON.stringify(design?.pictures ?? {})]);

  const run = async (what, fn) => {
    setBusy(what); setErr("");
    try { return await fn(); } catch (e) { setErr(e.message); return null; } finally { setBusy(""); }
  };
  const set = (patch) => { setDesign((d) => ({ ...d, ...patch })); return run("set", () => call("logo:set", dir, patch).then(take)); };
  const setLsi = (key, v) => set({ [key]: { ...(design?.[key] ?? {}), [lng]: v } });
  // the badge: one text for all languages until the author gives this language its own
  const setBadge = (v) => (badgePerLang ? set({ badge: { ...(typeof design.badge === "object" ? design.badge : Object.fromEntries(languages.map((l) => [l, design.badge ?? ""]))), [lng]: v } }) : set({ badge: v }));
  const pick = (role, l = null) => run(role, () => call("logo:pickPicture", dir, role, l).then(take));
  const removePic = (role, l = null) => run(role, () => call("logo:removePicture", dir, role, l).then(take));
  const generate = () => run("generate", async () => {
    const r = await call("logo:generatePicture", dir, { prompt: `${prompt.trim() || lsiText(design?.title, lng)}. A simple flat line icon, white strokes on a transparent background, no text, no frame.`, lang: genForLang ? lng : null });
    if (r?.message) setErr(r.message); else { take(r); setShowGen(false); }
  });
  const importFile = async (file) => {
    if (!file) return;
    await run("import", async () => take(await call("logo:import", dir, await file.text())));
    if (importInput.current) importInput.current.value = "";
  };
  const rendered = () => renderAll(design, languages);
  const save = () => run("save", async () => { await call("logo:save", dir, await rendered()); toast(t("Loga jsou uložená ve složce knihy (logo/).", "The logos are saved in the folder of the book (logo/).")); });
  const upload = () => run("upload", async () => {
    setConfirm(false);
    const r = await call("logo:upload", dir, await rendered());
    toast(t(`Nahráno do uuBookKit: ${r.uploaded.length} obrázků.`, `Uploaded to uuBookKit: ${r.uploaded.length} pictures.`));
  });
  // what the author wants from the models, in their words (kept per book until they change it)
  const [wish, setWish] = useState(() => { try { return localStorage.getItem(`ld-wish:${dir}`) ?? ""; } catch { return ""; } });
  const keepWish = (v) => { setWish(v); try { localStorage.setItem(`ld-wish:${dir}`, v); } catch { /* full */ } };
  const askAgent = () => onAsk?.(`${wish.trim() ? `${wish.trim()}\n\n` : ""}Design the logo of this book with logo_get and logo_set. First call logo_models and look at the model logos (Read their pictures): follow their style (colours, gradient, style, motif, badge, kind of icon) and their notes${models.length ? "" : " (there are none yet: pick a fitting style yourself)"}. Read the book (its name, topic and the outline), write a short title for each language of the book (${languages.join(", ")}) that fits in at most 3 lines${languages.length > 1 ? " — one logo per language: every text of the logo (title, subtitle, author, badge) in every language, in the words of that language" : ""}, and generate a simple line picture that stands for the topic (logo_set with picture {prompt}). Keep the company logo as it is.${wish.trim() ? " What the author wrote above wins over the models and over these steps." : ""} Say what you chose and why; the author looks at the result in Graphics and uploads it.`);

  if (!design) return <div className="cv-card ld"><p className="mute">{err || t("Načítám návrh loga…", "Loading the logo design…")}</p></div>;
  const plus4u = design.style === "plus4u";
  const multi = languages.length > 1;
  const missing = multi ? missingTexts(design, languages) : {};
  const missingLine = Object.entries(missing).map(([l, k]) => `${l}: ${k.map((x) => FIELD[x]).join(", ")}`).join("; ");
  const badgePerLang = multi && design.badge && typeof design.badge === "object";
  const ownPicture = Boolean(design.pictures?.[lng]);
  const isHex = /^#/.test(design.color);

  return (
    <div className="cv-card ld">
      <div className="ld-head">
        <b>{t("Logo knihy", "Book logo")}</b>
        <span className="grow" />
        {multi && <span className="seg" role="group" aria-label={t("Logo jazyka", "Logo of the language")}>{languages.map((l) => <button key={l} type="button" className={l === lng ? "on" : ""} onClick={() => setLng(l)} title={missing[l] ? t(`Logu v jazyce ${l} chybí: ${missing[l].map((x) => FIELD[x]).join(", ")}`, `The logo in ${l} lacks: ${missing[l].map((x) => FIELD[x]).join(", ")}`) : t(`Logo v jazyce ${l}`, `The logo in ${l}`)}>{l}{missing[l] && <span className="ld-miss" aria-label={t("chybí text", "text missing")}>!</span>}</button>)}</span>}
        <button type="button" className="icon" aria-label={t("Zavřít", "Close")} title={t("Zavřít", "Close")} onClick={onClose}><Ico name="cross" /></button>
      </div>
      {multi && <p className="mute ld-note ld-langs">{missingLine
        ? <><b className="warn-t">{t("Každý jazyk má své logo.", "Each language has its own logo.")}</b> {t(`Doplňte: ${missingLine}. Jinak by logo ukázalo text jiného jazyka.`, `Fill in: ${missingLine}. Otherwise the logo would show the text of another language.`)}</>
        : t(`Každý jazyk má své logo (${languages.join(", ")}): texty, štítek i obrázek můžete mít pro každý jazyk jiné.`, `Each language has its own logo (${languages.join(", ")}): the texts, the badge and the picture may differ per language.`)}</p>}
      <div className="ld-body">
        <div className="ld-stage">
          <Preview type="16x9" design={design} images={images} lang={lng} fontsOk={fontsOk} big />
          <div className="ld-others">{TYPES.filter((x) => x !== "16x9").map((tp) => <Preview key={tp} type={tp} design={design} images={images} lang={lng} fontsOk={fontsOk} />)}</div>
        </div>

        <div className="ld-form">
          <section className="ld-sec">
            <h4>{t("Vzory", "Models")}<span className="mute">{t("pro všechny knihy", "for all books")}</span></h4>
            <ModelStrip dir={dir} models={models} busy={!!busy} run={(fn) => run("model", fn)} take={(ids) => run("model", async () => { const r = await call("logo:modelApply", dir, ids); take(r); toast(appliedText(r?.applied)); })} />
            {onAsk && <textarea className="ld-wish" rows={2} value={wish} onChange={(e) => keepWish(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); askAgent(); } }} placeholder={models.length > 1 ? t("Co zkombinovat, např. „barvy z Backend Systems, anténa a přechod z kurzu Wireless, štítek BOOK“", "What to combine, e.g. “the colours of Backend Systems, the antenna and the gradient of the Wireless course, badge BOOK”") : t("Co od loga chcete, např. „tmavě modrá, jednoduchá ikona antény, štítek BOOK“", "What you want from the logo, e.g. “dark blue, a simple antenna icon, badge BOOK”")} aria-label={t("Zadání pro agenta", "Brief for the agent")} />}
            {onAsk && <button type="button" className="primary ld-agent" onClick={askAgent}><Ico name="sparkle" />{models.length ? t("Navrhnout agentem podle vzorů", "Design with the agent after the models") : t("Navrhnout agentem", "Design with the agent")}</button>}
          </section>

          <section className="ld-sec">
            <h4>{t("Text", "Text")}</h4>
            <Field label={t(`Název (${lng})`, `Title (${lng})`)} value={design.title?.[lng]} onSave={(v) => setLsi("title", v)} multiline placeholder={lsiText(book?.book?.name, lng)} />
            {plus4u
              ? <Field label={t(`Podtitul (${lng})`, `Subtitle (${lng})`)} value={design.subtitle?.[lng]} onSave={(v) => setLsi("subtitle", v)} placeholder="uuBookKit" />
              : <>
                <Field key={`badge-${badgePerLang ? lng : "all"}`} label={badgePerLang ? t(`Štítek (${lng})`, `Badge (${lng})`) : t("Štítek", "Badge")} value={badgePerLang ? design.badge?.[lng] : typeof design.badge === "string" ? design.badge : textOf(design.badge, lng)} onSave={setBadge} placeholder="BOOK" maxLength={16} />
                {multi && <label className="ld-check"><input type="checkbox" checked={!!badgePerLang} onChange={(e) => set({ badge: e.target.checked ? Object.fromEntries(languages.map((l) => [l, typeof design.badge === "string" ? design.badge : ""])) : textOf(design.badge, lng) || "BOOK" })} />{t("Štítek podle jazyka (např. BOOK / KNIHA)", "Badge per language (e.g. BOOK / KNIHA)")}</label>}
              </>}
          </section>

          <section className="ld-sec">
            <h4>{t("Vzhled", "Look")}</h4>
            <div className="ld-row">
              <span className="seg">
                <button type="button" className={!plus4u ? "on" : ""} onClick={() => set({ style: "book" })} title={t("Jako loga knih Unicorn: barva, motiv, obrázek, logo společnosti, štítek", "As the Unicorn book logos: colour, motif, picture, company logo, badge")}>{t("Kniha", "Book")}</button>
                <button type="button" className={plus4u ? "on" : ""} onClick={() => set({ style: "plus4u" })} title={t("Jako editor log Plus4U a loga kurzů: přechod barvy, podtitul, ikona", "As the Plus4U logo editor and course logos: gradient, subtitle, icon")}>Plus4U</button>
              </span>
              {!plus4u && <select className="ld-motif" value={design.motif} aria-label={t("Motiv pozadí", "Background motif")} onChange={(e) => set({ motif: e.target.value })}>{MOTIFS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>}
            </div>
            <div className="ld-row ld-colors" role="group" aria-label={t("Barva", "Colour")}>
              {COLORS.map((c) => <button key={c} type="button" className={`ld-sw${design.color === c ? " on" : ""}`} title={c} aria-label={c} aria-pressed={design.color === c} style={{ background: `linear-gradient(135deg, ${COLOR_HEX[c][0]}, ${COLOR_HEX[c][1]})` }} onClick={() => set({ color: c, color2: null })} />)}
              <label className={`ld-sw ld-custom${isHex ? " on" : ""}`} title={t("Vlastní barva", "Custom colour")} style={isHex ? { background: design.color2 ? `linear-gradient(135deg, ${design.color}, ${design.color2})` : design.color } : undefined}>
                <input type="color" value={isHex ? design.color : design.colors?.light ?? "#00b3c8"} onChange={(e) => set({ color: e.target.value })} aria-label={t("Vlastní barva", "Custom colour")} />
              </label>
            </div>
          </section>

          <section className="ld-sec">
            <h4>{plus4u ? t("Ikona", "Icon") : t("Obrázek", "Picture")}</h4>
            <div className="ld-pic">
              <span className="ld-pic-box" style={{ background: design.colors?.light ? `linear-gradient(135deg, ${design.colors.dark ?? design.colors.light}, ${design.colors.light})` : undefined }}>{design.pictureUrl ? <img src={design.pictureUrl} alt="" /> : <Ico name="layers" />}</span>
              <button type="button" disabled={!!busy} onClick={() => pick("picture")}><Ico name="upload" />{design.picture ? t("Změnit", "Change") : t("Nahrát", "Upload")}</button>
              <button type="button" disabled={!!busy} onClick={() => { setGenForLang(false); setShowGen((s) => !s); }}><Ico name="sparkle" />{t("Vygenerovat", "Generate")}</button>
              {design.picture && <button type="button" className="icon" disabled={!!busy} title={t("Odebrat", "Remove")} aria-label={t("Odebrat obrázek", "Remove the picture")} onClick={() => removePic("picture")}><Ico name="trash" /></button>}
            </div>
            {multi && <div className="ld-pic">
              <span className="ld-pic-box" style={{ background: design.colors?.light ? `linear-gradient(135deg, ${design.colors.dark ?? design.colors.light}, ${design.colors.light})` : undefined }}>{ownPicture ? <img src={design.pictureUrls?.[lng]} alt="" /> : <span className="mute">{lng}</span>}</span>
              <span className="mute grow">{ownPicture ? t(`Vlastní obrázek loga v jazyce ${lng}`, `Own picture of the logo in ${lng}`) : t(`Jazyk ${lng} má společný obrázek. Vlastní dejte, když obrázek obsahuje slova.`, `${lng} uses the common picture. Give it its own when the picture has words in it.`)}</span>
              <button type="button" disabled={!!busy} onClick={() => pick("picture", lng)} title={t(`Obrázek jen pro logo v jazyce ${lng}`, `A picture for the logo in ${lng} only`)}><Ico name="upload" />{ownPicture ? t("Změnit", "Change") : t("Nahrát", "Upload")}</button>
              <button type="button" disabled={!!busy} onClick={() => { setGenForLang(true); setShowGen(true); }} title={t(`Vygenerovat obrázek jen pro logo v jazyce ${lng}`, `Generate a picture for the logo in ${lng} only`)}><Ico name="sparkle" />{t("Vygenerovat", "Generate")}</button>
              {ownPicture && <button type="button" className="icon" disabled={!!busy} title={t("Použít společný obrázek", "Use the common picture")} aria-label={t(`Odebrat obrázek jazyka ${lng}`, `Remove the picture of ${lng}`)} onClick={() => removePic("picture", lng)}><Ico name="trash" /></button>}
            </div>}
            {showGen && <div className="ld-gen">
              <input autoFocus value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={genForLang ? t(`Obrázek pro logo v jazyce ${lng}: co má znázorňovat`, `The picture for the logo in ${lng}: what it shows`) : t("Co má obrázek znázorňovat (např. anténa a vlny)", "What the picture shows (e.g. an antenna and waves)")} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); generate(); } }} />
              <button type="button" className="primary" disabled={!!busy} onClick={generate}>{busy === "generate" ? t("Generuji…", "Generating…") : t("Vygenerovat", "Generate")}</button>
            </div>}
          </section>

          <details className="ld-more">
            <summary>{t("Další nastavení", "More settings")}</summary>
            <div className="ld-more-body">
              {design.picture && <label className="ld-check"><input type="checkbox" checked={design.pictureTint !== "none"} onChange={(e) => set({ pictureTint: e.target.checked ? "white" : "none" })} />{t("Obrázek bíle", "Picture in white")}</label>}
              {plus4u && <div className="ld-two">
                <Field label={t("Generace", "Generation")} value={design.generation} onSave={(v) => set({ generation: v.replace(/\D/g, "").slice(0, 2) })} placeholder="01" maxLength={2} />
                <Field label={t(`Autor (${lng}, jen 2:3)`, `Author (${lng}, 2:3 only)`)} value={design.author?.[lng]} onSave={(v) => setLsi("author", v)} />
              </div>}
              <div className="ld-row">
                <span className="ld-lbl">{t("Logo společnosti", "Company logo")}</span>
                <button type="button" disabled={!!busy} onClick={() => pick("company")}><Ico name="upload" />{design.company ? t("Změnit", "Change") : t("Nahrát", "Upload")}</button>
                {design.company && <button type="button" className="icon" disabled={!!busy} title={t("Odebrat", "Remove")} aria-label={t("Odebrat logo společnosti", "Remove the company logo")} onClick={() => removePic("company")}><Ico name="trash" /></button>}
              </div>
              <p className="mute ld-note">{t("Logo společnosti si Studio pamatuje i pro další knihy.", "Studio remembers the company logo for other books too.")}</p>
              <div className="ld-row">
                <button type="button" disabled={!!busy} onClick={() => importInput.current?.click()} title={t("Soubor s nastavením z editoru log Plus4U (Export settings)", "The settings file from the Plus4U logo editor (Export settings)")}>{t("Načíst nastavení Plus4U…", "Import Plus4U settings…")}</button>
                <input ref={importInput} type="file" accept=".json,application/json" hidden onChange={(e) => importFile(e.target.files?.[0])} />
              </div>
            </div>
          </details>
        </div>
      </div>
      <div className="ld-foot">
        <p id="ld-err" className="mute" role="status">{err}</p>
        <span className="grow" />
        <button type="button" disabled={!!busy} onClick={save}>{busy === "save" ? t("Ukládám…", "Saving…") : t("Uložit obrázky", "Save pictures")}</button>
        {canPublish && <button type="button" className="primary" disabled={!!busy} onClick={() => setConfirm(true)}>{busy === "upload" ? t("Nahrávám…", "Uploading…") : t("Nahrát do uuBookKit", "Upload to uuBookKit")}</button>}
      </div>
      {confirm && <Confirm
        title={t("Nahrát logo do uuBookKit", "Upload the logo to uuBookKit")}
        detail={t(`Do knihy se nahraje ${TYPES.length * languages.length} obrázků (${TYPES.length} formátů × ${languages.join(", ")}) a nahradí její současné logo. Kdo knihu otevře, uvidí nové logo hned.`, `${TYPES.length * languages.length} pictures (${TYPES.length} formats × ${languages.join(", ")}) go to the book and replace its current logo. Whoever opens the book sees the new logo at once.`) + (missingLine ? t(` Pozor, některým jazykům chybí vlastní text (${missingLine}): jejich logo ukáže text jiného jazyka.`, ` Note: some languages lack their own text (${missingLine}): their logo shows the text of another language.`) : "")}
        okText={t("Nahrát", "Upload")}
        onOk={upload}
        onCancel={() => setConfirm(false)}
      />}
    </div>
  );
}
