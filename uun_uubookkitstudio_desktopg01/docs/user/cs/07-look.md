# 7. Vzhled

Záložka **Vzhled** sdružuje vše, co určuje, jak kniha vypadá: logo, barvy knihy, typy titulků, jednotný vzhled stránek, šablony stránek a přehled obrázků. Karty jdou shora v tomto pořadí. Pravidla vzhledu, která agent dodržuje při psaní, jsou v [pravidlech knihy](06-rules-and-materials.md).

## Logo knihy

Karta **Logo knihy** ukazuje logo z vizuálního nastavení uuBookKit (formát 16:9, jinak jiný poměr), nebo *bez loga*. Tlačítko **Navrhnout logo** otevře návrhář loga; ostatní karty se do jeho zavření schovají.

### Návrhář loga

Vlevo je velký náhled ve formátu 16:9 a vedle něj stejné logo ve zbylých pěti formátech, které uuBookKit používá (3:2, 4:3, 2:3, 10:1, 1:10). Všech šest se kreslí z jednoho návrhu, takže změna se hned projeví ve všech. Vpravo je nastavení:

- **Text**: **Název** (v jazyce loga) a podle stylu **Štítek** (např. *BOOK*, nejvýše 16 znaků) nebo **Podtitul**.
- **Vzhled**: styl **Kniha** (jako loga knih Unicorn: barva, motiv, obrázek, logo společnosti, štítek) nebo **Plus4U** (jako editor log Plus4U a loga kurzů: přechod barvy, podtitul, ikona). Styl Kniha má výběr motivu pozadí: **Šestiúhelníky**, **Kruhy**, **Vlny**, **Tečky** nebo **Bez motivu**. Pod tím je paleta barev a **Vlastní barva**.
- **Obrázek** (ve stylu Plus4U **Ikona**): **Nahrát** / **Změnit** obrázek ze souboru, **Vygenerovat** podle krátkého popisu (např. *anténa a vlny*) a odebrání. Generování potřebuje zapnuté [generování obrázků](12-settings-and-updates.md).
- **Další nastavení** (rozbalí se): **Obrázek bíle**, ve stylu Plus4U **Generace** a **Autor** (jen formát 2:3), **Logo společnosti** (Studio si ho pamatuje i pro další knihy) a **Načíst nastavení Plus4U…**, soubor exportovaný z editoru log Plus4U.

Návrh loga může udělat i agent. Do pole nad tlačítkem napište, co od loga chcete (např. *tmavě modrá, jednoduchá ikona antény, štítek BOOK*), a stiskněte **Navrhnout agentem** (⌘Enter).

### Vzory

**Vzory** jsou loga, podle kterých se nové logo řídí. Jsou společné pro všechny knihy. Vzor přidáte tlačítkem **Přidat vzor**: **Obrázek ze souboru…**, **Logo jiné knihy** ve Studiu, nebo **Logo kurzu z uuCourseKit Studia**. Obrázek nebo snímek obrazovky vložíte i schránkou: klikněte na řadu vzorů a stiskněte ⌘V. Vzor jde předat i v chatu.

Kliknutím na vzor zvolíte, co z něj **Převzít**: **Barvy**, **Styl**, **Motiv**, **Obrázek**. Do poznámky napište, co se vám na vzoru líbí (čte ji agent). **Převzít do loga** použije zaškrtnuté části. Při více vzorech **Zkombinovat** poskládá logo ze všech (pozdější vzor vyhrává) a tlačítko agenta se změní na **Navrhnout agentem podle vzorů**: napište, co z kterého vzoru vzít.

### Logo pro každý jazyk

Kniha s více jazyky má pro každý jazyk vlastní logo. Přepínač jazyků je v hlavičce návrháře. Jazyk, ve kterém logu chybí text, má **!** a nad náhledem je napsáno, co doplnit; jinak by logo ukázalo text jiného jazyka. **Název** píšete v každém jazyce; **Štítek podle jazyka** (např. *BOOK* / *KNIHA*) povolí jiný štítek pro každý jazyk. Obrázek je společný; vlastní obrázek jazyka nahrajete nebo vygenerujete v řádku pod ním. Hodí se, když obrázek obsahuje slova.

### Uložení a nahrání loga

- **Uložit obrázky** uloží všechny formáty do složky `logo/` knihy.
- **Nahrát do uuBookKit** (jen s právem publikovat) po potvrzení nahraje do knihy všech šest formátů za každý jazyk a nahradí současné logo. Kdo knihu otevře, uvidí nové logo hned, bez publikace.

## Barvy knihy

Karta **Barvy knihy** nastavuje barvy z nastavení knihy v uuBookKit. Náhled ukazuje horní lištu knihy v těchto barvách.

- **Hlavní barva**: kliknutím na vzorek vyberete barvu.
- **Písmo na ní**: **Světlé** nebo **Tmavé**.
- **Převzít z loga**: objeví se, když se barvy liší od barvy loga. Logo navržené ve Studiu dá svou barvu, jinak Studio vezme převažující barvu obrázku loga.
- **Jako jiná kniha**: vyberte **Kniha ve Studiu…**, nebo vložte odkaz na knihu uuBookKit a stiskněte **Převzít**. Převezmou se barvy knihy a styl nebo barvy loga.

Barvy se v uuBookKit změní s [publikací](11-history-and-publishing.md). Agent je umí nastavit také.

## Typy titulků

Karta **Typy titulků** odpovídá **Rejstříku titulků** v uuBookKit. Tabulka má **Kód** typu, **Název** v každém jazyce knihy a **Počet výskytů** titulků toho typu. Nová kniha má typy *figure* (Obrázek), *table* (Tabulka) a *diagram* (Diagram).

- Přejmenujete ho přepsáním názvu; uloží se po opuštění pole nebo Enterem.
- Nový typ přidáte v posledním řádku: kód (3 až 64 písmen bez diakritiky, číslic nebo `_`, např. `code`), název ve všech jazycích knihy (např. *Ukázka kódu*) a **Přidat typ**.
- Typ odeberete ikonou koše, jen když ho žádný titulek nepoužívá.
- Kód typu se nemění, titulky na něj odkazují.

uuBookKit čísluje každý typ zvlášť (*Ukázka kódu 2*) a vypíše ho v seznamu titulků. Když titulky knihy používají typ, který kniha nemá, karta to oznámí; uuBookKit by je ukázal bez názvu. Agent používá jen typy knihy a nový si přidá sám. Typy přijdou se **Stáhnout** a do uuBookKit jdou s **Publikovat**. Jak titulky vkládat, popisuje [Úpravy obsahu](04-editing-content.md).

## Jednotný vzhled knihy

Karta **Jednotný vzhled knihy** ukazuje, jak kniha sama píše stejný obsah: jaké komponenty a nastavení používá. Pravidla jsou odvozená ze sekcí, kde je kniha jednotná; v hlavičce je jejich počet a počet sekcí. Agent každou změnu sekce porovná s těmito pravidly a odchylku sjednotí. Stejnou kontrolu dělá aplikace po každém požadavku; celou knihu ukáže [Revize](08-review.md) v části Konzistence.

### Skladba stránek

Z čeho se skládá každá úroveň stránek: **Kapitoly**, **Podstránky** a **Hlubší podstránky** (např. perex, řádek karet, obsah kapitoly, textové sekce). Agent nové stránky staví stejně.

- **Vzor**: stránka, podle které agent staví chybějící části. **Automaticky** ji vybere Studio, nebo zvolte jinou.
- **Liší se: N** vypíše stránky, kterým nějaká část chybí, a **Doplnit N** je předá agentovi.
- **je jiná** u stránky řekne, že má vypadat jinak; její skladba se pak nehlídá. Takové stránky jsou vypsané pod **Jiné stránky**, kliknutím je začnete hlídat znovu.

### Komponenty a jejich nastavení

Každé pravidlo má název, hodnotu, technický název (tak ho zná agent) a kolik výskytů v knize ho dodržuje (např. *12/14*). Přepínač u pravidla:

- **Hlídat**: závazné pravidlo s hodnotou, kterou jste potvrdili. Změnu, která ho porušuje, agent bez uvedeného důvodu neuloží. Hodnota zůstává, i když se kniha později změní.
- **Automaticky**: doporučení. Změna se uloží, ale agent odchylku sjednotí, nebo řekne proč. Pravidlo se mění s knihou.
- **Vypnout**: pravidlo se nekontroluje.

**Sjednotit N** požádá agenta, aby místa, která se liší, upravil jako zbytek knihy. Sjednocení nikdy nemění vnitřek diagramu.

**Výjimky.** Když pravidlo knihy chce, aby sekce vypadala jinak (např. řádek karet na úvodní stránce kapitoly), agent ji zapíše jako výjimku s důvodem. Výjimky se do Sjednotit nepočítají a kontroly je nehlásí. Odkaz **výjimky: N** u pravidla je vypíše s důvody; **×** výjimku zruší.

Prvních osm pravidel je vidět hned, **Všechna pravidla (N)** ukáže zbytek.

## Styl formátování z jiných knih

Karta **Styl formátování z jiných knih** a její tlačítko **Vybrat knihy** otevře v [pravidlech](06-rules-and-materials.md) výběr knih (odkazem na uuBookKit nebo knihy ve Studiu). Agent je projde, zjistí, jaké komponenty a nastavení používají pro který obsah a jak stavějí stránky, a navrhne z jejich společného stylu pravidla vzhledu. Rozdíly mezi knihami vám předloží k rozhodnutí a pravidla zapíše až podle vašeho výběru.

## Šablony vzhledu stránek

Šablona si uloží přesný kód sekcí vzorové stránky. Agent podle ní postaví jinou stránku stejně a změní jen texty a hodnoty. Šablony jsou společné pro všechny knihy.

- **Vytvořit šablonu** z odkazu na stránku knihy uuBookKit (`…/book/page?code=…`), nebo **Z otevřené stránky**.
- **Náhled a pokyny** ukáže sekce šablony a pole **Pokyny pro agenta** (např. *hodnocení = náročnost stránky 1–5, čas v minutách podle délky textu*). Napište sem i to, pro které stránky šablona je (např. *šablona pro úvodní stránku knihy*).
- **Automatické použití:** když agent píše novou nebo dosud prázdnou stránku, pro kterou je podle pokynů některá šablona určená, použije ji sám. Hotové stránky bez požádání nepředělává a šablonu bez pokynů použije jen na vyžádání. Pravidla knihy mají před šablonou přednost.
- **Použít na stránku** požádá agenta, aby otevřenou stránku upravil podle šablony.
- Dvojklikem na název šablonu přejmenujete; ikony otevřou vzorovou stránku nebo šablonu odeberou.

V chatu stačí napsat „jako vzor“ a vložit odkaz.

## Obrázky v knize

Poslední část ukazuje všechny obrázky v sekcích knihy po stránkách: počet obrázků, stránek s obrázky a obrázků **bez popisku (alt)**. Obrázek bez popisku má štítek **bez alt**. Kliknutím na obrázek nebo název stránky stránku otevřete. **Doplnit popisky (alt) agentem** požádá agenta, aby chybějící popisy doplnil stránku po stránce v jazyce textu sekce.

## Generování obrázků

Obrázky do stránek a obrázek loga kreslí obrázkový model OpenAI nebo Google (Nano Banana). Zapněte ho v **Nastavení… → Integrace → Generování obrázků**: povolení, služba, její API klíč, model a **Kvalita** (**Výchozí (Střední)**, **Nízká**, **Vysoká**). Vysoká kvalita kreslí ostřejší detaily a čitelnější text, ale obrázek stojí víc (u OpenAI zhruba 3–4×, u Google zhruba 2×). Popis obrázku jde do zvolené služby. Více v kapitole [Nastavení a aktualizace](12-settings-and-updates.md).
