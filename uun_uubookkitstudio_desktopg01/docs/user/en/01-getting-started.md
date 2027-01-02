# 1. Getting started

## What you need

- A **Mac** (the supported build is for macOS; Windows and Linux builds exist too but are not verified).
- **Claude Code** and a Claude account, or **Codex** and a ChatGPT account. The app has no agent of its own: it drives *your* Claude Code or Codex and uses your subscription. Without an agent the app still works; only what needs the agent is hidden.
- **Plugins** for the agent: `uu5bricks` (required; book content is uu5string with uu5 Bricks) and, from the `uu-business-products-mp` marketplace, `uubookkit` (required; content and attachments of uuBookKit books). Recommended are `uu5-development` and, from the same marketplace, `uu-uubml-diagram` and `uumanagementkit` (uuBml diagrams and reading uuManagementKit documents). Installing the plugins needs access to uuCodebase over SSH.
- A **Plus4U account** with access to the book in uuBookKit (downloading and publishing the book, materials from Plus4U). What you may do in the book is set by your roles in uuBookKit (see [The book screen](03-book-screen.md)).
- Optionally an **API key of OpenAI or Google (Gemini)** for picture generation (see [Settings and updates](12-settings-and-updates.md)).

## Install

1. Download `uuBookKit-Studio-<version>-arm64.dmg` from the [latest release](https://github.com/UnicornUniversity/uun_uubookkitstudio/releases/latest) and drag **uuBookKit Studio** to **Applications**.
2. The builds are **not notarized by Apple**, so macOS blocks a downloaded copy. Once, open **Terminal** and run:

   ```bash
   xattr -dr com.apple.quarantine "/Applications/uuBookKit Studio.app"
   ```

3. Open the app from Applications.

Later updates install themselves from inside the app (see [Settings and updates](12-settings-and-updates.md)) and need no such step.

## First start

After the start you see the **Books** overview (empty for now). Before you begin, check the agent:

1. Open **Settings…** (⌘,) and in **AI agents**, next to **Claude Code and plugins**, click **Open**.
2. The dialog shows whether Claude Code is installed and signed in and which plugins are missing:
   - not installed: the dialog shows the install command (`curl -fsSL https://claude.ai/install.sh | bash`); restart the app after installing,
   - not signed in: **Sign in** opens the sign-in in the browser,
   - plugins missing: **Install plugins**.
3. **Check for updates** finds newer plugin versions and **Update** installs them. Plugins are never updated silently.

If you also use Codex, the same dialog is under **Codex and plugins**; **Install / update plugins** installs the same plugins into Codex. Codex signs in with `codex login` in Terminal.

## Signing in to Plus4U

The **account button** is in the top right corner. Signed out it shows a person icon; a click (**Sign in to Plus4U**) signs you in. Signed in it shows the photo or initials, and its menu shows the name, the uuIdentity and **Sign out of Plus4U**. When the sign-in expires (for example after the computer slept), the button says so and one click signs you in again.

The sign-in opens in your **web browser**. If you are already signed in to Plus4U there, it passes without typing and the browser only shows *Signed in to Plus4U*; you can close that tab. Otherwise sign in in the browser (confirm MFA if you have it on); the app then goes on by itself. Meanwhile a strip at the top of the app says the sign-in waits in the browser: **Open again** opens the page again (if you closed the tab), **Cancel** ends it. Once signed in, the app renews the sign-in by itself. Signing out of the app does not sign you out of Plus4U in the browser.

Without signing in you can work offline with a book already downloaded; downloading and publishing need the sign-in.

Videos from the uuMediaStreaming service need their own sign-in. The app asks for it by itself when a video is first shown (in the browser it usually passes without typing). If you cancel it, the button **Sign in and show the video** stays above the video.

## Next steps

1. [Add a book](02-linking-books.md) from uuBookKit; it is downloaded right away.
2. Look around the [book screen](03-book-screen.md).
3. Tell the agent what to do ([Agent](05-agent.md)), or edit yourself ([Editing content](04-editing-content.md)).

On the first start the **welcome tour** opens by itself: a few cards about what the app does (the book on your computer, the tree and the content, the agent, the look, the review, translation, working with colleagues). → and ← move, **Skip** or Esc closes it. Run it again at any time from **Help → Welcome Tour…**. When a new version of the app adds cards to the tour, it opens by itself once more.

## The guide in the app

Open this guide with **Help → User Guide…** (⇧⌘/). On the left are the chapters (the open one lists its sections) and the **Search the guide** field (⌘F jumps to it): type a few words and the sections that contain them are listed; Enter opens the first one with the words marked. Links between chapters open in the same window and **←** goes back. **Esc** in the search field clears it, otherwise it closes the guide.

On a Mac you can also search the guide from the search field of the **Help** menu: the section you pick opens right in the guide.
