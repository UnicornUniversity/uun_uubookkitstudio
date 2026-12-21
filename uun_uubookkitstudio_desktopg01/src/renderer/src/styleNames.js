// The rules of the look of a book (styleProfile.mjs) in the words of an author: "Nadpis sekce – oddělovač pod nadpisem: bez" instead of
// "Uu5Bricks.Section headerSeparator (none)". Components are named by the last part of the tag (UU5.Bricks.Card and Uu5Bricks.Card are
// both a card); what has no name here keeps its technical one.
import { t } from "@uun/uustudio-ui/i18n.js";

const COMPONENT = {
  Section: ["Sekce s nadpisem", "Section with a heading"], Card: ["Karta", "Card"], Header: ["Nadpis", "Heading"], P: ["Odstavec", "Paragraph"],
  Div: ["Blok", "Block"], Block: ["Blok", "Block"], Row: ["Řádek sloupců", "Row of columns"], Column: ["Sloupec", "Column"], Layout: ["Rozvržení", "Layout"],
  Table: ["Tabulka", "Table"], Image: ["Obrázek", "Picture"], Icon: ["Ikona", "Icon"], Link: ["Odkaz", "Link"], Rating: ["Hodnocení (hvězdičky)", "Rating (stars)"],
  Contents: ["Obsah kapitoly", "Contents of a chapter"], Diagram: ["Diagram", "Diagram"], Code: ["Ukázka kódu", "Code sample"], EmbeddedText: ["Ukázka kódu", "Code sample"],
  InfoBlock: ["Rámeček", "Box"], HighlightedBox: ["Rámeček", "Box"], BlockDefault: ["Rámeček", "Box"], BlockInfo: ["Rámeček Info", "Info box"], BlockSuccess: ["Rámeček Úspěch", "Success box"],
  BlockWarning: ["Rámeček Upozornění", "Warning box"], BlockDanger: ["Rámeček Nebezpečí", "Danger box"], BulletList: ["Odrážky", "Bullet list"],
  Vimeo: ["Video Vimeo", "Vimeo video"], YouTube: ["Video YouTube", "YouTube video"], CaptionIndex: ["Seznam obrázků a tabulek", "List of figures and tables"],
  Accordion: ["Rozbalovací panely", "Accordion"], Tabs: ["Záložky", "Tabs"], Panel: ["Panel", "Panel"], Blockquote: ["Citace", "Quote"],
};
const PROP = {
  headerSeparator: ["čára pod nadpisem", "line under the heading"], headerSeparatorColorScheme: ["barva čáry pod nadpisem", "colour of the line under the heading"],
  colorScheme: ["barva", "colour"], colorSchema: ["barva", "colour"], significance: ["výraznost", "significance"], elevation: ["stín", "shadow"],
  elevationHover: ["stín po najetí myší", "shadow on hover"], level: ["úroveň nadpisu", "heading level"], nestingLevel: ["velikost (nestingLevel)", "size (nestingLevel)"],
  theme: ["vzhled", "theme"], hideFooter: ["patička tabulky", "footer of the table"], rowHeader: ["záhlaví řádků", "row headers"], width: ["šířka", "width"], height: ["výška", "height"],
  size: ["velikost", "size"], simpleMode: ["jednoduchý režim", "simple mode"], target: ["otevírá se", "opens in"], rel: ["rel", "rel"], download: ["ke stažení", "download"],
  count: ["počet hvězdiček", "number of stars"], subtree: ["i podstránky", "subpages too"], type: ["typ", "type"], colWidth: ["šířka sloupce", "column width"],
  showLineNumbers: ["čísla řádků", "line numbers"], borderRadius: ["zaoblení rohů", "rounded corners"], footer: ["patička", "footer"], disableByline: ["bez popisku autora", "without the author line"],
};
const VALUE = {
  "(none)": ["bez", "without"], true: ["ano", "yes"], false: ["ne", "no"], null: ["žádná", "none"], _new: ["v nové záložce", "in a new tab"], _blank: ["v nové záložce", "in a new tab"],
  blue: ["modrá", "blue"], green: ["zelená", "green"], red: ["červená", "red"], orange: ["oranžová", "orange"], grey: ["šedá", "grey"], primary: ["hlavní barva", "primary"],
  warning: ["upozornění", "warning"], positive: ["úspěch", "positive"], negative: ["chyba", "negative"], important: ["důležité", "important"], neutral: ["neutrální", "neutral"],
  highlighted: ["zvýrazněná", "highlighted"], distinct: ["odlišená", "distinct"], subdued: ["tlumená", "subdued"], columns: ["sloupce", "columns"],
};
const pick = (pair) => t(pair[0], pair[1]);

/** The name of a component: the Czech / English name of its kind, "podnadpis" for a nested section. */
export function componentName(tag, depth = 0) {
  const last = String(tag ?? "").split(".").at(-1);
  if (last === "Section" && depth) return depth > 1 ? t(`Podnadpis ${depth + 1}. úrovně`, `Sub-heading of level ${depth + 1}`) : t("Podnadpis (sekce v sekci)", "Sub-heading (a section in a section)");
  return COMPONENT[last] ? pick(COMPONENT[last]) : last || String(tag ?? "");
}

export const propName = (prop) => (PROP[prop] ? pick(PROP[prop]) : prop);
export const valueName = (v) => (VALUE[v] ? pick(VALUE[v]) : v);

/** { title: what the rule is about, value: how the book does it, tech: the technical name for the curious (and for talking to the agent) }. */
export function ruleName(r) {
  if (r.kind === "outer") return { title: t("Sekce začíná komponentou", "A section starts with"), value: r.value === "text" ? t("prostý text", "plain text") : componentName(r.value), tech: r.value };
  const [tag, d] = String(r.key ?? r.tag ?? "").split("@");
  return { title: `${componentName(r.tag ?? tag, r.depth ?? Number(d ?? 0))} – ${propName(r.prop)}`, value: valueName(r.value), tech: `${r.tag ?? tag}${(r.depth ?? Number(d ?? 0)) ? ` (${t("vnořená", "nested")})` : ""} ${r.prop}=${r.value === "(none)" ? "—" : r.value}` };
}

/** The tooltips of the three states of a rule. */
export const STATUS_HELP = {
  confirmed: () => t("Hlídat: závazné pravidlo s hodnotou, kterou jste potvrdil. Změnu, která ho porušuje, nástroj neuloží – projde jen s důvodem, který agent uvede v chatu. Hodnota zůstává, i když se kniha později změní.", "Enforce: a binding rule with the value you confirmed. A change that breaks it is not saved unless the agent gives a reason in the chat. The value stays even when the book changes later."),
  auto: () => t("Automaticky: doporučení odvozené z knihy. Změna se uloží, ale agent dostane upozornění a má odchylku sjednotit, nebo říct proč. Pravidlo se odvozuje pořád znovu, takže se mění s knihou.", "Auto: a recommendation derived from the book. A change is saved, but the agent is told and unifies the deviation or says why. The rule is derived again and again, so it follows the book."),
  off: () => t("Vypnout: pravidlo se nekontroluje.", "Off: the rule is not checked."),
};

const PART = {
  "Row+Card+Rating": ["Řádek karet (obtížnost, čas, lekce)", "Row of cards (difficulty, time, lessons)"],
  "BlockDefault+Contents": ["Obsah kapitoly v rámečku", "Contents of the chapter in a box"], Contents: ["Obsah kapitoly", "Contents of the chapter"],
  "Section+Panel": ["Sekce s rozbalovacím panelem (otázky, cvičení)", "Section with a collapsible panel (questions, exercises)"],
  Section: ["Textové sekce", "Text sections"], text: ["Prostý text", "Plain text"],
};
const AT = { start: ["na začátku", "at the start"], middle: ["uprostřed", "in the middle"], end: ["na konci", "at the end"] };

/** The name of a part of a page ("Row+Card+Rating" → "Řádek karet (obtížnost, čas, lekce)"); "perex" → Perex. */
export function partName(kind) {
  if (kind === "perex") return t("Perex", "Perex");
  if (PART[kind]) return pick(PART[kind]);
  const [outer, ...markers] = String(kind).split("+");
  const name = componentName(outer);
  return markers.length ? `${name} ${t("s", "with")} ${markers.map((m) => componentName(m).toLowerCase()).join(", ")}` : name;
}
export const atName = (at) => (AT[at] ? pick(AT[at]) : "");
export const levelName = (l) => [t("Kapitoly", "Chapters"), t("Podstránky", "Subpages"), t("Hlubší podstránky", "Deeper subpages")][l] ?? "";
