# 5. Agent

Agent je váš Claude Code (nebo Codex) s nástroji pro práci s knihou. Čte strukturu, stránky, pravidla a studijní materiály a píše či upravuje stránky přes stejné nástroje a stejnou kontrolu obsahu jako editory: každá sekce se před uložením ověří a sekce postavená z HTML místo komponent Uu5Bricks se neuloží.

Aplikace funguje i bez agenta: když na počítači není nainstalovaný a přihlášený Claude Code ani Codex, tlačítko **Agent** v hlavičce je neaktivní (s odkazem do **Nastavení…**) a tlačítka, která agenta potřebují, se skryjí. Editory, náhled, revize, stavy, historie, sdílení i publikace fungují dál. Agenta používá jen autor knihy; kdo má v knize roli recenzenta nebo čtenáře, chat nevidí.

## Chat

Chat je ukotvený vlevo od obsahu a je k dispozici po stažení knihy. **Agent → Zobrazit / skrýt agenta** (⇧⌘L) ho schová a ukáže, tlačítko **Agent** v hlavičce ho otevře. Tlačítka v hlavičce chatu:

- **Nová konverzace** (⇧⌘N): předchozí zůstane v historii,
- **Historie konverzací**: přepnutí na starší konverzaci, **Smazat konverzaci** (obsah knihy se nezmění),
- **Plány agenta** (⌥⌘P): návrhy a starší plány všech konverzací, viz Plány níže,
- **Plovoucí okno / ukotvený panel**: chat jako samostatné okno, které posunete za hlavičku a zvětšíte za okraje,
- **Minimalizovat chat**: plovoucí chat se změní v kulatou bublinu.

Pod hlavičkou jsou dvě karty: **Agent** (konverzace) a **Materiály** (materiály knihy, které přiložíte ke zprávě).

Napište, co má agent udělat, a stiskněte Enter (Shift+Enter je nový řádek). Například:

- *„Z přiložené prezentace napiš kapitolu Bezpečnost.“*
- *„Zreviduj jazyk stránky Microservices.“*
- *„Navrhni strukturu knihy podle podkladů.“*

Agent ví, kterou stránku máte otevřenou, takže stačí psát „tato stránka“. Píše v [jazyce úprav](09-translation.md); kniha ve více jazycích dostane text knihy (název, popis, úvod, O knize, logo) ve všech svých jazycích.

Na konci odpovědi agent navrhne **další krok**: ukáže se šedě v prázdném poli zprávy. **Tab** nebo **→** ho vloží do pole, kde ho upravíte nebo rovnou odešlete; když napíšete něco jiného, návrh se nepoužije.

Během práce chat ukazuje, co agent dělá (*Čtu stránku*, *Upravuji sekci*, *Kreslím diagram*, *Hledám v katalogu komponent uu5*…). **Zastavit** práci přeruší. Strom i otevřená stránka se po změnách agenta samy načtou znovu.

**Další zprávu můžete poslat i během práce.** Napište ji a stiskněte **Enter**: zařadí se do fronty nad polem zprávy a agent ji vezme, jakmile dokončí, na čem pracuje. Zprávy jdou po jedné v pořadí, v jakém jste je poslali; čekající zprávu můžete tužkou vrátit do pole a upravit, nebo křížkem odebrat. Do běžící práce zpráva nezasáhne; když má agent přestat hned, použijte **Zastavit**. Po zastavení, po chybě, nebo když na vás čeká návrh plánu či pravidel, fronta počká a pustíte ji tlačítkem **Pokračovat**.

## Režimy, Eco a model

Pod polem zprávy jsou volby pro tento požadavek:

- **Režim**: **Agent** rovnou píše a upravuje stránky knihy; **Plán** nejdřív navrhne strukturu a obsah a nic nezmění, dokud plán neschválíte.
- **Eco**: agent méně přemýšlí, mění jen to, oč žádáte, a odpovídá stručně (šetří tokeny).
- **Model**: modely Claude a, je-li nainstalovaný Codex, jeho modely. Výchozí model nastavíte v [Nastavení](12-settings-and-updates.md).
- **Effort**: sloupečky vedle modelu určují, jak důkladně model přemýšlí: **Low**, **Medium**, **High**, **Extra high**, **Max** (jen úrovně, které model má). Vyšší úroveň bývá pečlivější, ale pomalejší a spotřebuje víc tokenů. **Default** nechá úroveň podle nastavení Claude Code nebo Codexu. Volba se pamatuje pro každý model zvlášť; se zapnutým **Eco** platí vždy **Low**. U modelu bez úrovní se sloupečky nezobrazí.
- **Limity předplatného**: kroužek ukazuje čerpání předplatného (jako `/usage` v Claude Code); kliknutím uvidíte okna limitů a kdy se obnoví. Pod odpovědí je řádek se spotřebou tokenů.

Když v režimu Agent napíšete, že chcete plán, nad polem se objeví **Chcete nejdřív plán?** s tlačítkem **Přepnout na Plán**.

Třetí, pravidlový režim nepřepínáte: zapne se sám, když v konverzaci čeká **Návrh pravidel** (z příručky nebo ze vzorové knihy, viz [Pravidla a materiály](06-rules-and-materials.md)). Co v tu chvíli napíšete, mění návrh pravidel, ne knihu.

## Přílohy

Ke zprávě přiložíte:

- **soubory** (pptx, docx, pdf, md, html, txt): tlačítkem **Přiložit soubory** nebo přetažením do chatu. Soubory se přidají do studijních materiálů knihy a ke zprávě,
- **studijní materiály**: karta **Materiály** v chatu ukáže materiály knihy, **Přiložit** jeden přidá ke zprávě; **Spravovat materiály** otevře kartu Materiály knihy,
- **obrázek** (snímek obrazovky): vložte ho ⌘V nebo přetáhněte (nejvýš 10 MB); agent si ho prohlédne,
- **odkaz** ve zprávě: u knihy uuBookKit, dokumentu uuManagementKit nebo kurzu uuCourseKit aplikace nabídne stránky ke stažení, stáhne je s vaším přihlášením a přiloží jako materiál; webová stránka se stáhne i s obrázkem toho, jak vypadá,
- **@**: napište @ a vyberte stránku knihy, šablonu vzhledu nebo materiál. Stránka se v textu zprávy označí jako [#1], [#2]…

Stránku můžete také **přetáhnout ze stromu stránek do chatu** a sekci z otevřené stránky: připojí se ke zprávě jako *Část projektu* a vy jen napíšete, co s ní udělat. Přílohy jsou vidět nad polem zprávy a křížkem je odeberete.

### Komentáře pro agenta

U stránky ve stromu a u sekce na stránce je bublina **Komentář pro agenta**: napíšete, co tu má agent změnit (nebo kliknete na hotový štítek jako *Zkrátit*, *Doplnit příklad*, *Nepřesná fakta*). Komentář se uloží a **pošle se agentovi s příští zprávou v chatu**. Nad polem zprávy je pak proužek *N komentářů pro agenta · pošle se se zprávou*; když nic dalšího nenapíšete a jen odešlete, agent dostane pokyn vyřešit vaše komentáře. Stránka s komentářem má ve stromu značku.

Stejně se ke zprávě přidají komentáře z [Revize](08-review.md) poslané tlačítkem **Předat agentovi**.

## Plány

V režimu **Plán** agent odpoví plánem: navrženým stromem stránek (u každé co s ní plán udělá, cíl stránky, osnova sekcí a materiály), shrnutím a případně otázkami. Plán se otevře přes celé okno:

- **Číst**: strom stránek plánu. Stránky přetahujete myší (na okraj jiné stránky před ni nebo za ni, doprostřed jako podstránku); bublinou u stránky nebo sekce napíšete komentář pro agenta.
- **Upravit**: osnova s poli: **Název stránky**, cíl stránky, sekce (jedna na řádek), co plán se stránkou udělá (ponechat, nové, upravit, smazat, přesunout), přidávání, odsazení a odebírání stránek.
- **Shrnutí a otázky** jsou na začátku plánu, nad jeho strukturou: nejdřív shrnutí agenta (**Upravit text**), pod ním jeho otázky s možnostmi (**Jiné…** pro vlastní odpověď). **Upravit plán podle odpovědí** pošle odpovědi a agent plán přepracuje. Na obě části skočíte z obsahu vlevo; nezodpovězené otázky ukazuje i tlačítko **Otázky** v záhlaví.

Dole jsou akce **Revize** (pošle plán zpět s komentáři a obecnou poznámkou: **Poslat k přepracování**), **Zahodit plán**, **Návrh agenta** (zahodí vaše úpravy) a **Provést plán**, po úpravách **Provést upravený plán**. Agent pak plán provede v režimu Agent. Esc nebo křížek plán zavře. Plán, jehož provádění skončilo chybou nebo bylo zastaveno, je *nedokončený* a nabídne **Dokončit plán**.

Čeká-li plán na schválení, v hlavičce je **Plán ke schválení**. Všechny plány knihy ze všech konverzací (*návrh*, *schválený, provádí se*, *provedený*, *nedokončený*, *nahrazený novějším*, *zahozený*) najdete pod tlačítkem **Plány agenta** v hlavičce chatu: nahoře **Čeká na vás**, pod tím **Historie plánů**.

### Návrh na plán a dlouhá konverzace

- Když agent v režimu Agent jen navrhne změny, nad polem zprávy se objeví **Agent navrhl změny** s tlačítkem **Převést na plán**. Návrh se tak změní v plán ke schválení a nic se nezmění, dokud ho neschválíte.
- Když je konverzace dlouhá, aplikace nabídne **Konverzace je dlouhá** s tlačítkem **Pokračovat v nové konverzaci** (nebo **Naplánovat v nové konverzaci**). Agent napíše předávku (cíl, co je hotové, co zbývá, rozhodnutí) a nová konverzace ji má v poli zprávy; upravte ji, pokud chcete, a odešlete. Každý krok agenta totiž čte celou konverzaci znovu, nová je levnější a přesnější.

## Kontroly po každém požadavku

Když agent skončí, aplikace zkontroluje stránky, které změnil, a co najde, vrátí agentovi v téže konverzaci k opravě:

- **vzhled knihy**: sekce proti pravidlům vzhledu a skladba stránky proti ostatním stránkám stejné úrovně ([Vzhled](07-look.md)),
- **fakta knihy**: čísla, verze a limity proti rejstříku faktů; nová stránka s textem dostane zapsaná fakta ([Revize](08-review.md)),
- **obrázky, diagramy a tabulky**: titulek, zdroj obrázku (vygenerovaný obrázek to uvádí) a odkaz „obrázek N“ v textu, pokud to kniha dodržuje nebo to žádají její pravidla,
- **titulky**: číslo napsané ručně („Ukázka 3:“), titulek typu, který kniha nemá, a rejstřík, kterému chybí seznam nového typu titulků,
- **jazyky knihy**: text knihy nebo loga, který chybí v některém jazyce knihy.

Agent pak ještě projde změněné sekce pravidlo po pravidle a opraví, co pravidla porušuje. V režimu Eco proběhne toto kolo jen tehdy, když aplikace něco najde.

V chatu uvidíte řádek *Kontrola konzistence: … Agent je teď sjednotí.* Co zůstane i po opravě, ukáže řádek *Po kontrole zůstalo: …* s odkazem do **Vzhled** nebo **Revize → Fakta**.

Agent chyby **opravuje, nezahazuje**: když jeho kontrola, pravidlo knihy nebo kontrola aplikace najde chybu, opraví to místo a zkontroluje znovu. Když jeden postup dvakrát selže, zkusí jiný. Hotovou práci neodstraní s tím, že „neprošla“; když se mu to nepovede, nechá na stránce nejlepší verzi a napíše, co zbývá.

## Co agent smí a jak ho vrátit

- Agent mění soubory knihy jen přes své nástroje, s kontrolou obsahu jako editory. Do uuBookKit nezapisuje: změny odešlete až [publikací](11-history-and-publishing.md).
- Pravidla knihy zapisuje sám, bez vyzvání: pravidla, která vyslovíte, obecné pravidlo za vaší opravou a zvyklosti, které jeho práce ustálí (ty končí *(odvozeno)*, abyste je potvrdili nebo opravili). Na konci odpovědi řekne, která pravidla zapsal nebo změnil. Viz [Pravidla](06-rules-and-materials.md#pravidla).
- Číslované obrázky, diagramy, tabulky i ukázky kódu čísluje titulky uuBookKit, nikdy ručně; pro nový druh číslovaného obsahu nejdřív přidá typ titulků ([Vzhled](07-look.md)).
- Pod každým požadavkem se změnami jsou odkazy **Změny** (co požadavek změnil, otevře [Historii](11-history-and-publishing.md)) a **Vrátit** (vrátí vše, co požadavek změnil; aktuální stav se předtím uloží jako verze a zůstane v historii). Když se položky od té doby změnily, vraťte je v Historii změn.
