// The content Ecc (uu_editablecomponentcontentg04) gives back after an edit is a uu5 object (uu5stringg01): [text | { uu5Tag, props,
// children }]. uu5stringg01's toString writes a text as it is, so a text with "<" or ">" (one that was inside <uu5string.pre>, or
// written as &lt;) would be read back as tags. Such texts go back inside <uu5string.pre>; everything else is written by toString.

const MARK = /\u0001(\d+)\u0001/g;

/** The object with each text that has "<" or ">" replaced by a mark; the texts are pushed to `texts`. */
export function protectTexts(node, texts = []) {
  if (typeof node === "string") {
    if (!/[<>]/.test(node)) return node;
    texts.push(node);
    return `\u0001${texts.length - 1}\u0001`;
  }
  if (Array.isArray(node)) return node.map((n) => protectTexts(n, texts));
  if (node && typeof node === "object" && node.children != null) return { ...node, children: protectTexts(node.children, texts) };
  return node;
}

/** The marks put back as <uu5string.pre> blocks. */
export function restoreTexts(s, texts) {
  return String(s).replace(MARK, (_, i) => `<uu5string.pre>${texts[+i]}</uu5string.pre>`);
}

/** What Ecc gave out (an object, or already a uu5string) as the uu5string of the section; `toString` is Uu5String.toString. */
export function eccToUu5String(content, toString) {
  if (typeof content === "string") return /^\s*<uu5string\s*\/>/.test(content) ? content : `<uu5string/>${content}`;
  const texts = [];
  return `<uu5string/>${restoreTexts(toString(protectTexts(content, texts)), texts)}`;
}
