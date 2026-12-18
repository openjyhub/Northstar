# Northstar Privacy Policy

_Last updated: 2026-12-18_

Northstar is a Chrome extension that replaces the new tab page with a workspace for your bookmarks, tech news ("Radar") and a read-later inbox. It is local-first: there is no Northstar account, no Northstar server, and no analytics or tracking.

## What data Northstar handles

| Data | Why | Where it goes |
|---|---|---|
| Bookmarks | Search, organize, health checks, folder suggestions | Stays in your browser. Sent to your AI provider only when you ask AI to organize bookmarks (titles and URLs) |
| Browsing history | Rank frequently used bookmarks and find dormant ones | Read locally only; never stored by Northstar outside your browser and never transmitted |
| Open tabs (title and URL) | Search open tabs from the new tab page; save the current page to the inbox | Stays in your browser |
| Inbox items, settings, topics, sources, caches | Run the extension | Saved in `chrome.storage.local` on your device |
| AI API keys you enter | Call the AI provider you chose | Saved in `chrome.storage.local` on your device; sent only to that provider; excluded from exports by default and never synced |

## Network requests

Northstar makes network requests only in these cases:

1. **News sources you subscribe to** (for example Hacker News, Reddit, GitHub, RSS feeds) — public content is fetched without cookies.
2. **Link checks you start** — Northstar requests your bookmarked URLs to see if they still work. Links that look like sign-out or unsubscribe links are skipped.
3. **AI features, if you enable them** — page text, titles, URLs or bookmark lists are sent directly from your browser to the provider you configured (Anthropic, OpenAI, Google, or any compatible endpoint you enter). Page text is fetched without your cookies before it is sent. The provider's own privacy policy applies to that data. With Chrome's built-in AI, processing happens on your device.
4. **Search suggestions, if you turn them on** — what you type in the search box is sent to the search engine you selected, as on that engine's own home page.
5. **Sync, if you turn it on** — settings, topics and sources are stored in `chrome.storage.sync` and synced by Google through your Chrome account. API keys, inbox and caches are not synced.
6. **When you uninstall** — Chrome opens a short, optional feedback survey. The survey link includes only the extension version and your browser's interface language. Answering is voluntary, and the survey service's privacy policy applies to the answers you submit.

Website access is requested only when a feature needs it, and can be revoked anytime at `chrome://extensions`.

## Sharing and selling

Northstar does not sell, rent or share your data with anyone. The developer never receives your data, apart from the answers you choose to give in the optional uninstall survey. Data is used only to provide the features described above, in line with the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Deleting your data

Remove the extension, or use Settings → Data in Northstar to clear caches. Removing the extension deletes everything Northstar stored in your browser. If sync was on, turn it off before removing the extension, or clear the extension's synced data from your Chrome account.

## Contact

Questions about this policy: open an issue on the project's repository or use the contact address on the Chrome Web Store listing.
