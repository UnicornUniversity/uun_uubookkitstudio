# 3. The book screen

The book screen has three parts: the **agent** on the left (the chat, see [Agent](05-agent.md)), the **book tree** next to it and the **content** with its tabs on the right. At the top is the header with the book switcher and the main actions.

## The header

- **Book switcher** (the logo and name of the book ▾): at the top the full name of the book, when it was downloaded, the number of local changes and your role in the book; then **Book rules**, **Study materials** (with their number, or *none*) and **Change history**; under **uuBookKit** **Download again** (⇧⌘R; before the first download **Download book**) and **Open in uuBookKit**; under **Switch book** the other linked books; at the bottom **All books** (⇧⌘D) and **Add a book**.
- **Plan to approve**: appears when the agent proposed a plan and is waiting for you. A click opens it (see [Agent](05-agent.md)).
- **Agent**: shows a hidden chat (⇧⌘L). Without an installed and signed-in agent the button is disabled.
- **Preview**: the book as a reader sees it, and the review of pages (⌥⌘V, see [Review](08-review.md)).
- **Download**: loads the current state from uuBookKit (⇧⌘R, see [Adding and downloading a book](02-linking-books.md#downloading-again)). Disabled without the Plus4U sign-in.
- **Publish**: opens publishing; the number on the button is the number of local changes (⇧⌘P, see [History, sharing and publishing](11-history-and-publishing.md)). Before the first download **Download book** is in its place.
- The Plus4U **account button**.

Above the content is a line with the state of the book: **downloaded …** (a click downloads the book again), **open in uuBookKit ↗** (the book in the browser), **local changes: N** (a click opens publishing) and, for a role other than author, that role (for example *review only (Reviewers)*). On the right of the same line, a book in several languages has the **Editing language** switch.

## The editing language

A book can have several languages (e.g. `cs` and `en`). The language switch above the tabs on the right sets the language in which you edit texts: the editors, the tree, the preview and the agent work with it. The other languages don't change. The switch is shown only when the book has more than one language; without a choice the primary language of the book is used. The app remembers the choice for each book. The languages of the book and its translation are on the Translation tab (see [Translation](09-translation.md)).

The editing language is not the app language. The language of menus and dialogs (Czech or English) is set in [Settings](12-settings-and-updates.md).

## The book tree

The tree shows the pages of the book in the order of uuBookKit; subpages are indented under their parent page. At the top is the **Book structure** heading with the **+** button (**Add a page after the selected one**) and under it:

- the **Search the book (⌘F)** field: filters the pages by name, the number next to it is the number found; Esc clears the field,
- **Book rules** (opens the rules, see [Rules and materials](06-rules-and-materials.md)),
- **Start review** / **Continue review** / **Review done**: opens the preview in Review mode at the next page not reviewed; the bar and the number show how many pages are reviewed (⚠ means some changed after their review),
- the pages of the book.

Each page shows:

- a coloured dot of its [state](10-states.md); **right-click** changes the state,
- a crossed-out eye icon for a page hidden in uuBookKit (its name is then grey),
- a comment icon: you have a comment for the agent on the page or one of its sections, sent with the next message,
- a layers icon: the page is inconsistent with the rest of the book; a click opens Review → Consistency with the fix,
- ✓ **Reviewed**, or ⚠ **Changed after review: check again**,
- on the right the number of open review comments, otherwise the number of sections of the page.

Hover over a mark to see what it means. A click on a page opens it (see the Page section below).

### Selecting and moving pages

- **⌘ + click** adds a page to the selection or removes it, **⇧ + click** selects a range. With several pages selected, a bar appears under the tree with the number of pages and the actions **State…**, **Hide**, **Show** and **Clear the selection**. Right-clicking a selected page sets the state of all selected ones.
- **Drag** a page to move it: the upper or lower half of a row decides whether it goes before or after it, and moving the mouse left or right while dragging changes how deep it is nested. Its subpages go with it. A filtered tree does not move pages.
- **⌥→** and **⌥←** on the selected row nest the page under the previous one, or move it one level up.
- You can also drag a page into the chat: the agent gets a reference to it.

⌘Z undoes any change of the structure. It reaches uuBookKit only when you publish.

### Pinning and folding the tree

The pin button in the head of the tree (**Unpin** / **Pin next to the content**) folds the tree to the left edge. A narrow rail stays there with the icons **Book rules**, **Book structure** and **Add a page**; hovering or clicking the structure icon slides the tree out over the content. In a narrow window (below about 820 points) the tree always behaves this way and hides again after you pick a page. The app remembers the choice.

## The tabs

| Tab | What it shows |
| --- | --- |
| **Overview** | The **Content**, **Review**, **Translation** and **Materials** tiles, **Content by chapter** and **Page states** (see [The overview](#the-overview) below). |
| **Structure** | The book drawn as chapters and page cards, where you edit the structure: move, nest, hide, add, delete, drag ([Editing content](04-editing-content.md)). |
| **About** | What the book shows outside its pages: the About page, authors, colophon, settings of the book and feedback ([Editing content](04-editing-content.md)). |
| **Materials** | The sources the agent writes from: files, uuBookKit books, uuManagementKit documents, the web ([Rules and materials](06-rules-and-materials.md)). |
| **Look** | The book logo, colours, one look of the pages, caption types and the pictures of the book ([Look](07-look.md)). |
| **Review** | Review comments and suggestions, agent checks, consistency and the facts of the book ([Review](08-review.md)). |
| **Translation** | The languages of the book, what is translated into which language, the glossary ([Translation](09-translation.md)). |
| **States** | How many pages are in which state, and changing many states at once ([States](10-states.md)). |
| **History** | Who changed what and when, undoing changes and the versions of the book ([History, sharing and publishing](11-history-and-publishing.md)). |
| *the open item* | A page picked in the tree, **Book rules** or publishing opens as a page of its own: no tab at the top is highlighted then, and a click on a tab takes you back. |

Switch the tabs with ⌘1 to ⌘8 too (Overview, Structure, Materials, Look, Review, Translation, States, History) or from the **Book** menu. Before the book is downloaded only Overview, Materials and History show; the others come after the download. A badge on a tab shows a number: on Materials the number of materials, on Review in orange the number of open comments, on History the number of unpublished changes.

## The page

An open page shows its sections one under another, as uuBookKit shows them; [Editing content](04-editing-content.md) describes how to edit them. Above the page is the way to it (its parent pages; a click opens them) and on the right the pager: **Previous page** and **Next page** with the position of the page in the book (e.g. *12 / 40*). ⌥⌘← and ⌥⌘→ do the same.

The **Full width** button in the tools of the page moves the agent and the tree aside (the tree stays as a rail at the edge), so the page is easy to review; ← and → then turn the pages. **Narrow** brings the layout back.

## The overview

The **Overview** tab is the default one. At the top are four tiles:

- **Content**: the number of pages, sections and chapters (a chapter is a page without indent with the pages under it) and hidden pages,
- **Review**: how many pages are reviewed, how many changed after review and how many comments are open,
- **Translation**: the languages of the book and how far they are translated; a click opens the Translation tab,
- **Materials**: the number of materials; a click opens the Materials tab.

Under them are **Content by chapter** (a click on a chapter opens it) and **Page states** (a click opens the States tab).

## Roles in the book

What you may do in a book is set by your profiles in uuBookKit. The app asks for them every time the book is opened and downloaded:

| Role in uuBookKit | What you may do in the studio |
| --- | --- |
| Authorities, Executives (**author**) | Everything: edit, use the agent, publish. |
| Reviewers (**review only (Reviewers)**) | Read, review and comment. You don't edit the content; the agent, Book rules, States, History and Publish are not available. |
| Readers, TestReaders (**read only**) | Only the preview of the book over the whole window; closing it takes you back to the book overview. |
| no profile (**no rights in the book**) | The same as read only. |

Until the app knows the role (the book has not been opened signed in yet), it restricts nothing. The role shows in the book switcher and, for a role other than author, in the line with the state of the book.
