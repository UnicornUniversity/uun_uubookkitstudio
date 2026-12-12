# uuBookKit Studio

Desktop app (macOS, Windows, Linux) in which authors create, review, update and translate
uuBookKit books with an AI model (Claude Code, Codex) using their own subscription: the page
structure and page states, sections in uu5string (WYSIWYG, source, live preview), pictures and
uuBml diagrams, review annotations over selected text (comments, coloured highlights,
suggestions), translations (Lsi inside a page or a copy into another book) and new pages made
from attached materials (pptx, docx, md, html, txt). Books are kept offline in versions and
published back to uuBookKit.

A sibling of uuCourseKit Studio (`../Misc/uun_uucoursekitstudio`): same patterns, features
and look, shared through `@uun/uustudio-core` and `@uun/uustudio-ui` (`../Misc/uun_uustudio`).

| Folder | Content |
|---|---|
| `uun_uubookkitstudio_desktopg01` | the Electron app |
| `docs/plan.md` | design and phases |
| `docs/bookkit-model.md` | uuBookKit data model and uuCmds |

GPL-3.0-only with an additional permission for the Claude Agent SDK — see `LICENSE` and `NOTICE`.
