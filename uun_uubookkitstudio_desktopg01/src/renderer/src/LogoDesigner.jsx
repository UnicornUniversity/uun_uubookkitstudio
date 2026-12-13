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

/** One format of the logo drawn into the page (a canvas scaled by CSS). */
function Preview({ type, design, images, lang, fontsOk }) {
  const box = useRef(null);
  useEffect(() => {
    if (!box.current || !design || !fontsOk) return;
    const c = drawLogo(type, design, images, lang);
    c.style.width = `${Math.round(c.width * 0.36)}px`; // one scale for all formats, as their real sizes compare
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", t(`Logo ${LABEL[type]}`, `Logo ${LABEL[type]}`));
    box.current.replaceChildren(c);
  }, [type, design, images, lang, fontsOk]);
  return <figure className={`ld-prev ld-${type}`}><div ref={box} className="ld-canvas" /><figcaption>{LABEL[type]}</figcaption></figure>;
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
  const languages = book?.book?.languages?.length ? book.book.languages : [book?.book?.primaryLanguage ?? lang ?? "en"];
  const [lng, setLng] = useState(languages.includes(lang) ? lang : languages[0]);
  const importInput = useRef(null);

  const take = useCallback((d) => { if (d) setDesign(d); }, []);
  const load = useCallback(() => call("logo:design", dir).then(take, (e) => setErr(e.message)), [dir, take]);
  useEffect(() => { load(); fontsReady().then(() => setFontsOk(true)); return on("logo:changed", (e) => { if (e.dir === dir) load(); }); }, [load]);
  useEffect(() => { let live = true; loadImages(design).then((i) => live && setImages(i)); return () => { live = false; }; }, [design?.pictureUrl, design?.companyUrl]);

  const run = async (what, fn) => {
    setBusy(what); setErr("");
    try { return await fn(); } catch (e) { setErr(e.message); return null; } finally { setBusy(""); }
  };
  const set = (patch) => { setDesign((d) => ({ ...d, ...patch })); return run("set", () => call("logo:set", dir, patch).then(take)); };
  const setLsi = (key, v) => set({ [key]: { ...(design?.[key] ?? {}), [lng]: v } });
  const pick = (role) => run(role, () => call("logo:pickPicture", dir, role).then(take));
  const removePic = (role) => run(role, () => call("logo:removePicture", dir, role).then(take));
  const generate = () => run("generate", async () => {
    const r = await call("logo:generatePicture", dir, { prompt: `${prompt.trim() || lsiText(design?.title, lng)}. A simple flat line icon, white strokes on a transparent background, no text, no frame.` });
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
  const askAgent = () => onAsk?.(`Design the logo of this book with logo_get and logo_set: read the book (its name, topic and the outline), pick a fitting style, type colour, motif and badge, write a short title for each language of the book (${languages.join(", ")}) that fits in at most 3 lines, and generate a simple line picture that stands for the topic (logo_set with picture {prompt}). Keep the company logo as it is. Say what you chose and why; the author looks at the result in Graphics and uploads it.`);

  if (!design) return <div className="cv-card ld"><p className="mute">{err || t("Načítám návrh loga…", "Loading the logo design…")}</p></div>;
  const plus4u = design.style === "plus4u";
  const isHex = /^#/.test(design.color);

  return (
    <div className="cv-card ld">
      <div className="gv-head ld-head">
        <b>{t("Návrh loga knihy", "Book logo design")}</b>
        <span className="grow" />
        {languages.length > 1 && <span className="seg" role="group" aria-label={t("Jazyk textů loga", "Language of the logo texts")}>{languages.map((l) => <button key={l} type="button" className={l === lng ? "on" : ""} onClick={() => setLng(l)}>{l}</button>)}</span>}
        <button type="button" onClick={onClose}>{t("Zavřít", "Close")}</button>
      </div>
      <div className="ld-body">
        <div className="ld-form">
          <div className="ld-row">
            <span className="ld-lbl">{t("Styl", "Style")}</span>
            <span className="seg">
              <button type="button" className={!plus4u ? "on" : ""} onClick={() => set({ style: "book" })} title={t("Jako loga knih Unicorn: barva, motiv, obrázek, logo společnosti, štítek", "As the Unicorn book logos: colour, motif, picture, company logo, badge")}>{t("Kniha", "Book")}</button>
              <button type="button" className={plus4u ? "on" : ""} onClick={() => set({ style: "plus4u" })} title={t("Jako editor log Plus4U: přechod typové barvy, podtitul, generace, ikona", "As the Plus4U logo editor: gradient of the type colour, subtitle, generation, icon")}>Plus4U</button>
            </span>
          </div>
          <Field label={t(`Název (${lng})`, `Title (${lng})`)} value={design.title?.[lng]} onSave={(v) => setLsi("title", v)} multiline placeholder={lsiText(book?.book?.name, lng)} />
          {plus4u ? <>
            <Field label={t(`Podtitul (${lng})`, `Subtitle (${lng})`)} value={design.subtitle?.[lng]} onSave={(v) => setLsi("subtitle", v)} placeholder="uuBookKit" />
            <div className="ld-two">
              <Field label={t("Generace", "Generation")} value={design.generation} onSave={(v) => set({ generation: v.replace(/\D/g, "").slice(0, 2) })} placeholder="01" maxLength={2} />
              <Field label={t(`Autor (${lng}, jen 2:3)`, `Author (${lng}, 2:3 only)`)} value={design.author?.[lng]} onSave={(v) => setLsi("author", v)} />
            </div>
          </> : <>
            <Field label={t("Štítek", "Badge")} value={design.badge} onSave={(v) => set({ badge: v })} placeholder="BOOK" maxLength={16} />
            <div className="ld-row">
              <span className="ld-lbl">{t("Motiv pozadí", "Background motif")}</span>
              <span className="seg ld-wrap">{MOTIFS.map(([k, label]) => <button key={k} type="button" className={design.motif === k ? "on" : ""} onClick={() => set({ motif: k })}>{label}</button>)}</span>
            </div>
          </>}
          <div className="ld-row ld-colors" role="group" aria-label={t("Typová barva", "Type colour")}>
            <span className="ld-lbl">{t("Barva", "Colour")}</span>
            {COLORS.map((c) => <button key={c} type="button" className={`ld-sw${design.color === c ? " on" : ""}`} title={c} aria-label={c} aria-pressed={design.color === c} style={{ background: `linear-gradient(135deg, ${COLOR_HEX[c][0]}, ${COLOR_HEX[c][1]})` }} onClick={() => set({ color: c })} />)}
            <label className={`ld-sw ld-custom${isHex ? " on" : ""}`} title={t("Vlastní barva", "Custom colour")}>
              <input type="color" value={isHex ? design.color : design.colors?.light ?? "#00b3c8"} onChange={(e) => set({ color: e.target.value })} aria-label={t("Vlastní barva", "Custom colour")} />
            </label>
          </div>

          <div className="ld-row ld-pics">
            <span className="ld-lbl">{plus4u ? t("Ikona", "Icon") : t("Obrázek", "Picture")}</span>
            <button type="button" disabled={!!busy} onClick={() => pick("picture")}><Ico name="upload" />{design.picture ? t("Změnit…", "Change…") : t("Nahrát…", "Upload…")}</button>
            <button type="button" disabled={!!busy} onClick={() => setShowGen((s) => !s)}><Ico name="sparkle" />{t("Vygenerovat", "Generate")}</button>
            {design.picture && <button type="button" disabled={!!busy} onClick={() => removePic("picture")}>{t("Odebrat", "Remove")}</button>}
            {design.picture && <label className="ld-check"><input type="checkbox" checked={design.pictureTint !== "none"} onChange={(e) => set({ pictureTint: e.target.checked ? "white" : "none" })} />{t("bíle", "white")}</label>}
          </div>
          {showGen && <div className="ld-gen">
            <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={t("Co má obrázek znázorňovat (např. server a databáze)", "What the picture shows (e.g. a server and a database)")} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); generate(); } }} />
            <button type="button" className="primary" disabled={!!busy} onClick={generate}>{busy === "generate" ? t("Generuji…", "Generating…") : t("Vygenerovat", "Generate")}</button>
          </div>}
          <div className="ld-row ld-pics">
            <span className="ld-lbl">{t("Logo společnosti", "Company logo")}</span>
            <button type="button" disabled={!!busy} onClick={() => pick("company")}><Ico name="upload" />{design.company ? t("Změnit…", "Change…") : t("Nahrát…", "Upload…")}</button>
            {design.company && <button type="button" disabled={!!busy} onClick={() => removePic("company")}>{t("Odebrat", "Remove")}</button>}
          </div>
          <p className="mute ld-note">{t("Logo společnosti si Studio pamatuje i pro další knihy.", "Studio remembers the company logo for other books too.")}</p>
          <div className="ld-row">
            <button type="button" disabled={!!busy} onClick={() => importInput.current?.click()} title={t("Soubor s nastavením z editoru log Plus4U (Export settings)", "The settings file from the Plus4U logo editor (Export settings)")}>{t("Načíst nastavení Plus4U…", "Import Plus4U settings…")}</button>
            <input ref={importInput} type="file" accept=".json,application/json" hidden onChange={(e) => importFile(e.target.files?.[0])} />
            {onAsk && <button type="button" onClick={askAgent}><Ico name="sparkle" />{t("Navrhnout agentem", "Design with the agent")}</button>}
          </div>
        </div>

        <div className="ld-previews">
          {TYPES.map((tp) => <Preview key={tp} type={tp} design={design} images={images} lang={lng} fontsOk={fontsOk} />)}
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
        detail={t(`Do knihy se nahraje ${TYPES.length * languages.length} obrázků (${TYPES.length} formátů × ${languages.join(", ")}) a nahradí její současné logo. Kdo knihu otevře, uvidí nové logo hned.`, `${TYPES.length * languages.length} pictures (${TYPES.length} formats × ${languages.join(", ")}) go to the book and replace its current logo. Whoever opens the book sees the new logo at once.`)}
        okText={t("Nahrát", "Upload")}
        onOk={upload}
        onCancel={() => setConfirm(false)}
      />}
    </div>
  );
}
