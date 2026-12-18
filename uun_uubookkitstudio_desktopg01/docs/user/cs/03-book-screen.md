# 3. Obrazovka knihy

Obrazovka knihy má tři části: vlevo **agenta** (chat, viz [Agent](05-agent.md)), vedle něj **strom knihy** a vpravo **obsah** se záložkami. Nahoře je hlavička s přepínačem knihy a hlavními akcemi.

## Hlavička

- **Přepínač knihy** (logo a název knihy ▾): nahoře celý název knihy, kdy byla stažená, počet lokálních změn a vaše role v knize; pod ním **Pravidla knihy**, **Studijní materiály** (s počtem, nebo *žádné*) a **Historie změn**; v části **uuBookKit** **Stáhnout znovu** (⇧⌘R; před prvním stažením **Stáhnout knihu**) a **Otevřít v uuBookKit**; v části **Přepnout knihu** ostatní propojené knihy; dole **Všechny knihy** (⇧⌘D) a **Přidat knihu**.
- **Plán ke schválení**: objeví se, když agent navrhl plán a čeká na vás. Kliknutím ho otevřete (viz [Agent](05-agent.md)).
- **Agent**: ukáže skrytý chat (⇧⌘L). Bez nainstalovaného a přihlášeného agenta je tlačítko neaktivní.
- **Náhled**: kniha očima čtenáře a revize stránek (⌥⌘V, viz [Revize](08-review.md)).
- **Stáhnout**: načte aktuální stav z uuBookKit (⇧⌘R, viz [Přidání a stažení knihy](02-linking-books.md)). Bez přihlášení do Plus4U je neaktivní.
- **Publikovat**: otevře publikaci; číslo na tlačítku je počet lokálních změn (⇧⌘P, viz [Historie, sdílení a publikace](11-history-and-publishing.md)). Před prvním stažením je na jeho místě **Stáhnout knihu**.
- **Tlačítko účtu** Plus4U.

Nad obsahem je řádek se stavem knihy: **staženo …** (kliknutím knihu znovu stáhnete), **otevřít v uuBookKit ↗** (kniha v prohlížeči), **lokální změny: N** (kliknutím otevřete publikaci) a u jiné role než autor i ta role (například *jen revize (Reviewers)*). Vpravo v tomtéž řádku je u vícejazyčné knihy přepínač **Jazyk úprav**.

## Jazyk úprav

Kniha může mít víc jazyků (např. `cs` a `en`). Přepínač jazyků vpravo nad záložkami určuje, ve kterém jazyce upravujete texty: editory, strom, náhled i agent pracují s vybraným jazykem. Ostatní jazyky se nemění. Přepínač je vidět jen tehdy, když má kniha víc jazyků; bez volby se použije hlavní jazyk knihy. Aplikace si volbu pamatuje pro každou knihu zvlášť. Jazyky knihy a překlad spravujete na záložce Překlad (viz [Překlad](09-translation.md)).

Jazyk úprav není jazyk aplikace. Jazyk nabídek a dialogů (čeština nebo angličtina) se nastavuje v [Nastavení](12-settings-and-updates.md).

## Strom knihy

Strom ukazuje stránky knihy v pořadí uuBookKit; podstránky jsou odsazené pod svou nadřazenou stránkou. Nahoře je nadpis **Struktura knihy** s tlačítkem **+** (**Přidat stránku za vybranou**) a pod ním:

- pole **Hledat v knize (⌘F)**: filtruje stránky podle názvu, číslo vedle ukazuje počet nalezených; Esc pole vymaže,
- **Pravidla knihy** (otevře pravidla, viz [Pravidla a materiály](06-rules-and-materials.md)),
- **Začít revizi** / **Pokračovat v revizi** / **Revize hotová**: otevře náhled v režimu Revidovat u další nezrevidované stránky; pruh a číslo ukazují, kolik stránek je zrevidovaných (⚠ značí, že se některé po revizi změnily),
- stránky knihy.

U každé stránky je:

- barevná tečka jejího [stavu](10-states.md); **pravým tlačítkem** stav změníte,
- ikona přeškrtnutého oka u stránky skryté v uuBookKit (název je pak šedý),
- ikona komentáře: ke stránce nebo její sekci máte komentář pro agenta, který se pošle s příští zprávou,
- ikona vrstev: stránka je nejednotná se zbytkem knihy; kliknutím otevřete Revize → Konzistence, kde je oprava,
- ✓ **Zrevidováno**, nebo ⚠ **Změněno po revizi: projděte znovu**,
- vpravo počet otevřených komentářů revize, jinak počet sekcí stránky.

Na značky stačí najet myší a ukáže se jejich popis. Kliknutím na stránku ji otevřete (viz oddíl Stránka níže).

### Výběr a přesouvání stránek

- **⌘ + klik** přidá stránku do výběru nebo ji z něj odebere, **⇧ + klik** vybere souvislý úsek. U víc vybraných stránek se pod stromem objeví lišta s počtem stránek a akcemi **Stav…**, **Skrýt**, **Zobrazit** a **Zrušit výběr**. Pravé tlačítko na vybrané stránce nastaví stav všem vybraným.
- **Přetažením** stránku přesunete: horní nebo dolní polovina řádku určuje, zda půjde před, nebo za něj, a pohyb myši doleva či doprava během tažení mění hloubku zanoření. Podstránky jdou s ní. Při filtrovaném stromu se nepřesouvá.
- **⌥→** a **⌥←** na vybraném řádku stránku zanoří pod předchozí, nebo ji posunou o úroveň výš.
- Stránku můžete přetáhnout i do chatu: agent tak dostane odkaz na ni.

Každou změnu struktury vrátíte ⌘Z. Do uuBookKit se dostane až publikací.

### Připnutí a schování stromu

Tlačítko se špendlíkem v hlavičce stromu (**Odepnout** / **Připnout vedle obsahu**) strom schová k levému okraji. Zůstane tam úzká lišta s ikonami **Pravidla knihy**, **Struktura knihy** a **Přidat stránku**; po najetí myší nebo kliknutí na ikonu struktury strom vyjede přes obsah. V úzkém okně (pod zhruba 820 bodů) se strom chová takto vždy a po výběru stránky se zase schová. Aplikace si volbu pamatuje.

## Záložky

| Záložka | Co ukazuje |
| --- | --- |
| **Přehled** | Dlaždice **Obsah**, **Revize**, **Překlad** a **Materiály**, **Obsah po kapitolách** a **Stavy stránek** (viz oddíl Přehled níže). |
| **Struktura** | Kniha nakreslená jako kapitoly a karty stránek, kde strukturu upravíte: posunout, zanořit, skrýt, přidat, smazat, přetáhnout ([Úpravy obsahu](04-editing-content.md)). |
| **O knize** | Co kniha ukazuje mimo své stránky: stránka O knize, autoři, tiráž, nastavení knihy a zpětná vazba ([Úpravy obsahu](04-editing-content.md)). |
| **Materiály** | Podklady, ze kterých agent píše: soubory, knihy uuBookKit, dokumenty uuManagementKit, web ([Pravidla a materiály](06-rules-and-materials.md)). |
| **Vzhled** | Logo knihy, barvy, jednotný vzhled stránek, typy titulků a obrázky knihy ([Vzhled](07-look.md)). |
| **Revize** | Komentáře a návrhy revize, kontroly agentem, konzistence a fakta knihy ([Revize](08-review.md)). |
| **Překlad** | Jazyky knihy, co je v kterém jazyce přeložené, slovník knihy ([Překlad](09-translation.md)). |
| **Stavy** | Kolik stránek je v jakém stavu a hromadné změny stavu ([Stavy](10-states.md)). |
| **Historie** | Kdo co kdy změnil, vracení změn a verze knihy ([Historie, sdílení a publikace](11-history-and-publishing.md)). |
| *otevřená položka* | Stránka vybraná ve stromu, **Pravidla knihy** nebo publikace se otevře jako samostatná stránka: záložky nahoře pak nejsou zvýrazněné a zpět se dostanete kliknutím na záložku. |

Záložky mezi sebou přepínáte i zkratkami ⌘1 až ⌘8 (Přehled, Struktura, Materiály, Vzhled, Revize, Překlad, Stavy, Historie) nebo z menu **Kniha**. Před stažením knihy jsou vidět jen Přehled, Materiály a Historie, ostatní přibudou po stažení. Odznak u záložky ukazuje počet: u Materiálů počet materiálů, u Revize oranžově počet otevřených komentářů, u Historie počet nepublikovaných změn.

## Stránka

Otevřená stránka ukazuje své sekce pod sebou tak, jak je ukáže uuBookKit; jak je upravit, popisuje [Úpravy obsahu](04-editing-content.md). Nad stránkou je cesta k ní (nadřazené stránky; kliknutím je otevřete) a vpravo listování: **Předchozí stránka** a **Další stránka** s pořadím stránky v knize (např. *12 / 40*). Totéž dělají zkratky ⌥⌘← a ⌥⌘→.

Tlačítko **Na celou šířku** v nástrojích stránky odsune agenta a strom stranou (strom zůstane jako lišta u okraje), aby se stránka dobře revidovala; šipkami ← a → pak listujete stránkami. **Zúžit** vrátí rozložení zpět.

## Přehled

Záložka **Přehled** je výchozí. Nahoře jsou čtyři dlaždice:

- **Obsah**: počet stránek, sekcí a kapitol (kapitola je stránka bez odsazení i se stránkami pod ní) a skrytých stránek,
- **Revize**: kolik stránek je zrevidovaných, kolik se změnilo po revizi a kolik komentářů je otevřených,
- **Překlad**: jazyky knihy a jak jsou přeložené; kliknutím otevřete záložku Překlad,
- **Materiály**: počet materiálů; kliknutím otevřete záložku Materiály.

Pod nimi **Obsah po kapitolách** (kliknutím na kapitolu ji otevřete) a **Stavy stránek** (kliknutím otevřete záložku Stavy).

## Role v knize

Co v knize smíte, určují vaše profily v uuBookKit. Aplikace se na ně ptá při každém otevření a stažení knihy:

| Role v uuBookKit | Co smíte ve Studiu |
| --- | --- |
| Authorities, Executives (**autor**) | Vše: upravovat, používat agenta, publikovat. |
| Reviewers (**jen revize (Reviewers)**) | Číst, revidovat a komentovat. Obsah neupravujete, agent, Pravidla knihy, Stavy, Historie a Publikovat nejsou k dispozici. |
| Readers, TestReaders (**jen čtení**) | Jen náhled knihy přes celé okno; jeho zavřením se vrátíte k přehledu knih. |
| bez profilu (**bez oprávnění v knize**) | Stejně jako jen čtení. |

Dokud aplikace roli nezná (kniha ještě nebyla otevřená s přihlášením), nic neomezuje. Role se ukazuje v přepínači knihy a u jiné role než autor i v řádku se stavem knihy.
