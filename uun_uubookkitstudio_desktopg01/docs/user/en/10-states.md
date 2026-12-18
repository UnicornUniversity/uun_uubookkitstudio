# 10. States

Every page has a state in uuBookKit. The state says where the page is on its way from writing to a finished page. Sections have no state of their own; they count with the state of their page.

## States and their colours

The states have the same colours as in uuBookKit.

| State | Meaning |
| --- | --- |
| **New** | a page without a state yet (initial); it cannot be set |
| **Under construction** | the page is being worked on |
| **Test** | the page is being tested |
| **Active** | a finished page |
| **Closed** | a closed page |

The coloured dot of a page in the book tree and at the page name in the editor shows its state; hover over a page in the tree to see it in words too. A change of state is local only, undone with ⌘Z, and reaches uuBookKit when you [publish](11-history-and-publishing.md) (in the group **Page states**).

## Changing the state in the tree

- A **right click** on a page in the tree lets you pick a new state.
- Select several pages in the tree with ⌘ (single pages) or ⇧ (a range). A right click on a selected page then changes the state of all selected pages; **State…** in the bar of selected pages under the tree does the same.

Only an author with the right to edit the book changes states.

## The States tab

The **States** tab (⌘7, **Book → States**) shows how far the book is: a **Pages** bar and a **Sections** bar with the share of each state (with the numbers on hover) and, on the right, the percentage that is **active**. Under the bars is the legend of the colours.

### Changes in bulk

Under the summary is the tree of the pages of the book. Each page shows its state dot, its name, a **hidden** tag on a hidden page, its state and its number of sections.

1. **Show** limits the tree to one state (**All** shows everything). The number at an option is the number of pages in that state. The pages that the found pages sit under stay shown above them.
2. The arrow at a page folds or unfolds its subpages.
3. Tick the pages you want to change. Ticking a page ticks its shown subpages too.
4. In the bar at the bottom (*N selected*) click the new state. The cross clears the selection.

A click on the name of a page opens it in the editor.

## States in Overview

The **Overview** tab has the **Page states** card with the bar of states of the whole book. A click on the bar or on the **States** link opens the States tab.

## States when publishing

Publishing sends the state of every page you changed to uuBookKit. Pages are compared field by field, so when you change the state and someone in uuBookKit renames the same page, it is not a conflict: your state goes up and their name stays. It is a conflict only when someone in uuBookKit changed the state too; then you choose **Mine** or **From uuBookKit**.
