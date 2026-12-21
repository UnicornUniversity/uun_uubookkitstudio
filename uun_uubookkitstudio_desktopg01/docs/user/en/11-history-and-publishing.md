# 11. History, sharing and publishing

Every change of a book is first only on your computer. It reaches uuBookKit only when you **publish**, which you start yourself; the agent never writes to uuBookKit. Until then you can undo every change, and **History** shows who changed what.

## Undoing changes

**⌘Z** outside a text field (or **Edit → Undo**) undoes the last change of the book: a saved section, a rename, a moved or deleted page, a change of state, an accepted suggested edit. **⇧⌘Z** (**Edit → Redo**) redoes it.

- In a text field and in the editor of a section, ⌘Z undoes your typing, not changes of the book.
- Undo works for the open book while the app is running. Downloading the book starts it afresh.
- When the agent changed the same pages or sections meanwhile, undo stops so as not to overwrite its changes. Use the change history then.

## Change history

The **History** tab (⌘8, **Book → History**, also **Change history** in the book menu in the header) shows **who changed the book, when and how**. The switch at the top toggles between **Changes** (this overview) and **Versions** (saved versions of the whole book, see below). The number on the tab is the number of unpublished changes. In the chat, a step of the agent that changed the book has **Changes** (opens the history) and **Undo** (undoes everything the request changed). The history is saved with the book on disk, so it stays after you close the app. It records:

| Kind | What |
| --- | --- |
| **Edit** | your changes in the editors and in the tree; saving the same items again within two minutes is one entry |
| **Agent** | all changes of one request to the agent as one entry, named after the request |
| **Undo** / **Redo** | undo and redo with ⌘Z and ⇧⌘Z |
| **Download** | what a download from uuBookKit changed in the book |
| **Publish** | what went to uuBookKit |
| **Taken over** | changes taken over from a colleague |
| **Restore** | a change put back from the history |

The entries are by day (**Today**, **Yesterday**…), with the versions between them as milestones. At the top you filter by the kind of change (**All changes**), the author (**All authors**), the kind of item (**All items**: Book, Structure, Page, Section) and text (**Search the names…**). **Only since the last publish** shows what happened since the last publish or download. **Load older** loads older entries.

A click unfolds an entry: the changed items are grouped by page, each with what changed (*new*, *removed*, *changed*, and fields such as the name, perex, state or content). After a click on an item you can:

- **Open the page** in the editor,
- **Undo this change**: the item gets the content it had before this change,
- **Restore this version**: the item gets the content it had after this change.

An entry with several items has **Undo the whole change (N)**. Publish entries cannot be undone. When an item has changed since, the app asks **Overwrite later changes?**. Before every restore the current state is saved as a version and the restore is recorded in the history (**Restore**), so it can be undone too.

The history is only on your computer. Colleagues do not see it; their changes appear in it when you download.

## Versions

**History › Versions** shows the saved versions of the whole book with their time and the number of pages and sections. Versions are made by themselves:

| Kind | When |
| --- | --- |
| **Download from uuBookKit** | after every download of the book |
| **Before download** | before a download, when you have unpublished changes |
| **Before publishing** | before every publish (and before unpublishing a page) |
| **Published to uuBookKit** | after every publish |
| **Before restore** | before a change is put back from the history |
| **Before taking over changes** | before taking over changes from a colleague |

Versions are read only: a whole version cannot be restored in the app. Put back single pages and sections in the change history.

## Downloading again

The **Download** button in the header (⇧⌘R, **Book → Pull from uuBookKit**, or the *downloaded …* link under the header) loads the current state of the book from uuBookKit. You must be signed in to Plus4U.

A download **replaces** the book on your computer with the state from uuBookKit; it does not merge local changes. When you have unpublished changes, they are saved first in the **Before download** version, and the message after the download says how many there were. So publish your changes before downloading (or hand them over to a colleague). You can put single changes back in the change history afterwards (**Restore this version** on the entry of your edit).

A download also brings:

- new **comments from uuBookKit** (see [Review](08-review.md)); the comments in the Studio are attached to their text again,
- pictures, the logo, the quoted dictionary entries and the types of captions of the book,
- the **shared data** of colleagues, when you lose nothing in the Studio by it (see below).

The message after the download says how many pages and sections the book has, how many new comments came, and whether some items do not match the model.

## Shared data

The book rules, materials, review comments, comments for the agent, personas, translations and the glossary live only in the Studio. You pass them to the other authors through uuBookKit, as one file of the book (code `bkstudio-data`). Personal notes are not shared.

- Every **publish** uploads the shared data to the book by itself.
- Every **download** loads it by itself when you lose nothing in the Studio by it. Otherwise a strip over the book says *The book has shared rules, materials and comments from another author*, with the buttons **Load** and **Not now**.

The **Publish** and **Review** tabs have a **Shared data** bar, but only when there is something to do (newer data in the book, or something not uploaded yet). **Load from the book** loads it, **Hand to colleagues** uploads it right away, without publishing.

On loading, the comments **merge** with yours, the rules and materials are taken from the book, and your previous state is backed up to `.studio/backups`. When someone else uploaded meanwhile, the app offers **Load, merge and upload**. When you changed the rules or materials since the last upload and the book has nothing new, **Load and replace** replaces them with the version from the book.

## Handing changes over to a colleague to publish

When you cannot or do not want to publish the changes yourself, on the **Publish** tab click **Hand over** next to the number of unpublished changes, write **A note for the colleague (optional)** and click **Hand over**. The changes are saved as a file of the book in uuBookKit, with the shared data (comments, rules, materials); nothing is written into the book. When changes handed over by someone else are waiting in the book, handing over replaces them; the app warns you.

When the colleague opens the book, a strip says that you handed over unpublished changes to check and publish, with your note. **Take over** opens the dialog **Take over the handed-over changes**:

- how many changes are taken over, how many they already have the same and how many are **conflicts** (they changed the item too). For a conflict they choose **Mine** or **Theirs**; for a section they can **Show word differences**,
- when you worked on a newer state of the book in uuBookKit, the dialog recommends downloading the book first,
- **Take over** writes them into their Studio. A **Before taking over changes** version is saved first and the take-over is recorded in the history.

Then the colleague checks the changes and publishes them. Your **Publish** tab then shows that they published your changes, and you download the book.

## Publishing

Publishing sends the local changes to the book in uuBookKit. Open it with the **Publish** button in the header (its number is the number of local changes), **Book → Publish to uuBookKit…** (⇧⌘P) or the *local changes: N* link under the header. You must be signed in to Plus4U and have the right to publish in the book.

### What is sent

The app compares three states of every page and section: the last download (or publish), your working state, and the book in uuBookKit now. A change only here is sent, a change only in uuBookKit is taken into the Studio after the publish, and a change on both sides is a conflict. Pages are compared field by field (name, state, order of sections), so a rename here and a change of state in uuBookKit do not clash.

The changes are in groups: **New pages**, **Pages to the trash**, **Moves, indents and visibility**, **Page names**, **Page states**, **Changed sections**, **New sections**, **Removed sections**, **Order of sections**, **Page perexes**, **Book properties** and **Texts of the book**. A click on an item opens its page. Further groups may be:

- **Cannot be published**: a section where an edit added an error to the uu5string; fix it and check again,
- **Changes from uuBookKit**: what someone did in uuBookKit meanwhile; it comes into the Studio after publishing. Changes made only in uuBookKit are not overwritten by the publish.

**Check again** repeats the comparison. When the book does not differ from uuBookKit, you see **Everything is published** with the time of the check.

At the top are the switch **All changes (N)** / **Pick…** and the option **Unchanged too (send again)**. They are always there, also when everything is published.

### Picking what to publish

Switching to **Pick…** shows the tree **What to publish** (*N of M picked*): **Book settings** at the top, the pages of the book below. Ticking a page picks all its changes, ticking a chapter its subpages too; a page without a change is in the tree only for its place. **Pick all** and **Clear** apply to the whole tree. What the picked changes need is added by itself and listed under the tree (*Published too, because the picked changes need it: …*), for example a new page that a picked new page comes after. The rest stays unpublished. Conflicts outside the picked part do not stop the publish and wait.

### Sending unchanged sections again

Ticking **Unchanged too (send again)** sends the sections without a change to uuBookKit again as well (e.g. after a change of the format); the switch then shows **Everything** instead of *All changes*. Changes made only in uuBookKit are not overwritten. Together with **Pick…** only the picked pages are sent again.

### Conflicts

A conflict is an item changed both by you and in uuBookKit since the last download. The card **Resolve N conflicts** at the top has a **Show the conflicts** button that scrolls to the group **Conflicts – changed here and in uuBookKit**. For each row choose **What applies**: **Mine** (your version is sent) or **From uuBookKit** (the uuBookKit version is taken into the Studio when publishing). **Compare** shows both versions, for a section the differences word by word; when the text is the same and only the uu5 differs (a property of a diagram, say), it shows the changed places of the source. The buttons **All mine** and **All from uuBookKit** decide all of them at once. A page someone removed in uuBookKit cannot be restored from here.

You cannot publish until the conflicts are decided. Your version is also kept in the **Before publishing** version.

### Publishing

1. Click **Publish (N)**.
2. The confirmation **Publish to uuBookKit?** says how many changes will be written (new pages, changed sections, pages to the trash). The shared data goes to the book with the publish.
3. After you confirm, the app saves the **Before publishing** version and makes the changes one after another; the progress shows above the list. At the end it reads the result from uuBookKit.

The changes go in the right order: new pages at their place, pages to the trash, moves, indents and visibility, names, states, sections (each locked while it is written and unlocked afterwards), new and removed sections, the order of sections and finally the book properties. New pictures are uploaded first, so the texts already carry the addresses of uuBookKit.

### When not everything is published

The result says how many changes were published and which failed: for example *changed in uuBookKit meanwhile — compare again* or *someone else holds the lock*. What failed stays among the unpublished changes; click **Check again** and publish. New pages and sections get their code from uuBookKit right after they are created, so the next publish does not create them twice. The state before publishing is in **Versions**.

## Unpublishing a page

Take a published page out of the book with the **Unpublish** icon above the page in the editor. The page, with its published subpages, goes to the trash of uuBookKit (it can be restored there from the trash). In the Studio it stays unpublished, with its text, perex and place in the book, and the next publish creates it again.

## Opening the book in uuBookKit

**Book → Open in uuBookKit** (or **Open in uuBookKit** in the book menu in the header, and the *open in uuBookKit ↗* link under the header) opens the linked book in the browser. The icon above a page opens that page.
