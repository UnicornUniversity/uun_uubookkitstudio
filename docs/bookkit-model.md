# uuBookKit — data model and uuCmds for uuBookKit Studio

Sources (2026-12-12): the uuBookKit application model book
`https://uuapp.plus4u.net/uu-bookkit-maing01/e3f5c648e85f4319bd8fc25ea5be6c2c` (read with the `uubookkit` plugin,
`targetAwid`), the tool schemas of the `uubookkit` plugin 0.1.3 (they call the same uuCmds and document the current
dtoIn of commands whose pages only point to uuAppModelKit) and the plugin skills `uu-bookkit-managecontent` and
`uu-bookkit-manageattachments`.

Open points are marked **TODO (0.2)**: they are checked on the reference book and **TODO (0.3)** on the test book.

## Addresses

- Base URI: `https://uuapp.plus4u.net/uu-bookkit-maing01/<awid>` (the awid may carry a territory prefix
  `<digits>-<hex32>`; `BOOK_RE` in `bookDownload.mjs`). A page: `<base>/book/page?code=<pageCode>`.
- uuCmd URI: `<base>/<cmd>` (the model writes `https://{gateway}/uu-bookkitg01-main/{tid}-{awid}/<cmd>`).
  GET for loads/lists, POST for writes; token from `plus4uAuth.tokenFor(baseUri)`.
- Errors: `uu-bookkit-main/<cmd>/<errorCode>` in `uuAppErrorMap`. Every write checks that the book is in state
  `active | test | underConstruction` (`bookNotInProperState` / `bookIsNotInCorrectState`) and rejects unknown keys
  as a warning (`unsupportedKeys`).

## Book

| uuCmd | dtoIn | Notes |
|---|---|---|
| `sys/uuAppWorkspace/load` | — | name, state, `languages`, `primaryLanguage`, menu, desc; the plugin's `WorkspaceLoad` |
| `loadBook` / `getBook` | — | `name` (LSI), `primaryLanguage`, `languages`, state, theme, home, … |
| `updateBook` | any of `name` (LSI, ≤256/lang, ≤10 langs), `desc { content: uu5string ≤256000, sys.rev }`, `copyright` (LSI), `isbn`, `languages` (≤10, `xx` or `xx-yy`), `primaryLanguage` (∈ languages), `tags` (≤20), `theme { main: hsla, fontColor: light\|dark }`, `home` (page code), `technologyType` (library\|application\|none), `useCustomMenu`, `hidePagesAccordingToProfile`, `uuFlsBaseUri` | only the passed keys change |
| `setBookState` | `state` | |
| `book/getBookStats` | — | for the Overview |
| `sys/uuAppWorkspace/productInfo/getLogo` | — | dashboard tile (as in uuCourseKit Studio) |

Adding a language to the book (`languages`) is the first step of an in-page (Lsi) translation.

## Structure

- `getBookStructure` → `{ itemMap: { <pageCode>: { label (LSI, 1–10 langs, ≤256), indent 0–5, previous, next, visible, state } }, pageOrderList, sys.rev }`.
  `pageOrderList` in the app model book (1 280 pages) was **not** in reading order (sorted by code): order comes from
  the `previous`/`next` linked list (`pageOrder()` in `bookDownload.mjs` already walks it and falls back).
- `updateBookStructure { itemMap, sys: { rev } }` **replaces the whole structure**: every page must be present
  (an omitted page drops out of the navigation); `previous` of the first and `next` of the last page are `""`;
  values `{ state, previous, next, indent, label, visible }` are all required. Optimistic lock on `sys.rev`.
  The plugin notes a limitation of its proxy (empty strings do not reach the server); the studio calls the uuCmd
  directly, **TODO (0.3)** verify that a direct call with `""` passes.
- Moving one page without rewriting the structure: `updatePage { code, previous, next, indent, moveBranch, sys }`
  (`moveBranch` moves the page with its children). The studio publishes moves as one `updateBookStructure`
  (one round trip, atomic order); `updatePage` is the fallback for a single move.

## Page

Page uuObject (from the dtoOut type of `setStateOnPageList`):

```
{ id, awid, bid?, sys { cts, mts, rev }, code, alias, name (LSI ≤256, ≤10 langs), desc (uu5string ≤512000),
  state: active | test | underConstruction | closed, sectionOrderList: [hexa32], sectionCount, deleted, dts,
  uu5DataMap, previous, next, indent 0–5, visible, label (LSI) }
```

`loadPage { code }` returns the page with `body: [{ code (hexa32), content (uu5string), sys { cts, mts, rev }, lock, uuIdentity, uuIdentityName }]`
in section order, plus `desc` (a section of its own: `{ content, code, lock, sys }`), `previous`, `next`.

| uuCmd | dtoIn | Notes |
|---|---|---|
| `addPage` | `name` (LSI, **required**), `code?`, `desc?`, `indent?`, `previous?`, `next?`, `state?` (default `underConstruction`), `visible?`, `sectionList?` | create empty, then add sections one by one (the plugin forbids big `sectionList`) |
| `updatePage` | `code`, `sys { rev }` (required); `name`, `indent`, `previous`, `next`, `moveBranch`, `sectionOrderList`, `state`, `visible` | section order is `sectionOrderList` |
| `trashPage` / `restorePage` | `code` | soft delete; `listPages { listType: all\|active\|deleted, pageInfo }` lists trashed ones; comment threads of the page are trashed/restored with it |
| `setStateOnPageList` | `pageList: [code]` (or `pageOidList`), `state` ∈ `active, test, underConstruction, closed` | bulk state change, dtoOut `pageList` |
| `listPages` | `listType`, `pageInfo { pageIndex, pageSize ≤1000 }` | |

### Page states

Four values: `active` (published), `test`, `underConstruction` (default of a new page), `closed`. Readers see
pages by their profile and the page state (`hidePagesAccordingToProfile` on the book). The model describes a future
`pageState` schema and a move to feature branches (bid); the studio reads the state set from the book and keeps
`bid` optional in the client. **TODO (0.2)** check which states the reference book uses and whether `bid` is set.

## Section

| uuCmd | dtoIn | Notes |
|---|---|---|
| `addPageSection` | `page`, `content` (uu5string, starts with `<uu5string/>`), `order` (0-based) | no lock needed |
| `lockPageSection` | `page`, `code` | fails when someone else holds the lock → stop and show who |
| `updatePageSection` | `page`, `code` (hexa32), `content` (uu5string **≤ 256 000**), `sys { rev }` | needs the lock; optimistic lock on `rev` |
| `unlockPageSection` | `page`, `code` | always, also after a failed update |
| `extendPageSectionLock` | `page`, `code` | for long runs |
| `trashPageSection` / `restorePageSection` | `page`, `code` | |
| `listPageSectionVersion` / restore of a version | `page`, `code` | history in uuBookKit (the studio has its own journal) |

uuBookKit does **not** validate uu5string syntax: invalid content is saved and breaks at runtime. The studio validates
before every write (see Validation). Plugin guidance on size: one logical topic per section, ~500–3 000 characters.

Publish order of one changed section: `lockPageSection` → `updatePageSection` → `unlockPageSection`, one section at a
time; a `rev` mismatch means the section changed in uuBookKit since the pull → conflict, not a retry.

## Content (uu5string)

- Prefix `<uu5string/>`, JSON values prefixed `<uu5json/>`, single-quoted attributes for JSON (Pattern A), literal UTF-8.
- Current components (trusted set of the plugin): `Uu5RichTextBricks.Block` (rich text in `uu5String` prop),
  `Uu5Bricks.Section`, `Uu5Bricks.Layout(.Item)`, `Uu5Bricks.Card`, `Uu5Bricks.Link`, `Uu5Bricks.Code`,
  `Uu5Bricks.Separator`, `Uu5Bricks.PageBreak`, `Uu5TilesBricks.Table`, `Uu5CodeKitBricks.Code`,
  `Uu5ImagingBricks.Image`. Older books use `UU5.Bricks.*`, `UU5.RichText.Block`, `UuApp.DesignKit.*` — the studio must
  render and preserve them, and the agent should not rewrite them unless asked.
- **Languages inside a section:** `<UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">…</…></…>` or `Uu5Bricks.Lsi`;
  a section may hold several Lsi blocks and text outside them. `pickLsi()` (bookDownload.mjs) already picks a language.
- **Pictures:** `Uu5ImagingBricks.Image src=… alt=…`. **TODO (0.2)** how `src` points to a book binary
  (`<base>/getBinaryData?code=…` vs. a `UuBookKit…` brick); legacy `UuBmlDraw.Imaging.Image code=…` also occurs.
- **Diagrams:** `UuBml.Draw.Diagram` with uu5json data (vendor uubml generator from uuCourseKit Studio).
- **Links between pages:** **TODO (0.2)** the brick used (needed by `idRemap` when new pages get their codes).
- **Comment anchor:** `<UuBookKit.Review.CommentPoint code="<hexa32 or hexa64>"/>` placed in the section (often its own
  section at the top of a page, or inside an Lsi item). Some pages use `UuForum.Comments.CommentPoint`.

### Validation

The plugin ships `skills/uu-bookkit-managecontent/scripts/validate-uu5string.js` (MIT, Business Hub; ported from
`uu_businessbrickg02_ecc`): a full uu5string parser with an AST carrying `start`/`end` offsets, returning
`{ isValid, errors, warnings }`. The studio vendors it (as `src/main/vendor/uu5string/`, NOTICE entry) and uses the AST
for: validation of every write, the text projection with an offset map for annotation anchors, and safe insertion of
`CommentPoint` (outside attributes and uu5json).

## Binaries

| uuCmd | dtoIn |
|---|---|
| `createBinary` (multipart) | `data` (file), `name` (1–200, required), `code?` (3–64), `filename?`, `description?` (≤5000), `contentType?`, `createStrategy` (`createNonExisting` \| `overwrite`) |
| `updateBinary` | `code`, metadata, `tagList` (not accepted by the multipart create) |
| `updateBinaryData` (multipart) | `code` or `fileOid`, `data`, `createVersion?` |
| `getBinary` / `getBinaryData` | `code` (preferred) or `fileOid` |
| `listBinaries`, `deleteBinary` | |

Multipart upload through `ebcClient.multipart` of the core (as T04/T05 pictures in uuCourseKit Studio).

## Comment threads

```
commentThread { id, awid, sys, page (page code), commentPoint (code of the CommentPoint), name (≤256),
  type: comment | todo, active, author (uuIdentity), personal (true = author only), commentCount (≤100),
  commentList: [{ id (hexa32), content (uu5string), author, authorName, active, cts, mts }], dts (ttl when the page is trashed) }
```

Limits: 100 comments per thread (`commentThreadFull`), 10 000 threads per book.

| uuCmd | dtoIn | Notes |
|---|---|---|
| `createCommentThread` | `page` (req), `commentPoint` (req), `content` (uu5string ≤4000, req — the first comment), `name?` (≤256), `type?` (default comment), `personal?` (default false) | `pageDoesNotExist` |
| `addComment` | thread id, `content` | `commentThreadNotActive`, `commentThreadFull`, `commentThreadIsPersonal` |
| `updateComment`, `closeComment` | thread id, comment id | |
| `updateCommentThread`, `closeCommentThread` | thread id | close = resolved |
| `listCommentThreads` | filters by page / commentPoint / active / type / personal, pageInfo | DAO indexes exist for page and commentPoint |

**TODO (0.3)** exact key names of the thread id in `addComment`/`closeCommentThread` and the filters of
`listCommentThreads` (pages `69887515`, `29258831`, `08269327` of the model book).

How the studio uses this (plan, section Anotace): threads are only **imported** at pull; annotations live in the studio;
sending to uuBookKit is a separate, optional step that inserts a `CommentPoint` and calls `createCommentThread`.

## Dictionary

`dictionaryEntry` (`createDictionaryEntry` multipart with `data` file, `type` uu5string | image | json, `code`, `name`,
`isPublic`; `list…`, `get…Data`, `update…`, `delete…`): named reusable content, citable from other books with
`UuBookKit.References.Quotation`. The studio reads it as the book glossary for translation and terminology checks.

## Not used by the studio

PDF export (`pdfConversion/*`, later), fulltext groups, binary migrations, uuBt plug-in, import/clone of books,
templates (under construction in the model).
