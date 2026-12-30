# 7. Look

The **Look** tab gathers everything that decides how the book looks: the logo, the book colours, the types of captions, one look for the pages, page templates and an overview of the pictures. The cards go from the top in this order. The rules of the look the agent keeps when writing are in the [rules of the book](06-rules-and-materials.md).

## Book logo

The **Book logo** card shows the logo from the uuBookKit visual settings (the 16:9 format, else another ratio), or *no logo*. The **Design the logo** button opens the logo designer; the other cards hide until you close it.

### The logo designer

On the left is a large preview in 16:9 and next to it the same logo in the other five formats uuBookKit uses (3:2, 4:3, 2:3, 10:1, 1:10). All six are drawn from one design, so a change shows in all of them at once. On the right are the settings:

- **Text**: **Title** (in the language of the logo) and, by the style, **Badge** (e.g. *BOOK*, at most 16 characters) or **Subtitle**.
- **Look**: the style **Book** (as the Unicorn book logos: colour, motif, picture, company logo, badge) or **Plus4U** (as the Plus4U logo editor and course logos: gradient, subtitle, icon). The Book style has a choice of background motif: **Hexagons**, **Circles**, **Waves**, **Dots** or **None**. Below are a palette of colours and **Custom colour**.
- **Picture** (in the Plus4U style **Icon**): **Upload** / **Change** a picture from a file, **Generate** from a short description (e.g. *an antenna and waves*), and remove. Generating needs [image generation](12-settings-and-updates.md) turned on.
- **More settings** (unfolds): **Picture in white**, in the Plus4U style **Generation** and **Author** (2:3 only), **Company logo** (Studio remembers it for other books too) and **Import Plus4U settings…**, a file exported from the Plus4U logo editor.

The agent can design the logo too. In the field above the button, write what you want from the logo (e.g. *dark blue, a simple antenna icon, badge BOOK*) and press **Design with the agent** (⌘Enter).

### Models

**Models** are logos the new logo follows. They are shared by all books. Add a model with **Add a model**: **A picture from a file…**, **The logo of another book** in Studio, or **A course logo from uuCourseKit Studio**. You can also paste a picture or a screenshot: click the row of models and press ⌘V. A model can be given in the chat too.

Click a model to choose what to **Take** from it: **Colours**, **Style**, **Motif**, **Picture**. Write in the note what you like about the model (the agent reads it). **Take into the logo** uses the ticked parts. With several models, **Combine** builds the logo from all of them (a later model wins), and the agent button becomes **Design with the agent after the models**: write what to take from which model.

### A logo for each language

A book in several languages has its own logo for each language. The language switch is in the header of the designer. A language whose logo lacks a text has **!**, and a line above the preview says what to fill in; otherwise the logo would show the text of another language. You write the **Title** in each language; **Badge per language** (e.g. *BOOK* / *KNIHA*) allows a different badge for each language. The picture is common; upload or generate a picture of the language itself in the row below it. That helps when the picture has words in it.

### Saving and uploading the logo

- **Save pictures** saves all formats to the `logo/` folder of the book.
- **Upload to uuBookKit** (only with the right to publish) uploads, after a confirmation, all six formats for each language to the book and replaces its current logo. Whoever opens the book sees the new logo at once, without a publish.

## Book colours

The **Book colours** card sets the colours of the book settings in uuBookKit. The preview shows the top bar of the book in these colours.

- **Main colour**: click the swatch to pick a colour.
- **Text on it**: **Light** or **Dark**.
- **Take from the logo**: shows when the colours differ from the colour of the logo. A logo designed in Studio gives its colour; otherwise Studio takes the main colour of the logo picture.
- **Like another book**: pick **A book in Studio…**, or paste a link to a uuBookKit book and press **Take**. The book colours and the logo style or colours are taken over.

The colours change in uuBookKit when you [publish](11-history-and-publishing.md). The agent can set them too.

## Types of captions

The **Types of captions** card matches the **Rejstřík titulků** (index of captions) in uuBookKit. The table has the **Code** of the type, the **Name** in each language of the book and the **Occurrences** of captions of that type. A new book has the types *figure* (Figure), *table* (Table) and *diagram* (Diagram).

- Rename a type by rewriting its name; it is saved when you leave the field or press Enter.
- Add a new type in the last row: a code (3 to 64 letters without diacritics, digits or `_`, e.g. `code`), a name in every language of the book (e.g. *Code sample*) and **Add a type**.
- Remove a type with the trash icon, only when no caption uses it.
- The code of a type does not change; captions refer to it.

uuBookKit numbers each type on its own (*Code sample 2*) and lists it among the captions. When captions of the book use a type the book does not have, the card says so; uuBookKit would show them without a name. The agent uses only the types of the book and adds a new one itself. The types come with **Download** and go to uuBookKit with **Publish**. How to insert captions is in [Editing content](04-editing-content.md).

## One look for the book

The **One look for the book** card shows how the book itself writes the same content: which components and settings it uses. The rules are derived from the sections where the book is consistent; the header shows how many rules there are and from how many sections. The agent checks every change of a section against these rules and unifies a deviation. The app runs the same check after each request; [Review](08-review.md) shows the whole book in its Consistency part.

### Make-up of the pages

What each level of pages is made of: **Chapters**, **Subpages** and **Deeper subpages** (e.g. a perex, a row of cards, the contents of the chapter, text sections). The agent builds new pages the same way.

- **Model**: the page the agent builds missing parts from. **Automatic** lets Studio pick it, or choose another one.
- **Differ: N** lists the pages that lack a part, and **Complete N** hands them to the agent.
- **is different** next to a page says it is meant to look different; its make-up is then not checked. Such pages are listed under **Different pages**; a click starts checking them again.

### Components and their settings

Each rule has a name, a value, a technical name (as the agent knows it) and how many uses in the book keep to it (e.g. *12/14*). The switch at a rule:

- **Enforce**: a binding rule with the value you confirmed. A change that breaks it is not saved unless the agent gives a reason. The value stays even when the book changes later.
- **Auto**: a recommendation. A change is saved, but the agent unifies the deviation or says why. The rule follows the book.
- **Off**: the rule is not checked.

**Unify N** asks the agent to change the places that differ to match the rest of the book. Unifying never changes the inside of a diagram.

**Exceptions.** When a rule of the book wants a section to look different (e.g. a row of cards on a chapter intro page), the agent records it as an exception with the reason. Exceptions do not count for Unify, and the checks do not report them. The **exceptions: N** link at a rule lists them with their reasons; **×** removes an exception.

The first eight rules show at once; **All rules (N)** shows the rest.

## Formatting style from other books

The **Formatting style from other books** card and its **Pick books** button open a choice of books in the [rules](06-rules-and-materials.md) (a link to uuBookKit or books in Studio). The agent goes through them, finds out which components and settings they use for which content and how they build pages, and proposes rules of the look from their common style. It puts the differences between the books to you and writes the rules only after your choice.

## Page look templates

A template keeps the exact code of the sections of a model page. The agent builds another page the same way and changes only its texts and values. Templates are shared by all books.

- **Create template** from a link to a page of a uuBookKit book (`…/book/page?code=…`), or **From the open page**.
- **Preview and instructions** shows the sections of the template and the field **Instructions for the agent** (e.g. *rating = difficulty 1–5, time in minutes by the length of the text*). Say here also which pages the template is for (e.g. *template for the welcome page of the book*).
- **Automatic use:** when the agent writes a new or so far empty page that the instructions of a template are meant for, it uses the template by itself. It does not rework finished pages unasked, and uses a template without instructions only on request. The rules of the book go before the template.
- **Apply to the page** asks the agent to rework the open page after the template.
- Double-click a name to rename the template; the icons open the model page or remove the template.

In the chat it is enough to say “like the model” with a link.

## Pictures in the book

The last part shows all pictures in the sections of the book by page: the number of pictures, of pages with pictures and of pictures **without alt text**. A picture without a description has the badge **no alt**. Click a picture or a page name to open the page. **Add alt texts with the agent** asks the agent to fill in the missing descriptions page by page, in the language of the section text.

## Image generation

Pictures for the pages and the logo picture are drawn by an image model of OpenAI or Google (Nano Banana). Turn it on in **Settings… → Integrations → Picture generation**: the permission, the service, its API key, the model and the **Quality** (**Default (Medium)**, **Low**, **High**). High quality draws sharper details and more legible text, but a picture costs more (about 3–4× with OpenAI, about 2× with Google). The description of the picture goes to the service you picked. More in [Settings and updates](12-settings-and-updates.md).
