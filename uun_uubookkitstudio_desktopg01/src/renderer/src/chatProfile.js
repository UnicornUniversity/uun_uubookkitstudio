// What the shared chat (ChatPanel.jsx of @uun/uustudio-ui) needs to know about a book: the MCP server and the labels of its tools,
// the fences of the data blocks and the plan of a book (bookPlan.js).
import { t } from "@uun/uustudio-ui/i18n.js";
import { extractPlan, isPlanAnswer, approvalMessage, answerMessage, revisionMessage, plansFromHistory, inheritStructure } from "./bookPlan.js";
import { planCounts } from "./BookPlanStructure.jsx";

const toolLabels = () => ({
  book_outline: t("Čtu strukturu knihy", "Reading the book structure"), page_get: t("Čtu stránku", "Reading a page"), section_get: t("Čtu sekci", "Reading a section"),
  page_add: t("Přidávám stránku", "Adding a page"), page_update: t("Upravuji stránku", "Updating a page"), page_move: t("Přesouvám stránku", "Moving a page"), page_remove: t("Odebírám stránku", "Removing a page"),
  section_add: t("Přidávám sekci", "Adding a section"), section_update: t("Upravuji sekci", "Updating a section"), section_move: t("Přesouvám sekci", "Moving a section"), section_remove: t("Odebírám sekci", "Removing a section"),
  state_set: t("Nastavuji stavy stránek", "Setting page states"), visibility_set: t("Nastavuji viditelnost", "Setting visibility"), diagram_set: t("Kreslím diagram", "Drawing a diagram"), diagram_read: t("Čtu diagram", "Reading a diagram"),
  uu5string_check: t("Kontroluji uu5string", "Checking uu5string"), sources_list: t("Čtu seznam podkladů", "Reading the list of materials"), source_read: t("Čtu podklad", "Reading a material"), sources_search: t("Hledám v podkladech", "Searching the materials"),
  coverage_set: t("Zapisuji, z čeho stránka vychází", "Recording the materials of a page"), rules_get: t("Čtu pravidla knihy", "Reading the book rules"), rules_add: t("Zapisuji pravidlo", "Writing a rule"), rules_update: t("Upravuji pravidlo", "Updating a rule"),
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
};
