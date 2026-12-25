# Roadmap

Northstar aims to be a calm, local-first new tab: fast to open, quiet by default, and useful for finding things again. This roadmap is a direction, not a promise; priorities follow feedback from issues and the uninstall survey.

Ideas and votes are welcome: open a [feature request](https://github.com/openjyhub/northstar/issues/new/choose) or add a 👍 to an existing one.

## Principles

- **Local-first.** Data stays in the browser. No account, no Northstar server, no analytics or tracking.
- **Less, but better.** Help people read fewer, more relevant items rather than more.
- **Fast.** A new tab opens hundreds of times a day; it must never feel slow.
- **Optional AI.** Every feature works without AI; AI only uses the provider the user configures.

## Done: 0.1.x — stable first release

- [x] Library: search, health check (dead links, duplicates, redirects, affiliate links), dormant bookmarks, safe trash
- [x] Radar: topics, 80+ built-in sources, security news on the home page, OPML
- [x] Inbox: save from any page, triage one item at a time
- [x] Optional AI: OpenAI- and Anthropic-compatible APIs, Chrome built-in AI
- [x] 9 languages, Chrome sync for settings, topics and sources
- [x] End-to-end smoke test in CI (load the extension, open every view, fail on errors)
- [x] Built-in help and user guide
- [x] Automated Chrome Web Store releases from version tags ([docs/releasing.md](releasing.md))

## Now: 0.2 — less noise, more signal

**0.2.0 — a quieter Radar**

- [x] Group reports of the same story across sources in Radar ("+3 more reports")
- [x] Optional daily limit for "For you", so the feed can be finished
- [x] Focus mode: hide Radar and security news with one click

**0.2.1 — security that fits your stack**

- [ ] Security watchlist: list your stack (e.g. nginx, GitLab, Fortinet) and highlight matching vulnerabilities
- [ ] CVE context: CISA KEV (known exploited) and EPSS badges

**0.2.2 — inbox and transparency**

- [ ] Inbox: reminders for items saved but never read, bulk archive, export to Markdown
- [ ] Network activity log in Settings: every outgoing request, its site and purpose

**0.2.3 — learns from you**

- [ ] Learn from what you open: adjust topic and source weight, and show why an item is recommended (optional, resettable, stays on your device)

## Later: 0.3 — find it again

- [ ] Opt-in local full-text index of saved pages and bookmarks
- [ ] Semantic search ("that article about RAG evaluation from last month"), Chrome built-in AI first
- [ ] Tags, notes and collections
- [ ] Side panel: save with a note while reading
- [ ] Customizable home layout (reorder and hide sections)

## Exploring: 0.4+ — work with your tools

- [ ] Send to Obsidian, Notion and Readwise
- [ ] Self-hosted sync for larger data (WebDAV or a private Gist), still without a Northstar server
- [ ] Scheduled backups to a file
- [ ] Community source packs contributed through pull requests
- [ ] Share source packs as links (today: files)
- [ ] Weekly review: what you saved, read and organized this week

## Not planned

- Accounts or a Northstar backend
- Ads, sponsored content or affiliate links
- Usage analytics or tracking
