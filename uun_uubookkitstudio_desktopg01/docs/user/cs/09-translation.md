# 9. Překlad

Kniha uuBookKit může mít víc jazyků v sobě: každá sekce stránky je blok Lsi s jednou položkou pro každý jazyk, a stejně tak název a perex stránky. Překlad tedy žije **uvnitř stránek**, ne v samostatné knize. Pro samostatnou knihu v jiném jazyce je kopie do nové knihy (poslední oddíl této kapitoly).

Vše k překladu je na kartě **Překlad** (⌘6).

## Jazyky knihy a jazyk úprav

Nahoře na kartě je řádek **Jazyky knihy**. Hlavní jazyk knihy (zdroj překladu) má hvězdičku ★.

Nový jazyk přidáte tak, že napíšete jeho kód (např. `de` nebo `en-gb`) do pole vedle a kliknete na **Přidat jazyk**. Přidání jazyka se publikuje do uuBookKit s ostatními změnami ([Historie, sdílení a publikace](11-history-and-publishing.md)).

Má-li kniha víc jazyků, nad obsahem je přepínač **Jazyk úprav**. Editory i agent pracují s textem ve zvoleném jazyce; ostatní jazyky sekce zůstávají přesně tak, jak byly. Přepnutím jazyka úprav tak můžete i ručně opravit překlad.

Texty knihy mimo stránky (název, popis, úvod, text stránky O knize, logo) má kniha ve všech svých jazycích. Na kartě **O knize** je jazyk, kterému text chybí, označený **!**; když agent takový text změní a některý jazyk vynechá, kontrola po požadavku mu to vrátí k doplnění ([Agent](05-agent.md)).

## Stav překladu

Když má kniha víc jazyků, karta ukazuje překlad z hlavního jazyka do jednoho cílového: vyberete ho přepínačem za šipkou (např. `cs →` **en**). Nahoře jsou počty: **stránek přeloženo**, **částečně**, **bez překladu**, **zastaralých**.

Pod tím je seznam stránek knihy, u každé stav:

- **přeloženo**: všechny sekce i název stránky jsou v cílovém jazyce,
- **částečně**: některé sekci chybí cílový jazyk, nebo chybí přeložený název stránky (*název chybí*),
- **chybí**: stránka v cílovém jazyce nic nemá,
- **zastaralé**: zdrojový text se od překladu změnil.

Číslo vedle stránky říká, kolik sekcí je přeložených z kolika a kolik je zastaralých. Kliknutím na název stránku otevřete.

**Porovnat** ukáže stránku vedle sebe ve dvou jazycích, sekci po sekci, se stavem každé sekce (*přeloženo*, *chybí*, *zdroj se od překladu změnil*, *bez jazyka (stejné pro všechny)*). U zastaralé sekce, kde se zdroj změnil jen tak, že překlad platí dál, klikněte na **Překlad je v pořádku**. **Skrýt** porovnání zavře.

Aplikace si u každého překladu pamatuje otisk zdrojového textu, ze kterého vznikl. Když se zdroj později změní (vaší úpravou, agentem nebo kolegou v uuBookKit), překlad se označí jako zastaralý.

## Překlad agentem

Překládá agent, uvnitř stránek:

- **Přeložit** u stránky pošle agentovi jednu stránku,
- **Přeložit chybějící (N stránek)** pošle všechny stránky, které nejsou přeložené (chybějící, částečné i zastaralé).

Otevře se chat a agent v něm postupuje stránku po stránce: u každé sekce, která chybí nebo je zastaralá, přeloží blok po bloku jen cílový jazyk, přeloží název stránky a perex, když chybí. Strukturu, komponenty, odkazy, kódy a obrázky nechá přesně jako ve zdroji a zdrojový jazyk nemění. U více stránek průběžně říká, jak daleko je; na konci vypíše, co přeložil, a navrhne termíny, které stojí za to přidat do slovníku.

O překlad můžete agenta požádat i vlastními slovy v chatu, například *„Přelož stránku Úvod do angličtiny.“* Tlačítka pro překlad agentem se ukážou jen tehdy, když je agent k dispozici. Jazykovou kontrolu přeložených stránek spustíte v [Revizi](08-review.md).

## Slovník knihy

Pod seznamem stránek je **Slovník knihy**: termíny, které agent při překladu a jazykové kontrole dodržuje. Tabulka má sloupec pro každý jazyk knihy, **Poznámku** a **Nepřekládat** (název nebo termín zůstává v originále, např. název produktu).

- Nový termín napíšete do prázdného řádku dole a přidáte tlačítkem **Přidat termín**.
- Text termínu nebo poznámku upravíte přímo v tabulce; uloží se, když pole opustíte.
- Termín odeberete ikonou koše.

Agent do slovníku přidává termíny, které potvrdíte nebo které kniha používá jednotně. Slovník putuje s knihou jako sdílená data v uuBookKit ([Historie, sdílení a publikace](11-history-and-publishing.md)) a jeho termíny hlídá i [Konzistence](08-review.md) v Revizi.

## Kopie do nové knihy

**Kopie do nové knihy** vezme knihu v jednom jazyce a připraví ji do jiné knihy uuBookKit, například nové a prázdné. Hodí se, když má jazyková verze žít jako samostatná kniha.

1. Klikněte na **Vytvořit kopii…**.
2. Vyplňte **Adresa cílové knihy** (adresa knihy uuBookKit), **Jazyk kopie** a případně **Název projektu** (nepovinné).
3. Klikněte na **Vytvořit kopii**. Musíte být přihlášení do Plus4U.

Vznikne nový projekt studia propojený s cílovou knihou; aplikace řekne, kolik nových stránek a sekcí má. Otevřete ho z přehledu knih, zkontrolujte a publikujte: stránky se do cílové knihy dostanou až publikací. Obrázky zůstávají uložené v této (zdrojové) knize.
