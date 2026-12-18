// A section edited by Ecc (uu_editablecomponentcontentg04), as uuManagementKit edits its sections and the uu5 demos use it: the
// section is shown as the book shows it, a click on a component selects it and the toolbar of the page (EccToolbar) offers to edit
// it (its props, its texts in place in the editable mode of uu5g04 bricks), to insert a component before or after it, to wrap or move
// it. The uu5string of uuBookKit (uuDcc) is compatible: Ecc reads it as a uu5 object and gives the edited object back, which is
// written as a uu5string again (eccContent.js). The whole section goes to Ecc, Lsi items of the other languages included; the item
// of `lang` is shown (LanguageProvider).
import React from "react";
import { useState, useEffect, useRef, useCallback, LanguageProvider, ToolbarProvider } from "uu5g05";
import Uu5Elements from "uu5g05-elements";
import UuEcc from "uu_editablecomponentcontentg04";
import { Uu5String } from "uu5stringg01";
import { useBookImages } from "./useBookImages.js";
import { eccToUu5String } from "./eccContent.js";
import { t } from "@uun/uustudio-ui/i18n.js";

// level 1 as the page of uuBookKit gives it (the name of the page): a UU5.Bricks.Section of the section has level 2 (h2). Without
// props Ecc puts an undefined level around the content and the bricks start again at level 1.
const SECTION_PROPS = { level: 1 };

const toObject = (s) => { try { return Uu5String.toObject(s); } catch { return s; } };

/** The toolbar Ecc fills with the actions of the selected component; one for the page, at its top while the page scrolls. */
export function EccToolbarProvider({ children }) {
  return <ToolbarProvider>{children}</ToolbarProvider>;
}
export function EccToolbar() {
  return <div className="bk-ecc-toolbar"><Uu5Elements.Toolbar /></div>;
}

/**
 * Ecc draws each component inside its own boundary; this one catches what is left (Ecc itself), so the page and the other sections
 * stay usable and the section can be edited in its source.
 */
export class EccBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.warn("[ecc]", error?.message ?? error); }
  componentDidUpdate(prev) { if (prev.content !== this.props.content && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="bk-fallback" role="alert">
        <div className="mute">{t("Sekci se v editoru nepodařilo vykreslit", "The editor could not render the section")}: {String(this.state.error?.message ?? this.state.error).split("\n")[0]}</div>
        {this.props.toSource && <button type="button" className="link" onClick={this.props.toSource}>{t("Upravit ve Zdroji", "Edit in Source")}</button>}
      </div>
    );
  }
}

export default function EccSection({ content, img, lang, onChange }) {
  // pictures of the book as blob URLs for Ecc, written back with the addresses of uuBookKit
  const { shown, back } = useBookImages(content, img);
  const [data, setData] = useState(() => toObject(shown));
  const emitted = useRef(content);
  const own = useRef(false); // Ecc has the author's edit: what it shows stays until the section changes from elsewhere
  useEffect(() => {
    if (content !== emitted.current) { emitted.current = content; own.current = false; setData(toObject(shown)); }
    else if (!own.current) setData(toObject(shown)); // the pictures have loaded
  }, [content, shown]);
  const update = useCallback((e) => {
    const next = back(eccToUu5String(e.content, Uu5String.toString));
    own.current = true;
    setData(typeof e.content === "string" ? toObject(e.content) : e.content);
    if (next !== emitted.current) { emitted.current = next; onChange(next); }
    return e;
  }, [back, onChange]);
  return (
    <LanguageProvider language={lang}>
      <UuEcc.PageEditProvider initialEditable>
        <Editable data={data} onUpdate={update} />
      </UuEcc.PageEditProvider>
    </LanguageProvider>
  );
}

function Editable({ data, onUpdate }) {
  const { setReady } = UuEcc.usePageEdit();
  return (
    <UuEcc.Section data={{ content: data, props: SECTION_PROPS }} state="ready" onEditReady={setReady} onUpdate={onUpdate}
      onLock={() => null} onUnlock={() => null} />
  );
}
