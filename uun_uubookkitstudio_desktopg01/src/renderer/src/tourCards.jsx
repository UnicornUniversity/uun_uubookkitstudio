// The cards of the welcome tour of uuBookKit Studio (the tour itself is Tour.jsx of @uun/uustudio-ui), as in uuCourseKit Studio.
import React from "react";
import { t } from "@uun/uustudio-ui/i18n.js";
import { tourArt } from "@uun/uustudio-ui/Tour.jsx";

const { svg: S, frame, line, pill, arrow, check, tree } = tourArt;

// raised when the tour gets new cards: it then opens by itself once more
export const TOUR_VERSION = "1";

export const TOUR_CARDS = () => [
  {
    title: t("Kniha z uuBookKit na vašem počítači", "Your uuBookKit book on your computer"),
    text: t("Přidejte knihu: vložte adresu knihy nebo kterékoli její stránky z uuBookKit. Studio knihu stáhne do složky projektů, takže s ní pracujete i offline. Na dashboardu (Soubor › Dashboard, ⇧⌘D) najdete všechny své knihy.",
      "Add a book: paste the address of the book or of any of its pages from uuBookKit. The Studio downloads the book into the projects folder, so you can work offline too. The dashboard (File › Dashboard, ⇧⌘D) lists all your books."),
    art: S(`${frame(14, 30, 150, 130)}${line(28, 48, 90)}<rect x="28" y="66" width="122" height="26" rx="6" class="t-card t-focus"/><g transform="rotate(-45 43 79)" style="fill:none;stroke:var(--acc);stroke-width:1.8"><rect x="35.5" y="76" width="9" height="6" rx="3"/><rect x="41.5" y="76" width="9" height="6" rx="3"/></g>${line(56, 76, 52, "t-line s")}<rect x="112" y="73" width="26" height="12" rx="6" class="t-accent" opacity=".18"/>${line(116, 76, 18, "t-accent")}<rect x="142" y="72" width="1.6" height="14" rx=".8" class="t-accent"/>${pill(28, 120, 122, t("Přidat knihu", "Add book"))}
      ${arrow(184, 95)}
      ${[0, 1].map((k) => `${frame(250 + k * 92, 30, 80, 130, k ? "t-card" : "t-card t-sel")}<rect x="${258 + k * 92}" y="38" width="64" height="50" rx="5" class="t-fill"/>${line(258 + k * 92, 100, 56)}${line(258 + k * 92, 116, 40, "t-line s")}`).join("")}`),
  },
  {
    title: t("Struktura a obsah na jednom místě", "Structure and content in one place"),
    text: t("Vlevo je strom stránek knihy; stránky přesouváte přetažením. Vpravo je vybraná stránka po sekcích: Náhled ji ukáže jako kniha, Upravit mění komponenty přímo na místě, Zdroj ukáže uu5string. Karty nahoře ukazují přehled, strukturu, údaje O knize, materiály, vzhled, revizi, překlad, stavy a historii.",
      "On the left is the tree of the book's pages; drag a page to move it. On the right is the selected page, section by section: Preview shows it as the book does, Edit changes the components in place, Source shows the uu5string. The tabs above show the overview, the structure, About, the materials, the look, the review, the translation, states and history."),
    art: S(`${frame(14, 14, 150, 162)}${tree(28, 30)}${frame(178, 14, 248, 162)}${[0, 1, 2, 3].map((k) => `<rect x="${190 + k * 58}" y="24" width="50" height="16" rx="8" class="${k === 1 ? "t-accent" : "t-fill"}"/>`).join("")}
      ${line(192, 56, 120)}${[76, 92, 108].map((y) => line(192, y, 210, "t-line s")).join("")}<rect x="192" y="124" width="220" height="40" rx="6" class="t-fill"/>`),
  },
  {
    title: t("Agent píše s vámi", "The agent writes with you"),
    text: t("Napište agentovi (Claude Code nebo Codex), co má udělat: navrhnout strukturu z materiálů, napsat stránku, nakreslit diagram, přeložit knihu. Větší práci nejdřív naplánuje; plán si projdete a schválíte. Po každém požadavku aplikace zkontroluje pravidla knihy a agent opraví, co najde. Bez agenta na počítači aplikace funguje dál, jen se skryje, co agenta potřebuje.",
      "Tell the agent (Claude Code or Codex) what to do: propose a structure from the materials, write a page, draw a diagram, translate the book. Bigger work starts with a plan you review and approve. After every request the app checks the rules of the book and the agent fixes what it finds. Without an agent on the computer the app still works; only what needs the agent is hidden."),
    art: S(`${frame(14, 14, 200, 162)}<rect x="28" y="28" width="150" height="26" rx="13" class="t-fill"/>${line(40, 38, 110, "t-line s")}
      ${frame(60, 64, 140, 44, "t-card t-sel")}${line(72, 76, 100)}${line(72, 90, 70, "t-line s")}
      ${frame(28, 122, 172, 42, "t-card t-focus")}<text x="40" y="148" class="t-text">${t("Napiš stránku o…", "Write a page on…")}</text>
      ${arrow(226, 95)}${frame(290, 30, 136, 130)}${[48, 72, 96, 120].map((y, k) => `${check(304, y + 6)}${line(326, y, 84, k ? "t-line s" : "t-line")}`).join("")}`),
  },
  {
    title: t("Jeden vzhled celé knihy", "One look for the whole book"),
    text: t("Na kartě Vzhled navrhnete logo knihy ve všech formátech, nastavíte barvy knihy (i z loga nebo jako jiná kniha) a typy titulků, které uuBookKit čísluje. Studio z knihy odvodí jednotný vzhled a Sjednotit srovná stránky, které vypadají jinak.",
      "On the Look tab you design the book logo in every format, set the book colours (also from the logo or like another book) and the types of captions uuBookKit numbers. The Studio derives one look from the book, and Unify aligns the pages that look different."),
    art: S(`${frame(14, 14, 160, 162)}<rect x="34" y="34" width="120" height="80" rx="10" class="t-accent"/><text x="94" y="80" text-anchor="middle" class="t-btn">uuBookKit</text>${[0, 1, 2].map((k) => `<circle cx="${50 + k * 44}" cy="146" r="12" class="${k ? "t-fill" : "t-accent"}"/>`).join("")}
      ${arrow(190, 95)}${frame(254, 14, 172, 162)}${[0, 1, 2].map((k) => `<rect x="268" y="${30 + k * 46}" width="144" height="36" rx="6" class="t-fill"/>${line(278, 42 + k * 46, 90)}${check(390, 50 + k * 46)}`).join("")}`),
  },
  {
    title: t("Revize a kontroly", "Review and checks"),
    text: t("Náhled a revize (⌥⌘V) ukáže knihu očima čtenáře. Do textu, obrázku i celé stránky píšete komentáře a zvýraznění; Předat agentovi pošle komentář agentovi. Agent zkontroluje jazyk, citace, fakta proti materiálům nebo stránky přečte jako zvolená persona. Konzistence a Fakta hlídají celou knihu; ✓ V pořádku značí zrevidované stránky.",
      "Preview and review (⌥⌘V) shows the book as a reader sees it. Write comments and highlights on text, a picture or a whole page; Pass to the agent sends a comment to the agent. The agent checks the language, citations and facts against the materials, or reads pages as a chosen persona. Consistency and Facts watch the whole book; ✓ OK marks reviewed pages."),
    art: S(`${frame(14, 14, 412, 162)}${[0, 1, 2].map((k) => `<rect x="28" y="${30 + k * 46}" width="384" height="36" rx="7" class="t-fill"/><circle cx="46" cy="${48 + k * 46}" r="7" class="${k === 1 ? "t-num" : "t-accent"}"/>${line(62, 40 + k * 46, 180)}${line(62, 52 + k * 46, 120, "t-line s")}${pill(300, 37 + k * 46, 100, t("Předat agentovi", "To the agent"))}`).join("")}`),
  },
  {
    title: t("Kniha ve více jazycích", "A book in several languages"),
    text: t("Karta Překlad ukáže, co je v kterém jazyce přeložené. Agent přeloží stránky přímo v knize a drží se slovníku knihy. Jazyk úprav v hlavičce určuje, ve kterém jazyce píšete vy i agent; každý text knihy (název, popis, úvod, logo) má existovat ve všech jejích jazycích.",
      "The Translation tab shows what is translated into which language. The agent translates the pages inside the book and keeps to the glossary of the book. The editing language in the header sets the language you and the agent write in; every text of the book (name, description, intro, logo) should exist in all its languages."),
    art: S(`${frame(14, 14, 412, 162)}${["CS", "EN", "DE"].map((l, i) => `<text x="${150 + i * 90}" y="38" text-anchor="middle" class="t-text">${l}</text>`).join("")}${[0, 1, 2, 3].map((r) => `${line(28, 58 + r * 28, 80, r ? "t-line s" : "t-line")}${[0, 1, 2].map((c) => (r + c < 4 ? check(143 + c * 90, 66 + r * 28) : `<circle cx="${150 + c * 90}" cy="${61 + r * 28}" r="5" class="t-fill"/>`)).join("")}`).join("")}`),
  },
  {
    title: t("Spolupráce s kolegy", "Working with colleagues"),
    text: t("Pravidla, materiály, komentáře, persony, překlady a slovník knihy sdílíte přes knihu v uuBookKit (Sdílená data); při stažení se sloučí s vašimi. Nemůžete-li publikovat sami, změny „Předáte kolegovi“: ten je převezme, projde a publikuje.",
      "Rules, materials, comments, personas, translations and the glossary of the book are shared through the book in uuBookKit (Shared data); on download they merge with yours. If you cannot publish yourself, “Hand over” the changes: a colleague takes them over, reviews and publishes them."),
    art: S(`${frame(14, 40, 120, 110)}<circle cx="74" cy="76" r="16" class="t-fill"/>${line(44, 104, 60)}${line(44, 120, 40, "t-line s")}
      ${arrow(144, 80)}${frame(196, 50, 50, 90, "t-card t-sel")}<text x="221" y="100" text-anchor="middle" class="t-text">zip</text>${arrow(256, 110)}
      ${frame(306, 40, 120, 110)}<circle cx="366" cy="76" r="16" class="t-fill"/>${pill(318, 112, 96, t("Převzít", "Take over"))}`),
  },
  {
    title: t("Historie a publikace", "History and publishing"),
    text: t("Každá změna jde vrátit (⌘Z) a Historie ukáže, co se v knize změnilo a kdo to udělal. Až je hotovo, Publikovat pošle změny zpět do uuBookKit; před tím vidíte, co přesně se změní, a konflikty se změnami v uuBookKit rozhodnete po řádcích.",
      "Every change can be undone (⌘Z), and History shows what changed in the book and who did it. When you are done, Publish sends the changes back to uuBookKit; you see exactly what changes first and decide conflicts with changes in uuBookKit row by row."),
    art: S(`${frame(14, 30, 170, 130)}${line(28, 48, 90)}<rect x="28" y="64" width="142" height="44" rx="5" class="t-fill"/>${line(28, 122, 110, "t-line s")}${line(28, 138, 80, "t-line s")}
      ${arrow(200, 95)}${frame(266, 46, 160, 98, "t-card t-sel")}<text x="346" y="86" text-anchor="middle" class="t-text">uuBookKit</text>${pill(296, 104, 100, t("Publikovat", "Publish"))}`),
  },
  {
    title: t("Nápověda je po ruce", "Help is at hand"),
    text: t("Nápověda › Uživatelská příručka (⇧⌘/) popisuje celou aplikaci a dá se prohledávat. Tuto prohlídku spustíte znovu v menu Nápověda › Úvodní prohlídka. Aplikace se aktualizuje sama, stačí kliknout Aktualizovat.",
      "Help › User Guide (⇧⌘/) describes the whole app and can be searched. Run this tour again from Help › Welcome Tour. The app updates itself, just click Update."),
    art: S(`${frame(14, 14, 412, 162)}${frame(28, 28, 120, 134)}<rect x="38" y="38" width="100" height="18" rx="6" class="t-fill"/>${[66, 84, 102, 120].map((y, k) => line(40, y, 90 - k * 8, k ? "t-line s" : "t-line")).join("")}
      ${line(166, 36, 150)}${[56, 72, 88, 104, 120].map((y) => line(166, y, 240, "t-line s")).join("")}<rect x="166" y="136" width="60" height="10" rx="3" class="t-mark"/>`),
  },
];
