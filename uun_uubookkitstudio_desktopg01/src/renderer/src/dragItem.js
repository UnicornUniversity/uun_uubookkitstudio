// A page (from the tree of the book) or a section (from the page view) dragged into the chat: attached to the next message with its codes,
// so the agent knows which part of the book the author means (as the parts of a course in uuCourseKit Studio).
import { t } from "@uun/uustudio-ui/i18n.js";

export const ITEM_MIME = "application/x-bkstudio-item";

/** Puts the item into a drag: { kind: "page" | "section", page, section?, name, where? }. */
export function setDragItem(e, item) {
  e.dataTransfer.setData(ITEM_MIME, JSON.stringify(item));
  e.dataTransfer.effectAllowed = e.dataTransfer.effectAllowed === "move" ? "copyMove" : "copy";
}

/** Props that make an element draggable into the chat. */
export const dragProps = (item) => ({ draggable: true, onDragStart: (e) => { setDragItem(e, item); if (!e.dataTransfer.types.includes("text/plain")) e.dataTransfer.setData("text/plain", item.name); } });

export const isItemDrag = (e) => [...(e.dataTransfer?.types ?? [])].includes(ITEM_MIME);

/** The dropped item as an attachment of the next message ({ item: true, label, text }), or null when it is not one. */
export function itemAttachment(e) {
  try {
    const it = JSON.parse(e.dataTransfer.getData(ITEM_MIME));
    if (!it?.page) return null;
    if (it.kind === "section") {
      const label = t(`Sekce${it.name ? ` „${it.name}“` : ""} · stránka „${it.where}“`, `Section${it.name ? ` “${it.name}”` : ""} · page “${it.where}”`);
      return { item: true, label, text: t(`Část knihy: ${label} [stránka ${it.page}, sekce ${it.section}] (přečti ji nástrojem section_get)`, `Part of the book: ${label} [page ${it.page}, section ${it.section}] (read it with section_get)`) };
    }
    const label = t(`Stránka „${it.name}“`, `Page “${it.name}”`);
    return { item: true, label, text: t(`Část knihy: ${label} [${it.page}] (přečti ji nástrojem page_get)`, `Part of the book: ${label} [${it.page}] (read it with page_get)`) };
  } catch { return null; }
}
