// The check after a request of the agent (agentSession.mjs): the pages the request changed checked against the look of the book
// (styleProfile.mjs, as the write tools check one section), against the make-up of their level and against the facts of the book
// (factRegister.mjs) and the pictures, diagrams and tables against the rules the book keeps for them (a caption, where a picture comes
// from, a reference by its number in the text), all at once at the end. What it
// finds goes back to the agent once, in the same conversation, to fix before it finishes; what stays is said to the author.
import { L } from "@uun/uustudio-core/uiLang";
import { checkStyle, deviationText, pageGaps, pagesOf, SPECIAL_PAGE } from "./styleProfile.mjs";
import { contradictionsIn, contradictionText, conflictsOf, pageText, pageStates } from "./factRegister.mjs";
import { sectionObjects } from "../renderer/src/sectionObjects.js";
import { captionsOf, captionTypesOf, captionTypesUsed, attrs } from "../renderer/src/bookRefs.js";
import { projectUu5 } from "../renderer/src/anchors.js";
import { inLanguage } from "../renderer/src/translation.js";
import { lsiGet } from "../renderer/src/lsi.js";
import { missingTexts } from "./bookLogoDesign.mjs";
import { deprecatedAdded } from "./uu5String.mjs";
import { templateLine } from "./agentPrompt.mjs";

// ---- a book of several languages: what the request wrote about the book (its description, intro, name, copyright) and its logo it
// writes in every language of the book — uuBookKit shows the logo and these texts per language
const BOOK_TEXT_NAME = { desc: "the description (book_text_set desc)", intro: "the intro (book_text_set intro)", aboutDesc: "the text of the page About the book (book_text_set aboutDesc)" };
const BOOK_LSI_NAME = { name: "the name of the book (book_info_set name)", copyright: "the copyright (book_info_set copyright)" };
const LOGO_NAME = { title: "title", subtitle: "subtitle", author: "author", badge: "badge" };
/** [{ what, line }] for the texts of the book and the logo the request changed and left without some language of the book. */
export function languageFindings({ before, after, logoBefore = null, logoAfter = null }) {
  const langs = after?.book?.languages ?? [];
  if (langs.length < 2) return [];
  const out = [];
  for (const [k, name] of Object.entries(BOOK_TEXT_NAME)) {
    if (same(after.book?.[k], before?.book?.[k])) continue;
    const now = after.book?.[k] ?? "";
    const miss = langs.filter((l) => !lsiGet(now, l));
    if (miss.length) out.push({ what: k, line: `${name} has no text in ${miss.join(", ")}: write it in that language too` });
  }
  for (const [k, name] of Object.entries(BOOK_LSI_NAME)) {
    const now = after.book?.[k];
    if (!now || typeof now !== "object" || same(now, before?.book?.[k])) continue;
    const miss = langs.filter((l) => !String(now[l] ?? "").trim());
    if (miss.length) out.push({ what: k, line: `${name} has no text in ${miss.join(", ")}` });
  }
  if (logoAfter && !same(logoAfter, logoBefore)) {
    const miss = missingTexts(logoAfter, langs);
    for (const [l, keys] of Object.entries(miss)) out.push({ what: "logo", line: `the logo in ${l} has no own ${keys.map((x) => LOGO_NAME[x] ?? x).join(", ")} (it would show the text of another language): logo_set ${keys.map((x) => `${x}: { ${l}: … }`).join(", ")}` });
  }
  return out;
}

/** A new page with this much text and no fact recorded: the agent is asked to record its facts. */
export const FACTS_FROM = 600;

const contentOf = (model, key) => model?.section?.[key]?.content ?? null;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The pages `after` has new or changed against `before` (name, perex, sections added, changed or removed), in the order of the book. */
export function changedPages(before, after) {
  const touched = new Set();
  for (const [code, p] of Object.entries(after?.page ?? {})) {
    const was = before?.page?.[code];
    if (!was || !same(was.name, p.name) || !same(was.desc, p.desc) || !same(was.sectionOrderList, p.sectionOrderList)) touched.add(code);
  }
  for (const [key, s] of Object.entries(after?.section ?? {})) if (!same(contentOf(before, key), s.content)) touched.add(s.page ?? key.split("/")[0]);
  const order = (after?.structure ?? []).map((s) => s.code);
  return [...touched].filter((c) => after?.page?.[c]).sort((a, b) => order.indexOf(a) - order.indexOf(b));
}


// ---- pictures, diagrams and tables: what the book does for every one of them, the request must do for its own --------------------
// The rules of a book say it in words (a caption under every picture, its origin, "see figure 3" in the text): the model forgets them in
// a long conversation, so the app checks what the book itself keeps to. A practice holds when at least half of the other objects of
// the book keep it (and there are at least two); a book that does not caption its pictures is not held to captions.
const CAPTIONED = { image: "figure", diagram: "diagram", table: "table" };
// objects the book may number with a type of its own (caption_type_set): held to a caption when the others of their kind have one
const NUMBERED_TOO = ["code", "formula"];
const mostCommon = (list) => { const n = {}; for (const x of list) n[x] = (n[x] ?? 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
const REF_WORDS = {
  figure: "obr(?:\\.|ázek|ázku|ázkem|ázky|ázků|ázcích|ázkům)|fig(?:\\.|ure|ures)|picture|abb(?:\\.|ildung)",
  diagram: "diagram\\w*|schéma\\w*",
  table: "tab(?:\\.|ulk\\w*|ule|les)|tabelle\\w*",
};
const refersTo = (text, type, n) => new RegExp(`(?:${REF_WORDS[type] ?? REF_WORDS.figure})\\s*(?:č\\.\\s*)?${n}(?!\\d)`, "iu").test(text);
const fileOf = (key) => String(key ?? "").replace(/^src:/, "");

/** The objects of the whole book with the page and section they are on: [{ page, section, ...object }]. */
function bookObjects(model, lang) {
  const out = [];
  for (const { code } of model?.structure ?? []) for (const sc of model.page?.[code]?.sectionOrderList ?? []) {
    for (const o of sectionObjects(model.section?.[`${code}/${sc}`]?.content ?? "", lang, model.book?.primaryLanguage ?? null)) out.push({ page: code, section: sc, ...o });
  }
  return out;
}
const holds = (list, ok) => list.length >= 2 && list.filter(ok).length * 2 >= list.length;

// What the rules of the book (rules.md and GLOBAL_RULES.md, `- R-001 …` / `- G-001 …`) ask of its pictures: the id of the rule, or null.
const RULE_ASKS = {
  caption: /titul(?:ek|k\w*)|popisk\w*|References\.Caption|\bcaptions?\b/iu,
  reference: /(?:odkaz\w*|odkazuj\w*|zmi[ňn]\w*|uve[dď]\w*)[^.]{0,60}(?:čísl\w*)|(?:refer\w*|mention\w*)[^.]{0,60}numbers?/iu,
  source: /(?:zdroj\w*|původ\w*|autor\w*)[^.]{0,80}(?:obráz(?:e|k)\w*|fotografi\w*|ilustrac\w*)|(?:obráz(?:e|k)\w*|fotografi\w*|ilustrac\w*)[^.]{0,80}(?:zdroj\w*|původ\w*)|(?:source|origin|credit)[^.]{0,80}(?:picture|image|figure|photo)|(?:picture|image|figure|photo)\w*[^.]{0,80}(?:source|origin|credit)/iu,
};
/** The rule of `rules` (Markdown) that asks for `what` (caption, reference, source) of pictures: its id, or null. */
export function ruleAsking(rules, what) {
  for (const line of String(rules ?? "").split("\n")) {
    const m = /^\s*-\s+([RG]-\d+)\s+(.*)$/.exec(line);
    if (m && /obráz(?:e|k)|diagram|tabul(?:e|k)|picture|image|figure|diagram|table|vizuáln|visual/iu.test(m[2]) && RULE_ASKS[what].test(m[2])) return m[1];
  }
  return null;
}

/**
 * The objects the request put in or changed (in the sections it changed) that break what the book keeps to: { page → { section → [line] } }.
 * `generated` = the files of pictures generated by AI (they always say so in their caption).
 */
export function objectFindings({ before, after, lang, pages, special = () => false, generated = new Set(), rules = "" }) {
  const asks = { caption: ruleAsking(rules, "caption"), reference: ruleAsking(rules, "reference"), source: ruleAsking(rules, "source") };
  const by = (id) => (id ? ` (rule ${id})` : "");
  const all = bookObjects(after, lang).filter((o) => CAPTIONED[o.type] || NUMBERED_TOO.includes(o.type));
  const was = new Map();
  for (const o of bookObjects(before, lang)) was.set(`${o.page}\n${o.key}`, o);
  const changed = (o) => !same(contentOf(before, `${o.page}/${o.section}`), contentOf(after, `${o.page}/${o.section}`));
  const pageSet = new Set(pages.filter((p) => !special(p)));
  const mine = all.filter((o) => pageSet.has(o.page) && changed(o));
  if (!mine.length) return [];
  const others = all.filter((o) => !mine.includes(o));
  const numbers = new Map(captionsOf(after, lang, after.book?.primaryLanguage ?? null).filter((c) => c.code).map((c) => [c.code, c]));
  const texts = new Map();
  const textOf = (page) => texts.get(page) ?? texts.set(page, pageText(after, page, lang)).get(page);
  const out = [];
  for (const o of mine) {
    const lines = [];
    const kind = { image: "picture", diagram: "diagram", table: "table", code: "code sample", formula: "formula" }[o.type];
    const ofType = others.filter((x) => x.type === o.type);
    // the type of caption the book gives objects of this kind (code samples: the type the other code samples have)
    const capType = CAPTIONED[o.type] ?? mostCommon(ofType.map((x) => x.captionType).filter(Boolean));
    const isNew = !was.has(`${o.page}\n${o.key}`);
    const isGenerated = o.type === "image" && generated.has(fileOf(o.key));
    const num = o.captionCode ? numbers.get(o.captionCode) : null;
    const what = num ? `${num.type} ${num.n} "${o.caption}"` : o.caption ? `${kind} "${o.caption}"` : `${kind} ${o.type === "image" ? fileOf(o.key) : `${o.n}`}${o.label ? ` ("${o.label}")` : ""}`;
    if (o.caption == null) {
      if (capType && ((CAPTIONED[o.type] && asks.caption) || holds(ofType, (x) => x.caption != null) || isGenerated)) lines.push(`${what} has no caption${CAPTIONED[o.type] ? by(asks.caption) : ""}: put the caption of the book right under it (<UuBookKit.References.Caption type="${capType}" content="…"/>), as its other ${kind}s have`);
    }
    if (o.type === "image" && !o.source) {
      if (isGenerated) lines.push(`${what} was generated by AI and its caption does not say so${by(asks.source)}: add where it comes from to its caption ${asks.source ? `exactly as rule ${asks.source} says` : `in the form the book uses (e.g. "Zdroj: obrázek vytvořený umělou inteligencí." / "Source: AI-generated picture.")`}`);
      else if (isNew && (asks.source || holds(ofType, (x) => Boolean(x.source)))) lines.push(`${what} does not say where it comes from${by(asks.source)}: add its origin to its caption ${asks.source ? `as rule ${asks.source} says` : `as the other pictures of the book do ("Zdroj: <maker / page / material>")`} (a picture you generated, drew or rendered yourself is made by AI and says so); never invent a maker or an address`);
    }
    const refsKept = () => holds(others.filter((x) => x.captionCode && numbers.get(x.captionCode)), (x) => { const c = numbers.get(x.captionCode); return refersTo(textOf(x.page), c.type, c.n); });
    if (num && (asks.reference || refsKept()) && !refersTo(textOf(o.page), num.type, num.n)) {
      lines.push(`${what} is not referred to by its number in the text of the page${by(asks.reference)}: refer to it in the sentence that explains it (e.g. "${num.type === "table" ? "Tabulka" : num.type === "diagram" ? "Diagram" : "Obrázek"} ${num.n} ukazuje …")`);
    }
    if (lines.length) out.push({ page: o.page, section: o.section, lines });
  }
  return out;
}

// Numbers written by hand where a caption of uuBookKit numbers the object ("Ukázka 2:", "Výpis 3 –", "Listing 1:"): the words of the
// types of the book and of the usual kinds, then a number, then ":" or a dash.
const HAND_WORDS = ["Ukázk[ay] kódu", "Ukázk[ay]", "Výpis", "Příklad kódu", "Listing", "Code sample", "Code listing", "Obrázek", "Obr\\.", "Figure", "Fig\\.", "Tabulka", "Table", "Diagram", "Graf", "Chart", "Vzorec", "Rovnice", "Formula", "Equation"];
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function handNumbers(text, types) {
  const words = [...Object.values(types).flatMap((n) => Object.values(n ?? {})).filter(Boolean).map(escRe), ...HAND_WORDS].sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![\\p{L}\\d])(?:${words.join("|")})\\s+(?:č\\.\\s*)?\\d+\\s*(?::|–|—|-\\s)`, "giu");
  return [...String(text ?? "").matchAll(re)].map((m) => m[0].replace(/\s+/g, " ").trim());
}
const CAPTION_TAG = /<UuBookKit\.References\.Caption\b[^>]*?\/>/g;

/**
 * The captions of the sections the request changed against the types of captions of the book: a caption of a type the book does not
 * have (uuBookKit shows it without a name), a number written by hand in the content of a caption or in the text next to an object
 * (uuBookKit numbers the captions). → [{ page, section, lines }].
 */
export function captionFindings({ before, after, lang, pages, special = () => false }) {
  const types = captionTypesOf(after?.book), out = [];
  const fallback = after?.book?.primaryLanguage ?? null;
  const known = Object.keys(types).join(", ");
  for (const code of pages) {
    if (special(code)) continue;
    for (const sc of after?.page?.[code]?.sectionOrderList ?? []) {
      const key = `${code}/${sc}`, next = contentOf(after, key), prev = contentOf(before, key);
      if (next == null || same(next, prev)) continue;
      const lines = [];
      const prevTypes = captionTypesUsed(prev ?? "");
      for (const ty of captionTypesUsed(next)) if (!(ty in types) && !prevTypes.has(ty)) lines.push(`a caption has the type "${ty}", which the book does not have (it would show without a name): create it first with caption_type_set (a name in every language of the book), or use a type of the book (${known})`);
      const one = (x) => inLanguage(String(x ?? ""), lang, fallback);
      const capHand = (x) => [...one(x).matchAll(CAPTION_TAG)].flatMap((m) => { const c = attrs(m[0]).content; return typeof c === "string" ? handNumbers(c, types) : []; });
      const textHand = (x) => handNumbers(projectUu5(one(x).replace(CAPTION_TAG, " ")).text, types);
      const had = new Set([...capHand(prev), ...textHand(prev)]);
      for (const h of capHand(next)) if (!had.has(h)) lines.push(`the caption "${h}…" has its number written by hand: uuBookKit numbers captions by their type, so the content of a caption is only its text (without "${h}")`);
      for (const h of textHand(next)) if (!had.has(h)) lines.push(`"${h}…" is a number written by hand: make it a caption under the object (<UuBookKit.References.Caption type="<type>" content="<text>"/>, a type of the book from caption_types, or a new one made with caption_type_set, e.g. "code" for code samples) and remove the hand-written label; uuBookKit numbers it and lists it in the index of captions`);
      if (lines.length) out.push({ page: code, section: sc, lines: [...new Set(lines)] });
    }
  }
  return out;
}

const INDEX_TAG = /<UuBookKit\.References\.CaptionIndex\b[^>]*?\/>/g;
/**
 * The index of captions of the book against its types: a book whose index lists its captions type by type (a CaptionIndex with a
 * `type` for each, as uuBookKit has no list of a type nobody put on the page) must list also a type the request gave its first
 * captions or created. → [{ page, section, lines }] (on the section of the index).
 */
export function indexFindings({ before, after, lang }) {
  const fallback = after?.book?.primaryLanguage ?? null;
  const indexes = [];
  for (const { code } of after?.structure ?? []) for (const sc of after.page?.[code]?.sectionOrderList ?? []) {
    for (const m of inLanguage(contentOf(after, `${code}/${sc}`) ?? "", lang, fallback).matchAll(INDEX_TAG)) indexes.push({ page: code, section: sc, type: attrs(m[0]).type });
  }
  // no index, or one of all the types (CaptionIndex without type / type="all" lists every type of the book): nothing to add
  if (!indexes.length || indexes.some((x) => typeof x.type !== "string" || !x.type || x.type === "all")) return [];
  const count = (model) => captionsOf(model ?? {}, lang, fallback).reduce((a, c) => { a[c.type] = (a[c.type] ?? 0) + 1; return a; }, {});
  const now = count(after), was = count(before);
  const typesBefore = before?.book?.captionTypes ?? {}, types = captionTypesOf(after?.book);
  const listed = new Set(indexes.map((x) => x.type));
  const last = indexes.at(-1), out = [];
  for (const [ty, n] of Object.entries(now)) {
    if (listed.has(ty) || !(ty in types)) continue;
    if (n <= (was[ty] ?? 0) && ty in typesBefore) continue; // not this request's doing
    const name = types[ty]?.[lang] ?? Object.values(types[ty] ?? {})[0] ?? ty;
    out.push({ page: last.page, section: last.section, lines: [`the index of captions lists the types one by one (${[...listed].join(", ")}) and has no list of "${ty}" (${name}, ${n} caption${n === 1 ? "" : "s"}): add a section with <UuBookKit.References.CaptionIndex type="${ty}"/> after the other lists on this page (section_add, written as they are), and name the new kind in the perex of the page if it lists the kinds`] });
  }
  return out;
}

/**
 * What the request left inconsistent on the pages it changed: { style: [{ page, name, section, lines }], makeUp: [{ page, name,
 * level, missing, model }], facts: [{ page, name, kind, line }], count }. `excepted` = pages where the agent gave a styleException
 * (it said why they differ). `facts` = the register: a changed page that gives a fact of another page another number, a fact of the
 * page it no longer states, a subject with two values, a new page of text with no fact recorded.
 */
export function turnFindings({ before, after, lang, profile = { rules: {} }, settings = {}, excepted = new Set(), facts = [], generated = new Set(), rules = "", logoBefore = null, logoAfter = null }) {
  const pages = changedPages(before, after);
  const names = new Map(pagesOf(after, lang).map((p) => [p.code, p.name]));
  const style = [], makeUp = [], factFindings = [];
  const fact = (code, kind, line) => factFindings.push({ page: code, name: names.get(code) ?? code, kind, line });
  for (const code of pages) {
    const text = pageText(after, code, lang);
    for (const c of contradictionsIn(text, facts, code)) fact(code, "contradiction", contradictionText(c, names));
    for (const f of facts.filter((x) => x.page === code && !pageStates(text, x))) fact(code, "stale", `the register has "${f.subject}" = ${f.value} for this page, the page no longer says it: fact_record its new value (supersede when other pages have the old one) or fact_remove ${f.id}`);
    if (!before?.page?.[code] && !SPECIAL_PAGE.test(names.get(code) ?? "") && text.length >= FACTS_FROM && !facts.some((x) => x.page === code)) fact(code, "unrecorded", "a new page with no fact recorded: fact_record its key facts (numbers, defaults, versions, limits, names)");
    const special = SPECIAL_PAGE.test(names.get(code) ?? ""); // the sources, the index…: pages of their own kind
    for (const sc of after.page[code]?.sectionOrderList ?? []) {
      const key = `${code}/${sc}`, next = contentOf(after, key);
      if (next == null || same(next, contentOf(before, key))) continue;
      // deprecated components hold everywhere, a styleException does not excuse them
      const found = deprecatedAdded(contentOf(before, key), next);
      if (!special && !excepted.has(code)) {
        const r = checkStyle({ model: after, lang, next, before: contentOf(before, key), skip: key, profile });
        found.push(...[...r.refused, ...r.warnings].map(deviationText));
      }
      if (found.length) style.push({ page: code, name: names.get(code) ?? code, section: sc, lines: found });
    }
    if (special) continue;
    const g = pageGaps(after, lang, code, { ...settings, withModel: false, isNew: !before?.page?.[code] });
    if (g?.missing?.length) makeUp.push({ page: code, name: names.get(code) ?? code, level: g.level, missing: g.missing, model: g.model?.name ?? null });
  }
  const changed = new Set(pages);
  for (const c of conflictsOf(facts).filter((x) => x.values.some((v) => v.pages.some((p) => changed.has(p))))) {
    const code = c.values.flatMap((v) => v.pages).find((p) => changed.has(p));
    fact(code, "conflict", `"${c.subject}" has ${c.values.length} values in the register: ${c.values.map((v) => `${v.value} (${v.pages.map((p) => names.get(p) ?? p).join(", ")})`).join(" vs ")}: settle on one, fix the pages and fact_record it with supersede`);
  }
  const pictures = [];
  const special = (c) => SPECIAL_PAGE.test(names.get(c) ?? "");
  for (const x of [...objectFindings({ before, after, lang, pages, special, generated, rules }), ...captionFindings({ before, after, lang, pages, special }), ...indexFindings({ before, after, lang })]) {
    const have = pictures.find((p) => p.page === x.page && p.section === x.section);
    if (have) have.lines.push(...x.lines); else pictures.push({ page: x.page, name: names.get(x.page) ?? x.page, section: x.section, lines: [...x.lines] });
  }
  const languages = languageFindings({ before, after, logoBefore, logoAfter });
  return { style, makeUp, facts: factFindings, pictures, languages, count: style.reduce((n, s) => n + s.lines.length, 0) + makeUp.length + factFindings.length + pictures.reduce((n, p) => n + p.lines.length, 0) + languages.length };
}

/** The sections of content the request changed, by page, in the order of the book: [{ page, name, sections: [code] }] (not the sources, the index…). */
export function changedSections(before, after, lang) {
  const names = new Map(pagesOf(after, lang).map((p) => [p.code, p.name]));
  return changedPages(before, after).filter((code) => !SPECIAL_PAGE.test(names.get(code) ?? ""))
    .map((code) => ({ page: code, name: names.get(code) ?? code, sections: (after.page[code]?.sectionOrderList ?? []).filter((sc) => contentOf(after, `${code}/${sc}`) != null && !same(contentOf(after, `${code}/${sc}`), contentOf(before, `${code}/${sc}`))) }))
    .filter((p) => p.sections.length);
}

/**
 * The review of the rules after a request (what the app cannot check by itself: how an exercise or an example is set apart, where a
 * picture stands, the language of the rules): the agent goes through the sections it changed rule by rule, in the same conversation.
 */
export function rulesReviewPrompt(changed) {
  if (!changed?.length) return "";
  return [
    "[Check of the app — the rules of the book. Before you finish, go through what you changed in this request rule by rule (the rules of all books and of this book in your instructions; rules_get gives them).]",
    "The sections you changed:",
    ...changed.map((p) => `- page ${p.page} "${p.name}": ${p.sections.join(", ")}`),
    "Read each of them (section_get) and check every rule that concerns its content: the components and boxes for definitions, warnings, examples and exercises, the order of the parts of the page, pictures with their numbered caption, origin and the reference by number in the text, the language and style rules. Fix only what breaks a rule, with the book-studio tools; change nothing that keeps them and nothing the author did not ask for. A result of yours that breaks a rule is fixed, never taken out: correct the wrong place and check it again, round by round, another way when one fails twice (FIX WHAT A CHECK FINDS in your instructions). Where you broke a rule because its wording is unclear, make it more exact with rules_update. Then say in one sentence what you fixed (with the ids of the rules), or that the changes keep the rules.",
  ].join("\n");
}

/** From this much text a page counts as written (an outline with headings only, or a page with a contact button, does not). */
const WRITTEN_FROM = 300;
/** The pages the request wrote for the first time (new ones, or so far without a text): [{ page, name }]. */
export function writtenPages(before, after, lang) {
  const names = new Map(pagesOf(after, lang).map((p) => [p.code, p.name]));
  return changedPages(before, after)
    .filter((code) => !SPECIAL_PAGE.test(names.get(code) ?? "") && pageText(after, code, lang).length >= WRITTEN_FROM && !(before?.page?.[code] && pageText(before, code, lang).length >= WRITTEN_FROM))
    .map((page) => ({ page, name: names.get(page) ?? page }));
}

/** The check that a page just written uses the template the author made for such pages (only templates with instructions say what they are for). */
export function templatesReviewPrompt(written, templates) {
  const list = (templates ?? []).filter((x) => String(x.note ?? "").trim());
  if (!written?.length || !list.length) return "";
  return [
    "[Check of the app — the templates of pages. In this request you wrote these pages for the first time:]",
    ...written.map((p) => `- page ${p.page} "${p.name}"`),
    "The author's templates and what they are for:",
    ...list.slice(0, 30).map((x) => `- ${templateLine(x)}`),
    "For each page decide by the instructions whether a template is meant for it. When one is and the page is not built from it, take its parts over now (template_get), keep the text you wrote, keep the rules of the book before the template and do not double a part the page already has. When the page is built from it already, or no template is meant for it, or the author wanted the page otherwise, change nothing. Say in one sentence which template the page uses.",
  ].join("\n");
}

/** The message to the agent: what to fix now, in this request. */
export function findingsPrompt(f) {
  const out = ["[Check of the app — the pages you changed in this request, against the rest of the book. Fix this now with the book-studio tools before you finish: correct what is found, never take your work out instead.]"];
  if (f.style.length) {
    out.push("", "Looks other than the rest of the book or deprecated components (style_usage shows how the book writes it):");
    for (const s of f.style) out.push(`- page ${s.page} "${s.name}", section ${s.section}: ${s.lines.join("; ")}`);
  }
  if (f.makeUp.length) {
    out.push("", "Lacks parts every page of its level has (page_makeup with the page gives the uu5strings of the model page):");
    for (const m of f.makeUp) out.push(`- page ${m.page} "${m.name}" (${m.level}): ${m.missing.join(", ")}${m.model ? ` — as on "${m.model}"` : ""}`);
  }
  if (f.facts?.length) {
    out.push("", "The facts of the book (facts_list; one value of every fact in the whole book):");
    for (const x of f.facts) out.push(`- page ${x.page} "${x.name}": ${x.line}`);
  }
  if (f.pictures?.length) {
    out.push("", "Pictures, diagrams and tables against the rules of the book (rules_get; what its other pictures, diagrams and tables keep to):");
    for (const p of f.pictures) out.push(`- page ${p.page} "${p.name}", section ${p.section}: ${p.lines.join("; ")}`);
  }
  if (f.languages?.length) {
    out.push("", "The book has several languages, and uuBookKit shows its logo, description, intro, name and copyright per language (one logo per language):");
    for (const x of f.languages) out.push(`- ${x.line}`);
  }
  out.push("", "Change nothing else. Where a place must stay different because the author asked for it, save it with styleException = the reason, or for a page the author wants without these parts leave it. Then tell the author in one or two sentences what you unified.");
  return out.join("\n");
}

const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);

/** One line for the author: what the check found (`fixing` = the agent was asked to fix it) or what stayed after the fix. */
export function findingsNote(f, { fixing }) {
  const nStyle = f.style.reduce((n, s) => n + s.lines.length, 0), nMake = f.makeUp.length, nPic = (f.pictures ?? []).reduce((n, p) => n + p.lines.length, 0), nLang = (f.languages ?? []).length;
  const bad = (f.facts ?? []).filter((x) => x.kind === "contradiction" || x.kind === "conflict").length, stale = (f.facts ?? []).filter((x) => x.kind === "stale").length, unrec = (f.facts ?? []).filter((x) => x.kind === "unrecorded").length;
  const cs = [
    nStyle ? `${nStyle} ${plural(nStyle, "odchylka", "odchylky", "odchylek")} od vzhledu knihy` : "",
    nMake ? `${nMake} ${plural(nMake, "stránce chybí", "stránkám chybí", "stránkám chybí")} části, které mají ostatní stránky stejné úrovně` : "",
    bad ? `${bad} ${plural(bad, "rozpor", "rozpory", "rozporů")} ve faktech` : "",
    stale ? `${stale} ${plural(stale, "fakt neodpovídá", "fakta neodpovídají", "faktů neodpovídá")} textu stránky` : "",
    unrec ? `${unrec} ${plural(unrec, "nová stránka nemá", "nové stránky nemají", "nových stránek nemá")} zapsaná fakta` : "",
    nPic ? `${nPic} ${plural(nPic, "nedostatek", "nedostatky", "nedostatků")} obrázků, diagramů a tabulek proti pravidlům knihy (titulek, zdroj, odkaz v textu)` : "",
    nLang ? `${nLang} ${plural(nLang, "text knihy nebo loga chybí", "texty knihy nebo loga chybí", "textů knihy nebo loga chybí")} v některém jazyce knihy` : "",
  ].filter(Boolean).join(", ");
  const en = [nStyle ? `${nStyle} deviation${nStyle === 1 ? "" : "s"} from the look of the book` : "", nMake ? `${nMake} page${nMake === 1 ? "" : "s"} lacking parts the other pages of their level have` : "",
    bad ? `${bad} contradiction${bad === 1 ? "" : "s"} in the facts` : "", stale ? `${stale} fact${stale === 1 ? "" : "s"} the page no longer states` : "", unrec ? `${unrec} new page${unrec === 1 ? "" : "s"} without recorded facts` : "",
    nPic ? `${nPic} shortcoming${nPic === 1 ? "" : "s"} of pictures, diagrams and tables against the rules of the book (caption, source, reference in the text)` : "",
    nLang ? `${nLang} text${nLang === 1 ? "" : "s"} of the book or its logo missing in a language of the book` : ""].filter(Boolean).join(", ");
  const where = [...new Set([...f.style.map((s) => s.name), ...f.makeUp.map((m) => m.name), ...(f.facts ?? []).map((x) => x.name), ...(f.pictures ?? []).map((p) => p.name), ...(nLang ? [L("O knize a logo", "About the book and logo")] : [])])].slice(0, 4).join(", ");
  return fixing
    ? L(`Kontrola konzistence: ${cs} (${where}). Agent je teď sjednotí.`, `Consistency check: ${en} (${where}). The agent is unifying them now.`)
    : L(`Po kontrole zůstalo: ${cs} (${where}). ${bad || stale ? " Fakta najdete v Revizi → Fakta." : " Najdete to ve Vzhledu → Jednotný vzhled knihy."}`, `Left after the check: ${en} (${where}).${bad || stale ? " See the facts in Review → Facts." : " See Look → One look for the whole book."}`);
}

/** Two usages of one request in one (the usage of Codex is per request: the check adds its own). */
export function addUsage(a, b) {
  if (!a?.perRequest || !b?.perRequest) return b ?? a ?? null;
  const models = { ...a.models };
  for (const [m, u] of Object.entries(b.models ?? {})) models[m] = { in: (models[m]?.in ?? 0) + (u.in ?? 0), out: (models[m]?.out ?? 0) + (u.out ?? 0) };
  return { ...b, in: a.in + b.in, out: a.out + b.out, cacheRead: (a.cacheRead ?? 0) + (b.cacheRead ?? 0), cacheWrite: (a.cacheWrite ?? 0) + (b.cacheWrite ?? 0), models };
}
