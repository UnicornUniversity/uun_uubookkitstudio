// The button for feedback on the page About the book (…/aboutBook): UuFls.Bricks.CreateIssueButton in the description of the page
// (aboutDesc), as uuBookKit books have it:
//   <UuFls.Bricks.CreateIssueButton buttonName="Send Feedback" borderRadius="25px" productCode="support/bkbacsys"
//     flsBaseUri="https://uuapp.plus4u.net/uu-flsg01-main/d47941b081bd466c82e3f16959eb13d4"/>
// flsBaseUri = the uuFls where the request goes, productCode = the product of the book in it. Both are the same in every language;
// the name of the button is per language. Used by the card About the book and by the main process (setBookFeedback, the agent).
import { splitLsi, joinLsi } from "./lsi.js";

const BUTTON = /<UuFls\.Bricks\.CreateIssueButton\b((?:\s+[\w-]+(?:=(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^\s"'/>]+))?)*)\s*\/?>(?:\s*<\/UuFls\.Bricks\.CreateIssueButton>)?/g;
const ATTR = /([\w-]+)(?:=("(?:[^"\\]|\\.)*"|'[^']*'|[^\s"'/>]+))?/g;
const FLS = /^\s*(https:\/\/[^\s"'/]+\/uu-flsg01-main\/[0-9a-f]{32})(?:[/?#][^\s"']*)?\s*$/i;
const PRODUCT = /^[\w.-]+\/[\w.-]+$/;
/** The name of a new button in a language. */
export const BUTTON_NAME = { cs: "Nahlásit požadavek", en: "Send Feedback", sk: "Nahlásiť požiadavku", uk: "Надіслати відгук" };

/** A uuFls address as pasted (with /userGate/welcome, a query…) → its base https://…/uu-flsg01-main/<awid>, or null. */
export const flsBase = (uri) => FLS.exec(String(uri ?? ""))?.[1] ?? null;
export const validProduct = (code) => PRODUCT.test(String(code ?? "").trim());

const attrsOf = (s) => Object.fromEntries([...String(s).matchAll(ATTR)].map((m) => [m[1], m[2] == null ? true : m[2].replace(/^["']|["']$/g, "")]));

/** The buttons in a text: [{ whole, index, attrs: { flsBaseUri, productCode, buttonName, … } }]. */
export const buttonsOf = (uu5) => [...String(uu5 ?? "").matchAll(BUTTON)].map((m) => ({ whole: m[0], index: m.index, attrs: attrsOf(m[1]) }));

/** The uuFls of the page: { flsBaseUri, productCode } of its first button, or null when it has none. */
export function feedbackOf(uu5) {
  const b = buttonsOf(uu5)[0];
  return b ? { flsBaseUri: b.attrs.flsBaseUri ?? "", productCode: b.attrs.productCode ?? "" } : null;
}

const tag = (attrs) => `<UuFls.Bricks.CreateIssueButton ${Object.entries(attrs).filter(([, v]) => v != null && v !== "").map(([k, v]) => (v === true ? k : `${k}="${String(v).replace(/"/g, "&quot;")}"`)).join(" ")}/>`;
const newButton = (lang, fls) => tag({ buttonName: BUTTON_NAME[lang] ?? BUTTON_NAME.en, borderRadius: "25px", productCode: fls.productCode, flsBaseUri: fls.flsBaseUri });

/** One language's content with the uuFls set: the buttons it has get the address and the product, a text without one gets one at its end. */
function setIn(inner, lang, fls) {
  const bs = buttonsOf(inner);
  if (!bs.length) return inner.replace(/\s*$/, "") + newButton(lang, fls);
  let out = inner;
  for (const b of bs.reverse()) out = out.slice(0, b.index) + tag({ ...b.attrs, productCode: fls.productCode, flsBaseUri: fls.flsBaseUri }) + out.slice(b.index + b.whole.length);
  return out;
}

/**
 * The description of the page About the book with its button for feedback going to `fls` = { flsBaseUri, productCode } (validated,
 * flsBaseUri as its base). In every language of the text (an Lsi) or in the whole text; `languages` adds no item, `lang` = the language
 * of a text without an Lsi (the name of a new button). An empty fls (both "") removes the buttons.
 */
export function withFeedback(uu5, fls, lang = "cs") {
  const text = String(uu5 ?? "");
  const base = flsBase(fls?.flsBaseUri), product = String(fls?.productCode ?? "").trim();
  if (!String(fls?.flsBaseUri ?? "").trim() && !product) {
    // no uuFls: the buttons go (a Div that held only the button goes with it)
    return text.replace(/<(Uu5Bricks|UU5\.Bricks)\.Div\b[^>]*>\s*(<UuFls\.Bricks\.CreateIssueButton\b[^>]*\/>)\s*<\/\1\.Div>/g, "$2").replace(BUTTON, "");
  }
  if (!base) throw new Error(`The address of uuFls is not valid: ${fls?.flsBaseUri} (expected https://uuapp.plus4u.net/uu-flsg01-main/<awid>).`);
  if (!validProduct(product)) throw new Error(`The code of the product in uuFls is not valid: ${product} (e.g. support/bkbacsys).`);
  const f = { flsBaseUri: base, productCode: product };
  const p = splitLsi(text);
  if (p) {
    for (const it of p.items) it.inner = setIn(it.inner, it.lang, f);
    return joinLsi(p);
  }
  const body = text.replace(/^\s*<uu5string\s*\/>\s*/, "");
  return `<uu5string/>${setIn(body, lang, f)}`;
}
