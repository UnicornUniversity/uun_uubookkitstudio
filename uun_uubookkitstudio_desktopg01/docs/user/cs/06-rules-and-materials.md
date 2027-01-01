# 6. Pravidla a materiály

## Pravidla

Pravidla říkají agentovi, jak má knihu psát: pro jakého čtenáře, jakým jazykem a stylem, jak stavět stránky, jaké termíny používat, jak mají vypadat sekce a obrázky… Jsou to obyčejné Markdown soubory:

- **pravidla knihy**: `rules.md` ve složce knihy, pravidla `R-001`, `R-002`…,
- **pravidla pro všechny knihy**: `GLOBAL_RULES.md` ve složce projektů, pravidla `G-001`…

Agent dostává obojí s každou zprávou. Pravidla zapisuje i sám, bez vyzvání:

- pravidlo, které vyslovíte („obrázky vždy s popiskem a zdrojem“),
- obecné pravidlo za opravou, kterou uděláte („obrázek nemá zdroj“ → pravidlo o zdroji obrázků),
- zvyklost, kterou jeho práce v knize ustálí (jak oddělit cvičení, tvar popisku se zdrojem, kam patří obrázky). Takové pravidlo končí *(odvozeno)*: potvrďte ho, nebo opravte.

Na konci odpovědi agent řekne, která pravidla zapsal nebo změnil. Pravidla, která jde zkontrolovat (titulek a zdroj obrázku, odkaz „obrázek N“ v textu, ruční číslování, vzhled sekcí), aplikace po každém požadavku agenta ověří sama, viz [Kontroly po každém požadavku](05-agent.md).

### Kde pravidla najdete

- **Pravidla knihy** nahoře ve stromu stránek, v nabídce knihy v hlavičce nebo **Kniha → Pravidla knihy…** (⌥⌘R),
- **Kniha → Pravidla pro všechny knihy…** (otevře se i bez otevřené knihy).

Přepínač **Která pravidla** volí **Tato kniha** nebo **Všechny knihy**; u každého je počet pravidel.

### Úpravy pravidel

Pravidla jsou rozdělená do oddílů: **Obecné**, **Struktura knihy**, **Stránky**, **Jazyk a styl**, **Terminologie**, **Grafika** a **Vzhled**.

- Text pravidla upravíte přímo na místě; uloží se hned. Pravidlo smažete ikonou koše (**Smazat pravidlo**).
- Nové pravidlo napíšete do pole **Nové pravidlo a Enter…** dole, s výběrem **Oddílu**.
- **Zobrazit Markdown** ukáže celý soubor k volným úpravám; uložíte ho tlačítkem **Uložit** nebo ⌘S. **Zobrazit pravidla** vás vrátí.

### Pravidla z příručky

**Z příručky** vytvoří pravidla z existujícího návodu nebo stylové příručky: vložte odkaz na knihu uuBookKit, dokument uuManagementKit nebo webovou stránku (**Načíst**), nebo vyberte soubor md, txt, docx, html, pptx či pdf (**Vybrat soubor** nebo přetažením). U knihy a dokumentu nejdřív vyberete stránky. Příručka se uloží mezi studijní materiály knihy a agent v nové konverzaci navrhne pravidla (čtenáři, jazyk a styl, stavba stránek, terminologie…).

V chatu se objeví karta **Návrh pravidel** se stavem *čeká na potvrzení*. Zatím nic není zapsané: odškrtněte, co nechcete (**Vybrat vše** / **Odznačit vše**), a klikněte na **Zapsat pravidla**. Pravidlo, které mění existující, je označené *mění R-…*. O změny návrhu požádáte v chatu; **Zahodit** návrh zahodí.

### Vzhled z knihy

**Vzhled z knihy** odvodí pravidla vzhledu a formátování ze vzorové knihy. Stejný panel otevře na kartě **Vzhled** tlačítko **Vybrat knihy** u karty *Styl formátování z jiných knih*.

1. Vložte odkaz na knihu uuBookKit a klikněte na **Přidat**, nebo vyberte knihu ve Studiu (**Tato kniha**, **Jiná kniha…**). Vzorových knih může být víc.
2. Z každé knihy se vezme až 40 stránek rozložených po celé knize; jiné stránky zvolíte tlačítkem **Vybrat stránky**. **Odebrat** knihu z výběru vyřadí.
3. **Projít knihu** (u více knih **Projít knihy (N)**): agent projde komponenty, jejich nastavení a stavbu stránek a sekcí a v chatu navrhne pravidla vzhledu jako **Návrh pravidel**. U více knih navrhne jen to, co mají společné, a rozdíly vám ukáže k rozhodnutí.

Komponenty a jejich vlastnosti agent ověřuje v katalogu komponent uu5. Jak pravidla vzhledu kniha dodržuje, ukáže karta [Vzhled](07-look.md).

### Sdílení pravidel

- **Exportovat** uloží pravidla do zipu, který pošlete jinému autorovi.
- **Importovat** (nebo přetažení zipu či .md do panelu pravidel) ukáže, co soubor obsahuje. Zvolíte **Kam** (**Všechny knihy**, **Tato kniha**) a **Jak**: **Přidat chybějící** (stejná pravidla se přeskočí, nová dostanou vaše číslování) nebo **Nahradit moje** (předchozí verze se neuloží, raději nejdřív exportujte).

Pravidla knihy putují s knihou i jako sdílená data v uuBookKit, viz [Historie, sdílení a publikace](11-history-and-publishing.md).

## Studijní materiály

Materiály jsou podklady, ze kterých agent píše stránky a ověřuje fakta: soubory a odkazy. Najdete je na kartě **Materiály** (⌘3) nebo v nabídce knihy v hlavičce pod **Studijní materiály**. Karta má nadpis **Podklady knihy**.

### Přidání materiálu

- **Soubory** (pptx, docx, pdf, md, html, txt): tlačítkem **Přidat soubory…** nebo přetažením do chatu agenta. Soubor se zkopíruje do projektu a aplikace z něj vytáhne text. Prezentaci (pptx) agent čte po snímcích i s poznámkami.
- **Odkazy**: do pole odkazu vložte adresu a klikněte na **Přidat odkaz**. Aplikace pozná, co odkaz je:
  - **kniha uuBookKit**, **dokument uuManagementKit** nebo **kurz uuCourseKit**: nejdřív vyberete, které stránky a podstránky se mají načíst (zaškrtnutí stránky zahrne i podstránky, **jen tato** nebo ⌥-klik vezme stránku samotnou; **Hledat stránku…**), pak se s vaším přihlášením do Plus4U stáhne offline kopie,
  - **webová stránka**: stáhne se její text a obrázek toho, jak stránka vypadá.
- Odkaz napsaný do zprávy v chatu se stáhne a přidá mezi materiály také ([Agent](05-agent.md)).

### Práce s materiály

U každého materiálu je druh (soubor, uuBookKit, uuManagementKit, uuCourseKit, web), počet znaků a u knih a dokumentů počet stažených stránek. Akce:

- **název**: otevře originál (soubor nebo odkaz),
- **Stáhnout znovu** (u odkazů): obnoví offline kopii, s průběhem po stránkách,
- **Načíst znovu** (u souborů, stejné tlačítko): znovu přečte text a načte obrázky z kopie souboru v projektu. Použijte ho u souborů přidaných dřív, u kterých chybí štítek s obrázky. Když jste soubor mezitím změnili na disku, odeberte ho a přidejte znovu,
- **Odebrat**: odebere materiál z knihy; stránky knihy se nezmění.

Agent materiály čte po částech a hledá v nich. Když z materiálu napíše stránku, zapíše, z čeho stránka vychází: u materiálu je pak řádek **Použito na stránkách:** s odkazy na tyto stránky.

### Obrázky a diagramy materiálů

Obrázky a diagramy z materiálů aplikace uchová tak, jak jsou. U materiálu je ukazují štítky (*N obrázků*, *N diagramů*, u webové stránky *vzhled stránky*); kliknutím na ně se rozbalí galerie a kliknutím na obrázek nebo diagram ho zvětšíte. Agent je do knihy převezme tak, jak jsou, místo aby je kreslil znovu.

**Soubory pdf, docx a pptx** si agent umí i prohlédnout, nejen přečíst. Platí to také pro soubory, které jste přidali dřív, než to aplikace uměla.

- Agent zjistí, na které stránce nebo snímku obrázky jsou, a otevře jen ty, které potřebuje. Stačí napsat *„podívej se na schéma na straně 20 v prezentaci 1“* nebo *„v přiložené prezentaci je schéma ekosystému, dej ho do této stránky“*.
- **PDF a pptx**: vidí celou stránku nebo snímek, tedy i schémata nakreslená z čar a tvarů. Do knihy převezme celou stránku, jeden obrázek, nebo výřez.
- **docx**: vidí jednotlivé obrázky a kresby, ne celé stránky. Dokument Word nemá stránky pevně dané, agent se proto řídí nadpisem a popiskem u obrázku.
- Převzatý obrázek dostane popisek se zdrojem podle pravidel knihy (název souboru a strana nebo snímek).
- V galerii jsou obrázky ze stránek a snímků. Stránka se schématem nakresleným z tvarů nebo s více obrázky je tam celá. Při prvním otevření se obrázky vykreslují, u dlouhého souboru to chvíli trvá.
- PDF bez textu (naskenované stránky nebo samotné schéma) jde přidat také, agent ho čte z obrazu.

Snímky a kresby z Wordu kreslí aplikace sama, drobnosti (písmo, zalomení textu, efekty) se proto mohou od PowerPointu a Wordu lišit. Grafy vložené z Excelu, obrázky TIFF a kresby ze starých verzí Wordu nakreslit neumí a agent to řekne. Pomůže uložit soubor jako PDF a přidat ho mezi materiály.

Obrázky umí agent najít a stáhnout i z webových stránek, knih uuBookKit a dokumentů uuManagementKit; ke každému napíše, odkud pochází.
