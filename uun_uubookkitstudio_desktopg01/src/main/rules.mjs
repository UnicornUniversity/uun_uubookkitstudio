// The rules the agent follows, as plain Markdown: rules.md of the book (`- R-001 …`) and GLOBAL_RULES.md in the folder of the books
// for all books (`- G-001 …`), in sections (`## Obecné`, `## Jazyk a styl`, …). In @uun/uustudio-core (rules.mjs), as in uuCourseKit
// Studio; the texts a new rules file of a book starts with are here.
import { configureRules, GENERAL } from "@uun/uustudio-core/rules";

export const TEMPLATE = `# Pravidla knihy

Pravidla, omezení a rozhodnutí pro tuto knihu (čtenáři, jazyk, tón, délka stránek, terminologie…). Udržuje je autor i agent; agent je dodržuje při návrhu struktury, psaní, překladu i kontrole stránek.

## ${GENERAL}

`;
export const GLOBAL_TEMPLATE = `# Pravidla pro všechny knihy

Pravidla, která platí ve všech knihách (styl, stavba stránek, konvence uu5stringu, terminologie…). Agent je čte v každé knize.

## ${GENERAL}

`;

configureRules({ template: TEMPLATE, globalTemplate: GLOBAL_TEMPLATE });

export * from "@uun/uustudio-core/rules";
