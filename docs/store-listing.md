# Chrome Web Store listing

Copy-ready text for the developer dashboard. Assets: `npm run zip` (package) and `npm run screenshots` (screenshots); promo tiles are in `release/store/`.

## Store listing tab

**Name** (from `_locales`): Northstar — Bookmarks & Tech Radar

**Summary** (from `_locales`, max 132): Local-first new tab: search and clean up bookmarks, follow the tech news you care about, triage a read-later inbox. Optional AI.

**Category:** Productivity → Workflow & Planning

**Language:** English (add Chinese (Simplified) as a localized listing)

**Description (English):**

```
Northstar turns every new tab into a calm, personal workspace.

LIBRARY — your bookmarks, finally under control
• Instant search across bookmarks, open tabs and history
• Health check: find dead links, duplicates, redirects and affiliate links
• Dormant bookmarks you never open, empty folders, and a safe trash with undo
• Suggested folders for new bookmarks

RADAR — the tech news you actually care about
• Pick topics (AI, LLMs, security, frontend, cloud ...) and get a ranked feed
• 80+ built-in sources: Hacker News, GitHub, arXiv, RSS feeds and regional packs
• Security news on the home page: vulnerabilities, ransomware and breaches at a glance
• Add any RSS/Atom feed, import or export OPML

INBOX — capture now, decide later
• Save any page with one click, a shortcut or the right-click menu
• Triage one item at a time: file it, archive it or delete it

OPTIONAL AI — bring your own
• Works with OpenAI- and Anthropic-compatible APIs, or local models (Ollama, LM Studio)
• Summaries, a daily briefing by topic, and help organizing bookmarks
• Off by default; nothing is sent anywhere until you add a key

PRIVATE BY DESIGN
• No account, no Northstar server, no analytics or tracking
• Your data stays in your browser; website access is asked only when a feature needs it
• Open source (MIT)

Available in English, 简体中文, 繁體中文, 日本語, 한국어, Español, Português, Deutsch and Français.
```

**Description (简体中文，本地化商店页):**

```
Northstar 把每一个新标签页变成安静、属于你自己的工作台。

知识库：收藏夹终于井井有条
• 秒搜书签、已打开的标签页和浏览历史
• 体检：找出失效链接、重复书签、跳转和推广链接
• 找出从不打开的沉睡书签和空文件夹，回收站可随时撤销
• 新收藏自动推荐文件夹

雷达：只看你关心的技术资讯
• 选择主题（AI、大模型、安全、前端、云原生……），按相关度排序
• 内置 80 多个信息源：Hacker News、GitHub、arXiv、RSS 以及各地区信息源包
• 首页安全动态：漏洞、勒索、数据泄露一目了然
• 可添加任意 RSS/Atom 源，支持 OPML 导入导出

收件箱：先收下，再处理
• 一键、快捷键或右键菜单保存任意网页
• 一次处理一条：归档、存入收藏夹或删除

可选 AI：自带模型
• 支持 OpenAI 与 Anthropic 兼容接口，以及本地模型（Ollama、LM Studio）
• 摘要、按主题的每日简报、辅助整理收藏夹
• 默认关闭；不填密钥就不会发送任何内容

隐私优先
• 无需账号，没有 Northstar 服务器，不做统计和跟踪
• 数据保存在你的浏览器里；只在功能需要时才申请网站访问权限
• 开源（MIT）
```

**Graphics:** icon `release/store/icon-128.png`; screenshots `release/store/1-home.png` … `5-home-dark.png` (1280×800); small promo tile `promo-small-440x280.png`; marquee `promo-marquee-1400x560.png` (optional).

## Privacy practices tab

**Single purpose:**

```
Northstar replaces the new tab page with a personal workspace for managing bookmarks, following tech news the user subscribes to, and saving pages to read later.
```

**Permission justifications:**

| Permission | Justification |
|---|---|
| bookmarks | Core feature: search, organize and health-check the user's bookmarks, move or delete them on request, and suggest folders for new bookmarks. |
| history | Rank frequently used bookmarks and show dormant ones that have not been visited for a long time. History is read locally and never transmitted. |
| tabs | Search open tabs from the new tab page and save the current page (title and URL) to the read-later inbox. |
| storage | Save settings, subscribed sources, the inbox and cached news items locally. |
| unlimitedStorage | Cached news items and link-check results for large bookmark collections can exceed the default storage quota. |
| favicon | Show site icons next to bookmarks and news items without requesting the sites. |
| search | Run web searches from the new tab search box with the user's default search engine. |
| alarms | Refresh subscribed news feeds periodically in the background. |
| contextMenus | Add "Save page / link to Northstar inbox" to the right-click menu. |
| Host permissions (optional, http/https) | Requested at runtime only when the user subscribes to a news source, starts a bookmark link check, or enables an AI provider, and only for those sites. Used to fetch public feeds, check whether bookmarked links still work, and call the AI endpoint the user configured. |

**Remote code:** No, I am not using remote code. (All JavaScript is in the package. AI responses are displayed as text, never executed.)

**Data usage — collected data types:** tick **Website content** (only when the user turns on AI: page text, titles and URLs are sent to the AI provider the user configured). Everything else stays on the device and is not collected.

Certify all three: not sold to third parties; not used for unrelated purposes; not used for creditworthiness or lending.

**Privacy policy URL:** https://github.com/openjyhub/northstar/blob/main/PRIVACY.md
