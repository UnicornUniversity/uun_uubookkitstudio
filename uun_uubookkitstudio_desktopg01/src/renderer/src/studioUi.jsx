// The settings of @uun/uustudio-ui for uuBookKit Studio: imported first (main.jsx), before any shared component reads them.
import { configureUi } from "@uun/uustudio-ui/config.js";
import { configureStates } from "@uun/uustudio-ui/states.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";

configureUi({
  storagePrefix: "bkstudio.",
  appName: "uuBookKit Studio",
  entityChannels: { get: "book:page", mutate: "book:mutate" },
  texts: {
    "chat.placeholder": ["Co má agent udělat s knihou… (@ přiloží šablonu nebo materiál)", "What should the agent do with the book… (@ attaches a template or a material)"],
    "chat.rulesProject": ["tato kniha", "this book"],
    "chat.rulesGlobal": ["všechny knihy", "all books"],
    "chat.hello": ["Popište, co má agent udělat. Například:\n„Z přiložené prezentace napiš kapitolu Bezpečnost.“\n„Zreviduj jazyk stránky Microservices.“\n„Navrhni strukturu knihy podle podkladů.“", "Describe what the agent should do. For example:\n“Write the chapter Security from the attached presentation.”\n“Review the language of the page Microservices.”\n“Propose the structure of the book from the materials.”"],
    // sent with an empty message when comments wait for the agent (the chip above the input)
    "chat.notesDo": ["Vyřeš moje komentáře ke knize.", "Resolve my comments on the book."],
    "chat.notesPlan": ["Naplánuj změny podle mých komentářů ke knize.", "Plan changes based on my comments on the book."],
    "chat.agentMode": ["Rovnou píše a upravuje stránky knihy", "Writes and edits the pages of the book directly"],
    "chat.noMaterials": ["Zatím žádné podklady. Přetáhněte soubory (pptx, docx, pdf, md, html, txt) do chatu.", "No materials yet. Drag files (pptx, docx, pdf, md, html, txt) into the chat."],
    "settings.modelDesc": ["Model, se kterým začíná chat a jazyková kontrola. Pro jednotlivý požadavek ho můžete změnit u daného místa.", "The model the chat and the language review start with. You can change it for a single request where you use it."],
    "settings.imagesDesc": ["Obrázky do stránek knihy (Vložit obrázek, agent). Potřebuje API klíč OpenAI nebo Google; popisy obrázků jdou do zvolené služby.", "Pictures for the pages of the book (Insert picture, the agent). Needs an API key of OpenAI or Google; the descriptions of the pictures go to the service you pick."],
    "langNote": ["Jazyk nabídek, dialogů a textů aplikace. Obsah knihy se nemění. Okno se načte znovu.", "The language of the menus, dialogs and texts of the app. The content of the book does not change. The window reloads."],
  },
});

// the page states of uuBookKit (the book sends their names and icons; these are the defaults until it is downloaded)
// colours as in uuBookKit: under construction orange (W), test dark blue (T), active green, closed darker navy (C)
configureStates({
  list: [
    ["underConstruction", t("Rozpracováno", "Under construction"), "#f5a623"],
    ["test", t("Testováno", "Test"), "#2b5fa8"],
    ["active", t("Aktivní", "Active"), "#1e9e5a"],
    ["closed", t("Uzavřeno", "Closed"), "#1c2370"],
  ],
  other: { initial: [t("Nová", "New"), "#c4cad1"] },
});
