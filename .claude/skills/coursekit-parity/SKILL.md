---
name: coursekit-parity
description: Use BEFORE changing any screen, panel, dialog, card, list or flow of uuBookKit Studio (publish, conflicts, review, sharing, hand-over, history, tabs, chat, settings), and whenever the author says "jako v CourseKit", "stejně jako coursekit", "sjednoť", "vypadá to jinak než…". uuBookKit Studio must look and behave the same as uuCourseKit Studio; this skill is the analysis to do first so the result matches the first time.
---

# The same as uuCourseKit Studio

The author wants **one product in two apps**: what exists in uuCourseKit Studio (the reference) must look, read and behave the same in uuBookKit Studio. Differences are allowed only where the domain differs (a book has pages and sections, a course has blocks, topics, lessons, cards, questions, tests). A result that "works" but looks or behaves differently is a defect the author will send back.

- Reference app: `/Users/marekberanek/Documents/Development/Misc/uun_uucoursekitstudio/uun_uucoursekitstudio_desktopg01`
- This app: `/Users/marekberanek/Documents/Development/uun_uubookkitstudio/uun_uubookkitstudio_desktopg01`
- Shared UI (both use it, change it only for both): `/Users/marekberanek/Documents/Development/Misc/uun_uustudio/uun_uustudio_uig01` (`@uun/uustudio-ui`: ChatPanel, ui.jsx icons, i18n, css/studio.css) and `uun_uustudio_coreg01` (`@uun/uustudio-core`).

## 1. Find the counterpart (do not skip)

1. Name the feature in the words of the reference (e.g. BookKit "Revize" = CourseKit "Kontrola"; "Publikovat" = "Publikovat"; "Sdílená data", "Předat kolegovi").
2. `grep -rn` the reference renderer (`src/renderer/src/*.jsx`) for its visible Czech texts and for the feature words; open the component and **read all of it**, including the helpers it uses and the main-process handlers (`src/main/api.mjs`, `preload.cjs` channels) behind its buttons.
3. If the author sent screenshots of the reference, list every element on them; each must have a counterpart.

## 2. Write down the pattern (inventory)

Before editing, write a short inventory of the reference, in this order:

- **Layout**: the order of blocks top to bottom; which are `cv-card`, `cv-warn`, a section with a heading, a row; what is sticky; what sits in the header row next to the title (buttons, their order, which is `primary`).
- **Markup and classes**: copy the class names (`pub-group`, `pub-row`, `li-kind`, `ef-seg`, `pub-all`, `pub-why`, `rr-*`, `au-*`, `fchip`…). Check each one exists in this app's `src/renderer/styles.css` (`grep -c "\.class\b"` in both). Missing rules are copied from the reference CSS, not re-invented.
- **Texts**: the exact Czech and English labels, counts in labels ("Všechny změny (34)"), tooltips (`title`), empty states, hints under cards. Replace only the domain word (uuCourseKit → uuBookKit, lekce → stránka).
- **States**: loading, nothing to do, disabled with the reason said next to the button (`pub-why`), errors (how a failure is listed), progress, after-success.
- **Behaviour**: what a click does *now* versus what is only *chosen* and applied later (e.g. a conflict choice is a radio applied at publish, not an immediate action); bulk actions ("Vše moje"); confirmations (`Confirm` and its detail text); what is remembered; keyboard; focus rings (none after a mouse click).
- **Data flow**: which IPC channels, what the plan/state objects carry, what the main process does on run.

## 3. Compare and list the differences

Put this app's current implementation next to the inventory and list every difference as a line: element, reference, here, fix. Include missing elements, extra elements (remove them unless the domain needs them), different wording, different order, different interaction model. Only a domain reason keeps a difference; say it.

## 4. Implement

- Reuse the reference markup and classes; port missing CSS from the reference stylesheet; keep the BookKit-only extras that the domain needs (e.g. a word diff of a section) as a quiet secondary element, not as the main pattern.
- Main-process behaviour follows the reference too (when a choice is applied, what blocks publishing, what runs after).
- Shared code goes to `@uun/uustudio-ui` / `-core` only when both apps use it, and then both apps are checked.
- Write texts with `t("cs", "en")`.

## 5. Verify

- `npm test` and `npm run build:renderer` in `uun_uubookkitstudio_desktopg01`.
- Walk the inventory again and tick each line against the new code.
- Say what was not checked in the running app. Remind the author that changes in `src/main` need the app restarted, ⌘R reloads only the window.
- In the closing message, list the differences you kept and why.
