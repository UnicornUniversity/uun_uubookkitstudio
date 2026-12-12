# uuBookKit Studio — návrh desktopové aplikace pro tvorbu a revizi knih uuBookKit

## Context

uuCourseKit Studio (`../Misc/uun_uucoursekitstudio`, v0.3.49) ukázalo vzor: Electron aplikace, ve které autor s vlastním Claude Code / Codex drží obsah offline, edituje ho ručně i agentem (Agent / Plán), generuje obrázky, kontroluje a publikuje zpět. Pro knihy uuBookKit (`uu-bookkit-maing01`) dnes nic takového není: revize jazyka, aktualizace obsahu, překlad a tvorba stránek z podkladů (pptx, docx, md, html, txt) se dělají ručně v prohlížeči po sekcích.

Cíl: **uuBookKit Studio** se stejnými vzory, funkcemi i vzhledem jako uuCourseKit Studio, ale nad knihou: strom stránek, sekce v uu5stringu (WYSIWYG + zdroj + živý náhled), obrázky (binárky knihy) a uuBml diagramy, stavy stránek, revizní komentáře nad označeným textem (sync s vlákny komentářů uuBookKit), překlad (Lsi uvnitř stránky i kopie do nové knihy), agent v režimu Agent / Plán / Pravidla.

**Rozhodnutí uživatele (2026-12-12):**
- cíl jen uuBookKit; referenční knihu uuBookKit dodá uživatel (odkaz na uuOpenBusinessBrickKit byl dokument uuEcc, ne kniha),
- sdílený UI kód do nového balíčku **`@uun/uustudio-ui`** v repu `uun_uustudio` (Course Studio na něj přejde postupně),
- komentáře: **vlákna z uuBookKit se načtou do studia, práce s komentáři je interní** (vlastní moderní model anotací: komentář k části textu, barevné zvýraznění, vlákna, řešení). Nahrání do knihy je **samostatný, volitelný krok** „Odeslat komentáře do uuBookKit“ (návrh níže), ne součást běžné publikace obsahu,
- překlad **obojí**: Lsi bloky uvnitř stránky (kniha s více jazyky) i kopie do nové knihy.

## Zjištění z aplikačního modelu uuBookKit (kniha e3f5c648e85f4319bd8fc25ea5be6c2c)

Model je čitelný pluginem `uubookkit` (`toolUuBookKitGetBookStructure` / `LoadPage` s `targetAwid`). Krok 0.1 ho dočte do `docs/bookkit-model.md`; zatím víme:

- **Kniha:** `loadBook` (name LSI, `languages`, `primaryLanguage`, state, menu), `updateBook`, `setBookState`, `sys/uuAppWorkspace/load`, `getBookStats`.
- **Struktura:** `getBookStructure` → `itemMap { code: { label (LSI), indent, previous, next, visible, state } }` + `pageOrderList`; zápis celé struktury `updateBookStructure` (pořadí, odsazení, viditelnost) — jedno volání pro přesuny. Funkce `pageOrder()` už existuje v `bookDownload.mjs` Course Studia.
- **Stránka:** `loadPage {code}` → `name` (LSI), `desc` (sekce), `state`, `body: [{ code, content: uu5string, sys.rev, lock }]`, `previous/next`; `addPage`, `updatePage`, `trashPage` / `restorePage`, `setPageState` / `setStateOnPageList` (hromadně).
- **Sekce:** `addPageSection`, `updatePageSection` (optimistický zámek `sys.rev`), `lockPageSection` / `unlockPageSection` / `extend…Lock`, `trashPageSection` / `restorePageSection`, verze `listPageSectionVersion` / `restore`. Zápis sekce vyžaduje zámek → publish: lock → update → unlock.
- **Binárky:** `createBinary`, `updateBinary(Data)`, `getBinary(Data)`, `listBinaries`, `deleteBinary`; v uu5stringu odkazem na `code` binárky.
- **Komentáře:** vlákno `commentThread { page, commentPoint, name, type: comment|todo, active, personal, commentList[{ id, content (uu5string), author, authorName, active }] }`, max 100 komentářů / vlákno, 10 000 vláken / kniha. **Kotva = značka `<UuBookKit.Review.CommentPoint code="<hexa32>"/>` přímo v uu5stringu sekce.** uuCmd: `createCommentThread`, `addComment`, `updateComment`, `closeComment`, `updateCommentThread`, `closeCommentThread`, `listCommentThreads`.
- **Slovník:** `dictionaryEntry` (create / list / update) — termíny knihy, využije agent při překladu.
- **Stavy stránek:** stránka má `state` (v datech `active`, `underConstruction`, `closed`); model popisuje schéma `pageState` (stavy definované knihou, přístup přes profily) a plánovaný přechod na feature branches — 0.1 ověří množinu stavů na referenční knize, UI je čte z knihy, ne natvrdo.
- **Obsah stránek** bývá v `UU5.Bricks.Lsi` / `Uu5Bricks.Lsi` s `Lsi.Item language=…` (vícejazyčnost uvnitř sekce); `pickLsi()` a `uu5ToText()` už jsou v `bookDownload.mjs`.

Doplnit v 0.1: přesné dtoIn/dtoOut výše (hlavně `addPage`, `updatePage`, `updateBookStructure`, `setPageState`, stavy stránky a přechody, `createCommentThread`), limity velikosti sekce, jak se binárka odkazuje v uu5stringu (`UuBookKit.Bricks…` / `Uu5Elements.Image src`), chování `UuBookKit.Review.CommentPoint` v editoru.

## Co převezmeme

| Odkud | Co | Kam |
|---|---|---|
| `@uun/uustudio-core` (beze změn) | `ClaudeAgent` / `CodexAgent`, `events`, `prompts` (PLAN/ECONOMY/NEXT_STEP), `chats`, `limits`, `usage`, `plus4uAuth` + `signInRelay`, `ebcClient` (`multipart`), `prerequisites`, `pluginUpdates`, `codexPlugins`, `cdnCache`, `studioMcpHttp`, `imageGen`, `repo.accessPolicy`, `selfUpdate` + `githubUpdates` | použít |
| Course Studio `src/main` (generické části) | `history.mjs` (undo), `journal.mjs` (historie změn), `snapshots.mjs`, `backup.mjs`, `changePack.mjs` (předání kolegovi), `sources.mjs` + `courseSources.mjs` (+ `mammoth`, `jszip` pro pptx), `attachments.mjs`, `rules.mjs` + `rulesShare.mjs`, `bookDownload.mjs` (`pickLsi`, `uu5ToText`, `pageOrder`, `BOOK_RE`), `uubmlDiagram.mjs` + `vendor/uubml`, `inlineImages.mjs`, `imagePrompt.mjs`, `projects.mjs`, `appUpdate.mjs`, `uiLang.mjs`, `menu.mjs`, `helpSearch.mjs`, `preload.cjs` vzor `guard()` | přesunout do core (čisté moduly bez kurzové logiky), jinak kopírovat a upravit |
| Course Studio renderer | `ChatPanel`, `PlanCanvas`, `PlanQuestions`, `RichEditor` (Uu5RichTextForms.Editor), `BmlEditor`, `SettingsDialog`, `SetupDialogs`, `UpdateStrips`, `AccountButton`, `SignInWait`, `HelpDialog`, `Tour`, `ui.jsx`, `states.jsx`, `i18n.js`, `markdown.js`, `useDraft.js`, `useTheme.js`, `theme.js`, `vendor/mockstudio-*.css`, `styles.css` (tlačítka, dlaždice), `HistoryView`, `SnapshotsPanel`, `ChangeDiff`, `ChangeReview`, `SourcesPanel`, `RulesDialog` | **`@uun/uustudio-ui`** (nový balíček, JSX zdroje, Vite je zabalí do bundle každé aplikace; uu5 externals) |

Princip z `docs/ux-navrh.md`: jedna obrazovka = jeden úkol, jedno slovo = jedna věc (↓ Aktualizovat / ↑ Publikovat jen pro výměnu s uuBookKit), co jde automaticky, nemá tlačítko.

## Architektura

### Repozitáře
```
Misc/uun_uustudio/
  uun_uustudio_coreg01/     @uun/uustudio-core  (+ přesunuté generické moduly main procesu)
  uun_uustudio_uig01/       @uun/uustudio-ui    (NOVÝ: sdílené React/uu5g05 komponenty + CSS)
Development/uun_uubookkitstudio/
  uun_uubookkitstudio_desktopg01/   Electron aplikace (Node ≥ 22, Electron 44, Vite 6, node --test)
  docs/  plan.md, bookkit-model.md, release-notes/
```
Závislosti `file:` jako u Course Studia; GitHub repo `UnicornUniversity/uun_uubookkitstudio` pro releasy a self-update. GPL-3.0 + NOTICE převzít. OIDC klient stejný jako Course Studio.

### Main proces (`src/main`)
- `bookUri.mjs` — parse/format `…/uu-bookkit-maing01/<awid>[/book/page?code=…]` (z `BOOK_RE`).
- `bookKitClient.mjs` — typované uuCmd (loadBook, getBookStructure, updateBookStructure, loadPage, add/update/trashPage, setPageState, add/update/trash/lock/unlockPageSection, listPageSectionVersion, binárky, commentThread*, dictionaryEntry*) přes `tokenFor(baseUri)` z core.
- `bookModel/` — zod schémata (book, structure item, page, section, binary, commentThread, dictionaryEntry), `normalize.mjs` (remote ↔ local, `sys`/`lock` do `.studio/remote.json`), `edit.mjs` (operace s hlídáním odkazů: přidat / přesunout / odsadit / skrýt stránku, sekce CRUD a pořadí, stav, vložit/odebrat CommentPoint), `stats.mjs`, `search.mjs`.
- `uu5String.mjs` — validace (prefix `<uu5string/>`, párování tagů, povolené komponenty, platný JSON uuBml, Lsi: chybějící jazyky), **`commentPoints.mjs`** — vložení `UuBookKit.Review.CommentPoint` na místo výběru (offset v textu → pozice v uu5stringu, mimo atributy/JSON) a jeho odebrání po vyřešení.
- `lsi.mjs` — práce s jazyky v sekci: rozdělit sekci na Lsi items, doplnit / nahradit jazyk, report chybějících překladů (staví na `pickLsi`).
- `bookStore.mjs`, `history.mjs`, `journal.mjs`, `snapshots.mjs` — stejný vzor jako Course Studio (`readModel` / `change()` → zapsat jen změněné entity, `book:changed { keys }`).
- `sync/pull.mjs` — `loadBook` → `getBookStructure` → `loadPage` paralelně (6, retry 1×) → binárky na vyžádání do `.studio/images` → `listCommentThreads` → snapshot `pull-<ts>`.
- `sync/publish.mjs` — 3-cestné porovnání po **sekcích** (base = hash z pullu, local, remote dle `sys.rev`); plán operací: nové stránky → struktura (`updateBookStructure`) → binárky → sekce (lock → update → unlock, sekvenčně, při chybě unlock a navázání) → stavy stránek (`setStateOnPageList`). Komentáře nejsou součástí publikace obsahu (vlastní krok, viz Anotace). Snapshot „Před publikací“, po úspěchu nový pull. **Zapisuje jen aplikace, nikdy agent.**
- `sync/copyToBook.mjs` — „Kopie do nové knihy“: přeložená varianta (jeden jazyk vybraný z Lsi nebo přeložený agentem) publikovaná do jiné prázdné knihy (nový projekt odvozený z aktuálního, `origin` odkaz zpět).
- `sources.mjs` — import md/txt/html/docx (`mammoth`)/**pptx** (`jszip` → text snímků + poznámky + obrázky)/pdf, odkazy uuBookKit/uuManagementKit (`bookDownload.mjs`).
- `bookMcp.mjs` — MCP `book-studio` (viz Agent), `agentSession.mjs`, `agentPrompt.mjs`, `reviewRunner.mjs` (jazyková revize jako Kontrola v Course Studiu).
- `api.mjs` — všechny IPC kanály (vzor `{ ok, data } | { ok:false, error }`, bez importu Electronu → testovatelné).

### Lokální projekt
```
~/Documents/uuBookKit Studio/<kniha>/
  book.json                       loadBook (bez sys): name, languages, primaryLanguage, state, menu
  structure.json                  itemMap převedené na uspořádaný seznam { code, indent, visible, state, label }
  pages/<code>.json               stránka: name (LSI), state, sectionOrder [codes], meta
  sections/<pageCode>/<sectionCode>.uu5   obsah sekce jako čistý uu5string (čitelné diffy, agent i editor píší totéž)
  binaries/ + binaries.json       obrázky ↔ code binárky (nové s localId do publikace)
  annotations.json                komentáře, zvýraznění, návrhy (interní model, viz Anotace)
  dictionary.json                 slovník termínů (pro překlad)
  rules.md, sources/, assets/
  .studio/ project.json, remote.json (hash + sys.rev na sekci/stránku/vlákno), state.json (chaty),
           review.json, audit.json, images/, attachments/, snapshots/, journal/
```
Nové stránky/sekce mají `local:<12hex>` do publikace, pak `idRemap` přepíše kódy ve struktuře i v odkazech (`UuBookKit.Bricks.GoToPageLink code=…`).

### Anotace (komentáře a zvýraznění) — interní model
uuBookKit umí jen bodovou kotvu (`CommentPoint` = značka v uu5stringu, bez rozsahu a barvy), proto studio drží vlastní model a uu5string knihy se při práci **nemění**.

- `annotations.json` (jeden soubor na knihu, později po stránkách): anotace `{ id, kind: comment|highlight|suggestion|task, page, section, lang, anchor, color, label, thread: [{ id, author, authorName, agent?, body (md), at, edited? }], status: open|resolved|accepted|rejected, visibility: me|team|agent, origin: { bookThreadId?, commentPoint? }, createdAt, updatedAt }`.
- **Kotva po vzoru W3C Web Annotation:** nad textovou projekcí sekce (`uu5ToText` s mapou offsetů zpět do uu5stringu) se ukládá `TextQuoteSelector { exact, prefix, suffix }` + `TextPositionSelector { start, end }` + otisk sekce. Po změně textu (autor, agent, pull) se kotva **znovu dohledá** (přesná pozice → citace s kontextem → fuzzy shoda); co nejde, je „osiřelá“ a ukáže se v panelu s citací. Modul `anchors.mjs` (čistý, testovaný).
- **Zvýraznění:** paleta barev s významem, který si kniha nastaví (např. žlutá = ověřit fakta, zelená = OK, červená = přepsat, modrá = přeložit), vlastní štítky; filtr „ukázat jen barvu X“; zvýraznění může mít i komentář.
- **Návrhy úprav** (suggestion): náhrada výběru novým textem, zobrazená jako přeškrtnuto/vloženo přímo v textu; Přijmout = `section_update` přes `edit.mjs` (vratně), Zamítnout = zavřít. Stejný mechanismus používá agent a jazyková revize.
- **Vlákna:** odpovědi, @agent v odpovědi pošle vlákno agentovi (odpoví v něm a případně navrhne úpravu), vyřešit / znovu otevřít, úkoly s přiřazením.
- Vykreslení: v náhledu sekce (`Uu5String` render) se rozsahy obarví přes **CSS Custom Highlight API** (`CSS.highlights`, Chromium v Electronu 44) — bez zásahu do DOM uu5 komponent; v RichEditoru jako dekorace. Bublina nad výběrem: **Komentovat · Zvýraznit (barvy) · Navrhnout úpravu · Zeptat se agenta · Přeložit výběr**. Pravý okraj: karty komentářů zarovnané k řádkům (jako Google Docs), propojené se zvýrazněním při najetí.
- Agent: `annotations_list`, `annotation_add` (komentář / zvýraznění / návrh nad citací), `annotation_reply`, `annotation_resolve`; nálezy jazykové revize jsou anotace typu suggestion.

**Import z uuBookKit (při stažení):** `listCommentThreads` → každé vlákno na anotaci `kind: comment`; kotva = pozice `CommentPoint` v sekci rozšířená na větu, ve které značka leží; `origin.bookThreadId` drží vazbu, odpovědi kolegů z knihy se při dalším stažení doplní do vlákna. Značky `CommentPoint` se v projekci textu skryjí.

**Návrh nahrání do knihy (volitelné, tlačítko v Revizi „Odeslat do uuBookKit…“):**
1. Dialog vybere, co odejde: jen otevřené anotace s `visibility: team` typu comment/task (zvýraznění bez komentáře a návrhy zůstávají interní; volitelně „i zvýraznění jako komentář s barvou ve štítku“).
2. Pro novou anotaci: vloží se `<UuBookKit.Review.CommentPoint code="<hexa32>"/>` **na konec citovaného rozsahu** do sekce (bezpečné místo mimo atributy a uu5json, `commentPoints.mjs`), sekce se zapíše (lock → `updatePageSection` → unlock), pak `createCommentThread { page, commentPoint, name: "„<citace>“" (zkrácená), type: comment|todo, personal: false }` a `addComment` pro každou zprávu (text s citací a barvou/štítkem v prvním komentáři, protože kniha rozsah ani barvu neumí).
3. Pro anotaci s `bookThreadId`: nové odpovědi → `addComment`; vyřešená → `closeCommentThread`; značka `CommentPoint` se z textu po vyřešení volitelně odstraní.
4. Vše jako samostatný plán operací s náhledem a potvrzením (stejný mechanismus jako publikace), po úspěchu se do anotací zapíše `bookThreadId` a `commentPoint`. Bez tohoto kroku se nic do knihy nedostane a publikace obsahu značky nepřidává.

### Agent
- Core providers, režimy **Agent / Plán / Pravidla**, Eco, limity a tokeny, chaty per kniha, příloha souborů do chatu = zdroje.
- Prompt: role spoluautora knihy, jazyky knihy a **jazyk úprav**, pravidla (`rules.md` + `GLOBAL_RULES.md`), model uuBookKit a konvence uu5stringu (Uu5Bricks / Uu5RichTextBricks / UuBml / Lsi), kontext otevřené stránky / sekce / výběru, „pracuj jen přes nástroje book-studio“.
- MCP `book-studio` (zápis jen lokálně, validace zod + `uu5String.mjs`, chyby zpět agentovi):
  `book_outline`, `page_get` (sekce s kódy, komentáře), `page_add`, `page_move` (pořadí/odsazení), `page_update` (název, viditelnost), `page_remove`, `section_add`, `section_update` (celý uu5string nebo **search/replace**), `section_move`, `section_remove`, `state_set` (mnoho stránek), `comments_list`, `comment_reply`, `comment_resolve` (agent odpovídá na komentáře autora), `lsi_missing`, `lsi_set` (jazyk v sekci), `dictionary_get/set`, `binary_add` (z assets nebo `image_generate`), `image_generate`, `uubml_generate` (vendor uubml generátor + Mermaid převod), `uu5string_check`, `uu5_components` (uuComponentCatalogue / skill uu5bricks), `sources_list/read/search`, `coverage_set`, `rules_get/add/update`.
- **Plán:** blok ```` ```book-plan ```` = strom stránek s `change` (add/modify/keep/remove/move), u stránky osnova sekcí a zdroje; editovatelný na plátně (`PlanCanvas` z ui balíčku) → Použít.
- **Tvorba z podkladů:** přiložené soubory → `sources/` → agent v Plánu navrhne strukturu kapitol a stránek s mapováním „zdroj → stránka“, po schválení píše stránky; matice pokrytí zdroj × stránka.
- Pluginy přes `setPrerequisiteDefaults`: `uubookkit` (skills `uu-bookkit-managecontent`, `manageattachments`), `uu5bricks` (povinný), `uu-uubml-diagram`, `uu5-development`, `uumanagementkit`.

### UI (vzhled Course Studia přes `@uun/uustudio-ui`)
- **Nástěnka:** dlaždice knih (logo z `sys/uuAppWorkspace/productInfo/getLogo`), Propojit knihu (vložit URL → peek → pull).
- **Hlavička knihy:** název, stav knihy, ↓ Aktualizovat (N) / ↑ Publikovat (N), jazyk úprav, účet, menu knihy.
- **Vlevo strom stránek:** drag & drop pořadí i odsazení (tah vlevo/vpravo = indent), odznaky stavu (barevná tečka z `states.jsx`), počet otevřených komentářů, lokální změna, chybějící překlad; multi-výběr → hromadně stav / skrýt / přesunout; filtr podle stavu.
- **Střed – Stránka:** sekce pod sebou jako v uuBookKit; každá v režimu Náhled (Uu5String render) / Upravit (RichEditor) / Zdroj (uu5string s validací) + **side-by-side jazyky** (Lsi). Vložit obrázek (binárka / vygenerovat), uuBml diagram (`BmlEditor`), komponenty z katalogu. ⌘S, Undo/Redo.
- **Revize (vychytávky):**
  - anotace podle oddílu „Anotace“: výběr textu → bublina, barevná zvýraznění, karty komentářů na okraji, vlákna s @agent, filtr podle barvy / stavu / autora,
  - **režim návrhů** (track changes): úprava agenta nebo kolegy jako diff po slovech v sekci, Přijmout / Zamítnout po kusech i hromadně (vratně),
  - **jazyková revize** běžící na pozadí po stránkách (`reviewRunner`, agent bez zápisu): nálezy pravopis / stylistika / terminologie dle slovníku / konzistence, každý s návrhem opravy jako diff,
  - značka „zrevidováno“ per stránka s otiskem (zastará při změně), přehled pokroku revize.
- **Záložky knihy:** Přehled (stránky po stavech, revize, komentáře, překlady), Struktura (celá kniha jako osnova, hromadné úpravy), Stránka, Revize (nálezy + komentáře), Překlad (matice stránka × jazyk, Přeložit chybějící, kopie do nové knihy), Zdroje (+ pokrytí), Grafika (obrázky knihy, chybějící alt, vygenerovat), Historie (časová osa + verze), Publikace.
- **Stavy stránek:** ručně (menu stavu u stránky, hromadně ve stromu a ve Struktuře) i agentem (`state_set`); publikace přes `setStateOnPageList`.
- Vpravo dock chatu (Agent / Plán / Pravidla, model, Eco, limity), náhled stránky jako čtenář.

## Fáze

**0 – Spiky** (referenční kniha: https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c — „Backend Systems“; testovací knihu pro zápis dodá uživatel):
0.1 dočíst model (dtoIn/out výše) → `docs/bookkit-model.md` + zod; 0.2 pull referenční knihy přes `bookKitClient` s Plus4U tokenem, vykreslení sekcí (Uu5String + UuBml + obrázky binárek) v Electronu; 0.3 zápis na testovací knihu: lock → updatePageSection → unlock, vložení CommentPoint + createCommentThread, ověření v uuBookKit UI; 0.4 ověřit, zda `Uu5RichTextForms.Editor` zachová `UuBookKit.Review.CommentPoint` a Lsi (jinak editovat Lsi item zvlášť).
**1 – Sdílené balíčky:** přesun generických main modulů do core, založení `@uun/uustudio-ui` (chat, plán, editory, nastavení, nápověda, CSS); testy core + ui; Course Studio dál na kopii (přechod jako samostatný krok).
**2 – Shell + data:** okno (app://, uu5loader), přihlášení, nástěnka, propojení knihy, pull, lokální model, snapshoty, historie, undo.
**3 – Editory:** strom (dnd, indent, stavy, hromadné akce), stránka a sekce (náhled / WYSIWYG / zdroj), obrázky, uuBml, Lsi side-by-side, slovník.
**4 – Agent:** chat, Agent/Plán/Pravidla, MCP `book-studio`, zdroje vč. pptx, `book-plan` na plátně, tvorba stránek z podkladů, pokrytí.
**5 – Revize:** `anchors.mjs` (kotvy + dohledání), anotace (komentáře, barevná zvýraznění, návrhy) s CSS Highlight API, karty na okraji, vlákna s @agent, import vláken z uuBookKit, jazyková revize na pozadí, značky zrevidováno; volitelné odeslání komentářů do uuBookKit.
**6 – Publish:** 3-cestně po sekcích, konflikty, plán operací se zámky, binárky, stavy, komentáře; round-trip. → **konec MVP**
**7 – Překlad:** matice jazyků, přeložit stránku / chybějící (Lsi), terminologie ze slovníku, kopie do nové knihy.
**Po MVP:** Course Studio na `@uun/uustudio-ui`, předání kolegovi (`changePack`), PDF export (`pdfConversion/*`), šablony stránek.

## Ověření
- `node --test`: `bookUri`, zod schémata, normalizace, `pageOrder`, `commentPoints` (vložení do textu s Lsi, atributy, JSON uuBml nesmí být rozbité), `anchors` (dohledání po úpravě textu, přesun odstavce, smazání → osiřelá), import vlákna z CommentPoint, `lsi` (doplnění jazyka), edit operace (přesun s indentem), 3-cestné porovnání po sekcích, pořadí plánu publikace, `idRemap` local → code, pptx import.
- Testy core a ui balíčku (`npm test` v obou) — změna core je změna obou studií; Course Studio musí dál projít `npm test`.
- Round-trip: pull referenční knihy → beze změn → publish = **prázdný plán**.
- Zápisy jen na testovací knize: nová stránka, přesun s odsazením, úprava sekce (WYSIWYG i agent), obrázek, uuBml, stav stránek hromadně, vlákno založené v uuBookKit se po stažení ukáže jako anotace na správné větě; interní komentář + zvýraznění přežijí úpravu sekce agentem; „Odeslat do uuBookKit“ vytvoří vlákno na správném místě a odpověď z uuBookKit se po stažení doplní.
- E2E: nový projekt → přiložit pptx + docx → Plán navrhne strukturu → Použít → agent napíše stránky → jazyková revize → přijmout návrhy → přeložit do en (Lsi) → publish; kopie en do prázdné knihy.
- macOS arm64 + aspoň jeden běh na Windows.
