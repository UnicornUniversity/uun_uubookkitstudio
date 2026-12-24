# 12. Nastavení a aktualizace

## Nastavení

**Nastavení…** (⌘, v nabídce aplikace na macOS; na Windows a Linuxu **Soubor → Nastavení…**) obsahuje vše, co se nastavuje jednou pro celou aplikaci.

### Vzhled

- **Jazyk aplikace**: čeština nebo angličtina pro nabídky, dialogy a texty aplikace. Obsah knihy se nemění. Okno se po změně znovu načte. (Jazyk, ve kterém upravujete knihu, je jazyk úprav, viz [Obrazovka knihy](03-book-screen.md).)
- **Motiv**: **Světlý**, **Tmavý** nebo **Podle systému**.
- **Efekt skla**: průsvitné rozmazané plochy jako v macOS. Vypne se, když je v systému zapnuté Omezit průhlednost. Jen v macOS.

### AI agenti

- **Claude Code a pluginy**: **Otevřít** ukáže, co je nainstalované a přihlášené, pluginy aplikace a jejich stav (✓ v pořádku, ⚠ vypnutý nebo potřebuje aktualizaci, ✕ chybí; povinný nebo doporučený). Odtud se přihlásíte, nainstalujete pluginy a zkontrolujete a nainstalujete jejich aktualizace.
  - Povinné pluginy: **uubookkit** (čtení a zápis knih uuBookKit) a **uu5bricks** (komponenty Uu5Bricks a uu5string).
  - Doporučené: **uu5-development**, **uu-uubml-diagram** (diagramy uuBml) a **uumanagementkit** (dokumenty uuManagementKit jako materiály).
- **Codex a pluginy**: totéž pro Codex; stejné pluginy se instalují do Codexu.
- **Přístup do uuCodebase**: když nějaký plugin chybí (a kdykoli tlačítkem **Přístup do uuCodebase** v dialogu), oba dialogy ukážou, jestli funguje přístup k uuCodebase, odkud se pluginy stahují. Postupně: git, klíč SSH (bez hesla nebo načtený v ssh-agentu – agent se na heslo zeptat neumí), ověřený server uuCodebase a přístup ke každému repozitáři. Kdo klíč SSH ještě nemá, vytvoří ho tlačítkem **Vytvořit SSH klíč** (ed25519, nikdy nepřepíše existující klíč): heslo je nepovinné, ale uuCodebase doporučuje aspoň 12 znaků. Klíč s heslem aplikace načte do ssh-agenta (na macOS i do Klíčenky). Veřejnou část zkopíruje do schránky a tlačítkem **Uložit do uuCodebase** ji uloží do uuCodebase s vaším přihlášením Plus4U (uuCodebase si pamatuje jeden klíč na uživatele, takže nahradí ten předchozí; aplikace se před tím zeptá). Stejné tlačítko je i u repozitáře, kam vás uuCodebase nepustí. Ruční postup (kopírování klíče, příkazy do terminálu, návody uuCodebase) je sbalený pod **Nastavit ručně**. Když je vše v pořádku, sekce ukáže jen jeden řádek. U každého kroku je, co udělat: příkaz ke zkopírování, **Kopírovat veřejný klíč**, **Otevřít uuCodebase** (stránka Home, kam se veřejný klíč ukládá) nebo **Ověřit a důvěřovat** (aplikace porovná klíč serveru s oficiálním otiskem uuCodebase a teprve pak ho uloží do `~/.ssh/known_hosts`). Dole jsou odkazy na návod ke klíči SSH a na příručku uuCodebase.
- **Výchozí model**: model, se kterým začíná chat a jazyková kontrola, když otevřete okno. U jednotlivého požadavku ho můžete změnit. Volba **Naposledy použitý** nechá každé místo začít modelem, který jste v něm použili naposledy.

Viz také [Začínáme](01-getting-started.md).

### Integrace

- **Generování obrázků**: obrázky do stránek knihy (vložení obrázku do sekce i agent). **Nastavit** otevře dialog, kde zapnete **Povolit generování obrázků**, vyberete **Službu** (**OpenAI**, nebo **Google (Nano Banana)**), zadáte její API klíč, vyberete model (nebo **Jiný model** a napíšete jeho název) a **Kvalitu** (**Nízká**, **Střední**, **Vysoká**). U OpenAI vysoká kreslí ostřejší detaily a čitelnější text, ale obrázek stojí zhruba 3–4× víc. U Google kvalita určuje rozlišení (1K, 2K, 4K) a vysoká stojí zhruba 2× víc než střední. Každá služba má svůj klíč a model, přepnutím o ně nepřijdete. Řádek ukazuje stav: zapnuto, bez klíče, vypnuto. **Odstranit uložený klíč** klíč smaže. Popisy obrázků a obrázky použité jako předloha se posílají do zvolené služby. Průhledné pozadí a úpravu jen části obrázku umí z modelů Google jen `gemini-nano-banana-3`. Viz [Úpravy obsahu](04-editing-content.md).

**Esc** zavře dialog.

## Aktualizace

Aplikace při startu a pak průběžně (novou verzi aplikace každou půlhodinu, pluginy každých 6 hodin) zjišťuje, zda je k dispozici:

- **novější verze aplikace**: pruh *Je k dispozici verze X* s tlačítky **Aktualizovat** (stáhne, nainstaluje a restartuje), **Novinky** (poznámky k vydání na GitHubu) a **Později**,
- **novější pluginy** Claude Code nebo Codexu: pruh *Aktualizace pluginů: …* s **Aktualizovat** a **Později**. Pluginy platí od příští zprávy agentovi.

Pruhy se ukazují v přehledu knih (Dashboard) a pod hlavičkou obrazovky knihy. **Později** nabídku schová, dokud nepřijde novější.

Ručně zkontrolujete aktualizace přes **Nápověda → Zkontrolovat aktualizace…** (na macOS také v nabídce aplikace). Aplikace řekne, zda je aktuální, a zkontroluje i pluginy.

Když novinky verze říkají, že se agent chová jinak (nové pokyny pro agenta), po aktualizaci aplikaci restartujte a v chatu začněte **Novou konverzaci**. Starší konverzace pokračuje s pokyny, se kterými začala. Někdy novinky žádají i nové stažení knihy (**Stáhnout**), aby studio načetlo něco, co dřív nečetlo.

Aktualizace aplikace nahradí kopii ve složce Aplikace a nepotřebuje znovu příkaz `xattr`. Spustíte-li aplikaci přímo ze staženého obrazu nebo ze složky, kam nemůže zapisovat, řekne, že se tu sama aktualizovat neumí; přesuňte ji do složky Aplikace.

Všechny verze a jejich novinky jsou na [stránce vydání](https://github.com/UnicornUniversity/uun_uubookkitstudio/releases) (soubory `uuBookKit-Studio-<verze>-arm64.dmg` a `.zip`).
