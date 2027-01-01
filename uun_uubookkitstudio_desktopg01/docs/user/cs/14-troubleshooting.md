# 14. Řešení potíží

## Aplikace se nespustí

macOS hlásí, že je aplikace poškozená nebo od neznámého vývojáře. Sestavení nejsou notarizovaná; jednou spusťte v Terminálu:

```bash
xattr -dr com.apple.quarantine "/Applications/uuBookKit Studio.app"
```

## Agent chybí, neodpovídá nebo hlásí chybu

- Tlačítko **Agent** je neaktivní s nápovědou *Agent není k dispozici*: není nainstalovaný nebo přihlášený ani Claude Code, ani Codex. Otevřete **Nastavení… → Claude Code a pluginy → Otevřít** a zkontrolujte, že je Claude Code nainstalovaný a přihlášený. **Zkontrolovat znovu** stav obnoví.
- Agenta nevidíte vůbec: v uuBookKit máte v knize jen roli recenzenta nebo čtenáře. Recenzent knihu prochází a komentuje, čtenář ji vidí jen v náhledu. Upravovat, používat agenta a publikovat může autor (Authorities, Executives).
- Chybějící pluginy (povinné jsou **uubookkit** a **uu5bricks**) nainstalujte tlačítkem **Nainstalovat pluginy**. Instalace z uuCodebase potřebuje přístup přes SSH; když selže, projděte v témže dialogu část **Přístup do uuCodebase** – ukáže, který krok chybí (git, klíč SSH, ověření serveru, přístup k repozitáři) a co s ním. Viz [Nastavení a aktualizace](12-settings-and-updates.md).
- Vyčerpané předplatné ukáže kroužek **Limity předplatného** v chatu; zkuste jiný model nebo počkejte, až se limit obnoví.
- U Codexu se přihlaste v Terminálu příkazem `codex login`.
- Agent se zasekl: **Zastavit** a zkuste to znovu, případně v **Nové konverzaci**. Dlouhé konverzace jsou dražší a aplikace sama nabídne pokračovat v nové; **Eco** šetří tokeny.
- Agent po aktualizaci nedělá, co popisují novinky: restartujte aplikaci a začněte **Novou konverzaci** ([Aktualizace](12-settings-and-updates.md#aktualizace)).

## Plus4U

- Tlačítko účtu hlásí, že přihlášení do Plus4U vypršelo: klikněte na něj a přihlaste se znovu.
- **Stáhnout**, **Stáhnout knihu** a **Publikovat** jsou neaktivní: nejste přihlášení do Plus4U.
- Název knihy se při přidání nenačte (*název se načte po přihlášení*): přihlaste se, nebo ho zadejte ručně do pole **Název v Studiu**.
- Adresa se nepřijme (*Neplatná adresa knihy uuBookKit.*): vložte adresu knihy uuBookKit nebo kterékoli její stránky, zkopírovanou z prohlížeče.

## Kniha už je propojená

Při přidání knihy dialog hlásí *Kniha už je propojená jako „…“* a **Přidat a stáhnout** je neaktivní. Jedna kniha uuBookKit smí mít ve studiu jen jeden projekt, jinak by dva projekty publikovaly jeden přes druhý. Otevřete existující projekt z přehledu knih (nebo **Soubor → Otevřít knihu**). Chcete-li začít znovu, propojenou knihu nejdřív odeberte; její složka jde do koše a v uuBookKit se nic nezmění.

## Sekci nejde zobrazit v editoru

Editor u sekce hlásí *Sekci se v editoru nepodařilo vykreslit*, nebo místo komponenty ukazuje *[…: nejde zobrazit, upravte ho ve Zdroji]*. Starší knihy často míchají staré a nové komponenty a některé editor nevykreslí. Klikněte na **Upravit ve Zdroji** a upravte uu5string sekce přímo, nebo požádejte agenta. Ostatní sekce stránky fungují dál. Viz [Úpravy obsahu](04-editing-content.md).

## Změny zmizely po stažení

Stažení z uuBookKit přepisuje pracovní stav knihy; změny nespojuje. Lokální změny jsou ve verzi **Před stažením**: na záložce **Historie** v části **Verze** ji najdete a **Obnovit tuto verzi**, případně vrátíte jednotlivé změny. Viz [Historie, sdílení a publikace](11-history-and-publishing.md).

## Nejde vrátit změnu

⌘Z vrací vaše změny v otevřené knize. Když nejde, otevřete **Historii**: u každé změny (vaší i agenta) je **Vrátit tuto změnu** a u verzí **Obnovit tuto verzi**.

## Publikace

- **Konflikt – změněno i u vás**: sekci, hodnotu nebo pořadí stránek jste změnili vy i někdo v uuBookKit. U každého konfliktu zvolte **Moje** nebo **Z uuBookKit** (nebo **Vše moje** / **Vše z uuBookKit**). Vaše verze zůstane i ve verzi *Před publikací*. Konflikty mimo vybranou část publikaci nebrání a počkají.
- **Nelze publikovat** s důvodem *uu5string obsahuje chybu, kterou úprava přidala*: opravte sekci (ve **Zdroji** nebo přes agenta) a publikujte znovu.
- U položky je *mezitím změněno v uuBookKit — porovnejte znovu*: během publikace ji někdo změnil. Klikněte na **Zkontrolovat znovu**, rozhodněte konflikt a publikujte.
- *sekci má zamčenou někdo jiný*: sekci právě upravuje někdo v uuBookKit. Počkejte, až ji uvolní, a publikujte znovu.
- Co se nepovedlo, zůstává mezi nepublikovanými změnami: **Zkontrolovat znovu** a publikovat. Stav před publikací je uložený ve verzích.
- *Studio nezná výchozí stav (stažení starší verzí aplikace)*: knihu stáhněte znovu (**Stáhnout**); předtím ověřte, že vaše změny zůstanou ve verzi **Před stažením**.
- *Sdílená data se nenahrála*: v knize jsou novější sdílená data od jiného autora. Viz [Historie, sdílení a publikace](11-history-and-publishing.md).

## Materiály

- Podklad z odkazu je zastaralý nebo neúplný: u podkladu na záložce **Materiály** klikněte na **Stáhnout znovu**.
- Soubor (pdf, pptx, docx) neukazuje své obrázky: u podkladu klikněte na **Načíst znovu**.
- Agent v prezentaci nebo dokumentu nevidí graf či obrázek (*not shown*): uložte soubor v PowerPointu nebo Wordu jako PDF a přidejte ho mezi materiály. Viz [Obrázky a diagramy materiálů](06-rules-and-materials.md).

## Generování obrázků

- *Zapnuto, ale zatím chybí klíč*: zadejte API klíč zvolené služby (OpenAI nebo Google) v **Nastavení… → Generování obrázků**.
- OpenAI nebo Google hlásí, že model neexistuje: váš klíč k modelu nemá přístup. Vyberte jiný, nebo **Jiný model** a napište jeho název.
- *Tento počítač neumí klíč zašifrovat*: nastavte proměnnou prostředí `OPENAI_API_KEY` (OpenAI) nebo `GEMINI_API_KEY` (Google) a aplikaci spusťte znovu.
- *Google limit or credit reached*: obrázky nemají u Google bezplatný tarif. Zapněte placení účtu v Google AI Studiu.
- *cannot draw a transparent background* nebo *cannot change only a part of a picture*: zvolený model Google to neumí. Vyberte `gemini-nano-banana-3`.

## Aktualizace

*Aplikace se tu nemůže aktualizovat sama*: běží mimo složku Aplikace nebo do ní nemá právo zapisovat. Přesuňte ji do Aplikace. Novou verzi najdete i na [stránce vydání](https://github.com/UnicornUniversity/uun_uubookkitstudio/releases/latest).

## Kde jsou data

- Knihy: `~/Documents/uuBookKit Studio/<kniha>` (**Soubor → Zobrazit knihu ve Finderu**; složku všech knih **Soubor → Zobrazit složku knih ve Finderu**).
- Pravidla knihy: `rules.md` ve složce knihy. Pravidla pro všechny knihy: `GLOBAL_RULES.md` ve složce knih.
- Konverzace, historie, verze a kontroly knihy: skrytá složka `.studio` ve složce knihy.
