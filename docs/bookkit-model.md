# uuBookKit — data model and uuCmds for uuBookKit Studio

Sources (2026-12-12): the uuBookKit application model book
`https://uuapp.plus4u.net/uu-bookkit-maing01/e3f5c648e85f4319bd8fc25ea5be6c2c` (read with the `uubookkit` plugin,
`targetAwid`), the tool schemas of the `uubookkit` plugin 0.1.3 (they call the same uuCmds and document the current
dtoIn of commands whose pages only point to uuAppModelKit) and the plugin skills `uu-bookkit-managecontent` and
`uu-bookkit-manageattachments`.

Open points are marked **TODO (phase N)**. Findings from the reference book are in „What a real book looks like“, from writes to the test book in „Verified by writing (0.3)“.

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

## About the book (…/aboutBook, 2026-12-17)

The page has its own object, not the book: `getAboutBook` → `{ desc, leadingAuthorList, otherAuthorList, sourceList, publisher,
yearOfPublishing, edition, isbn, name, sys }`; `setAboutBook` takes any part of it (`{ desc }`, both author lists whole, the colophon).
The book's `desc`, `copyright` and `isbn` (updateBook) are **not** shown on it.

- `desc` ("Popis"): a uu5string, Lsi in a book of several languages, often without Lsi in a book of one. As uuBookKit books write it:
  `<Uu5RichTextBricks.Block uu5String="<uu5string/><p>what the book is…</p><p></p><p>send us feedback with the button…</p>"/>` and the
  button `<UuFls.Bricks.CreateIssueButton buttonName="…" borderRadius="25px" productCode="support/<code>" flsBaseUri="https://uuapp.plus4u.net/uu-flsg01-main/<awid>"/>`
  (sometimes in a centred `Uu5Bricks.Div`). The uuFls of the book is only in this button (the workspace's `uuAppUuFlsBaseUri` is the
  uuFls of uuBookKit itself).
- Author: `{ name, role (text or { <lang>: text }), desc, uuIdentity | code }`; photos via `setAuthorPhoto` / `getAuthorPhoto` (unused).
- Colophon ("Tiráž"): `publisher` (text), `yearOfPublishing` (number or null), `edition` and `isbn` as an **Lsi uu5string**
  (`<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">1. vydání</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`, `""` when
  empty — the `_jsonToLsi` of its form). A map `{ cs: … }` is refused: `DtoIn is not valid. [$, isbn, edition]`.

## Structure

- `getBookStructure` → `{ itemMap: { <pageCode>: { label (LSI, 1–10 langs, ≤256), indent 0–5, previous, next, visible, state } }, pageOrderList, sys.rev }`.
  `pageOrderList` in the app model book (1 280 pages) was **not** in reading order (sorted by code): order comes from
  the `previous`/`next` linked list (`pageOrder()` in `bookDownload.mjs` already walks it and falls back).
- `updateBookStructure { itemMap, sys: { rev } }` **replaces the whole structure**: every page must be present
  (an omitted page drops out of the navigation); `previous` of the first and `next` of the last page are `""`;
  values `{ state, previous, next, indent, label, visible }` are all required. Optimistic lock on `sys.rev`.
  The plugin notes a limitation of its proxy (empty strings do not reach the server); the studio calls the uuCmd
  directly; **TODO (phase 6)** verify on an empty book that a direct call with `""` passes — not tried on the test
  book (a 288-page live app model, where a wrong itemMap would break the navigation of everyone).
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
`pageState` schema and a move to feature branches (bid); the studio keeps `bid` optional in the client.

Verified on the reference book: the state set and its names/icons come with `sys/uuAppWorkspace/load` in
`territoryData.data.appTypeData.stateList` (`code`, `name` as Lsi uu5string, `type` ACTIVE | FINAL, `icon`
`uubml-state-*`) — the studio shows states with these names and icons. The book also carries the texts readers see on
a page in a given state (`textPageTested`, `textPageUnderConstruction`, `textPageClosed`, `textPageNotFound`). No `bid`
on pages. Profiles of the book: Authorities, Executives, Reviewers, TestReaders, Readers, Guests
(`sysData.profileData.uuIdentityProfileList` = the signed-in user's profiles; the studio uses it to enable writing).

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

### What a real book looks like (reference book „Backend Systems“, 2026-12-12)

`https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c` — 76 pages (all `active`, indent 0–1,
all visible), `languages: ["en"]`, `primaryLanguage: "en"`, 58 binaries, empty dictionary, no `CommentPoint` on the
pages read. Pages 56486211, 85417830, 68416411, 49289762, 31400904, 16564478 and 52541361 were read.

- **Every section is wrapped in `UU5.Bricks.Lsi` with one `en` item**, even in a one-language book. The studio keeps
  this wrapper on save, and adding a language means adding an `Lsi.Item` next to the existing one.
- **One section may hold several `<uu5string/>` blocks one after another** (page 52541361: one section with five
  Lsi blocks, 23 revisions, ~12 kB). The parser must accept repeated prefixes; the text projection treats each block
  as a paragraph group.
- **Old and new components mixed on one page:** `UU5.RichText.Block uu5string="…"`, `UU5.Bricks.Div/P/Ul/Li/Span`,
  `UuContentKit.Bricks.BlockSuccess/BlockInfo/BlockHelp/BlockDefault`, `UuApp.DesignKit.EmbeddedText` / `BulletList`
  next to `Uu5Bricks.Section/InfoBlock/Layout`, `Uu5RichTextBricks.Block uu5String="…"`, `Uu5TilesBricks.Table`,
  `Uu5CodeKitBricks.Code`, `Uu5ImagingBricks.Image`. The renderer must load both generations (uu5g04 + uu5g05 bricks).
- **Text lives in attributes, often nested and escaped:** `uu5string="<uu5string/>…"` (two or three levels deep, with
  `\"` and `\\\"`), `header="…"`, Caption `content="…"`, table cells inside `data='<uu5json/>[…]'`, bullet texts
  inside `UuApp.DesignKit.BulletList data` JSON, code inside `value="…"` (not to be translated). The text projection for
  annotations, the language check and translation must walk these attributes (the vendored parser gives the AST), and
  must skip code (`Uu5CodeKitBricks.Code`, `EmbeddedText`, `Uu5RichText.Code`).
- **Page `desc`** (the perex under the title) is its own section-like object `{ content, code, sys.rev, lock }` with the
  same Lsi wrapper; it is edited and translated like a section.
- **Authorship per section:** each section has `uuIdentity` / `uuIdentityName` of the last writer — the studio shows it
  and uses it in conflict messages.
- **Book `intro`** (the home page block) is another uu5string on the book (`intro.content`, `sys.rev`).


- Prefix `<uu5string/>`, JSON values prefixed `<uu5json/>`, single-quoted attributes for JSON (Pattern A), literal UTF-8.
- Current components (trusted set of the plugin): `Uu5RichTextBricks.Block` (rich text in `uu5String` prop),
  `Uu5Bricks.Section`, `Uu5Bricks.Layout(.Item)`, `Uu5Bricks.Card`, `Uu5Bricks.Link`, `Uu5Bricks.Code`,
  `Uu5Bricks.Separator`, `Uu5Bricks.PageBreak`, `Uu5TilesBricks.Table`, `Uu5CodeKitBricks.Code`,
  `Uu5ImagingBricks.Image`. Older books use `UU5.Bricks.*`, `UU5.RichText.Block`, `UuApp.DesignKit.*` — the studio must
  render and preserve them, and the agent should not rewrite them unless asked.
- **Languages inside a section:** `<UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="cs">…</…></…>` or `Uu5Bricks.Lsi`;
  a section may hold several Lsi blocks and text outside them. `pickLsi()` (bookDownload.mjs) already picks a language.
- **Pictures** (verified on the reference book): `Uu5ImagingBricks.Image src="<base>/getBinaryData?code=<binaryCode>"
  thumbnailSrc="<base>/getBinaryData?code=<binaryCode>&contentDisposition=attachment" alt=… width="75%"`. uuBookKit keeps
  a generated thumbnail as a separate binary `<code>_th` (JPEG) — the studio ignores `_th` binaries in lists and never
  uploads them. The base URI in `src` is absolute, so a copy into another book must rewrite it (`copyToBook.mjs`).
  Legacy `UuBmlDraw.Imaging.Image code=…` also occurs (app model book).
- **Older pictures** (verified on the book Management): only the code of the binary, uuBookKit makes the address from its context:
  `UuBookKit.Bricks.Image code|data="<binaryCode>"`, `UuContentKit.Images.Image src|code="<binaryCode>"`. Outside uuBookKit they show
  an error ("missing Binary store configuration"), so the studio shows, downloads and copies them as `UU5.Bricks.Image` (`plainImages`).
- **Captions:** `<UuBookKit.References.Caption type="figure|diagram|table" content="<text>" code="<hexa32>"/>` right after
  the picture or table; `UuBookKit.References.CaptionIndex type=…` builds the indexes, `UuBookKit.Bricks.Contents` the
  table of contents. Caption `content` is translatable text in an attribute.
- **Types of captions** (…/book/captionManager, "Rejstřík titulků"; read from the public bundle of uuBookKit 10.40.33):
  `getCaptionTypeMap` (GET, {}) → `{ typeMap: { <code>: { name: { <lang>: text | null } } } }`; `setCaptionTypeMap` (POST,
  `{ typeMap }`) replaces the **whole map** (its add / rename / delete forms send the full map with one key changed). A code is
  `^[A-Za-z0-9_]{3,64}$` and never changes (captions point at it), a name ≤ 256 per language. A new book has `figure`, `table`,
  `diagram`. `getCaptionMap` → `{ captionMap: { <captionCode>: { type, order, content, page } }, typeMap }` feeds Caption and
  CaptionIndex: the Caption shows `<name of its type> <order> – …`; a type missing in the typeMap shows the number alone;
  `CaptionIndex type="all"` (or without type) lists the types in the order of the typeMap. The studio keeps the types as
  `book.captionTypes` `{ <code>: { <lang>: name } }` (pull, publish op `captionTypes` type by type, `caption_type_set` of the agent).
- **Diagrams:** `UuBml.Draw.Diagram` with uu5json data (vendor uubml generator from uuCourseKit Studio).
- **Links:** `UuContentKit.Links.Link` is what the uuBookKit editor writes, for external links (`code="<url>"`) and for
  pages: `src="<base>/book/page?code=<pageCode>" target="_self|_blank" [rel="noopener"] [code="<same url>"]`, or the
  short form `src="<pageCode>"` for a page of the same book (both seen in the model books; the short form was written to
  the test book and accepted). `idRemap` rewrites both forms when a new page gets its code, and `copyToBook` rewrites
  full URLs of the source book. `Uu5Bricks.Link href=…` also occurs in newer content.
- **Comment anchor:** `<UuBookKit.Review.CommentPoint code="<hexa32 or hexa64>"/>` placed in the section (often its own
  section at the top of a page, or inside an Lsi item). Some pages use `UuForum.Comments.CommentPoint`.
- **Deprecated `Uu5Bricks.InfoBlock` (2026-12-21):** the uuBookKit editor marks it deprecated and offers
  `Uu5Bricks.HighlightedBox` (uu5Bricks ≥ 1.24.0; same props plus `iconType`, `displayLine`). Neither has a `header` prop:
  the conversion puts the heading in bold at the start of the text. The component catalogue (`brickDefinitionGet`) does
  not know HighlightedBox yet and returns InfoBlock as not deprecated. New content uses HighlightedBox; `turnCheck` finds
  an added InfoBlock or a `header` on a HighlightedBox (`deprecatedAdded` in `uu5String.mjs`).

### Validation

The plugin ships `skills/uu-bookkit-managecontent/scripts/validate-uu5string.js` (MIT, Business Hub; ported from
`uu_businessbrickg02_ecc`): a full uu5string parser with an AST carrying `start`/`end` offsets, returning
`{ isValid, errors, warnings }`. The studio vendors it (as `src/main/vendor/uu5string/`, NOTICE entry) and uses the AST
for: validation of every write, the text projection with an offset map for annotation anchors, and safe insertion of
`CommentPoint` (outside attributes and uu5json).

### Videos in the window (2027-01-02)

- `UuContentKit.Multimedia.Vimeo`: Vimeo allows the player only on plus4u.net, the main process sends the Referer of plus4u.
- `UuMss.Bricks.StreamDetail baseUri streamId` (uuMediaStreamingService): the component calls `stream/load` (GET) and
  `stream/createAccessKey` (POST) itself, then plays `<baseUri of the answer>/binary/getData?…&accessKey=…` (uuAppBinaryStore, no token, the same refusal of the origin). The player
  (hls) needs a worker from a blob: `worker-src blob:` in the CSP of `index.html`. The gateway of
  the service refuses the origin of the window (403 `uu-gateway-router/accessDenied`, "Resource not accessible from
  app://studio", no CORS headers) and the commands want a signed-in user. `registryAuth.mjs` sends these requests with
  `Origin: https://uuapp.plus4u.net`, adds the token to `stream/*` and allows the answers for `app://studio`.
  The token of the book does not serve the service and a sign-in in the system browser cannot be silent, so the window starts
  the sign-in for the service by itself (`videoAccess.js`, once per run; a button after a cancelled one) and the sign-in of the
  account asks for the services of all books on disk (`videoServices.mjs`).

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

**TODO (phase 2)** exact key names of the thread id in `addComment`/`closeCommentThread` and the filters of
`listCommentThreads` (pages `69887515`, `29258831`, `08269327` of the model book). The `uubookkit` plugin has no tools
for comment threads, so they are first called by the studio's own client with the user's Plus4U token.

How the studio uses this (plan, section Anotace): threads are only **imported** at pull; annotations live in the studio;
sending to uuBookKit is a separate, optional step that inserts a `CommentPoint` and calls `createCommentThread`.

## Dictionary

`dictionaryEntry` (`createDictionaryEntry` multipart with `data` file, `type` uu5string | image | json, `code`, `name`,
`isPublic`; `list…`, `get…Data`, `update…`, `delete…`): named reusable content, citable from other books with
`UuBookKit.References.Quotation`. The studio reads it as the book glossary for translation and terminology checks.

## Not used by the studio

PDF export (`pdfConversion/*`, later), fulltext groups, binary migrations, uuBt plug-in, import/clone of books,
templates (under construction in the model).

## Verified by writing (0.3, 2026-12-12)

Test book `https://uuapp.plus4u.net/uu-bookkit-maing01/83e4c207e1834160b8a446dae3d35d5c` (the uuUniversityKit app model,
288 pages, structure rev ~1207). One hidden test page `03993287` „uuBookKit Studio test (to be deleted)“ was added at the
end, changed and moved to the trash; the structure was checked to be back to 288 pages with the last `next` = `""`.

| What | Result |
|---|---|
| `addPage { name, state: underConstruction, visible: false, indent: 0, previous: <last page> }` | page created and linked as the last page (`next: ""`); **uuBookKit adds one empty section `<uu5string/>` by itself** (in `sectionOrderList`) — the studio must not create a duplicate first section, it fills or removes this one |
| `addPageSection { page, order: 1, content }` | returns the section with `code`, `sys.rev: 0`, `uuIdentity`; **raises the page `sys.rev`** (0 → 2 after one added section), so a page rev read before adding sections is stale |
| `updatePage { code, indent, sys.rev }` | moved; structure `itemMap` reflects it at once; **`sys.rev` of the page is not enforced** — a call with rev 0 on a page at rev 3 succeeded. The studio must compare the page rev itself (load before write) to detect conflicts on page name, state, indent and section order |
| `updatePage { state: "test" }` | state changed; visible in `getBookStructure` |
| book structure `sys.rev` | grows with every page change (addPage + 3 × updatePage = +4, trash +1): read it right before `updateBookStructure` |
| `lockPageSection` | returns `lock { uuIdentity, uuIdentityName, cts, expTs }`, **the lock expires after 60 s** — the publish holds a lock only for one write, or calls `extendPageSectionLock` |
| `updatePageSection` with the right rev | ok, rev 0 → 1, the lock stays until unlock |
| `updatePageSection` with a stale rev | **rejected**: `uu-bookkit-main/updatePageSection/invalidRevision` („Entered value does not match value in database.“) → conflict in the studio |
| `UuBookKit.Review.CommentPoint code="<hexa32>"` inside an `Lsi.Item` | accepted and kept as written |
| `UuContentKit.Links.Link src='<pageCode>'` inside `Uu5RichTextBricks.Block uu5String` | accepted and kept |
| `trashPage { code }` | the page leaves the structure, neighbours are relinked (`next` of the previous page back to `""`) |

## Publish (phase 6, 2026-12-13)

`sync/publish.mjs` publishes with the calls above; tested against a simulated uuBookKit (`test/fixtures/fakeBookKit.mjs`), **not yet
on the test book** (the Plus4U sign-in of the plugin had expired). To verify on `83e4c207…` before relying on it:

- `updatePage { code, previous, next, moveBranch: false, indent }` as the move of one page (the studio moves page by page in reading
  order instead of one `updateBookStructure`, so a wrong call can misplace one page, never drop pages from the navigation);
- `addPage { previous }` in the middle of the book (verified only at the end);
- `updatePage { sectionOrderList }`;
- `updateBook { desc: { content, sys.rev } }`; other book texts and page `desc` are not published (shown as "cannot be published");
- comment threads: `createCommentThread` dtoOut (`id`, `commentList[0].id`), the key of the thread id in `addComment` /
  `closeCommentThread` (the client tries `id`, `commentThreadId`, `threadId` and keeps the one accepted), a `CommentPoint` with single
  quotes inside a `uu5String="…"` attribute of a RichText block.
