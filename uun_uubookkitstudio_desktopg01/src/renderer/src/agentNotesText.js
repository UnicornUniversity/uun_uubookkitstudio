// What waits for the agent in the chat (the pure part; the hook is agentNotes.js), as in uuCourseKit Studio: the comments of the authors on pages and sections (bookNotes.js) and
// the comments written over the text in the review (annotations) whose last word is a person's and which have not gone to the agent yet.
// The chat shows them as a chip above the input and sends them with the next message; no "Agent" button is needed.
import { t as tr, plural, uiLang } from "@uun/uustudio-ui/i18n.js";
import { objectName } from "./sectionObjects.js";

export const ANNOT = "annot/";
const short = (s, n = 70) => { const v = String(s ?? "").replace(/\s+/g, " ").trim(); return v.length > n ? `${v.slice(0, n - 1)}…` : v; };

/**
 * The annotations waiting for the agent: open comments and tasks whose last message is a person's, written after they last went to the
 * agent (sentAt). A reply of a person to a finding of the agent waits again; suggestions and highlights are for the author.
 */
export function waitingAnnotations(items) {
  return (items ?? []).filter((a) => {
    if (a?.status !== "open" || !["comment", "task"].includes(a.kind)) return false;
    const last = a.thread?.at(-1);
    return Boolean(last && !last.agent && String(last.body ?? "").trim() && (!a.sentAt || String(a.sentAt) < String(last.at ?? "")));
  });
}

/** The waiting annotations as items of the chat chip: [{ key: "annot/<id>", label, note, annotation }]. */
export function annotationNotes(items, pageName = (code) => code) {
  return waitingAnnotations(items).map((a) => ({
    key: `${ANNOT}${a.id}`,
    label: `${tr("Komentář", "Comment")} ${a.target ? objectName({ ...a.target, label: null }, uiLang) : `„${short(a.anchor?.exact ?? a.lastAnchor?.exact ?? "", 50)}“`} · ${pageName(a.page)}`,
    note: a.thread.at(-1).body,
    annotation: a,
  }));
}

/**
 * What the chat shows for one annotation handed to the agent ("Předat agentovi", "@agent" in a reply): what it is over (the quoted text,
 * or the name of the object: a comment over a diagram or a picture has no quote) and what it asks (the question typed with it, else the
 * last word of a person in its thread).
 */
export function askDisplay(a, question, lang = uiLang) {
  const quote = a.anchor?.exact ?? a.lastAnchor?.exact ?? "";
  const over = a.target ? objectName(a.target, lang) : quote ? `„${short(quote, 81)}“` : "";
  const ask = String(question ?? "").trim() || short(a.thread?.findLast((m) => !m.agent && String(m.body ?? "").trim())?.body ?? "", 200);
  return ["@agent", over].filter(Boolean).join(" · ") + (ask ? ` — ${ask}` : "");
}

/** What the agent reads: the comments on pages and sections, then the comments in the text with what to do with them. */
export function agentNotesMessage(list, notesMessage = () => "") {
  const notes = (list ?? []).filter((n) => !n.key.startsWith(ANNOT)), annots = (list ?? []).filter((n) => n.key.startsWith(ANNOT));
  const parts = [notes.length ? notesMessage(notes) : ""];
  if (annots.length) {
    const lines = annots.map(({ annotation: a }) => {
      const where = a.target ? `the ${a.target.type} ${a.target.n} of the section` : `the text „${a.anchor?.exact ?? a.lastAnchor?.exact ?? ""}“`;
      const thread = a.thread.map((m) => `${m.agent ? "Agent" : m.authorName ?? "?"}: ${m.body}`).join(" | ");
      return `- [${a.id}] ${a.kind} on the page ${a.page}, section ${a.section}, over ${where}${a.replacement != null ? ` (suggested text: „${a.replacement}“)` : ""}: ${thread}`;
    }).join("\n");
    parts.push(`Comments of the review in the text of the book (annotations) to resolve. For each: read the section (section_get / page_get), do what the comment asks (change the section when it asks for a change; for a question only answer), then reply in its thread with annotation_reply saying what you did, and resolve it with annotation_resolve when it is done (leave it open when the author has to decide). Do not resolve a comment you did not act on.\n${lines}`);
  }
  return parts.filter(Boolean).join("\n\n");
}


/** The label of the chip in the chat. */
export const agentNotesChip = (list) => {
  const n = list.length, inText = list.filter((x) => x.key.startsWith(ANNOT)).length;
  return inText === n ? `${plural(n, ["komentář", "komentáře", "komentářů"], ["comment", "comments"])} ${tr("k vyřešení", "to resolve")}` : `${plural(n, ["komentář", "komentáře", "komentářů"], ["comment", "comments"])} ${tr("pro agenta", "for the agent")}`;
};
