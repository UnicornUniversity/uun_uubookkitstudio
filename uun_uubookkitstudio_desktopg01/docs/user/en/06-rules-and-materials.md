# 6. Rules and materials

## Rules

Rules tell the agent how to write the book: for which reader, in what language and style, how to build pages, which terms to use, how sections and pictures should look… They are plain Markdown files:

- **book rules**: `rules.md` in the book folder, rules `R-001`, `R-002`…,
- **rules for all books**: `GLOBAL_RULES.md` in the projects folder, rules `G-001`…

The agent gets both with every message. It also records rules itself, without being asked:

- a rule you state (“pictures always with a caption and a source”),
- the general rule behind a correction you make (“the picture has no source” → a rule about the sources of pictures),
- a convention its work settles in the book (how an exercise is set apart, the form of a caption with its source, where pictures go). Such a rule ends with *(odvozeno)*, or the same word in the language of the book: confirm it or correct it.

At the end of an answer the agent says which rules it recorded or changed. Rules that can be checked (the caption and source of a picture, a reference such as “figure N” in the text, numbering by hand, the look of sections) are checked by the app itself after every request of the agent, see [Checks after every request](05-agent.md#checks-after-every-request).

### Where to find the rules

- **Book rules** at the top of the tree of pages, in the book menu in the header, or **Book → Book Rules…** (⌥⌘R),
- **Book → Rules for All Books…** (opens without an open book too).

The **Which rules** switch picks **This book** or **All books**; each shows its number of rules.

### Editing rules

The rules are split into sections: **General**, **Book structure**, **Pages**, **Language and style**, **Terminology**, **Graphics** and **Appearance**.

- Edit the text of a rule in place; it is saved at once. Delete a rule with the bin icon (**Delete rule**).
- Write a new rule into the **New rule, then Enter…** field at the bottom, with a **Section** to put it in.
- **Show Markdown** shows the whole file for free editing; save it with **Save** or ⌘S. **Show rules** takes you back.

### Rules from a guide

**From a guide** creates rules from an existing manual or style guide: paste a link to a uuBookKit book, a uuManagementKit document or a web page (**Load**), or choose an md, txt, docx, html, pptx or pdf file (**Choose file** or drag it in). For a book or document you pick the pages first. The guide is stored among the study materials of the book and the agent proposes rules in a new conversation (readers, language and style, structure of pages, terminology…).

A **Proposed rules** card appears in the chat, marked *waiting for you*. Nothing is recorded yet: untick what you do not want (**Select all** / **Select none**) and click **Record rules**. A rule that changes an existing one is marked *changes R-…*. Ask for changes to the proposal in the chat; **Discard** drops it.

### Look from a book

**Look from a book** derives rules of the look and formatting from a sample book. The same panel opens from the **Look** tab with **Pick books** on the card *Formatting style from other books*.

1. Paste a link to a uuBookKit book and click **Add**, or pick a book in Studio (**This book**, **Another book…**). There can be several sample books.
2. Up to 40 pages spread over the whole book are taken from each book; choose other pages with **Pick pages**. **Remove** takes a book out of the selection.
3. **Go through the book** (with several books **Go through the books (N)**): the agent goes through the components, their settings and how pages and sections are built, and proposes rules of the look in the chat as **Proposed rules**. With several books it proposes only what they have in common and shows you the differences to decide.

The agent checks components and their props in the uu5 component catalogue. How the book keeps to the rules of the look is shown on the [Look](07-look.md) tab.

### Sharing rules

- **Export** saves the rules into a zip you send to another author.
- **Import** (or dropping a zip or .md onto the rules panel) shows what the file contains. Choose **Where** (**All books**, **This book**) and **How**: **Add the missing ones** (the same rules are skipped, new ones get your numbering) or **Replace mine** (the previous version is not kept, so export first).

The book rules also travel with the book as shared data in uuBookKit, see [History, sharing and publishing](11-history-and-publishing.md).

## Study materials

Materials are the sources the agent writes pages from and checks facts against: files and links. Find them on the **Materials** tab (⌘3) or in the book menu in the header under **Study materials**. The tab is headed **Materials of the book**.

### Adding a material

- **Files** (pptx, docx, pdf, md, html, txt): with **Add files…** or by dragging them into the agent's chat. The file is copied into the project and the app extracts its text. The agent reads a presentation (pptx) slide by slide with its notes.
- **Links**: paste the address into the link field and click **Add link**. The app recognises what the link is:
  - a **uuBookKit book**, a **uuManagementKit document** or a **uuCourseKit course**: first you pick the pages and subpages to download (ticking a page includes its subpages, **only this** or ⌥-click takes the page alone; **Find a page…**), then an offline copy is downloaded with your Plus4U sign-in,
  - a **web page**: its text is downloaded with a picture of how the page looks.
- A link written into a chat message is downloaded and added to the materials too ([Agent](05-agent.md)).

### Working with materials

Each material shows its kind (file, uuBookKit, uuManagementKit, uuCourseKit, web), the number of characters and, for books and documents, the number of downloaded pages. Actions:

- **the title**: opens the original (the file or the link),
- **Download again** (for links): refreshes the offline copy, with progress by pages,
- **Load again** (for files, the same button): reads the text and loads the pictures again from the copy of the file in the project. Use it for files added earlier that have no chip with pictures. If you have changed the file on disk since, remove it and add it again,
- **Remove**: removes the material from the book; the pages of the book do not change.

The agent reads materials in parts and searches them. When it writes a page from a material, it records what the page is based on: the material then shows a line **Used on pages:** with links to those pages.

### Pictures and diagrams of materials

The app keeps the pictures and diagrams of materials as they are. Chips at the material show them (*N pictures*, *N diagrams*, for a web page *how the page looks*); click them to open a gallery, and click a picture or diagram to see it large. The agent takes them over into the book as they are instead of drawing them again.

The agent can **look at pdf, docx and pptx files**, not only read them. This also holds for files you added before the app could do it.

- The agent finds out which page or slide the pictures are on and opens only those it needs. Just write *“look at the scheme on page 20 of presentation 1”* or *“the attached presentation has a scheme of the ecosystem, put it on this page”*.
- **PDF and pptx**: it sees the whole page or slide, so also schemes drawn from lines and shapes. It can take the whole page, one picture or a part of it into the book.
- **docx**: it sees the single pictures and drawings, not whole pages. A Word document has no fixed pages, so the agent goes by the heading and the caption at the picture.
- A picture taken over gets a caption with its source by the rules of the book (the name of the file and the page or slide).
- The gallery has the pictures of the pages and slides. A page with a scheme drawn from shapes, or with several pictures, is there as a whole. The pictures are drawn when you first open the gallery, which takes a while for a long file.
- A PDF without text (scanned pages or a scheme alone) can be added too; the agent reads it from the picture.

The app draws slides and Word drawings itself, so small things (fonts, line breaks, effects) may differ from PowerPoint and Word. It cannot draw charts inserted from Excel, TIFF pictures and drawings of old versions of Word, and the agent says so. Saving the file as PDF and adding it to the materials helps.

The agent can also find and download pictures from web pages, uuBookKit books and uuManagementKit documents; for each it writes where it comes from.
