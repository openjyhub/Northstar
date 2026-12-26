# Northstar user guide

English | [简体中文](guide.zh-CN.md)

Northstar replaces Chrome's new tab page with a workspace for your bookmarks, tech news and read-later list. There is no account, and your data stays in your browser. A short version of this guide is in the extension under **Settings → Privacy & help**.

## Get started

1. Install Northstar from the [Chrome Web Store](https://chromewebstore.google.com/detail/mcmodfaliemeeamaagejjnfnnnjochbd) and open a new tab. If Chrome asks whether to keep the change, choose to keep it.
2. Follow the short setup: pick the role closest to you to get matching topics and sources, adjust them, and decide whether to use AI. Everything can be changed later in Settings.
3. Allow access to the source sites when Chrome asks. Radar cannot fetch news without it.

If you skipped setup, use **Turn on Radar** on the home page, or **Settings → Data → Run setup again**.

## Home

- **Search**: type anywhere on the page. Enter searches the web with your browser's default engine; `↑` `↓` select matching bookmarks, open tabs and history. You can choose another engine in **Settings → General**.
- **Layouts**: switch between minimal, standard and full at the top right.
- **Focus mode**: the button at the right of the top bar hides Radar and security news on the home page. Click it again to bring them back.
- **Startup and Home button**: to see Northstar there too, follow **Settings → General → Use as your browser home page**.

## Radar

Radar collects items from the sources you subscribe to and ranks them by your topics.

- **Topics** (**Settings → Topics**): each topic is a list of keywords. Add your own, or mute words you never want to see.
- **Sources** (**Settings → Sources**): add a ready-made pack, a single source, or any RSS/Atom feed. You can also follow releases of the GitHub repositories in your bookmarks, and import or export OPML.
- **Same story, several sources**: reports of one event are shown once. Click **+3 more reports** to see the others.
- **Daily limit** (**Settings → General**): pick 10 to 50 top stories a day for **For you**. The selection stays the same all day, so you can finish it; everything else is still under **All**.
- **Relevant only** hides items that match none of your topics.
- **Daily briefing** summarizes the best items. It needs AI.

Radar refreshes every 60 minutes in the background and keeps items for 14 days. Both can be changed in **Settings → General**.

## Inbox

Save a page now and decide later. There are four ways to save:

- click the Northstar toolbar icon
- press `Alt+Shift+S`
- right-click a page or a link
- paste a URL on the new tab page

**Start triage** shows one item at a time: `1` file, `2` archive, `3` delete, `K` keep, `→` skip, `O` open.

Bookmarks you add in Chrome also appear here for review. By default Northstar only makes suggestions: it finds duplicates, checks the link and, with AI, proposes a folder. The number on the toolbar icon shows how many are waiting. To file them automatically or turn this off, use **Settings → General → Organize new bookmarks**.

## Library

- **Browse** shows your Chrome bookmarks by folder. Tick several for bulk actions.
- **Health check** finds dead links, moved pages, duplicates, affiliate links, bookmarks you no longer open and empty folders. Nothing changes until you choose an action.
- **Trash** keeps bookmarks you delete in Northstar and restores them to their original folder. Bookmarks deleted in Chrome's own bookmark manager are not kept there.

Before a big cleanup, export a backup in **Settings → Data → Back up bookmarks**.

## AI (optional)

AI adds page summaries, the daily briefing and folder suggestions. Choose a service in **Settings → AI**:

- **Chrome built-in AI**: free and on your device; needs a recent Chrome and supported hardware
- **Anthropic-format API**: Claude, DeepSeek, Kimi, GLM and others
- **OpenAI-format API**: OpenAI, Gemini, OpenRouter, Ollama and others

With the two API options, page text, titles or bookmark lists go directly from your browser to the service you chose, and that service may charge you. API keys stay on your device unless you choose **Export with API keys**.

## Keyboard shortcuts

Press `?` to see all of them. `Alt+1` to `Alt+5` switch pages. Single-key list actions can be changed in **Settings → Advanced**.

## Common questions

**Why does Northstar ask for access to websites?**
Chrome requires your permission before an extension can read a site. Northstar asks only to fetch your sources, check links, summarize a page, contact your AI service or get search suggestions. You can revoke access at `chrome://extensions`.

**Why is Radar empty?**
Refresh on the Radar page and allow access if asked. If it is still empty, turn off **Relevant only**, or add topics and sources in Settings. A source marked **Error** in **Settings → Sources** could not be fetched.

**How do I change the language?**
Use the first option in **Settings → General**. By default Northstar follows your browser language and uses English if that language is not available. News items stay in the language of their source.

**How do I hide or show Chinese sources?**
They are off by default unless your language is Chinese. Add or remove them in **Settings → Sources**; they are marked "(Chinese)".

**How do I use Northstar on another computer?**
Turn on **Settings → Data → Sync across devices** to sync settings, topics and sources through your Chrome account. To move the inbox too, export the configuration and import it on the other computer.

**How do I get the original new tab page back?**
Turn off or remove Northstar at `chrome://extensions`. Your Chrome bookmarks stay. Removing it erases its settings, inbox and trash, so first export the configuration in **Settings → Data** and restore any bookmarks you need from the trash.

## More help

[Report a problem or suggest an idea](https://github.com/openjyhub/northstar/issues/new/choose) · [Privacy policy](../PRIVACY.md)
