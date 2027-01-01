// What the shared chat (ChatPanel.jsx of @uun/uustudio-ui) needs to know about a book: the MCP server and the labels of its tools,
// the fences of the data blocks and the plan of a book (bookPlan.js).
import { t } from "@uun/uustudio-ui/i18n.js";
import { extractPlan, isPlanAnswer, approvalMessage, answerMessage, revisionMessage, plansFromHistory, inheritStructure } from "./bookPlan.js";
import { planCounts } from "./BookPlanStructure.jsx";
import { useAgentNotes, agentNotesList, agentNotesMessage, clearAgentNotes, agentNotesChip } from "./agentNotes.js";
import { isItemDrag, itemAttachment } from "./dragItem.js";
import { call, lsiText } from "./api.js";

const SOURCE_KIND = () => ({ file: t("soubor", "file"), web: t("web", "web"), bookkit: "uuBookKit", managementkit: "uuManagementKit", coursekit: "uuCourseKit" });

/** What "@" in the chat offers: the pages of the book (linked in the text as [#n]), the look templates (all books) and the materials of this book. */
export async function bookMentions(dir) {
  const [templates, sources, book] = await Promise.all([call("templates:list").catch(() => []), call("sources:list", dir).catch(() => []), call("book:open", dir).catch(() => null)]);
  const pages = (book?.pages ?? []).map((p) => {
    const name = lsiText(p.name, book?.book?.primaryLanguage ?? "cs") || p.code, label = t(`Stránka „${name}“`, `Page “${name}”`);
    return {
      key: `p:${p.code}`, kind: "page", kindLabel: t("Stránka", "Page"), label: `${"  ".repeat(p.indent ?? 0)}${name}`.trimStart(), hint: p.indent ? t("podstránka", "subpage") : undefined,
      attachment: { item: true, label, text: t(`Část knihy: ${label} [${p.code}] (přečti ji nástrojem page_get)`, `Part of the book: ${label} [${p.code}] (read it with page_get)`) },
    };
  });
  const kinds = SOURCE_KIND();
  // the chat shows the first 12 matches and searches only the name and the hint: the few templates and materials go first,
  // so that a long book does not push them out, and the hint names the kind, so that "@šablona" finds them
  return [
    ...templates.map((tp) => ({
      key: `t:${tp.id}`, kind: "template", kindLabel: t("Šablona", "Template"), label: tp.name, hint: `${t("šablona vzhledu", "look template")} · ${tp.from?.title && tp.from.title !== tp.name ? tp.from.title : t(`${tp.sections} sekce`, `${tp.sections} sections`)}`,
      attachment: { item: true, chip: t("Šablona vzhledu", "Look template"), label: tp.name, text: `The look template “${tp.name}” (id ${tp.id}): read it with template_get and build the page from its sections exactly, changing only the texts and values${tp.note ? `; the author's instructions for it: ${tp.note}` : ""}.` },
    })),
    ...sources.map((s) => ({ key: `s:${s.id}`, kind: "source", kindLabel: t("Materiál", "Material"), label: s.title, hint: `${t("materiál", "material")} · ${kinds[s.kind] ?? s.kind}`, material: { id: s.id, title: s.title, kind: s.kind } })),
    ...pages,
  ];
}

const toolLabels = () => ({
  page_checked: t("Označuji stránku jako zkontrolovanou", "Marking the page checked"),
  book_outline: t("Čtu strukturu knihy", "Reading the book structure"), page_get: t("Čtu stránku", "Reading a page"), section_get: t("Čtu sekci", "Reading a section"),
  page_add: t("Přidávám stránku", "Adding a page"), page_update: t("Upravuji stránku", "Updating a page"), page_move: t("Přesouvám stránku", "Moving a page"), page_remove: t("Odebírám stránku", "Removing a page"),
  section_add: t("Přidávám sekci", "Adding a section"), section_update: t("Upravuji sekci", "Updating a section"), section_move: t("Přesouvám sekci", "Moving a section"), section_remove: t("Odebírám sekci", "Removing a section"),
  state_set: t("Nastavuji stavy stránek", "Setting page states"), visibility_set: t("Nastavuji viditelnost", "Setting visibility"), diagram_set: t("Kreslím diagram", "Drawing a diagram"), diagram_read: t("Čtu diagram", "Reading a diagram"),
  uu5string_check: t("Kontroluji uu5string", "Checking uu5string"), sources_list: t("Čtu seznam podkladů", "Reading the list of materials"), source_read: t("Čtu podklad", "Reading a material"), source_pages: t("Hledám obrázky v podkladu", "Finding the pictures of a material"), source_page_view: t("Prohlížím si podklad", "Looking at a material"), sources_search: t("Hledám v podkladech", "Searching the materials"),
  coverage_set: t("Zapisuji, z čeho stránka vychází", "Recording the materials of a page"), rules_get: t("Čtu pravidla knihy", "Reading the book rules"), rules_add: t("Zapisuji pravidlo", "Writing a rule"), rules_update: t("Upravuji pravidlo", "Updating a rule"),
  template_list: t("Čtu šablony vzhledu", "Reading the look templates"), template_get: t("Čtu šablonu vzhledu", "Reading a look template"),
  template_from_link: t("Vytvářím šablonu ze vzoru", "Making a template from the model"), template_from_page: t("Ukládám stránku jako šablonu", "Keeping a page as a template"),
  look_list: t("Čtu vzorové knihy", "Reading the sample books"), look_get: t("Procházím vzhled vzorové knihy", "Going through the look of the sample book"), look_page: t("Čtu stránku vzorové knihy", "Reading a page of the sample book"),
  template_create: t("Ukládám novou šablonu vzhledu", "Saving a new look template"), template_update: t("Upravuji šablonu vzhledu", "Updating a look template"),
  facts_list: t("Čtu fakta knihy", "Reading the facts of the book"), fact_record: t("Zapisuji fakta stránky", "Recording the facts of the page"), fact_remove: t("Odebírám fakta z rejstříku", "Removing facts from the register"),
  style_profile: t("Čtu vzhled knihy", "Reading the look of the book"), style_usage: t("Zjišťuji, jak to kniha píše jinde", "Checking how the book writes it elsewhere"), style_rule_set: t("Měním pravidlo vzhledu", "Changing a rule of the look"), page_makeup: t("Zjišťuji, z čeho se skládají stránky knihy", "Checking what the pages of the book are made of"),
  pictures_find: t("Hledám obrázky na stránce", "Looking for pictures on a page"), picture_download: t("Stahuji obrázek", "Downloading a picture"),
});

export const bookChatProfile = {
  mcpServer: "book-studio",
  toolLabels,
  fences: { plan: "book-plan", questions: "book-questions", rules: "course-rules" },
  plan: {
    extract: extractPlan, isAnswer: isPlanAnswer, inheritStructure, fromHistory: plansFromHistory,
    approvalMessage, answerMessage, revisionMessage, counts: planCounts,
    menuMeta: (p) => (p.lessons ? t(`${p.lessons} stránek`, `${p.lessons} pages`) : ""),
  },
  // comments on pages and sections go with the next message; a page or a section dragged into the chat is attached to it
  // the comments on pages and sections and the comments of the review in the text: a chip above the input, sent with the next message
  notes: { use: useAgentNotes, list: agentNotesList, message: agentNotesMessage, clear: clearAgentNotes, chip: agentNotesChip },
  itemDrag: { is: isItemDrag, attachment: itemAttachment },
  // the materials the book takes (pickFiles in main.mjs; pdf is read by pdfSource.mjs), named in the tooltip of the attach button
  attachFormats: "md, docx, pptx, pdf, html, txt",
  mentions: bookMentions, // "@" in a message: a page of the book ([#n] in the text), a look template or a material of the book
  webLinks: true, // a web page linked in a message is downloaded as a material (text and how it looks)
};
