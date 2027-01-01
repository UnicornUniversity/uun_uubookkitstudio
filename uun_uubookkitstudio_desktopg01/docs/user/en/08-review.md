# 8. Review

You examine the quality of a book in the **preview** (yourself, as a reader), with **comments** right in the text of the pages, and on the **Review** tab (checks by the agent, the consistency and the facts of the whole book). The checks of the agent change nothing in the book by themselves: they write their findings as comments and suggested edits, and you decide what to do with them.

Only an author with the right to review the book sees the review (the author role or *review only (Reviewers)*). A reader with *read only* rights has the book in the preview only.

## Preview and review

**Preview** in the header (⌥⌘V, **Book → Preview and Review**) shows the book over the whole window as a reader will see it. It opens at the page you have open, otherwise at the **Book overview**: the logo, name and description of the book, your **Bookmarks**, and the chapters with their pages (a chapter is a page without indent and the pages under it).

In the top right corner are the number of reviewed pages of the book, **Language** (in a book with several languages), the bookmark of the page, **Open the page in uuBookKit** (when only viewing), the switch **View only** / **Review**, and **Exit preview** (Esc).

- **←** and **→** (or the arrows above the page and the links below it) turn the pages in the order of the book.
- **Esc** goes from a page to the Book overview, and from the overview it exits the preview.
- **B** adds or removes the bookmark of a page. Bookmarks work in both modes, stay only on your computer and are listed on the Book overview.
- A link to another page of the book (a table of contents, a link to a page) opens it right in the preview.

Zoom the page with a **pinch on the trackpad** or **⌘ + the mouse wheel** (50–300 %). Only the content of the page grows; the controls and the comments stay in place. The button with the percentage goes back to the actual size; the zoom is kept for the next pages.

### Reviewing in the preview

In the **Review** mode a review panel is next to the page:

- the state of the page: **✓ Reviewed**, **⚠ Changed after review: check again** or **Not reviewed yet**,
- **✓ OK** (**R**) marks the page as reviewed and goes to the next one; **Remove mark** takes the mark away,
- **Edit** opens the page in the editor,
- **Comment for the agent** (**C**) on the whole page, with quick picks such as *Expand*, *Add an example*, *Inaccurate facts*, *Add a source* or *Typo / grammar*. The comment is sent to the agent with your next chat message,
- the checks of the agent for this page only: **Language review of the page**, **Check citations**, **Fact review of the page** and **Read as the persona: …** (or **Read as the reader of the book**), see [Checks by the agent](#checks-by-the-agent) below.

Under the panel is the **Review** margin with the comments of the page (see the next part). On the Book overview in the Review mode, pages show **✓** (reviewed) or **⚠** (changed after review), the number of open comments 💬, and every chapter its progress.

When a reviewed page changes later (edited by you, a colleague or the agent), it gets **⚠ Changed after review: check again** and no longer counts as reviewed. The change is judged by the text in the primary language of the book, so the language you are editing in does not matter. Once you have checked it, mark it again with **✓ OK**.

You can also mark the review of a page in the editor: the **Mark reviewed** button above the page (then **Reviewed**, after a later change **Changed since review**; a click removes or renews the mark).

## Comments in the text

You write comments, highlights and suggested edits right into the text of a page: in the page editor (the **Review** margin on the right) and in the preview in the Review mode. They are not written into the content of the book; they live only in the Studio.

Select text and a bar appears above the selection:

- **Comment**: a comment on the selected text,
- five colours: a **highlight**, as with a highlighter. The colour means nothing, and a highlight without words is only a colour in the text, not counted as an open comment. Click a highlight to change its colour, add a comment to it, or **Remove** it,
- **Suggest an edit**: you write the new text and, optionally, why; the card shows the original text struck through and the new one in green,
- **Ask the agent**: the comment starts with `@agent` and, once saved, goes to the agent in the chat with the quoted place.

Save a comment with its button or ⌘↵; Esc discards it. The comment cards sit in the margin next to the line they belong to. In a card:

- you reply in the thread (**Reply**, ⌘↵); a reply starting with `@agent` goes to the agent,
- **Pass to the agent** sends the comment with the quoted place and the thread to the agent in the chat (a reply you typed goes along),
- **Resolve** closes the comment, **Reopen** brings it back,
- on a suggested edit, **Accept** writes the new text into the page (⌘Z undoes it), **Reject** closes the suggestion,
- in the **⋯** menu, **Make it a task** turns a comment into a task (and **Just a comment** back),
- the bin icon deletes the comment (one with replies after a confirmation).

The head of the margin shows how many are open and resolved; the ✓ icon toggles **Show resolved too**, the arrow collapses the margin. A comment whose text is no longer on the page is at the top in the group **Not in the text**. A comment or a suggestion on the text in another language of the book (for example from a review of the English text) is at the top in the group **In another language**; you can accept it there too. When you open it from the **Review** tab, the Studio switches the editing language to its language.

### Comments on a picture, diagram or table

When you hover over a picture, diagram, table or another object of a section, a **Comment** button appears next to it (e.g. *Comment picture*). The comment belongs to the whole object, not to a piece of text.

On a picture you can drag over its preview to **mark the areas** that should change (up to four; × removes an area). Write what the picture should show and click **Pass to the agent**: the agent regenerates only the marked areas and the rest of the picture stays as it was.

### Comments from uuBookKit

With every download of the book, the comments of uuBookKit come into the Studio as comments at the sentence they belong to (the card is labelled *uuBookKit*). You work with them like with any other comment.

Nothing from the review goes to uuBookKit by itself. Sending is a separate, optional step: on the **Review › Report** tab there is a line with what can be sent (new comments, replies in threads, threads to close) and the button **Send to uuBookKit…**. Each new comment puts a comment mark into the text of the section in uuBookKit and opens a thread with the quote. Highlights without a comment, suggested edits and personal notes stay in the Studio only. Comments on a section with an unpublished change, on a page not in uuBookKit yet, on text that is gone, and on a picture or diagram are not sent either; the **Not sent** list says why.

## The Review tab

The **Review** tab (⌘5) has the parts **Report**, **Consistency**, **Language review**, **Citations**, **Fact review** and **Persona test**. The number at a part is the number of its open findings.

### Report

**Review state of the book** shows how far the review is:

- **pages checked by the agent**: the pages with text that went through a check of the agent; *changed since* means the page changed after that,
- **pages reviewed by an author**: the pages marked **✓ OK**; *changed since* are those that changed after the mark,
- **open**: comments, suggested edits and tasks,
- **resolved**, with the number of comments that no longer have a place in the text.

**Send all open to the agent (N)** sends all open comments, suggestions and tasks to the agent: it goes through them page by page, does what they ask, replies in their threads and resolves them. What it does not find right it leaves open with an explanation.

Under the summary are the **Shared data** bar (when there is something to load or hand over, see [History, sharing and publishing](11-history-and-publishing.md)) and the **Send to uuBookKit…** line.

The **Pages** list is by chapters. Each page shows the check by the agent (**✓ agent**, **⚠ changed since the check**, **— agent**), the review by an author (**✓ author**, **⚠ author: changed since**, **— author**) and the number of comments. A click unfolds the page with its comments; a click on a comment opens the page at it. The filters at the top: **Open**, **Resolved**, **All**, and the kind (**Comment**, **Suggested edit**, **Task**).

### Checks by the agent

Each check sends a request to the agent in the chat and runs there page by page; you can keep working meanwhile. The checks do not change the book; they write their findings as comments and suggested edits. Run them for the whole book in their part of the Review tab, or for one page with the **Agent checks** buttons above the page in the editor (**Language review**, **Citation check**, **Fact review**, **Persona**) and in the review panel of the preview. They need the agent (Claude Code or Codex) and the right to edit the book.

- **Language review**: spelling, grammar, style and terminology by the rules of the book and the glossary. Every finding is a suggested edit. For the whole book choose **Not reviewed (N)** (pages without a review mark and pages changed after review) or **All pages (N)**.
- **Citations** (**Check citations**): the agent searches the internet for passages of the pages. Matches with sources the book does not cite, quotations and numbers without a source, and pictures, tables and diagrams without a source become comments marked **©**, with a recommendation how to cite. Without a tool to search the web, the check stops with an explanation.
- **Fact review** (**Check the facts**): the agent verifies statements, numbers, versions of standards, dates and definitions against the materials of the book and the internet. False, outdated, imprecise and contradictory facts become comments and suggested edits marked **⚑**.
- **Persona test** (**Read the book as the persona**): the agent reads the pages as the chosen reader and says what is hard for them, what is needlessly easy and what they miss (definitions, examples, prerequisites). Findings and an overall difficulty 1–5 become comments marked **👤**.

Pick the persona in the Persona test part; **The reader of the rules of the book** uses the reader described in the rules. **Edit personas** opens their list: **Name of the persona**, **What the reader knows (education, experience, what they do not know)** and **What they want from the book**. **Add a persona** adds another, **Save** saves them. The chosen persona applies to the **Persona** button of a page too.

Every part shows its findings by page, with the same filters as the Report.

### Facts of the book

The **Fact review** part has the **Facts of the book** card: the key numbers, defaults, versions of standards, limits and names the book states, each with the page it stands on. Every fact has one value in the whole book. The agent records them when it writes pages and keeps to them; when it writes another value, the app finds it after its request and sends it back to be fixed.

- **Record facts from the book** (in a book that already has facts, **Add facts from the book**): the agent goes through the finished pages and records their facts. It does not change the book.
- **contradictions**: a fact with two values on different pages. **Unify with the agent** sends them to the agent.
- Facts a page no longer states are marked *no longer on the page*: change them, or remove them with the cross (**Remove from the register**).

## Consistency

The **Consistency** part shows what differs from the rest of the book. The app checks it while you write and after every request of the agent too; here is the whole book, including what was made earlier or by hand. The cards:

- **Look**: components with another setting than most of the book has, and sections that start with another component. **Unify the look** sets the picked properties to the value of most of the book in every section where it differs (texts do not change, **Undo** takes it all back at once); **The rest with the agent (N)** sends the rest to the agent.
- **Make-up of the pages**: pages that lack parts the other pages of their level have. **Complete with the agent**.
- **Facts**: facts with two values and facts a page no longer states. **Facts of the book** switches to the facts card, **Settle with the agent** sends the contradictions to the agent.
- **Terms**: terms written in different forms (capitals inside, a hyphen, a term of the glossary and its translation). **Unify with the agent**.

**Show which** on a card unfolds the list of places over the whole width of the card (**Open the page** at each), **Hide the list** closes it. When everything is fine, the part says the book is consistent. A page that does not match the rest of the book has a mark in the book tree; a click on it opens **Review → Consistency**.

## Review in the tree and in Overview

- In the book tree a reviewed page has **✓**, a page changed after review **⚠**, and a page with open comments their number.
- The row **Start review** at the top of the tree (later **Continue review**, at the end **Review done**) with its progress bar opens the preview in the **Review** mode at the next page not reviewed (or changed after review), counting from the page you have open.
- The **Review** tile on the **Overview** tab shows the share of reviewed pages, how many changed after review and how many comments are open.
