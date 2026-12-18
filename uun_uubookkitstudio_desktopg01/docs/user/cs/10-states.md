# 10. Stavy

Každá stránka má v uuBookKit stav. Stav říká, kde je stránka v postupu od psaní po hotovou stránku. Sekce vlastní stav nemají, počítají se se stavem své stránky.

## Stavy a jejich barvy

Stavy mají stejné barvy jako v uuBookKit.

| Stav | Význam |
| --- | --- |
| **Nová** | stránka zatím bez stavu (počáteční); nastavit ho nejde |
| **Rozpracováno** | na stránce se pracuje |
| **Testováno** | stránka se testuje |
| **Aktivní** | hotová stránka |
| **Uzavřeno** | uzavřená stránka |

Barevná tečka u stránky ve stromu knihy a u názvu stránky v editoru ukazuje její stav; po najetí myší na stránku ve stromu ho uvidíte i slovem. Změna stavu je jen v počítači, vrátíte ji ⌘Z a do uuBookKit se dostane [publikací](11-history-and-publishing.md) (ve skupině **Stavy stránek**).

## Změna stavu ve stromu

- **Pravým tlačítkem** na stránce ve stromu vyberete nový stav.
- Více stránek vyberete ve stromu s ⌘ (jednotlivé stránky) nebo ⇧ (rozsah). Pravé tlačítko na vybrané stránce pak změní stav všech vybraných; stejně funguje **Stav…** v liště vybraných stránek dole pod stromem.

Stav mění jen autor s právem upravovat knihu.

## Záložka Stavy

Záložka **Stavy** (⌘7, **Kniha → Stavy**) ukazuje, jak daleko kniha je: pruh **Stránky** a pruh **Sekce** s podílem každého stavu (po najetí myší s počty) a vpravo, kolik procent je **aktivní**. Pod pruhy je legenda barev.

### Hromadná změna

Pod souhrnem je strom stránek knihy. U každé stránky je tečka stavu, název, štítek **skrytá** u skryté stránky, stav a počet sekcí.

1. Volbou **Zobrazit** omezíte strom na jeden stav (**Vše** ukazuje všechno). Číslo u volby je počet stránek v tom stavu. Nad nalezenými stránkami zůstanou stránky, pod které patří.
2. Šipkou u stránky sbalíte nebo rozbalíte její podstránky.
3. Zaškrtněte stránky, které chcete změnit. Zaškrtnutí stránky zaškrtne i její zobrazené podstránky.
4. V liště dole (*Vybráno N*) klikněte na nový stav. Křížek výběr zruší.

Kliknutím na název stránky ji otevřete v editoru.

## Stavy v Přehledu

Na záložce **Přehled** je karta **Stavy stránek** s pruhem stavů celé knihy. Kliknutím na pruh nebo na odkaz **Stavy** otevřete záložku Stavy.

## Stavy při publikaci

Publikace pošle do uuBookKit stav každé stránky, kterou jste změnili. Stránky se porovnávají po polích, takže když vy změníte stav a někdo jiný v uuBookKit název téže stránky, o konflikt nejde: odejde váš stav a jeho název zůstane. Konflikt je, jen když stav změnil i někdo v uuBookKit; pak zvolíte **Moje**, nebo **Z uuBookKit**.
