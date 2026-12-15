// What waits for the agent in the chat, as in uuCourseKit Studio (agentNotesText.js): the comments on pages and sections and the
// comments of the review in the text that wait for the agent; the chat profile (chatProfile.js) uses these.
import { useState, useEffect, useCallback } from "uu5g05";
import { call, on } from "./api.js";
import { useNotes, notesList, notesMessage, clearNotes } from "./bookNotes.js";
import { annotationNotes, agentNotesMessage as message, agentNotesChip, ANNOT } from "./agentNotesText.js";

export { agentNotesChip };
export const agentNotesMessage = (list) => message(list, notesMessage);

/** The comments waiting for the agent, kept in step with the notes and the annotations: { notes, annotations }. */
export function useAgentNotes(dir) {
  const notes = useNotes(dir);
  const [items, setItems] = useState([]);
  const reload = useCallback(() => call("annotations:list", dir).then((d) => setItems(d?.items ?? []), () => {}), [dir]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { try { return on("annotations:changed", (e) => { if (e?.dir === dir) reload(); }); } catch { return undefined; } }, [dir, reload]);
  return { notes, annotations: items };
}

export const agentNotesList = (v) => [...notesList(v?.notes), ...annotationNotes(v?.annotations)];

/** Sent with a message: the notes are cleared, the annotations marked as sent (they stay open until the agent resolves them). */
export function clearAgentNotes(dir, keys) {
  const list = keys ?? [];
  const noteKeys = list.filter((k) => !k.startsWith(ANNOT)), annotIds = list.filter((k) => k.startsWith(ANNOT)).map((k) => k.slice(ANNOT.length));
  if (noteKeys.length || !keys) clearNotes(dir, keys ? noteKeys : undefined);
  const at = new Date().toISOString();
  for (const id of annotIds) call("annotations:update", dir, id, { sentAt: at }).catch(() => {});
}

