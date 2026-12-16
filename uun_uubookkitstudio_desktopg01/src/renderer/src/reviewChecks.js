// The checks of the review the agent does as in uuCourseKit Studio: the fact review (is it true, still valid, precise?) and the persona
// check (a reader of the book reads the page: how hard or easy it is for them, what they miss, what they do not need). The agent writes
// what it finds as annotations and changes nothing in the book. Built like the citation check (citationCheck.js).

/** The mark that starts the body of a finding of the fact review / of the persona check (to tell them apart from other comments). */
export const FACT_MARK = "⚑";
export const PERSONA_MARK = "👤";

const pagesText = (list, what) => (list.length === 1
  ? `the page ${list[0].code} „${list[0].name || list[0].code}“`
  : `${list.length} pages of the book, one page at a time, in this order: ${list.map((p) => `${p.code} „${p.name || p.code}“`).join(", ")}`) + (what ? ` ${what}` : "");
const valid = (pages) => (pages ?? []).filter((p) => p?.code);

/** The request for the fact review: `pages` = [{ code, name }]; `web` = the agent may search the internet. */
export function factCheckRequest(pages, { web = true } = {}) {
  const list = valid(pages);
  if (!list.length) return "";
  return [
    `Do a strict fact review of ${pagesText(list)}, as a subject-matter expert. Do NOT change the sections or anything else in the book: only annotate.`,
    "1. Read the rules of the book (rules_get: readers, level, terminology), the materials of the author (sources_list) and the page with page_get (text: true).",
    "2. Check every statement, number, definition, formula, date, name, version, example and claim in pictures, tables and diagrams (their captions and labels) for:",
    "   - Nepravda (not true): a statement that is false, a wrong number, unit, formula or definition, a wrong cause or consequence;",
    "   - Zastaralé (outdated): true once, not now — versions of standards and specifications, laws and regulations, limits, frequencies, products, prices, dates, recommended practice;",
    "   - Nepřesné (imprecise or misleading): an oversimplification that leads the reader to a wrong idea, a generalisation that does not hold, terms mixed up, an ambiguous statement;",
    "   - Rozpor (contradiction): the page says something else than another page of the book or than the materials of the author (name the other place); facts_list with the page gives the facts of the book it must agree with;",
    "   - Neověřitelné (unverifiable): a specific number, statistic or strong claim with no source where the reader needs one.",
    web
      ? "3. Verify against the materials of the author first (sources_search, source_read). For numbers, versions of standards, dates, laws and anything you are not sure of, search the web (WebSearch, WebFetch) and open the source; rely on primary sources (standards, specifications, official documentation, laws). Do not search for what you know for certain."
      : "3. Verify against the materials of the author (sources_search, source_read) and your knowledge; do not use the web.",
    `4. Record ONLY real problems, one annotation per finding; no style or language remarks (that is the language review) and nothing that is fine. The body is in the author's language and starts with "${FACT_MARK} " and the kind (e.g. "${FACT_MARK} Nepravda: …", "${FACT_MARK} Zastaralé: …"), then what is wrong, the correct fact and the URLs or the materials you relied on. Severity in the body when it matters: add "(závažné)" when the error would teach the reader something false.`,
    "   - When the fix is a rewrite of the quoted text, use annotation_add with kind suggestion: quote = the exact wrong text, replacement = the corrected text (plain text, the same style), body = the reason as above;",
    "   - otherwise annotation_add with kind comment (quote = the exact text; for a picture, a table or a diagram `object`, e.g. \"table 1\").",
    "   Do not invent sources: give only addresses you actually opened. Skip findings that are already open annotations (annotations_list).",
    "4b. When a page is done (also with no findings) call page_checked (page, check fact).",
    `5. ${list.length > 1 ? "After every page say in one line how many statements you checked and how many findings it got; at the end" : "At the end"} give a short summary: the findings by kind, the most serious ones and the overall verdict (věcně v pořádku / drobné nepřesnosti / obsahuje chyby). Do not fix anything yourself: the author decides.`,
  ].join("\n");
}

/** Record the facts of the pages in the register of the book (factRegister.mjs): `pages` = [{ code, name }]; the book is not changed. */
export function factsRecordRequest(pages) {
  const list = valid(pages);
  if (!list.length) return "";
  return [
    `Record the key facts of ${pagesText(list)} in the register of the book with fact_record. Do NOT change the sections or anything else in the book.`,
    "1. facts_list first: what is recorded already (record only what is missing; the same short subject as other pages use for the same thing).",
    "2. For each page read it with page_get (text: true) and record its 3–10 key facts: numbers with units, default values, limits, versions of standards and specifications, dates, names of devices and products, definitions the rest of the book relies on. value = as the page gives it, statement = its sentence. Not every sentence.",
    "3. A contradiction fact_record returns (another page gives another value): do not record it and do not change the text; list it at the end with both pages and values, so the author decides.",
    `4. ${list.length > 1 ? "After every page say in one line how many facts you recorded; at the end" : "At the end"} give the count and all the contradictions you found.`,
  ].join("\n");
}

/** Settle the subjects with two values (`conflicts` from facts:list): the agent picks the right value, fixes the pages and the register. */
export function factsFixRequest(conflicts, nameOf = {}) {
  return [
    "The register of the book has facts with two values. For each: decide which value is right (the materials of the author, the rules of the book, primary sources; ask me when you cannot tell), fix the pages that give the other value (section_update) and record the right value with fact_record supersede: true. Change nothing else.",
    ...conflicts.map((c) => `- "${c.subject}": ${c.values.map((v) => `${v.value} (${v.pages.map((p) => `${p} „${nameOf[p] ?? p}“`).join(", ")})`).join(" vs ")}`),
  ].join("\n");
}

/** The reader the agent plays: a persona { name, background, goal }, or null = the readers as the rules of the book describe them. */
function readerText(persona) {
  if (!persona) return "THE READER: the typical reader of this book as the rules describe it (rules_get: readers, level, prior knowledge). If the rules say nothing about the readers, take a student of the first year of a bachelor programme in the field of the book and say so in the summary.";
  return [`THE READER: ${persona.name}.`, persona.background, persona.goal ? `What they want from the book: ${persona.goal}` : ""].filter(Boolean).join("\n");
}

/** The request for the persona check: `pages` = [{ code, name }], `persona` = { name, background, goal } or null (the readers of the rules). */
export function personaCheckRequest(pages, persona = null) {
  const list = valid(pages);
  if (!list.length) return "";
  const who = persona?.name ? `${PERSONA_MARK} ${persona.name}` : PERSONA_MARK;
  return [
    `Read ${pagesText(list)} as the reader below and tell the author how the page works for them. Do NOT change the sections or anything else in the book: only annotate.`,
    readerText(persona),
    "STAY IN THE ROLE: you, the model, know far more than this reader. Judge only from what this reader knows before reading the page and from what the book explained on the earlier pages (book_outline shows the order; read an earlier page with page_get when the page builds on it). A term, a symbol, an abbreviation, a technology or a step the reader has not met is unknown to them, even when it is common for an expert. Do not use the web.",
    "1. rules_get (readers, level), book_outline (where the page is in the book), then the page with page_get (text: true), pictures, tables and diagrams included (their captions and labels).",
    "2. Mark the passages that do not work for this reader, one annotation_add per passage (kind comment, quote = the exact text; a picture, a table or a diagram by `object`), at most 10 per page, the most important first. The body is in the author's language, in the voice of a reviewer who speaks for the reader, and starts with " + `"${who} – " and the kind:`,
    "   - Těžké (too hard): a term, an abbreviation or a symbol used before it is explained, a jump over a step, too dense a passage, a formula or a diagram the reader cannot read; say what exactly the reader does not understand and why;",
    "   - Chybí (missing): what the reader needs here and the page does not give: a definition, an intuition, an example, a picture, a motivation (why it matters), a link to what they know, a summary;",
    "   - Zbytečné (too easy or not needed): an explanation of what this reader already knows, a detail beyond their goal that slows them down;",
    "   - Nejasné (unclear): a passage the reader can read in two ways or follows only with difficulty.",
    "   For each say concretely what would help (e.g. \"define X before Y\", \"add an example of …\", \"a picture of …\"). Do not report language, style or facts (other checks do that). Skip findings that are already open annotations (annotations_list).",
    `3. Then add ONE overall comment for the page: annotation_add, kind comment, quote = the first sentence of the first section; body starting "${who} – Celkově:" with the difficulty for this reader on the scale 1–5 (1 = too easy, 3 = just right, 5 = too hard), the estimated time to read and understand the page, what the reader will understand and take away, what the page is missing for them (topics, examples, prerequisites, exercises), what they do not need, and the three changes that would help most.`,
    "3b. When a page is done call page_checked (page, check persona).",
    `4. ${list.length > 1 ? "After every page say in one line its difficulty 1–5 and the number of findings; at the end" : "At the end"} give a short summary in the chat: the difficulty${list.length > 1 ? " of each page (a small table) and of the whole" : ""}, the main gaps, and whether the page${list.length > 1 ? "s fit" : " fits"} this reader (fits / too hard / too easy / missing prerequisites). Do not change anything yourself: the author decides.`,
  ].join("\n");
}
