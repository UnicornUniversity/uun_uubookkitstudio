// One change of a book folder (as course:mutate in uuCourseKit Studio): read the model, run a change of edit.mjs, write only the entities
// that changed, record undo (history of the core) and the journal of the project. Undo / redo write the entities back after checking
// that nobody else (the agent, a pull) changed them since. No Electron here: api.mjs wires it to IPC.
import { createHistory } from "@uun/uustudio-core/history";
import { recordChange, MERGE_WITHIN } from "@uun/uustudio-core/journal";
import { entityMap, hashOf, parseKey } from "./bookModel/normalize.mjs";
import { MUTATIONS } from "./bookModel/edit.mjs";
import { validateEntity } from "./bookModel/schemas.mjs";
import { readModel, writeEntity } from "./bookStore.mjs";

const LABELS = {
  setBookLanguages: "Jazyky knihy", setBookTheme: "Barvy knihy", setBookText: "Popis a úvod knihy", setBookInfo: "O knize", setBookAuthors: "Autoři knihy", setBookColophon: "Tiráž knihy",
  setBookFeedback: "Tlačítko zpětné vazby (uuFls)", setCaptionType: "Typ titulků", removeCaptionType: "Odebrání typu titulků",
  addPage: "Nová stránka", updatePage: "Úprava stránky", movePage: "Přesun stránky", indentPage: "Odsazení stránky", setVisible: "Viditelnost stránek",
  setStates: "Stav stránek", removePage: "Odebrání stránky", addSection: "Nová sekce", updateSection: "Úprava sekce", moveSection: "Přesun sekce", removeSection: "Odebrání sekce", updateSections: "Sjednocení vzhledu",
};

/** `whoAmI()` → { name, uuIdentity } of the signed-in author; `onChanged({ dir, keys })` tells the window. */
export function createBookChanges({ whoAmI = async () => ({ name: null, uuIdentity: null }), onChanged = () => {}, log = console } = {}) {
  const history = createHistory();

  async function journal(dir, change) {
    try { return await recordChange(dir, { ...change, by: change.by ?? await whoAmI() }); } catch (e) { log.warn?.("journal:", e?.message ?? e); return null; }
  }

  async function writeAll(dir, entities) {
    for (const [k, e] of Object.entries(entities)) await writeEntity(dir, k, e);
  }

  return {
    history,
    /** → { result, changed, removed, issues, undo, redo }. */
    async mutate(dir, op, ...args) {
      const fn = MUTATIONS[op];
      if (!fn) throw new Error(`Unknown change: ${op}`);
      const model = await readModel(dir);
      const prev = structuredClone(entityMap(model));
      const result = fn(model, ...args);
      const after = entityMap(model);
      const changed = Object.keys(after).filter((k) => !prev[k] || hashOf(prev[k]) !== hashOf(after[k]));
      const removed = Object.keys(prev).filter((k) => !(k in after));
      const touched = [...changed, ...removed];
      const was = Object.fromEntries(touched.map((k) => [k, prev[k] ?? null])), now = Object.fromEntries(touched.map((k) => [k, after[k] ?? null]));
      await writeAll(dir, now);
      const label = LABELS[op] ?? op;
      // typing in one section joins into one undo step
      const state = history.record(dir, label, was, now, op === "updateSection" ? { merge: { key: `section:${args[0]}/${args[1]}`, within: 4000 } } : {});
      // typing in an editor saves often: the same author editing the same items within two minutes is one entry of the journal
      if (touched.length) { const me = await whoAmI(); await journal(dir, { source: "edit", label, by: me, before: was, after: now, group: `edit:${me.uuIdentity ?? "-"}:${[...touched].sort().join(",")}`, mergeWithin: MERGE_WITHIN }); }
      const issues = Object.fromEntries(changed.map((k) => [k, validateEntity(parseKey(k).kind, after[k])]).filter(([, v]) => !v.ok).map(([k, v]) => [k, v.issues]));
      if (touched.length) onChanged({ dir, keys: touched, origin: "edit" });
      return { result, changed, removed, issues, ...state };
    },
    /**
     * A change made by the agent: no step of undo (the chat takes back the changes of a whole request through the journal), one
     * entry of the journal per request (`journal.group`). → { result, changed, removed, issues }.
     */
    async agentMutate(dir, { group, label, by, onRecord } = {}, op, ...args) {
      const fn = MUTATIONS[op];
      if (!fn) throw new Error(`Unknown change: ${op}`);
      const model = await readModel(dir);
      const prev = structuredClone(entityMap(model));
      const result = fn(model, ...args);
      const after = entityMap(model);
      const changed = Object.keys(after).filter((k) => !prev[k] || hashOf(prev[k]) !== hashOf(after[k]));
      const removed = Object.keys(prev).filter((k) => !(k in after));
      const touched = [...changed, ...removed];
      const was = Object.fromEntries(touched.map((k) => [k, prev[k] ?? null])), now = Object.fromEntries(touched.map((k) => [k, after[k] ?? null]));
      await writeAll(dir, now);
      if (touched.length) {
        const e = await journal(dir, { source: "agent", label: label ?? LABELS[op] ?? op, by, group, before: was, after: now });
        if (e) onRecord?.();
        onChanged({ dir, keys: touched, origin: "agent" });
      }
      const issues = Object.fromEntries(changed.map((k) => [k, validateEntity(parseKey(k).kind, after[k])]).filter(([, v]) => !v.ok).map(([k, v]) => [k, v.issues]));
      return { result, changed, removed, issues };
    },
    /** Undo (`which` "undo") or redo. */
    async travel(dir, which) {
      const map = entityMap(await readModel(dir));
      const { entry, write } = history.take(dir, which, (k) => map[k] ?? null);
      await writeAll(dir, write);
      await journal(dir, { source: which, label: `${which === "undo" ? "Zpět" : "Znovu"}: ${entry.label}`, before: Object.fromEntries(Object.keys(write).map((k) => [k, map[k] ?? null])), after: write });
      onChanged({ dir, keys: Object.keys(write) });
      return { label: entry.label, keys: Object.keys(write), ...history.state(dir) };
    },
  };
}
