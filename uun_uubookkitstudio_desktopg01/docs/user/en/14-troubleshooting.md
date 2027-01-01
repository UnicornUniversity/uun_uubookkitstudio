# 14. Troubleshooting

## The app does not open

macOS says the app is damaged or from an unidentified developer. The builds are not notarized; run once in Terminal:

```bash
xattr -dr com.apple.quarantine "/Applications/uuBookKit Studio.app"
```

## The agent is missing, does not answer or reports an error

- The **Agent** button is disabled with the hint *No agent available*: neither Claude Code nor Codex is installed and signed in. Open **Settings… → Claude Code and plugins → Open** and check that Claude Code is installed and signed in. **Check again** refreshes the state.
- You don't see the agent at all: in uuBookKit you have only the reviewer or reader role in the book. A reviewer goes through the book and comments on it, a reader sees it only in the preview. Editing, the agent and publishing are for authors (Authorities, Executives).
- Install missing plugins (**uubookkit** and **uu5bricks** are required) with **Install plugins**. Installing from uuCodebase needs SSH access; if it fails, go through **Access to uuCodebase** in the same dialog – it shows which step is missing (git, the SSH key, the server verified, access to the repository) and what to do. See [Settings and updates](12-settings-and-updates.md#settings).
- A used-up subscription shows in the **Subscription limits** ring in the chat; try another model or wait until the limit resets.
- For Codex, sign in with `codex login` in Terminal.
- The agent is stuck: **Stop** and try again, possibly in a **New conversation**. Long conversations cost more and the app itself offers to go on in a new one; **Eco** saves tokens.
- After an update the agent does not do what the release notes describe: restart the app and start a **New conversation** ([Updates](12-settings-and-updates.md#updates)).

## Plus4U

- The account button says the Plus4U sign-in expired: click it and sign in again.
- **Download**, **Download book** and **Publish** are disabled: you are not signed in to Plus4U.
- The name of the book is not loaded when adding it (*its name loads after signing in*): sign in, or type it yourself in **Name in the studio**.
- The address is refused (*Not an address of a uuBookKit book.*): paste the address of a uuBookKit book or of any of its pages, copied from the browser.

## The book is linked already

When adding a book, the dialog says *The book is linked already as “…”* and **Add and download** is disabled. One uuBookKit book may have only one project in the studio; otherwise two projects would publish over each other. Open the existing project from the list of books (or **File → Open Book**). To start over, remove the linked book first; its folder goes to the trash and nothing changes in uuBookKit.

## A section cannot be shown in the editor

The editor says *The editor could not render the section* at a section, or shows *[…: cannot be shown, edit it in Source]* in place of a component. Older books often mix old and new components, and the editor cannot draw some of them. Click **Edit in Source** and edit the uu5string of the section directly, or ask the agent. The other sections of the page keep working. See [Editing content](04-editing-content.md).

## Changes disappeared after a download

A download from uuBookKit overwrites the working state of the book; it does not merge changes. Local changes are in the **Before download** version: find it on the **History** tab under **Versions** and **Restore this version**, or undo single changes. See [History, sharing and publishing](11-history-and-publishing.md).

## A change cannot be undone

⌘Z undoes your changes in the open book. When it can't, open **History**: each change (yours and the agent's) has **Undo this change**, and each version **Restore this version**.

## Publishing

- **Conflict – changed here too**: you and someone in uuBookKit both changed a section, a value or the order of pages. For each conflict choose **Mine** or **From uuBookKit** (or **All mine** / **All from uuBookKit**). Your version is also kept in the *Before publishing* version. Conflicts outside the picked part do not stop the publish and wait.
- **Cannot be published** with the reason *the uu5string has an error the edit added*: fix the section (in **Source** or with the agent) and publish again.
- An item shows *changed in uuBookKit meanwhile — compare again*: someone changed it during the publish. Click **Check again**, resolve the conflict and publish.
- *someone else holds the lock*: someone is editing the section in uuBookKit right now. Wait until they release it and publish again.
- What failed stays among the unpublished changes: **Check again** and publish. The state before publishing is kept in versions.
- *The studio does not know the base (downloaded by an older version)*: download the book again (**Download**); check first that your changes stay in the **Before download** version.
- *The shared data was not uploaded*: the book has newer shared data from another author. See [History, sharing and publishing](11-history-and-publishing.md).

## Materials

- A material from a link is out of date or incomplete: click **Download again** at the material on the **Materials** tab.
- A file (pdf, pptx, docx) does not show its pictures: click **Load again** at the material.
- The agent does not see a chart or a picture of a presentation or a document (*not shown*): save the file as PDF in PowerPoint or Word and add it to the materials. See [Pictures and diagrams of materials](06-rules-and-materials.md).

## Image generation

- *On, but the key is still missing*: enter an API key of the service you picked (OpenAI or Google) in **Settings… → Picture generation**.
- OpenAI or Google reports that the model does not exist: your key has no access to it. Pick another one, or **Another model** and type its name.
- *This computer cannot encrypt the key*: set the `OPENAI_API_KEY` (OpenAI) or `GEMINI_API_KEY` (Google) environment variable and restart the app.
- *Google limit or credit reached*: Google has no free tier for images. Turn on billing of the account in Google AI Studio.
- *cannot draw a transparent background* or *cannot change only a part of a picture*: the Google model you picked cannot do it. Pick `gemini-nano-banana-3`.

## Updates

*The app can’t update itself here*: it runs outside Applications or can’t write there. Move it to Applications. New versions are also on the [releases page](https://github.com/UnicornUniversity/uun_uubookkitstudio/releases/latest).

## Where the data is

- Books: `~/Documents/uuBookKit Studio/<book>` (**File → Show the Book in Finder**; the folder of all books with **File → Show the Books Folder in Finder**).
- Rules of the book: `rules.md` in the book folder. Rules for all books: `GLOBAL_RULES.md` in the books folder.
- Conversations, history, versions and checks of the book: the hidden `.studio` folder in the book folder.
