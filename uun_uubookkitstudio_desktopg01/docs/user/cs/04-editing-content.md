# 4. Úpravy obsahu

Všechno, co umí agent, můžete udělat i sami: přidat a přesunout stránku, napsat a upravit sekci, vložit obrázek nebo vyplnit údaje o knize. Strukturu upravujete na záložce **Struktura**, stránku otevřete kliknutím ve stromu knihy a údaje o knize jsou na záložce **O knize**.

## Jak se změny ukládají

- Změna stránky, sekce nebo struktury se uloží hned do knihy v počítači, bez tlačítka Uložit. Výjimkou je záložka **O knize**, která má vlastní **Uložit (⌘S)**.
- Texty upravujete v [jazyce úprav](03-book-screen.md). Kniha s více jazyky má každý text ve všech jazycích; co v nich je, ukáže záložka [Překlad](09-translation.md).
- Obsah knihy je uu5string z komponent Uu5Bricks. Než se změna uloží, Studio ji zkontroluje. Neplatný obsah (rozbitá značka, HTML místo komponent) se neuloží a Studio řekne proč. uuBookKit by takový obsah přijal a stránka by se rozbila až čtenářům.
- Každou změnu vrátíte **⌘Z** mimo textové pole (nabídka **Úpravy → Zpět**), **⇧⌘Z** ji vrátí zpět (**Znovu**). V textovém poli ⌘Z vrací psaní. Starší stavy najdete v [historii](11-history-and-publishing.md).
- Uložená změna je jen v počítači. Do uuBookKit se dostane [publikací](11-history-and-publishing.md).

## Struktura knihy

Záložka **Struktura** ukazuje knihu celou: kapitoly (stránky na nejvyšší úrovni), stránky pod nimi a hlubší podstránky. Nahoře je počet kapitol, stránek a sekcí a počet skrytých stránek. Kliknutím na název stránku otevřete. U názvu je barevná tečka se [stavem](10-states.md), ikona skryté stránky a případně značka, že stránka vypadá jinak než zbytek knihy (podrobnosti v [Revizi](08-review.md)).

Přepínač **Podrobně / Minimalisticky** mění zobrazení:

- **Podrobně**: kapitoly jako bloky, stránky jako karty a hlubší podstránky jako řádky v kartě. Karta ukazuje počet sekcí a podstránek.
- **Minimalisticky**: jeden řádek na stránku, podstránky sbalené pod svou stránkou. Hodí se pro velkou knihu. **Rozbalit vše** / **Sbalit vše** otevře nebo zavře všechny stránky naráz.

Volba se pamatuje. Velká kniha (víc než 8 kapitol nebo 40 stránek) se otevře minimalisticky, dokud si zobrazení nezvolíte.

### Úpravy struktury

- **Nová kapitola** přidá kapitolu na konec knihy.
- U každé stránky jsou tlačítka **Posunout výš**, **Posunout níž**, **O úroveň výš** (⌥←), **Zanořit pod předchozí stránku** (⌥→), **Skrýt stránku** / **Zobrazit stránku**, **Přidat stránku za tuto** a **Smazat stránku**.
- Smazání kapitoly nebo stránky s podstránkami se nejdřív potvrdí; smažou se i podstránky. Vrátíte ho ⌘Z. Z uuBookKit stránky zmizí až publikací.
- Skrytou stránku čtenáři v obsahu knihy neuvidí.

**Přetahování.** V zobrazení Podrobně přetáhnete kapitolu mezi kapitoly, stránku mezi stránky libovolné kapitoly (i do prázdné) a podstránku v rámci karty. V zobrazení Minimalisticky přetáhnete řádek nad nebo pod jiný řádek; puštěním na střed řádku z něj uděláte podstránku. Kapitola si podstránky vezme s sebou. U okraje se seznam sám posouvá.

Stránku přidáte i ve stromu knihy (**Přidat stránku**). Celou strukturu může navrhnout agent v režimu Plán ([Agent](05-agent.md)).

## Stránka

Otevřená stránka vypadá jako v uuBookKit: nahoře název, pod ním perex a sekce pod sebou. Obsah leží na světlém listu i v tmavém vzhledu aplikace.

- **Název** upravíte přímo v nadpisu; Enter ho uloží, Esc vrátí.
- **+ Perex stránky** přidá úvodní text pod názvem. Kliknutím na perex ho upravíte, **Hotovo** úpravu zavře.
- **Otevřít v uuBookKit** otevře stránku v prohlížeči. Nová stránka tam bude až po publikaci.
- **Komentovat** napíše komentář pro agenta k celé stránce; pošle se s příští zprávou v chatu.
- Stránky listujete šipkami u drobečkové navigace nebo **⌥⌘←** / **⌥⌘→**.

### Sekce

Nad každou sekcí je (po najetí myší) lišta:

- přepínač **Náhled / Upravit / Zdroj**; jeho popisek ukáže, kdo sekci naposledy upravil, revizi a jazyky sekce,
- úchyt (šest teček): přetažením sekce do chatu agentovi řeknete, kterou sekci myslíte,
- komentář pro agenta k sekci,
- **Posunout výš**, **Posunout níž**,
- **Vložit obrázek na konec sekce** (viz Obrázky níže),
- **Odstranit sekci**; sekce s textem se nejdřív potvrdí.

Ikona štítu znamená, že je sekce v uuBookKit zamčená (kdo ji zamkl, ukáže popisek). Novou sekci přidáte odkazem **+ Sekce** pod kteroukoli sekcí; otevře se rovnou v režimu Upravit.

### Náhled, Upravit, Zdroj

Sekce se otevírají v náhledu. Režim volíte u každé sekce zvlášť:

- **Náhled**: sekce tak, jak ji ukáže uuBookKit.
- **Upravit**: úpravy přímo na místě, jako v uuManagementKit. Klikněte na komponentu; lišta nahoře na stránce nabídne její úpravy (vlastnosti, text, vložení další komponenty před ni nebo za ni, přesun). Odkaz **editor formátování** ukáže místo toho texty sekce jeden po druhém v editoru formátovaného textu (nadpisy jako pole, sloupce řádku vedle sebe); **Upravovat komponenty na místě** vás vrátí zpět. Sekce bez textu, který jde takto upravit (obsah, rejstřík, seznam z komponent), nabídne odkaz **Zdroj**.
- **Zdroj**: uu5string sekce. Kontroluje se při psaní a uloží se, jen když je platný. Jinak pod polem stojí **Neuloženo —** s důvodem. Drobné nesrovnalosti, které sekce měla už v uuBookKit, uložení nebrání; Studio jen řekne, kolik jich je.

Když editor sekci v režimu Upravit nedokáže vykreslit, ukáže chybu a odkaz **Upravit ve Zdroji**. Zbytek stránky zůstane upravitelný. Komponentu, kterou nejde zobrazit, náhled nahradí textem *nejde zobrazit, upravte ho ve Zdroji*.

Náhled stránky jde přiblížit gestem na trackpadu nebo ⌘ + kolečkem myši.

## Obrázky

**Vložit obrázek na konec sekce** otevře okno **Vložit obrázek**:

- **Popis obrázku (alt)**: nepovinný popis pro čtenáře, kteří obrázek nevidí,
- **Ze souboru…**: obrázek z disku (PNG, JPEG, GIF, WebP, SVG),
- **Vygenerovat** (v závorce je zvolená služba, OpenAI nebo Google): popište, co má obrázek zobrazovat, zvolte formát (**na šířku**, **čtverec**, **na výšku**) a stiskněte **Vygenerovat**. Generování musí být zapnuté v [Nastavení](12-settings-and-updates.md); odkaz **Nastavení…** je přímo v okně. Popis obrázku jde do zvolené služby.

Obrázek se vloží jako komponenta `Uu5ImagingBricks.Image`, stejně jako ho vkládá uuBookKit. Do publikace leží ve složce `assets` knihy; při publikaci se nahraje do uuBookKit jako příloha knihy a adresa v textu se přepíše. Obrázky, které už v uuBookKit jsou, Studio v náhledu zobrazí (stáhne je s vaším přihlášením). Kde obrázkům chybí popis, ukáže záložka [Vzhled](07-look.md).

Obrázky vkládá i agent: vygeneruje je, převezme z materiálů nebo stáhne z webu a napíše, odkud jsou. Když je obrázek dobrý až na jedno místo, okomentujte ho v [Revizi](08-review.md) a agent překreslí jen označenou část.

## Diagramy, tabulky a titulky

**Diagramy uuBml** (toky, architektury, procesy) kreslí agent: napíše diagram jako Mermaid a Studio ho rozvrhne a vloží do sekce. Stejná věc dostane ve všech diagramech knihy stejnou ikonu. Diagram změníte nejsnáz tak, že agentovi napíšete, co v něm má být jinak; přetáhněte do chatu sekci s diagramem.

**Tabulky** jsou komponenty uu5 jako ostatní obsah. Hodnoty upravíte v režimu Upravit nebo ve Zdroji, větší změny svěřte agentovi.

**Titulky.** Obrázek, diagram, tabulka nebo ukázka kódu dostává pod sebe titulek (`UuBookKit.References.Caption`) s typem. Číslo nepíšete ručně: uuBookKit čísluje titulky každého typu zvlášť v pořadí knihy (*Obrázek 3*, *Ukázka kódu 2*) a Studio je v náhledu čísluje stejně. Typy titulků knihy spravujete na záložce [Vzhled](07-look.md). Agent číslovaný obsah dělá vždy přes titulky, a po každém požadavku aplikace zkontroluje, že žádné číslo není napsané ručně a že titulky nepoužívají typ, který kniha nemá.

### Části, které skládá uuBookKit

Některé komponenty skládá uuBookKit z celé knihy. Studio je v náhledu ukáže z knihy v počítači se štítkem *skládá uuBookKit*:

- **Obsah knihy** a **Obsah kapitoly** (stránky pod jednou stránkou); skryté stránky jsou v něm ztlumené,
- **Seznam obrázků**, **Seznam tabulek**, **Seznam diagramů** a **Rejstřík titulků** se všemi titulky a stránkami, na kterých jsou,
- **Citace ze slovníku knihy**: obsah záznamu slovníku. Citaci z jiné knihy ukáže až uuBookKit.

Kliknutím na odkaz na stránku knihy se stránka otevře ve Studiu.

## O knize

Záložka **O knize** obsahuje vše, co kniha ukazuje mimo své stránky. Nahoře je přepínač jazyka; jazyk, kterému chybí text, má **!** a popisek řekne, co chybí. Změny uložíte **Uložit (⌘S)**, nebo zahodíte **Zahodit**. Bez neuložených změn je v hlavičce **Uloženo**. Texty se před uložením kontrolují stejně jako sekce; co neprošlo, ukáže karta **Neuloženo**.

Formátované texty mají přepínač **Vizuálně / Zdroj / Náhled** a otevírají se v náhledu. **Vizuálně** je editor formátovaného textu, **Zdroj** uu5string vedle náhledu. Prázdný text v jazyce založíte odkazem **Začít psát**.

### Stránka O knize

Jak ji uuBookKit ukazuje na `…/aboutBook`:

- **Popis**: text nad autory, často s tlačítkem pro nahlášení požadavku.
- **Zpětná vazba**: **Adresa uuFls** a **Kód produktu** (např. `support/bkbacsys`) tlačítka, které posílá připomínky čtenářů. Když v popisu tlačítko není, přidá se na jeho konec; prázdná pole tlačítko odeberou.
- **Autoři**: **Hlavní autoři** a **Další autoři**. **Přidat autora**, začněte psát jméno a vyberte osobu z Plus4U People (s fotkou); jméno a uuIdentity se vyplní samy. Roli napíšete v každém jazyce knihy. Pořadí změníte šipkami.
- **Tiráž**: **Vydavatel**, **Rok vydání**, **Vydání** a **ISBN** (pro každý jazyk zvlášť, ISBN-10 nebo ISBN-13).

### Nastavení knihy

- **Název knihy** v každém jazyce,
- copyright a ISBN nastavení knihy se doplní z tiráže,
- **Štítky**: nejvýše 20, oddělené čárkou,
- **Popis v nastavení knihy**: popis z nastavení knihy v uuBookKit, na stránce O knize se neukazuje,
- **Úvod knihy**: úvodní stránka (co v knize je, pro koho, jak získat přístup); vidí ji i čtenář bez přístupu.

Údaje se do uuBookKit dostanou publikací. Agent je umí napsat podle obsahu knihy ve všech jazycích, stačí ho požádat v chatu.

## Šablony vzhledu stránek

Šablona si uloží přesný kód sekcí vzorové stránky a agent podle ní postaví jinou stránku stejně. Šablony najdete na záložce [Vzhled](07-look.md).
