# 2. Přidání a stažení knihy

## Přehled knih

Po spuštění aplikace vidíte přehled **Knihy**. Vlevo je značka aplikace, navigace **Všechny knihy** a **Složka projektů** s tlačítkem **Zobrazit** (otevře ji ve Finderu). Vpravo nahoře je **Přidat knihu** a tlačítko účtu, pod nimi **Vaše knihy**:

- **Hledat knihy…** filtruje podle názvu ve Studiu i názvu knihy v uuBookKit,
- každá kniha má dlaždici s logem knihy (stažené s knihou, jinak první písmeno názvu), název ve Studiu, název knihy a štítek **staženo …** nebo **zatím nestaženo**. Kliknutím knihu otevřete.

Pod hlavičkou se mohou objevit pruhy s nabídkou aktualizace aplikace nebo pluginů (viz [Nastavení a aktualizace](12-settings-and-updates.md)).

## Přidání knihy

1. V uuBookKit otevřete knihu a v prohlížeči zkopírujte adresu. Stačí adresa knihy (`https://uuapp.plus4u.net/uu-bookkit-maing01/<awid>/`) nebo **kterékoli její stránky** (`…/book/page?code=…`); aplikace z ní pozná, o kterou knihu jde.
2. V přehledu klikněte na **Přidat knihu** (nebo **Soubor → Přidat knihu z uuBookKit…**, ⌘N).
3. Do pole **Adresa knihy** vložte adresu. Jakmile je platná, aplikace načte z uuBookKit název knihy a její jazyky (například *Kniha „Příručka“ · jazyky cs, en*). Bez přihlášení do Plus4U se název nenačte; dialog ukáže jen identifikátor knihy.
4. **Název v Studiu** se vyplní názvem knihy. Můžete ho přepsat: je to jen název projektu v aplikaci a podle něj se pojmenuje složka knihy.
5. Klikněte na **Přidat a stáhnout**. Kniha se objeví v přehledu, otevře se a rovnou se stáhne (viz Stažení knihy níže). Kniha zůstane propojená s knihou v uuBookKit: odtud se stahuje a tam se publikuje.

Adresa, která nevede na knihu uuBookKit (`uu-bookkit-maing01` s identifikátorem knihy), se nepřijme a dialog řekne proč.

Každá kniha z uuBookKit může být ve Studiu propojená jen jednou: dva projekty jedné knihy by se při publikaci navzájem přepisovaly. Když adresa vede na knihu, kterou ve Studiu už máte, dialog napíše *Kniha už je propojená jako „…“* a knihu znovu nepřidá. Otevřete tu, kterou už máte.

## Stažení knihy

Přidaná kniha se stáhne hned po přidání (musíte být přihlášení do Plus4U). Když přihlášení nejste nebo stažení selže, kniha zůstane nestažená: přihlaste se a na obrazovce knihy klikněte vpravo nahoře na **Stáhnout knihu**. Průběh ukazuje řádek nad obsahem: *kniha*, *struktura*, *stránky*, *ukládám*, *komentáře*, *slovník*, *sdílená data*. Na konci aplikace oznámí, kolik stránek a sekcí stáhla, kolik přišlo nových komentářů a kolik položek neodpovídá datovému modelu.

Se stažením přijde:

- obsah knihy: údaje knihy, struktura, stránky a jejich sekce, obrázky a logo,
- **komentáře** z uuBookKit; v aplikaci se s nimi pracuje na záložce Revize (viz [Revize](08-review.md)),
- texty ze slovníku, které stránky citují, aby byly vidět i offline,
- **sdílená data** kolegů (pravidla, materiály, komentáře), pokud jejich převzetím nic neztratíte (viz [Historie, sdílení a publikace](11-history-and-publishing.md)).

Po stažení:

- se objeví **strom knihy** a všechny záložky,
- vznikne verze **Stažení z uuBookKit** (viz [Historie, sdílení a publikace](11-history-and-publishing.md)).

Kniha je teď v počítači a můžete s ní pracovat i **offline**. Do uuBookKit se nic nezapíše, dokud knihu nepublikujete.

## Znovu stáhnout

Stažení spustíte tlačítkem **Stáhnout** v hlavičce (vedle **Publikovat**), kliknutím na **staženo …** v řádku pod hlavičkou, zkratkou ⇧⌘R (**Kniha → Stáhnout z uuBookKit**) nebo v nabídce knihy položkou **Stáhnout znovu**. Načte aktuální stav knihy v uuBookKit.

Stažení udělá z knihy ve Studiu přesnou kopii knihy v uuBookKit. Máte-li lokální změny, které ještě nejsou publikované, aplikace je před stažením uloží do verze **Před stažením** a ohlásí to (*Vaše lokální změny (N) jsou uložené ve verzi.*). Najdete ji na záložce Historie. Chcete-li své změny v uuBookKit zachovat, nejdřív je publikujte. Po stažení už ⌘Z nevrací změny z doby před ním.

Během stahování nebo publikace nejde spustit další stažení téže knihy.

## Odebrání knihy

Najeďte na dlaždici knihy v přehledu a klikněte na ikonu koše (**Odebrat knihu ze Studia**). Dialog **Odebrat propojenou knihu** vysvětlí, že kniha zmizí ze Studia a její složka se přesune do Koše, odkud ji můžete vrátit. Kniha v uuBookKit zůstane, jak je, a můžete ji kdykoli přidat znovu. Má-li kniha nepublikované změny, dialog to řekne: po odebrání zůstanou jen ve složce v Koši. Knihu nejde odebrat, dokud na ní běží stahování, publikace nebo agent. Potvrdíte tlačítkem **Odebrat knihu**.

## Kde knihy leží

Každá kniha je složka ve **složce projektů**, standardně `~/Documents/uuBookKit Studio`. Ve složce knihy je:

- `book.json` (údaje knihy), `structure.json` (pořadí a zanoření stránek), složka `pages` (jeden soubor JSON na stránku) a `sections/<stránka>/<sekce>.uu5` (obsah sekcí jako uu5string),
- `rules.md` (pravidla knihy), `sources/` (materiály), `assets/` (nové obrázky), `annotations.json` (komentáře revize), `translations.json` a `glossary.json` (překlad a glosář),
- skrytá složka `.studio/` (propojení s knihou, stav posledního stažení, verze, chaty agenta a další data aplikace).

Ve stejné složce projektů je i `GLOBAL_RULES.md`, pravidla pro všechny knihy. Složku otevřete přes **Soubor → Zobrazit složku knih ve Finderu** (nebo **Zobrazit** v přehledu), složku otevřené knihy přes **Soubor → Zobrazit knihu ve Finderu**.

## Přepínání knih

Na obrazovce knihy je v hlavičce **přepínač knihy** (logo a název knihy ▾). V jeho nabídce jsou akce otevřené knihy (viz [Obrazovka knihy](03-book-screen.md)), pod nadpisem **Přepnout knihu** seznam ostatních knih a dole **Všechny knihy** a **Přidat knihu**. Knihu otevřete také z **Soubor → Otevřít knihu**. Do přehledu se vrátíte přes **Soubor → Dashboard (všechny knihy)** (⇧⌘D) nebo **Soubor → Zavřít knihu** (⇧⌘W).

## Pořadí knih

Knihy v přehledu seřadíte přetažením dlaždice před jinou nebo za ni. Z klávesnice: na vybrané dlaždici ⌥ + šipka. Pořadí se uloží do složky projektů (soubor `.order.json`) a podle něj se řadí i menu **Soubor → Otevřít knihu**. Nově přidaná kniha se objeví na začátku.
