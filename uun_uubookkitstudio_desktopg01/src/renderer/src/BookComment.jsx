// The comment of an author for the agent on a page or a section (as the comments on the parts of a course in uuCourseKit Studio): kept in
// bookNotes.js and sent to the agent with the next message of the chat.
import React from "react";
import { useState, useEffect } from "uu5g05";
import { Ico } from "@uun/uustudio-ui/ui.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import { setNote, useNotes } from "./bookNotes.js";

/** Quick reasons a click adds to the comment. */
export const TAGS = [
  t("Rozšířit výklad", "Expand"), t("Zkrátit", "Shorten"), t("Doplnit příklad", "Add an example"), t("Chybí obrázek / diagram", "Missing picture / diagram"),
  t("Nepřesná fakta", "Inaccurate facts"), t("Doplnit zdroj", "Add a source"), t("Překlep / gramatika", "Typo / grammar"), t("Jiné pořadí", "Different order"),
];

export function CommentBox({ dir, k, meta, note, autoFocus, onClose, placeholder = t("Co tu má agent změnit?", "What should the agent change here?") }) {
  const [text, setText] = useState(note ?? "");
  useEffect(() => setText(note ?? ""), [k, note]);
  const save = (v) => setNote(dir, k, v, meta);
  return (
    <div className="bk-cbox">
      <textarea className="field" rows={3} autoFocus={autoFocus} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() !== (note ?? "") && save(text)}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(text); e.currentTarget.blur(); } if (e.key === "Escape" && !note) onClose?.(); }} aria-label={t("Komentář pro agenta", "Comment for the agent")} />
      <div className="bk-ctags">{TAGS.map((x) => <button key={x} type="button" onClick={() => { const v = text.trim() ? `${text.trim()}; ${x.toLowerCase()}` : x; setText(v); save(v); }}>{x}</button>)}</div>
      <div className="bk-csaved mute">
        {note ? t("Uloženo · pošle se agentovi s příští zprávou v chatu", "Saved · sent to the agent with your next chat message") : t("Pošle se agentovi s příští zprávou v chatu (Enter uloží)", "Sent to the agent with your next chat message (Enter saves)")}
        <span className="grow" />
        {note ? <button type="button" className="link" onClick={() => { setText(""); save(""); }}>{t("Smazat", "Delete")}</button> : onClose && <button type="button" className="link" onClick={onClose}>{t("Zavřít", "Close")}</button>}
      </div>
    </div>
  );
}

/**
 * A comment of a page or a section: `button` for its tools (className by the caller), `box` under its head while a comment is saved
 * or after the button opened it.
 */
export function useComment(dir, k, meta, { className = "", label = true, head = t("Komentář pro agenta", "Comment for the agent"), placeholder } = {}) {
  const notes = useNotes(dir);
  const note = notes[k]?.note;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [k]);
  const shown = open || Boolean(note);
  const button = (
    <button type="button" className={`${className}${note ? " bk-has-note" : ""}`} aria-pressed={shown} onClick={() => setOpen(note ? true : !open)}
      title={note ? t(`Komentář pro agenta: ${note}`, `Comment for the agent: ${note}`) : t("Napsat agentovi, co tu změnit; pošle se s příští zprávou v chatu", "Tell the agent what to change here; sent with your next chat message")}>
      <Ico name="comment" />{label && <span>{note ? t("Komentováno", "Commented") : t("Komentovat", "Comment")}</span>}
    </button>
  );
  const box = shown && (
    <div className="bk-note">
      <div className="bk-note-head"><Ico name="comment" />{head}</div>
      <CommentBox dir={dir} k={k} meta={meta} note={note} autoFocus={open && !note} onClose={() => setOpen(false)} {...(placeholder ? { placeholder } : {})} />
    </div>
  );
  return { button, box, note };
}
