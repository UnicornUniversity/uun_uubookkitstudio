# 4. Editing content

Everything the agent can do you can do yourself too: add and move a page, write and edit a section, insert a picture or fill in the details of the book. You edit the structure on the **Structure** tab, open a page with a click in the book tree, and the details of the book are on the **About** tab.

## How changes are saved

- A change of a page, a section or the structure is saved at once into the book on your computer, with no Save button. The exception is the **About** tab, which has its own **Save (⌘S)**.
- You edit texts in the [editing language](03-book-screen.md). A book in several languages has every text in all of them; the [Translation](09-translation.md) tab shows what is in each.
- The content of the book is a uu5string made of Uu5Bricks components. Studio checks a change before it is saved. Invalid content (a broken tag, HTML instead of components) is not saved, and Studio says why. uuBookKit would accept such content, and the page would break only for the readers.
- Undo any change with **⌘Z** outside a text field (menu **Edit → Undo**); **⇧⌘Z** brings it back (**Redo**). In a text field ⌘Z undoes the typing. Older states are in the [history](11-history-and-publishing.md).
- A saved change lives on your computer only. It reaches uuBookKit when you [publish](11-history-and-publishing.md).

## The book structure

The **Structure** tab shows the whole book: the chapters (pages at the top level), the pages under them and the deeper subpages. At the top is the number of chapters, pages and sections, and how many pages are hidden. Click a name to open the page. Next to the name are a coloured dot with the [state](10-states.md), the hidden-page icon and, if any, a mark that the page looks different from the rest of the book (details in [Review](08-review.md)).

The **Detailed / Minimal** switch changes the view:

- **Detailed**: chapters as blocks, pages as cards and deeper subpages as lines in the card. A card shows the number of sections and subpages.
- **Minimal**: one line per page, subpages folded under their page. Handy for a big book. **Expand all** / **Collapse all** opens or closes all pages at once.

The choice is remembered. A big book (more than 8 chapters or 40 pages) opens in Minimal until you pick a view.

### Changing the structure

- **New chapter** adds a chapter at the end of the book.
- Each page has the buttons **Move up**, **Move down**, **One level up** (⌥←), **Nest under the previous page** (⌥→), **Hide the page** / **Show the page**, **Add a page after this one** and **Delete the page**.
- Deleting a chapter or a page with subpages asks first; the subpages go too. Undo it with ⌘Z. The pages leave uuBookKit only when you publish.
- Readers do not see a hidden page in the contents of the book.

**Dragging.** In Detailed you drag a chapter among chapters, a page among the pages of any chapter (also into an empty one) and a subpage within its card. In Minimal you drag a line above or below another line; dropping it on the middle of a line makes it a subpage. A chapter takes its subpages along. Near the edge the list scrolls by itself.

You can also add a page in the book tree (**Add a page**). The agent can propose the whole structure in Plan mode ([Agent](05-agent.md)).

## A page

An open page looks as in uuBookKit: the name at the top, the perex below it and the sections one under another. The content sits on a light sheet even when the app is dark.

- Edit the **name** right in the heading; Enter saves it, Esc reverts it.
- **+ Page perex** adds an intro text under the name. Click the perex to edit it; **Done** closes the editing.
- **Open in uuBookKit** opens the page in the browser. A new page gets there only with the publish.
- **Comment** writes a comment for the agent on the whole page; it is sent with your next chat message.
- Turn the pages with the arrows next to the breadcrumbs or **⌥⌘←** / **⌥⌘→**.

### Sections

Above each section (on hover) is a bar:

- the **Preview / Edit / Source** switch; its tooltip shows who last edited the section, the revision and the languages of the section,
- a handle (six dots): drag the section into the chat to tell the agent which section you mean,
- a comment for the agent on the section,
- **Move up**, **Move down**,
- **Insert a picture at the end of the section** (see Pictures below),
- **Remove the section**; a section with text asks first.

A shield icon means the section is locked in uuBookKit (the tooltip says who locked it). Add a new section with **+ Section** under any section; it opens right in Edit mode.

### Preview, Edit, Source

Sections open in the preview. You pick the mode for each section on its own:

- **Preview**: the section as uuBookKit shows it.
- **Edit**: editing in place, as in uuManagementKit. Click a component; the bar at the top of the page offers its edits (properties, text, inserting another component before or after it, moving it). The **formatting editor** link shows the texts of the section one by one in a rich text editor instead (headers as fields, the columns of a row side by side); **Edit the components in place** takes you back. A section with no text to edit this way (contents, an index, a list made of components) offers a **Source** link.
- **Source**: the uu5string of the section. It is checked as you type and saved only when it is valid. Otherwise **Not saved —** with the reason stands under the field. Small issues the section already had in uuBookKit do not stop saving; Studio only says how many there are.

When the editor cannot draw a section in Edit mode, it shows the error and an **Edit in Source** link. The rest of the page stays editable. A component that cannot be shown is replaced in the preview with the text *cannot be shown, edit it in Source*.

Zoom the page preview with a pinch on the trackpad or ⌘ + the mouse wheel.

## Pictures

**Insert a picture at the end of the section** opens the **Insert a picture** window:

- **Description (alt)**: an optional description for readers who cannot see the picture,
- **From a file…**: a picture from the disk (PNG, JPEG, GIF, WebP, SVG),
- **Generate** (with the service you picked in brackets, OpenAI or Google): describe what the picture shows, pick the format (**landscape**, **square**, **portrait**) and press **Generate**. Generation must be turned on in [Settings](12-settings-and-updates.md); the **Settings…** link is right in the window. The description goes to the service you picked.

The picture is inserted as a `Uu5ImagingBricks.Image` component, the way uuBookKit inserts it. Until you publish it stays in the `assets` folder of the book; publishing uploads it to uuBookKit as an attachment of the book and rewrites its address in the text. Pictures already in uuBookKit show in the preview (downloaded with your sign-in). The [Look](07-look.md) tab shows which pictures lack a description.

The agent inserts pictures too: it generates them, takes them over from the materials or downloads them from the web, and writes where they come from. When a picture is right except for one place, comment on it in [Review](08-review.md) and the agent redraws only the marked part.

## Diagrams, tables and captions

**uuBml diagrams** (flows, architectures, processes) are drawn by the agent: it writes the diagram as Mermaid, and Studio lays it out and puts it into the section. The same thing gets the same icon in all diagrams of the book. The easiest way to change a diagram is to tell the agent what should be different; drag the section with the diagram into the chat.

**Tables** are uu5 components like the rest of the content. Edit their values in Edit mode or in Source; leave bigger changes to the agent.

**Captions.** A picture, a diagram, a table or a code sample gets a caption under it (`UuBookKit.References.Caption`) with a type. You do not write the number: uuBookKit numbers the captions of each type on its own in the order of the book (*Figure 3*, *Code sample 2*), and Studio numbers them the same way in the preview. You manage the types of captions of the book on the [Look](07-look.md) tab. The agent always numbers content through captions, and after each request the app checks that no number is written by hand and that no caption uses a type the book does not have.

### Parts made by uuBookKit

Some components are put together by uuBookKit from the whole book. Studio shows them in the preview from the book on your computer, marked *made by uuBookKit*:

- **Table of contents** and **Contents of the chapter** (the pages under one page); hidden pages are dimmed,
- **List of figures**, **List of tables**, **List of diagrams** and **Index of captions** with all captions and the pages they are on,
- **Quotation from the dictionary of the book**: the content of a dictionary entry. uuBookKit alone shows a quotation from another book.

A click on a link to a page of the book opens the page in Studio.

## About

The **About** tab holds everything the book shows outside its pages. At the top is a language switch; a language that lacks a text has **!**, and the tooltip says what is missing. Save the changes with **Save (⌘S)** or drop them with **Discard**. With nothing unsaved, the header shows **Saved**. Texts are checked before saving just as sections are; what did not pass shows in a **Not saved** card.

Formatted texts have a **Visual / Source / Preview** switch and open in the preview. **Visual** is a rich text editor, **Source** the uu5string next to the preview. Start an empty text in a language with **Start writing**.

### The page About the book

As uuBookKit shows it on `…/aboutBook`:

- **Description**: the text above the authors, often with a button to report a request.
- **Feedback**: the **Address of uuFls** and the **Code of the product** (e.g. `support/bkbacsys`) of the button that sends the readers' comments. When the description has no button, one is added at its end; empty fields remove the button.
- **Authors**: **Lead authors** and **Other authors**. Click **Add author**, start typing a name and pick the person from Plus4U People (with the photo); the name and uuIdentity are filled in. Write the role in each language of the book. Change the order with the arrows.
- **Colophon**: **Publisher**, **Year of publishing**, **Edition** and **ISBN** (for each language, ISBN-10 or ISBN-13).

### Settings of the book

- **Book name** in each language,
- the copyright and the ISBN of the settings come from the colophon,
- **Tags**: at most 20, separated by commas,
- **Description in the settings of the book**: the description from the settings of the book in uuBookKit; the page About the book does not show it,
- **Intro of the book**: the intro page (what the book holds, for whom, how to get access); a reader without access sees it too.

The details reach uuBookKit when you publish. The agent can write them from the content of the book in every language; just ask in the chat.

## Page look templates

A template keeps the exact code of the sections of a model page, and the agent builds another page the same way. Templates are on the [Look](07-look.md) tab.
