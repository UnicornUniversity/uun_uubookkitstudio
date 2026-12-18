# uuBookKit Studio

@../Misc/uun_uustudio/docs/STUDIO_RULES.md

Pravidla výše platí pro celou rodinu studií. Níže jsou pravidla specifická pro tuto aplikaci.

- **Aplikace:** `uun_uubookkitstudio_desktopg01`, verze v jejím `package.json`.
- **Reference:** `../Misc/uun_uucoursekitstudio/uun_uucoursekitstudio_desktopg01`. Před každou změnou UI použij skill `coursekit-parity`.
- **Repozitář:** `origin` = GitHub `UnicornUniversity/uun_uubookkitstudio`, odtud jdou releasy i self-update.
- **Dokumenty:** `docs/plan.md` (návrh a fáze, česky), `docs/bookkit-model.md` (uuCmd uuBookKit, limity a zjištění; po zjištění nového příkazu nebo limitu ho doplň), `docs/release-notes/`. Uživatelská příručka (Nápověda › Uživatelská příručka…) je v `uun_uubookkitstudio_desktopg01/docs/user/{cs,en}`; při změně UI ji uprav v obou jazycích, karty úvodní prohlídky jsou v `tourCards.jsx` (nové karty = zvýšit `TOUR_VERSION`).

## Příkazy (ve složce aplikace)

```bash
npm test                 # node --test, bez Electronu
npm run build:renderer   # vite build okna
npm run dev              # build + spuštění se STUDIO_DEBUG=1
npm run dist:mac         # arm64 dmg + zip (dist:mac:x64, dist:win, dist:linux)
```

## Kde co je

- **Main:**
  - `main.mjs` (okno, `app://`, IPC smyčka), `api.mjs` (všechny kanály, `inRoot`, `exclusive`), `preload.cjs` (`CHANNELS` a `EVENTS`), `appConfig.mjs` (konfigurace core).
  - Agent: `agentSession.mjs`, `agentPrompt.mjs`, `bookMcp.mjs` (server `book-studio`, `WRITE_TOOLS`, `RULE_WRITE_TOOLS`), `turnCheck.mjs`.
  - Kontroly: `styleProfile.mjs` (vzhled, `.studio/style.json`), `factRegister.mjs` (fakta, `.studio/facts.json`), `consistency.mjs`.
  - Kniha: `bookStore.mjs` (disk), `bookChanges.mjs` (mutace + journal + undo, `LABELS`), `bookModel/{schemas,normalize,edit}.mjs` (čisté `MUTATIONS`), `sync/{pull,publish,sendComments,copyToBook}.mjs`, `bookKitClient.mjs`, `bookShare.mjs` (`bkstudiodata`), `changePack.mjs` (`bkstudiochanges`).
- **Okno:** `src/renderer/src/`. `studioUi.jsx` (prefix `bkstudio.`, `entityChannels` `book:entity` / `book:mutate`), `App.jsx` → `Dashboard` / `BookScreen`. Čisté helpery `*.js` (`lsi.js`, `anchors.js`, `bookPlan.js`, `sectionObjects.js`…) importuje i main.
- **Kniha na disku:** `book.json`, `structure.json`, `pages/<code>.json`, `sections/<page>/<section>.uu5`, `rules.md`, `annotations.json`, `translations.json`, `glossary.json`, `assets/`, `sources/`, `.studio/`.

## Pravidla domény

- Každý zápis uu5stringu se nejdřív validuje (`checkUu5` / `checkEdit`, vendored `vendor/uu5validate`). uuBookKit uloží i neplatný obsah, rozbije se až při čtení. Strukturu tvoří komponenty Uu5Bricks, HTML se odmítá.
- **Nová editační operace** = čistá funkce v `MUTATIONS` (`bookModel/edit.mjs`) + popisek v `LABELS` (`bookChanges.mjs`) + test v `test/edit.test.mjs`. Okno ji volá přes `call("book:mutate", dir, "op", ...)`.
- **Nový nástroj agenta** = `bookMcp.mjs`. Pokud zapisuje, přidej ho do `WRITE_TOOLS` a do výčtu nástrojů v `agentPrompt.mjs` a napiš test v `test/bookMcp.test.mjs` (`tools.find(t => t.name === …).handler(args, {})`, jeden záznam journalu na požadavek).
- Text v knize s více jazyky je Lsi v jazyce úprav. Každý text knihy (název, popis, intro, About, logo) existuje ve všech jazycích knihy. Hlídá to `languageFindings` v `turnCheck`.
- Adresy nových obrázků mají tvar `app://studio/project-asset/…` až do publikace. Agent nikdy sám nepíše `getBinaryData` ani adresy `app://`.
- Dva projekty jedné knihy se odmítají (`linkedBook`).
- Komentáře z uuBookKit se načtou do studia a práce s nimi je interní. Odeslání do uuBookKit je samostatný, volitelný krok.
- Pravidlo, které jde zkontrolovat (zdroj obrázku, popisek, odkaz „obrázek N“, ikony v diagramech, …), patří do `turnFindings` v `turnCheck.mjs`, ne jen do promptu.
