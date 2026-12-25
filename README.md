# Northstar — Bookmarks & Tech Radar

*Your Personal Digital Compass*

English | [简体中文](README.zh-CN.md)

Turn Chrome's new tab into a personal information workspace. Local-first, no server, AI optional.

| Module | What it does |
|---|---|
| **Home** | Three layouts (minimal / standard / full), switchable in one click and remembered. Enter searches with your browser's default engine (or Google / Bing / Baidu / DuckDuckGo, with optional suggestions); ↑↓ picks bookmarks, open tabs and history. Radar shows as a magazine-style card grid; bookmarks as folder panels |
| **Radar** | First-hand news by the topics you follow, from Hacker News, Reddit, GitHub, V2EX, DEV and any RSS/Atom feed; release tracking for GitHub repos in your bookmarks; a daily briefing |
| **Inbox** | Capture from the toolbar icon, `Alt+Shift+S`, the right-click menu, or by pasting a URL; triage one by one with the keyboard (`1` save, `2` archive, `3` delete, `→` skip) |
| **New bookmarks** | Remembers when you last organized; bookmarks added after that land in a review queue with duplicate detection, link checks and AI folder suggestions. Optional auto-filing (undoable); the toolbar badge shows how many are waiting |
| **Library** | Folder browsing and bulk actions; health check for dead links, login walls, moved pages, duplicates, affiliate links, dormant bookmarks and empty folders; archive; trash (restores to the original path) |
| **AI (optional)** | Chrome built-in model, any **Anthropic-format** API (Claude, DeepSeek, Kimi, GLM, MiniMax…) or any **OpenAI-format** API (OpenAI, Gemini, OpenRouter, Groq, Ollama, LM Studio…): page summaries, daily briefing, bookmark auto-organizing. Pick a service and the endpoint is filled in; custom prompts available |

**Works out of the box**: the UI follows your browser language (English, 简体中文, 繁體中文, 日本語, 한국어, Español, Português, Deutsch, Français), search uses your browser's default engine, the clock follows your region, and regional source packs are preselected. Skipping setup still gives a one-click "Turn on Radar".

**For power users** (Settings → Advanced and Data): OPML import/export, shareable topic & source packs, per-source include/exclude regex and minimum points, remappable list shortcuts, accent color, compact density, custom CSS, cross-device sync through your Chrome account (API keys never sync).

New to Northstar? Read the [user guide](docs/guide.md).

## Keyboard shortcuts

Press `?` anytime to see them. `Alt+1…5` switches views. In lists: `j/k` move, `Enter` open, `x` select, `p` pin, `e` edit, `m` move, `a` archive, `#` delete. In triage: `1/2/3` save/archive/delete, `K` keep, `→` skip.

## Use it as your homepage

The new tab works as soon as the extension is installed. To also open Northstar on startup and from the Home button: Settings → General → Use as your browser home page, then follow the two steps (on startup "Open the New Tab page"; Home button "New Tab page").

## Install

Get Northstar from the [Chrome Web Store](https://chromewebstore.google.com/detail/mcmodfaliemeeamaagejjnfnnnjochbd), then open a new tab. When Chrome asks whether to keep the change, choose Keep.

### Development build

```bash
npm install
npm run build        # output in dist/
npm test             # unit tests
npm run smoke        # open every page in a real Chrome (needs a build)
```

1. Open `chrome://extensions` and turn on "Developer mode" (top right)
2. "Load unpacked" → select the `dist` folder
3. Open a new tab; when Chrome asks whether to keep the change, choose Keep

During development run `npm run dev` (watch build) and click reload on the extensions page after changes.

## Release

```bash
npm run zip          # creates release/northstar-<version>.zip for the Chrome Web Store
```

Pushing a version tag builds the package, creates a GitHub Release and submits it to the Chrome Web Store. See [docs/releasing.md](docs/releasing.md).

## Permissions

| Permission | Why |
|---|---|
| `bookmarks` | Read and organize your bookmarks |
| `history` | Compute "frequently used" and "dormant" locally; never uploaded |
| `storage` / `unlimitedStorage` | Settings, inbox, radar cache, link check results |
| `favicon` | Show site icons |
| `search` | Run searches with your default search engine |
| `alarms` | Refresh the radar in the background |
| `contextMenus` / `tabs` | "Save to inbox" from the right-click menu and shortcut; search open tabs |
| Optional: site access | Requested only when you subscribe to a source, check links, or summarize a page |

## Architecture

```
src/
  background.ts          Service worker: scheduled fetching, save to inbox from menu/shortcut/toolbar
  lib/
    storage.ts           Typed wrapper over chrome.storage.local + Preact hook (live sync across pages)
    bookmarks.ts         Bookmark tree, history, trash, archive, HTML export
    checker.ts           Link checks (HEAD→GET; detects 404, redirects, login walls, bounce-to-home, intranet)
    health.ts            Health check rules
    organize.ts          Incremental organizing: new bookmarks → dedupe / check / AI suggestion / auto-file
    interests.ts         Infer interests from bookmarks, extract GitHub repos
    feeds/               Source adapters (one file adds a source), RSS parser, scoring/merge engine, preset packs
    ai/                  Chrome built-in model / Claude / OpenAI-compatible
  newtab/                Preact UI (home, radar, inbox, library, settings, onboarding)
  i18n/                  Chinese and English
```

**Adding a source**: implement an `Adapter` in `src/lib/feeds/adapters.ts` (`origins()` declares the host permissions it needs, `fetch()` returns items), then register it in `ADAPTERS`.

**Scoring**: a topic match in the title +12, in the summary +6, popularity on a log scale, a bonus when several sources carry the same story; at display time scores decay with a half-life of about 36 hours.

## Translations

UI strings are written inline as `t('中文', 'English')`. Other languages live in `public/i18n/<locale>.json`, keyed by the English text.

```bash
npm run i18n:extract   # refresh i18n/strings.json (all strings, English → Chinese)
npm run i18n:check     # missing keys and placeholder mismatches per locale (also run by npm run zip)
node scripts/i18n.mjs missing ja   # i18n/missing-ja.json: just what needs translating
```

Store listing text per language is in `public/_locales/<locale>/messages.json`.

## Privacy

See [PRIVACY.md](PRIVACY.md).

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md). Suggestions are welcome as [feature requests](https://github.com/openjyhub/northstar/issues/new/choose).

## License

Source code: [MIT](LICENSE). The Northstar name, logo and icons are not covered by the MIT License; forks must use their own name and icon. See [TRADEMARKS.md](TRADEMARKS.md).

Security issues: see [SECURITY.md](SECURITY.md). Contributions: see [CONTRIBUTING.md](CONTRIBUTING.md).
