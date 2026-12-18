# 9. Translation

A uuBookKit book can hold several languages: every section of a page is an Lsi block with one item per language, and so are the name and the perex of a page. The translation therefore lives **inside the pages**, not in a separate book. For a separate book in another language there is the copy into a new book (the last part of this chapter).

Everything about translation is on the **Translation** tab (⌘6).

## Languages of the book and the editing language

At the top of the tab is the row **Languages of the book**. The primary language of the book (the source of the translation) has a star ★.

To add a language, type its code (e.g. `de` or `en-gb`) into the field next to it and click **Add a language**. The new language is published to uuBookKit with the other changes ([History, sharing and publishing](11-history-and-publishing.md)).

When the book has several languages, an **Editing language** switch is shown above the content. The editors and the agent work with the text in the chosen language; the other languages of a section stay exactly as they were. Switching the editing language also lets you correct a translation by hand.

The texts of the book outside its pages (the name, description, intro, the text of the page About the book, the logo) exist in all languages of the book. On the **About** tab a language that lacks a text is marked with **!**; when the agent changes such a text and leaves out a language, the check after the request sends it back to fill in ([Agent](05-agent.md)).

## State of the translation

When the book has several languages, the tab shows the translation from the primary language into one target language: pick it with the switch after the arrow (e.g. `cs →` **en**). At the top are the counts: **pages translated**, **partly**, **not translated**, **stale**.

Below is the list of pages of the book, each with its state:

- **translated**: all sections and the page name are in the target language,
- **partly**: some section lacks the target language, or the translated page name is missing (*no name*),
- **missing**: the page has nothing in the target language,
- **stale**: the source text changed since the translation.

The number next to a page says how many sections are translated out of how many, and how many are stale. Click the name to open the page.

**Compare** shows the page side by side in two languages, section by section, with the state of each section (*translated*, *missing*, *the source changed since*, *no language (the same for all)*). For a stale section whose source changed in a way that keeps the translation valid, click **The translation is fine**. **Hide** closes the comparison.

The app remembers, for every translation, a fingerprint of the source text it was made from. When the source changes later (by your edit, the agent or a colleague in uuBookKit), the translation is marked stale.

## Translation by the agent

The agent translates, inside the pages:

- **Translate** at a page sends one page to the agent,
- **Translate what is missing (N pages)** sends all pages that are not translated (missing, partly translated and stale).

The chat opens and the agent works page by page: for every section that is missing or stale it translates only the target language, block by block, and translates the page name and the perex when they are missing. It keeps the structure, components, links, codes and pictures exactly as in the source and does not change the source language. With several pages it reports how far it is as it goes; at the end it lists what it translated and suggests terms worth adding to the glossary.

You can also ask the agent for a translation in your own words in the chat, for example *“Translate the page Introduction into English.”* The buttons for translation by the agent show only when an agent is available. Start a language review of the translated pages in [Review](08-review.md).

## Glossary of the book

Under the list of pages is the **Glossary of the book**: the terms the agent keeps when translating and reviewing. The table has a column for each language of the book, a **Note** and **Keep** (the name or term is not translated, e.g. a product name).

- Write a new term into the empty row at the bottom and add it with **Add the term**.
- Edit the text of a term or its note right in the table; it is saved when you leave the field.
- Remove a term with the bin icon.

The agent adds terms to the glossary that you confirm or that the book uses consistently. The glossary travels with the book as shared data in uuBookKit ([History, sharing and publishing](11-history-and-publishing.md)), and [Consistency](08-review.md) in Review checks its terms too.

## Copy into a new book

**Copy into a new book** takes the book in one language and prepares it for another uuBookKit book, for example a new, empty one. Use it when a language version should live as a book of its own.

1. Click **Create a copy…**.
2. Fill in **Address of the target book** (the address of a uuBookKit book), **Language of the copy** and, if you like, **Project name** (optional).
3. Click **Create the copy**. You must be signed in to Plus4U.

A new studio project linked with the target book is created; the app says how many new pages and sections it has. Open it from the list of books, check it and publish it: the pages reach the target book only when you publish. Pictures stay stored in this (source) book.
