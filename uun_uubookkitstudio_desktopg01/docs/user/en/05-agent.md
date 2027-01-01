# 5. Agent

The agent is your Claude Code (or Codex) with tools for working with the book. It reads the structure, pages, rules and study materials and writes or edits pages through the same tools and the same content checks as the editors: every section is validated before it is saved, and a section built from HTML instead of Uu5Bricks components is not saved.

The app works without an agent too: when neither Claude Code nor Codex is installed and signed in on the computer, the **Agent** button in the header is disabled (with a pointer to **Settings…**) and the buttons that need the agent are hidden. The editors, the preview, review, states, history, sharing and publishing keep working. Only an author of the book uses the agent; someone with the reviewer or reader role in the book does not see the chat.

## The chat

The chat is docked to the left of the content and is available once the book is downloaded. **Agent → Show / Hide Agent** (⇧⌘L) hides and shows it, the **Agent** button in the header opens it. The buttons in the chat header:

- **New conversation** (⇧⌘N): the previous one stays in history,
- **Conversation history**: switch to an older conversation, **Delete conversation** (the book content stays unchanged),
- **Agent plans** (⌥⌘P): proposals and older plans of all conversations, see Plans below,
- **Floating window / docked panel**: the chat as a separate window you move by its header and resize by its edges,
- **Minimize chat**: the floating chat becomes a round bubble.

Under the header are two tabs: **Agent** (the conversation) and **Materials** (the materials of the book you attach to a message).

Write what the agent should do and press Enter (Shift+Enter is a new line). For example:

- *“Write the chapter Security from the attached presentation.”*
- *“Review the language of the page Microservices.”*
- *“Propose the structure of the book from the materials.”*

The agent knows which page you have open, so “this page” is enough. It writes in the [editing language](09-translation.md); a book in several languages gets its book texts (name, description, intro, About, logo) in all of its languages.

At the end of an answer the agent suggests the **next step**: it appears greyed out in the empty message field. **Tab** or **→** puts it into the field to edit or send; type something else and it is not used.

While it works, the chat shows what the agent is doing (*Reading a page*, *Updating a section*, *Drawing a diagram*, *Searching the uu5 component catalogue*…). **Stop** interrupts it. The tree and the open page reload by themselves after the agent's changes.

**You can send another message while it works.** Write it and press **Enter**: it joins the queue above the message field and the agent takes it once it is done with its current work. Messages go one by one in the order you sent them; the pencil puts a waiting message back into the field to edit, the cross removes it. A message does not reach into the work in progress; to make the agent stop at once, use **Stop**. After a stop, after an error, or while a proposed plan or rules wait for you, the queue waits and you start it with **Continue**.

## Modes, Eco and the model

Under the message field are the options of this request:

- **Mode**: **Agent** writes and edits the pages of the book directly; **Plan** proposes the structure and content first and changes nothing until you approve the plan.
- **Eco**: the agent thinks less, changes only what you ask for and answers briefly (saves tokens).
- **Model**: Claude models and, when Codex is installed, its models. The default model is set in [Settings](12-settings-and-updates.md).
- **Effort**: the bars next to the model set how hard the model thinks: **Low**, **Medium**, **High**, **Extra high**, **Max** (only the levels the model has). A higher level tends to be more careful, but slower, and uses more tokens. **Default** leaves the level to the settings of Claude Code or Codex. The choice is remembered for each model; with **Eco** on it is always **Low**. A model without levels shows no bars.
- **Subscription limits**: the ring shows how much of your subscription is used (like `/usage` in Claude Code); click it to see the limit windows and when they reset. Under an answer is a line with the token usage.

When you write in Agent mode that you want a plan, **Do you want a plan first?** appears above the field with a **Switch to Plan** button.

The third mode, for rules, is not switched by hand: it turns on by itself while **Proposed rules** wait in the conversation (from a guide or a sample book, see [Rules and materials](06-rules-and-materials.md)). What you write then changes the proposed rules, not the book.

## Attachments

You can attach to a message:

- **files** (pptx, docx, pdf, md, html, txt): with **Attach files** or by dragging them into the chat. The files are added to the study materials of the book and to the message,
- **study materials**: the **Materials** tab of the chat lists the materials of the book, **Attach** adds one to the message; **Manage materials** opens the Materials tab of the book,
- **a picture** (a screenshot): paste it with ⌘V or drag it in (10 MB at most); the agent looks at it,
- **a link** in the message: for a uuBookKit book, a uuManagementKit document or a uuCourseKit course the app offers the pages to download, downloads them with your sign-in and attaches them as a material; a web page is downloaded with a picture of how it looks,
- **@**: type @ and pick a page of the book, a look template or a material. A page is marked in the text of the message as [#1], [#2]…

You can also **drag a page from the tree of pages into the chat**, and a section from the open page: it is attached to the message as *Part of the project* and you only write what to do with it. Attachments are shown above the message field; the cross removes them.

### Comments for the agent

A page in the tree and a section on a page have a **Comment for the agent** bubble: write what the agent should change there (or click a ready tag such as *Shorten*, *Add an example*, *Inaccurate facts*). The comment is saved and **sent to the agent with your next chat message**. A strip *N comments for the agent · sent with the message* then shows above the message field; when you send without writing anything else, the agent is asked to resolve your comments. A page with a comment has a mark in the tree.

Comments from [Review](08-review.md) sent with **Pass to the agent** are added to the message the same way.

## Plans

In **Plan** mode the agent answers with a plan: a proposed tree of pages (for each, what the plan does with it, the goal of the page, the outline of its sections and its materials), a summary and possibly questions. The plan opens over the whole window:

- **Read**: the tree of pages of the plan. Drag pages with the mouse (to the edge of another page to put it before or after it, to the middle to make it a subpage); the bubble next to a page or section adds a comment for the agent.
- **Edit**: an outline with fields: **Page name**, the goal of the page, sections (one per line), what the plan does with the page (keep, new, modify, delete, move), adding, indenting and removing pages.
- **Summary and questions** are at the top of the plan, above its structure: first the agent's summary (**Edit text**), under it its questions with options (**Other…** for your own answer). **Update plan from answers** sends the answers and the agent revises the plan. The contents on the left jump to both; unanswered questions also show on the **Questions** button in the header.

At the bottom are **Revise** (sends the plan back with your comments and a general note: **Send for revision**), **Discard plan**, **Agent's proposal** (drops your edits) and **Carry out plan**, after edits **Carry out edited plan**. The agent then carries the plan out in Agent mode. Esc or the cross closes the plan. A plan whose carrying out ended with an error or was stopped is *unfinished* and offers **Finish the plan**.

While a plan waits for approval, the header shows **Plan to approve**. All plans of the book from all conversations (*proposal*, *approved, being carried out*, *carried out*, *unfinished*, *superseded*, *discarded*) are under the **Agent plans** button in the chat header: **Waiting for you** at the top, **Plan history** below.

### A proposal into a plan, and a long conversation

- When the agent in Agent mode only proposes changes, **The agent proposed changes** appears above the message field with a **Turn into a plan** button. The proposal becomes a plan to approve, and nothing changes until you approve it.
- When a conversation gets long, the app offers **The conversation is long** with **Continue in a new conversation** (or **Plan in a new conversation**). The agent writes a handover (the goal, what is done, what is left, the decisions) and the new conversation has it in the message field; edit it if you like, and send it. Every step of the agent reads the whole conversation again, so a new one is cheaper and sharper.

## Checks after every request

When the agent finishes, the app checks the pages it changed and sends what it finds back to the agent in the same conversation to fix:

- **the look of the book**: sections against the rules of the look, and the make-up of a page against the other pages of its level ([Look](07-look.md)),
- **the facts of the book**: numbers, versions and limits against the fact register; a new page of text gets its facts recorded ([Review](08-review.md)),
- **pictures, diagrams and tables**: a caption, the source of a picture (a generated picture says so) and a reference such as “figure N” in the text, where the book keeps to it or its rules ask for it,
- **captions**: a number written by hand (“Listing 3:”), a caption of a type the book does not have, and an index that lacks a list of a new type of captions,
- **the languages of the book**: a text of the book or of the logo missing in a language of the book.

Then the agent goes through the changed sections rule by rule and fixes what breaks the rules. In Eco mode this round runs only when the app finds something.

The chat shows a line *Consistency check: … The agent is unifying them now.* What is left after the fix is shown in a line *Left after the check: …* with a pointer to **Look** or **Review → Facts**.

The agent **fixes, it does not discard**: when its own check, a rule of the book or the check of the app finds a mistake, it corrects that place and checks again. When one approach fails twice, it tries another one. It does not take its work out and report that it “did not pass”; if it still cannot get it right, it keeps the best version on the page and says what is left.

## What the agent may do and how to undo it

- The agent changes the book files only through its tools, with the same content checks as the editors. It does not write to uuBookKit: changes are sent when you [publish](11-history-and-publishing.md).
- It records the rules of the book itself, without being asked: rules you state, the general rule behind a correction you make, and conventions its work settles (these end with *(odvozeno)*, or the same word in the language of the book, for you to confirm or correct). At the end of an answer it says which rules it recorded or changed. See [Rules](06-rules-and-materials.md#rules).
- Numbered pictures, diagrams, tables and code samples are numbered by uuBookKit captions, never by hand; for a new kind of numbered content the agent first adds a type of captions ([Look](07-look.md)).
- Under each request that changed something are the links **Changes** (what the request changed, opens [History](11-history-and-publishing.md)) and **Undo** (undoes everything the request changed; the current state is saved as a version first and stays in history). When the items have changed since, undo them in the change history.
