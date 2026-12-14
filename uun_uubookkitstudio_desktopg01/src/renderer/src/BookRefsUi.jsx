// The components of uuBookKit the studio draws itself (uuBookKit makes them from the whole book in its own app): registered for uu5g05
// under their uu5 tags, so a section shows a table of contents, the list of figures or tables and a quotation of the dictionary as
// uuBookKit does, from the book on this computer. The data come from the context of the book (BookRefsProvider of BookScreen; the page
// views add the page and how a link to a page is opened). Written inside a text (in an attribute of another component) they become
// text in display.js instead.
import React from "react";
import { useContext, useState, useEffect, useMemo, Utils } from "uu5g05";
import { call, lsiText } from "./api.js";
import { t } from "@uun/uustudio-ui/i18n.js";
import { contentsOf, CAPTION_TYPES } from "./bookRefs.js";
import { Uu5 } from "./PageView.jsx";
import { forDisplay, captionLabel } from "./display.js";
import { inLanguage } from "./translation.js";

const Ctx = React.createContext(null);
/** The context of the book for the components: { dir, pages, captions: { <lang>: [...] }, lang, fallback, page, openPage }. */
export const useBookRefs = () => useContext(Ctx);

/** Over the window of a book: the refs of the book (book:refs, again when the book changes). */
export function BookRefsProvider({ dir, book, lang, openPage, children }) {
  const [captions, setCaptions] = useState({});
  useEffect(() => { if (dir && book) call("book:refs", dir).then((r) => setCaptions(r?.captions ?? {}), () => {}); }, [dir, book]);
  const value = useMemo(() => ({ dir, pages: book?.pages ?? [], captions, lang, fallback: book?.book?.primaryLanguage ?? null, page: null, openPage, dict: new Map() }), [dir, book, captions, lang, openPage]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** A part of the window with its own page (a table of contents with subtree and no page is the subtree of this page) or opener of pages. */
export function BookRefsScope({ page, openPage, children }) {
  const ctx = useContext(Ctx);
  const value = useMemo(() => (ctx ? { ...ctx, ...(page !== undefined ? { page } : {}), ...(openPage ? { openPage } : {}) } : null), [ctx, page, openPage]);
  return value ? <Ctx.Provider value={value}>{children}</Ctx.Provider> : children;
}

/** The captions of the language the page is read in (the primary language where it has none). */
export const captionsIn = (ctx, lang) => ctx?.captions?.[lang] ?? ctx?.captions?.[ctx?.fallback] ?? [];

const nameOf = (ctx, code) => {
  const p = ctx?.pages?.find((x) => x.code === code);
  return p ? lsiText(p.name, ctx.lang) || lsiText(p.name, ctx.fallback) || code : null;
};

/** A link to a page of the book: opens it in the studio (the editor, or the reader in the preview). */
function PageLinkTo({ code, children }) {
  const ctx = useBookRefs();
  const known = Boolean(nameOf(ctx, code));
  if (!known) return <span className="bkx-gone" title={t("Stránka v knize není", "The page is not in the book")}>{children}</span>;
  return <a href={`#bk-page=${code}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); ctx?.openPage?.(code); }}>{children}</a>;
}

function Box({ kind, title, note, children }) {
  return (
    <div className={`bkx-box bkx-${kind}`} contentEditable={false}>
      <div className="bkx-head"><b>{title}</b><span className="bkx-made" title={t("V knize tuto část skládá uuBookKit; Studio ji ukazuje z knihy v počítači.", "In the book uuBookKit makes this part; the studio shows it from the book on this computer.")}>{note ?? t("skládá uuBookKit", "made by uuBookKit")}</span></div>
      {children}
    </div>
  );
}

/** UuBookKit.Bricks.Contents: the whole book, or with `subtree` the pages under `page` (the page it is on when not set). */
function Contents({ subtree, page }) {
  const ctx = useBookRefs();
  const sub = subtree != null && subtree !== false && subtree !== "false";
  const rows = contentsOf(ctx?.pages ?? [], { subtree: sub, page: page ?? ctx?.page });
  const title = sub ? t("Obsah kapitoly", "Contents of the chapter") : t("Obsah knihy", "Table of contents");
  return (
    <Box kind="toc" title={title}>
      {!rows.length ? <p className="bkx-none">{sub ? t("Pod stránkou nejsou žádné stránky.", "There are no pages under the page.") : t("Kniha zatím nemá stránky.", "The book has no pages yet.")}</p> : (
        <ul className="bkx-list">
          {rows.map((r) => (
            <li key={r.code} className={`d${Math.min(r.depth, 4)}${r.visible ? "" : " off"}`} title={r.visible ? undefined : t("Skrytá stránka: v knize ji čtenáři v obsahu neuvidí", "A hidden page: readers do not see it in the contents of the book")}>
              <PageLinkTo code={r.code}>{nameOf(ctx, r.code)}</PageLinkTo>
            </li>
          ))}
        </ul>
      )}
    </Box>
  );
}
Contents.uu5Tag = "UuBookKit.Bricks.Contents";

const INDEX_TITLE = { figure: t("Seznam obrázků", "List of figures"), diagram: t("Seznam diagramů", "List of diagrams"), table: t("Seznam tabulek", "List of tables") };

/** UuBookKit.References.CaptionIndex: the captions of one type (or of all types, by type) with the pages they are on. */
function CaptionIndex({ type }) {
  const ctx = useBookRefs();
  const all = captionsIn(ctx, ctx?.lang);
  const types = CAPTION_TYPES.includes(type) ? [type] : CAPTION_TYPES.filter((ty) => all.some((c) => c.type === ty));
  const list = (ty) => all.filter((c) => c.type === ty);
  return (
    <Box kind="index" title={types.length === 1 ? INDEX_TITLE[types[0]] : t("Seznam obrázků, diagramů a tabulek", "List of figures, diagrams and tables")}>
      {!types.length || !types.some((ty) => list(ty).length) ? <p className="bkx-none">{t("V knize zatím nejsou žádné popisky tohoto typu.", "The book has no captions of this type yet.")}</p>
        : types.map((ty) => (
          <div key={ty} className="bkx-group">
            {types.length > 1 && <h4>{INDEX_TITLE[ty]}</h4>}
            <ul className="bkx-list">
              {list(ty).map((c, i) => (
                <li key={`${c.code ?? i}`}>
                  <PageLinkTo code={c.page}><span className="bkx-n">{captionLabel(c.type, ctx?.lang, c.n)}:</span> {c.content || t("(bez textu)", "(no text)")}</PageLinkTo>
                  <span className="bkx-page">{nameOf(ctx, c.page)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </Box>
  );
}
CaptionIndex.uu5Tag = "UuBookKit.References.CaptionIndex";

/** UuBookKit.References.Quotation: the content of an entry of the dictionary of the book (kept in the project, else downloaded). */
function Quotation({ code, baseUri }) {
  const ctx = useBookRefs();
  const [entry, setEntry] = useState(() => (code ? ctx?.dict?.get(code) ?? null : null));
  useEffect(() => {
    if (!code || baseUri || !ctx?.dir) return;
    if (ctx.dict?.has(code)) { setEntry(ctx.dict.get(code)); return; }
    let live = true;
    call("book:dictionary", ctx.dir, code).then((e) => { ctx.dict?.set(code, e); if (live) setEntry(e); }, (e) => live && setEntry({ code, error: e.message }));
    return () => { live = false; };
  }, [code, baseUri, ctx?.dir]);
  const title = t("Citace ze slovníku knihy", "Quotation from the dictionary of the book");
  if (!code) return <Box kind="quote" title={title} note={t("chybí kód záznamu", "the code of the entry is missing")}><p className="bkx-none">—</p></Box>;
  if (baseUri) return <Box kind="quote" title={t("Citace z jiné knihy", "Quotation from another book")} note={code}><p className="bkx-none">{t("Záznam slovníku jiné knihy ukáže až uuBookKit.", "uuBookKit shows an entry of the dictionary of another book.")}</p></Box>;
  const note = entry?.name ? lsiText(entry.name, ctx?.lang) || code : code;
  return (
    <Box kind="quote" title={title} note={note}>
      {!entry ? <p className="bkx-none">{t("Načítám záznam slovníku…", "Loading the dictionary entry…")}</p>
        : entry.error ? <p className="bkx-none">{t(`Záznam ${code} se nepodařilo načíst (${entry.error === "offline" ? "offline" : entry.error}). Stáhněte knihu, až budete online a přihlášení.`, `The entry ${code} could not be loaded (${entry.error}). Download the book when you are online and signed in.`)}</p>
        : entry.picture ? <img className="bkx-pic" src={entry.picture} alt={note} />
        : entry.json != null ? <pre className="bkx-json">{entry.json}</pre>
        : <Uu5 text={forDisplay(inLanguage(entry.content ?? "", ctx?.lang, ctx?.fallback), { lang: ctx?.lang, refs: { ...ctx, captions: captionsIn(ctx, ctx?.lang) } })} />}
    </Box>
  );
}
Quotation.uu5Tag = "UuBookKit.References.Quotation";

for (const C of [Contents, CaptionIndex, Quotation]) Utils.LibraryRegistry.registerComponent(C);
