# 11. Historie, sdílení a publikace

Všechny změny knihy jsou nejdřív jen ve vašem počítači. Do uuBookKit je zapíše až **publikace**, kterou spouštíte vy; agent do uuBookKit nikdy nepíše. Do té doby každou změnu vrátíte a v **Historii** uvidíte, kdo co změnil.

## Vracení změn

**⌘Z** mimo textové pole (nebo **Úpravy → Zpět**) vrátí poslední změnu knihy: uložení sekce, přejmenování, přesun nebo smazání stránky, změnu stavu, přijatý návrh úpravy. **⇧⌘Z** (**Úpravy → Znovu**) ji zopakuje.

- V textovém poli a v editoru sekce ⌘Z vrací psaní, ne změny knihy.
- Vracení platí pro otevřenou knihu, dokud běží aplikace. Stažení knihy ho začne znovu.
- Když agent mezitím změnil tytéž stránky nebo sekce, vracení se zastaví, aby jeho změny nepřepsalo. Pak použijte historii změn.

## Historie změn

Záložka **Historie** (⌘8, **Kniha → Historie**, také **Historie změn** v menu knihy v hlavičce) ukazuje, **kdo, kdy a čím** knihu změnil. Přepínač nahoře přepíná mezi **Změny** (tento přehled) a **Verze** (uložené verze celé knihy, viz níže). Číslo na záložce je počet nepublikovaných změn. V chatu je u kroku agenta, který knihu změnil, **Změny** (otevře historii) a **Vrátit** (vrátí vše, co požadavek změnil). Historie se ukládá ke knize na disk, takže zůstane i po zavření aplikace. Zapisuje se do ní:

| Druh | Co |
| --- | --- |
| **Úprava** | vaše změny v editorech a ve stromu; opakovaná uložení týchž položek během dvou minut jsou jeden záznam |
| **Agent** | všechny změny z jednoho požadavku na agenta jako jeden záznam, pojmenovaný podle požadavku |
| **Zpět** / **Znovu** | vrácení a zopakování přes ⌘Z a ⇧⌘Z |
| **Stažení** | co stažení z uuBookKit v knize změnilo |
| **Publikace** | co odešlo do uuBookKit |
| **Převzetí** | změny převzaté od kolegy |
| **Obnova** | vrácení změny z historie |

Záznamy jsou po dnech (**Dnes**, **Včera**…), mezi nimi jsou jako milníky verze. Nahoře filtrujete podle druhu změny (**Všechny změny**), autora (**Všichni autoři**), druhu položky (**Všechny položky**: Kniha, Struktura, Stránka, Sekce) a textem (**Hledat v názvech…**). **Jen od poslední publikace** ukáže, co se stalo od poslední publikace nebo stažení. Starší záznamy načte **Načíst starší**.

Kliknutím záznam rozbalíte: změněné položky jsou seskupené podle stránky, u každé je, co se změnilo (*nové*, *odebráno*, *změněno* a pole jako název, perex, stav nebo obsah). Po kliknutí na položku můžete:

- **Otevřít stránku** v editoru,
- **Vrátit tuto změnu**: položka dostane podobu, jakou měla před touto změnou,
- **Obnovit tuto verzi**: položka dostane podobu, jakou měla po této změně.

U záznamu s více položkami je **Vrátit celou změnu (N)**. Záznamy publikace vrátit nejde. Když položku od té doby někdo změnil, aplikace se zeptá **Přepsat pozdější změny?**. Před každým vrácením se aktuální stav uloží jako verze a vrácení se zapíše do historie (**Obnova**), takže jde vrátit i ono.

Historie je jen na vašem počítači. Kolegové ji nevidí; jejich změny se v ní objeví při stažení.

## Verze

**Historie › Verze** ukazuje uložené verze celé knihy s časem a počtem stránek a sekcí. Verze vznikají samy:

| Druh | Kdy |
| --- | --- |
| **Stažení z uuBookKit** | po každém stažení knihy |
| **Před stažením** | před stažením, když máte nepublikované změny |
| **Před publikací** | před každou publikací (a před zrušením publikace stránky) |
| **Publikace do uuBookKit** | po každé publikaci |
| **Před obnovením** | před vrácením změny z historie |
| **Před převzetím změn** | před převzetím změn od kolegy |

Verze jsou jen pro čtení: celou verzi v aplikaci obnovit nejde. Jednotlivé stránky a sekce vrátíte v historii změn.

## Nové stažení

Tlačítko **Stáhnout** v hlavičce (⇧⌘R, **Kniha → Stáhnout z uuBookKit**, nebo odkaz *staženo …* pod hlavičkou) načte aktuální stav knihy z uuBookKit. Musíte být přihlášení do Plus4U.

Stažení **nahradí** knihu v počítači stavem z uuBookKit; lokální změny neslučuje. Když máte nepublikované změny, uloží se předtím do verze **Před stažením** a hláška po stažení napíše, kolik jich bylo. Proto před stažením změny publikujte (nebo je předejte kolegovi). Jednotlivé změny pak můžete vrátit v historii změn (**Obnovit tuto verzi** u záznamu vaší úpravy).

Se stažením se načtou také:

- nové **komentáře z uuBookKit** (viz [Revize](08-review.md)); komentáře ve Studiu se znovu přichytí ke svému textu,
- obrázky, logo, citované položky slovníku a typy titulků knihy,
- **sdílená data** od kolegů, pokud tím nic ve Studiu nepřijdete (viz níže).

Hláška po stažení řekne, kolik stránek a sekcí kniha má, kolik přišlo nových komentářů a jestli některé položky neodpovídají modelu.

## Sdílená data

Pravidla knihy, materiály, komentáře revize, komentáře pro agenta, persony, překlady a glosář jsou jen ve Studiu. Ostatním autorům je předáte přes uuBookKit jako jeden soubor knihy (kód `bkstudio-data`). Osobní poznámky se nesdílí.

- S každou **publikací** se sdílená data nahrají do knihy sama.
- S každým **stažením** se sama načtou, pokud tím nic ve Studiu nepřijdete. Jinak se nad knihou ukáže proužek *V knize jsou sdílená pravidla, materiály a komentáře od jiného autora* s tlačítky **Načíst** a **Teď ne**.

Na záložkách **Publikace** a **Revize** je lišta **Sdílená data**, ale jen když je co dělat (v knize jsou novější data, nebo máte něco nenahraného). Tlačítko **Načíst z knihy** je načte, **Předat kolegům** je nahraje hned, bez publikace.

Při načtení se komentáře **sloučí** s vašimi, pravidla a materiály se převezmou z knihy a váš předchozí stav se zálohuje do `.studio/backups`. Když mezitím nahrál někdo jiný, aplikace nabídne **Načíst, sloučit a nahrát**. Když jste od posledního nahrání změnili pravidla nebo materiály a v knize nic nového není, **Načíst a přepsat** je nahradí verzí z knihy.

## Předání změn kolegovi k publikaci

Když změny nemůžete nebo nechcete publikovat sami, na záložce **Publikace** u počtu nepublikovaných změn klikněte na **Předat kolegovi**, napište **Poznámku pro kolegu (nepovinnou)** a klikněte na **Předat**. Změny se uloží jako soubor knihy v uuBookKit spolu se sdílenými daty (komentáře, pravidla, materiály); do knihy se nic nezapíše. Když v knize čekají změny předané někým jiným, předání je nahradí; aplikace na to upozorní.

Kolegovi se po otevření knihy ukáže proužek, že jste předali nepublikované změny ke kontrole a publikaci, i s poznámkou. **Převzít** otevře dialog **Převzít předané změny**:

- kolik změn se převezme, kolik už má stejných a kolik je **konfliktů** (položku změnil i on). U konfliktu zvolí **Moje**, nebo **Převzaté**; u sekce si může **Ukázat rozdíly po slovech**,
- když jste vycházeli z novějšího stavu knihy v uuBookKit, dialog doporučí knihu nejdřív stáhnout,
- **Převzít změny** je zapíše do jeho Studia. Předtím se uloží verze **Před převzetím změn** a převzetí se zapíše do historie.

Pak kolega změny zkontroluje a publikuje. Vám se na záložce **Publikace** potom ukáže, že vaše změny publikoval, a knihu si stáhnete.

## Publikace

Publikace odešle lokální změny do knihy v uuBookKit. Otevřete ji tlačítkem **Publikovat** v hlavičce (číslo na něm je počet lokálních změn), **Kniha → Publikovat do uuBookKit…** (⇧⌘P) nebo odkazem *lokální změny: N* pod hlavičkou. Musíte být přihlášení do Plus4U a mít v knize právo publikovat.

### Co se odešle

Aplikace porovná tři stavy každé stránky a sekce: poslední stažení (nebo publikaci), váš pracovní stav a knihu v uuBookKit teď. Změna jen u vás se odešle, změna jen v uuBookKit se po publikaci převezme do Studia a změna na obou stranách je konflikt. Stránky se porovnávají po polích (název, stav, pořadí sekcí), takže přejmenování tady a změna stavu v uuBookKit se nesrazí.

Změny jsou ve skupinách: **Nové stránky**, **Stránky do koše**, **Přesuny, odsazení a viditelnost**, **Názvy stránek**, **Stavy stránek**, **Upravené sekce**, **Nové sekce**, **Odebrané sekce**, **Pořadí sekcí**, **Perexy stránek**, **Vlastnosti knihy** a **Texty knihy**. Kliknutím na položku otevřete stránku. Dál mohou být skupiny:

- **Nelze publikovat**: sekce, do které úprava zanesla chybu v uu5stringu; opravte ji a zkontrolujte znovu,
- **Změny z uuBookKit**: co mezitím někdo udělal v uuBookKit; po publikaci se převezme do Studia. Změny provedené jen v uuBookKit publikace nepřepíše.

**Zkontrolovat znovu** porovnání zopakuje. Když se kniha od uuBookKit neliší, uvidíte **Vše je publikované** s časem ověření.

Nahoře je přepínač **Všechny změny (N)** / **Vybrat…** a volba **I nezměněné (poslat znovu)**. Jsou tam vždy, i když je vše publikované.

### Vybrat, co publikovat

Přepnutím na **Vybrat…** se ukáže strom **Co publikovat** (*vybráno N z M*): nahoře **Nastavení knihy**, pod ním stránky knihy. Zaškrtnutí stránky vybere všechny její změny, zaškrtnutí kapitoly i její podstránky; stránka beze změny je ve stromu jen kvůli svému místu. **Vybrat vše** a **Zrušit výběr** platí pro celý strom. Co vybrané změny potřebují, se přidá samo a vypíše se pod stromem (*Kvůli návaznosti se publikuje i: …*), například nová stránka, za kterou má přijít vybraná nová stránka. Ostatní zůstane nepublikované. Konflikty mimo vybrané publikaci nebrání a počkají.

### Poslat znovu i nezměněné

Zapnutím **I nezměněné (poslat znovu)** se do uuBookKit znovu pošlou i sekce beze změny (třeba po změně formátu); přepínač pak místo *Všechny změny* ukazuje **Vše**. Změny provedené jen v uuBookKit se nepřepíšou. Spolu s **Vybrat…** pošlete znovu jen vybrané stránky.

### Konflikty

Konflikt je položka změněná u vás i v uuBookKit od posledního stažení. Karta **Rozhodněte N konfliktů** nahoře má tlačítko **Ukázat konflikty**, které sjede ke skupině **Konflikty – změněno tady i v uuBookKit**. U každého řádku zvolte **Co platí**: **Moje** (odešle se vaše verze), nebo **Z uuBookKit** (verze z uuBookKit se při publikaci převezme do Studia). **Porovnat** ukáže obě verze, u sekce rozdíly po slovech; když je text stejný a liší se jen zápis uu5 (například vlastnost diagramu), ukáže změněná místa zdroje. Tlačítka **Vše moje** a **Vše z uuBookKit** rozhodnou všechny najednou. Stránku, kterou někdo v uuBookKit odstranil, odtud obnovit nejde.

Bez rozhodnutí konfliktů publikovat nejde. Vaše verze zůstane i ve verzi **Před publikací**.

### Publikování

1. Klikněte na **Publikovat (N)**.
2. Potvrzovací dialog **Publikovat do uuBookKit?** řekne, kolik změn se zapíše (nové stránky, upravené sekce, stránky do koše). S publikací se do knihy nahrají i sdílená data.
3. Po potvrzení aplikace uloží verzi **Před publikací** a provede změny jednu po druhé; průběh je vidět nad seznamem. Nakonec načte výsledek z uuBookKit.

Změny jdou ve správném pořadí: nové stránky na své místo, stránky do koše, přesuny, odsazení a viditelnost, názvy, stavy, sekce (každá se na dobu zápisu zamkne a pak odemkne), nové a odebrané sekce, pořadí sekcí a nakonec vlastnosti knihy. Nové obrázky se nahrají napřed, takže texty už nesou adresy z uuBookKit.

### Když publikace neprojde celá

Výsledek napíše, kolik změn se publikovalo a které se nepovedly: například *mezitím změněno v uuBookKit — porovnejte znovu* nebo *sekci má zamčenou někdo jiný*. Co se nepovedlo, zůstává mezi nepublikovanými změnami; klikněte na **Zkontrolovat znovu** a publikujte. Nové stránky a sekce dostanou kód z uuBookKit hned po vytvoření, takže další publikace je nevytvoří podruhé. Stav před publikací najdete ve **Verzích**.

## Zrušení publikace stránky

Publikovanou stránku stáhnete z knihy ikonou **Zrušit publikaci** nad stránkou v editoru. Stránka i s publikovanými podstránkami půjde v uuBookKit do koše (obnovit ji jde tam z koše). Ve Studiu zůstane i s textem, perexem a místem v knize jako nepublikovaná a další publikace ji vytvoří znovu.

## Otevřít knihu v uuBookKit

**Kniha → Otevřít v uuBookKit** (nebo **Otevřít v uuBookKit** v menu knihy v hlavičce a odkaz *otevřít v uuBookKit ↗* pod hlavičkou) otevře propojenou knihu v prohlížeči. Ikona nad stránkou otevře přímo tu stránku.
