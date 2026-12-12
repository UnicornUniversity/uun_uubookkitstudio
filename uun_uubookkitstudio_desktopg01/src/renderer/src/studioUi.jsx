// The settings of @uun/uustudio-ui for uuBookKit Studio: imported first (main.jsx), before any shared component reads them.
import { configureUi } from "@uun/uustudio-ui/config.js";
import { configureStates } from "@uun/uustudio-ui/states.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

configureUi({
  storagePrefix: "bkstudio.",
  appName: "uuBookKit Studio",
  entityChannels: { get: "book:page", mutate: "book:mutate" },
  texts: {
    "chat.placeholder": ["Co má agent udělat s knihou…", "What should the agent do with the book…"],
    "chat.rulesProject": ["tato kniha", "this book"],
    "chat.rulesGlobal": ["všechny knihy", "all books"],
    "langNote": ["Jazyk nabídek, dialogů a textů aplikace. Obsah knihy se nemění. Okno se načte znovu.", "The language of the menus, dialogs and texts of the app. The content of the book does not change. The window reloads."],
  },
});

// the page states of uuBookKit (the book sends their names and icons; these are the defaults until it is downloaded)
configureStates({
  list: [
    ["underConstruction", t("Rozpracováno", "Under construction"), "#8b95a1"],
    ["test", t("Testováno", "Test"), "#e0a030"],
    ["active", t("Aktivní", "Active"), "#1e9e5a"],
    ["closed", t("Uzavřeno", "Closed"), "#c94a4a"],
  ],
  other: { initial: [t("Nová", "New"), "#c4cad1"] },
});
