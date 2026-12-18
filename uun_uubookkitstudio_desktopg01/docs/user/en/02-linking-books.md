# 2. Adding and downloading a book

## The book overview

After the start you see the **Books** overview. On the left are the app brand, the **All books** navigation and the **Projects folder** with the **Show** button (opens it in Finder). At the top right are **Add book** and the account button, under them **Your books**:

- **Search books…** filters by the name in the studio and by the name of the book in uuBookKit,
- each book has a tile with the book logo (downloaded with the book, otherwise the first letter of the name), the name in the studio, the name of the book and a **downloaded …** or **not downloaded yet** tag. A click opens the book.

Under the header, strips may offer an update of the app or the plugins (see [Settings and updates](12-settings-and-updates.md)).

## Adding a book

1. Open the book in uuBookKit and copy the address from the browser. The address of the book (`https://uuapp.plus4u.net/uu-bookkit-maing01/<awid>/`) or of **any of its pages** (`…/book/page?code=…`) will do; the app works out which book it is.
2. In the overview click **Add book** (or **File → Add a Book from uuBookKit…**, ⌘N).
3. Paste the address into **Address of the book**. As soon as it is valid, the app loads the name of the book and its languages from uuBookKit (for example *Book “Handbook” · languages cs, en*). Without the Plus4U sign-in the name is not loaded; the dialog shows only the identifier of the book.
4. **Name in the studio** is filled with the name of the book. You can change it: it is only the name of the project in the app, and the folder of the book is named after it.
5. Click **Add and download**. The book appears in the overview, opens and is downloaded right away (see Downloading the book below). The book stays linked with the book in uuBookKit: it is downloaded from there and published there.

An address that does not lead to a uuBookKit book (`uu-bookkit-maing01` with the identifier of the book) is not accepted, and the dialog says why.

Each uuBookKit book can be linked in the studio only once: two projects of one book would overwrite each other when publishing. When the address leads to a book you already have in the studio, the dialog says *The book is linked already as “…”* and does not add it again. Open the one you have.

## Downloading the book

An added book is downloaded right after it is added (you have to be signed in to Plus4U). When you are not signed in or the download fails, the book stays not downloaded: sign in and on the book screen click **Download book** at the top right. A line above the content shows the progress: *book*, *structure*, *pages*, *saving*, *comments*, *dictionary*, *shared data*. At the end the app says how many pages and sections it downloaded, how many new comments came and how many items don't match the data model.

The download brings:

- the content of the book: the book data, the structure, the pages and their sections, the pictures and the logo,
- the **comments** from uuBookKit; in the app you work with them on the Review tab (see [Review](08-review.md)),
- the dictionary texts the pages quote, so they show offline too,
- the **shared data** of colleagues (rules, materials, comments) when taking them loses nothing (see [History, sharing and publishing](11-history-and-publishing.md)).

After the download:

- the **book tree** and all tabs appear,
- a **Download from uuBookKit** version is created (see [History, sharing and publishing](11-history-and-publishing.md)).

The book is now on your computer and you can work with it **offline** too. Nothing is written to uuBookKit until you publish the book.

## Downloading again

Start a download with the **Download** button in the header (next to **Publish**), by clicking **downloaded …** in the line under the header, with ⇧⌘R (**Book → Pull from uuBookKit**) or with **Download again** in the book menu. It loads the current state of the book in uuBookKit.

The download makes the book in the studio an exact copy of the book in uuBookKit. If you have local changes that are not published yet, the app first keeps them in a **Before download** version and says so (*Your local changes (N) are kept in a version.*). You find it on the History tab. To keep your changes in uuBookKit, publish them first. After the download ⌘Z no longer undoes changes from before it.

While the book is downloading or publishing, another download of the same book cannot start.

## Removing a book

Hover over the tile of the book in the overview and click the trash icon (**Remove the book from Studio**). The **Remove the linked book** dialog explains that the book disappears from the studio and its folder goes to the Trash, from where you can put it back. The book in uuBookKit stays as it is, and you can add it again at any time. If the book has unpublished changes, the dialog says so: after the removal they stay only in the folder in the Trash. A book cannot be removed while a download, publishing or the agent runs on it. Confirm with **Remove book**.

## Where the books are

Each book is a folder in the **projects folder**, by default `~/Documents/uuBookKit Studio`. The folder of a book holds:

- `book.json` (the book data), `structure.json` (the order and nesting of the pages), the `pages` folder (one JSON file per page) and `sections/<page>/<section>.uu5` (the content of the sections as uu5string),
- `rules.md` (the book rules), `sources/` (materials), `assets/` (new pictures), `annotations.json` (review comments), `translations.json` and `glossary.json` (translation and glossary),
- the hidden `.studio/` folder (the link with the book, the state of the last download, versions, agent chats and other app data).

The same projects folder also holds `GLOBAL_RULES.md`, the rules for all books. Open the folder with **File → Show the Books Folder in Finder** (or **Show** in the overview), the folder of the open book with **File → Show the Book in Finder**.

## Switching books

On the book screen the header has the **book switcher** (the logo and name of the book ▾). Its menu holds the actions of the open book (see [The book screen](03-book-screen.md#the-header)), under **Switch book** the other books, and at the bottom **All books** and **Add a book**. You can also open a book from **File → Open Book**. Go back to the overview with **File → Dashboard** (⇧⌘D) or **File → Close Book** (⇧⌘W).

## The order of the books

Sort the books in the overview by dragging a tile before or after another one. From the keyboard: ⌥ + arrow on a focused tile. The order is saved in the projects folder (the `.order.json` file) and the **File → Open Book** menu follows it. A newly added book appears first.
