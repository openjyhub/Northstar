# Northstar — 书签与技术雷达

*Your Personal Digital Compass —— 个人数字罗盘*

[English](README.md) | 简体中文

把 Chrome 新标签页变成个人信息工作台。本地优先，没有服务器，可选 AI。

| 模块 | 解决的问题 |
|---|---|
| **首页** | 三种布局（简洁 / 标准 / 全屏）一键切换并记为默认；搜索框回车使用浏览器默认搜索引擎（可换 Google / Bing / 百度 / DuckDuckGo，可开联想词），↑↓ 可选书签、标签页、历史；雷达为杂志式卡片瀑布流，收藏夹以文件夹面板展示 |
| **雷达** | 按关注主题从 HN、Reddit、GitHub、V2EX、DEV、RSS 抓一手信息；跟踪收藏夹里 GitHub 仓库的新版本；每日简报 |
| **收件箱** | 工具栏图标 / `Alt+Shift+S` / 右键 / 粘贴链接即可收下；键盘一条条整理（`1` 存入、`2` 归档、`3` 删除、`→` 跳过） |
| **新收藏** | 记住「上次整理」的时间点，之后新加的书签自动进入待整理：查重、检测链接、AI 建议文件夹；可选自动归位（可撤销）；工具栏徽标显示待整理数 |
| **知识库** | 文件夹浏览与批量操作；体检：失效、需登录、已搬家、重复、推广链接、沉睡、空文件夹；归档；回收站（按原路径恢复） |
| **AI（可选）** | Chrome 内置模型、任意 **Anthropic 格式**接口（Claude、DeepSeek、Kimi、GLM、MiniMax…）或任意 **OpenAI 格式**接口（OpenAI、Gemini、OpenRouter、Groq、Ollama、LM Studio…）：网页摘要、每日简报、书签自动归类。选择服务即自动填写接口地址，可自定义提示词 |

**开箱即用**：界面跟随浏览器语言（English、简体中文、繁體中文、日本語、한국어、Español、Português、Deutsch、Français），搜索使用浏览器默认引擎，时钟跟随地区，自动勾选本地区的信息源包；跳过引导后首页也能一键开启雷达。

**进阶玩法**（设置 → 高级 / 数据）：OPML 导入导出、主题与信息源包分享、单个信息源的包含/排除正则与最低热度、可改键的列表快捷键、主题色、紧凑密度、自定义 CSS、通过 Chrome 账号跨设备同步（API Key 永不同步）。

第一次使用？请看[使用手册](docs/guide.zh-CN.md)。

## 键盘快捷键

按 `?` 随时查看。`Alt+1…5` 切换页面；列表里 `j/k` 上下移动、`Enter` 打开、`x` 选中、`p` 置顶、`e` 编辑、`m` 移动、`a` 归档、`#` 删除；整理模式 `1/2/3` 存入/归档/删除、`K` 保留、`→` 跳过。

## 设为浏览器首页

新标签页装好即生效。若希望启动浏览器和点「主页」按钮也打开 Northstar：设置 → 常规 → 设为浏览器首页，按两步指引操作（启动时「打开新标签页」、主页按钮选「新标签页」）。

## 安装

从 [Chrome 应用商店](https://chromewebstore.google.com/detail/mcmodfaliemeeamaagejjnfnnnjochbd) 安装，然后打开新标签页；Chrome 询问是否保留更改时，选择保留。

### 开发版

```bash
npm install
npm run build        # 产物在 dist/
npm test             # 单元测试
npm run smoke        # 在真实 Chrome 中打开每个页面（需先构建）
```

1. 打开 `chrome://extensions`，开启右上角「开发者模式」
2. 「加载已解压的扩展程序」→ 选择 `dist` 目录
3. 打开新标签页，Chrome 会询问是否保留更改 → 选择保留

开发时可用 `npm run dev`（监听构建），改完在扩展页点刷新。

## 发布

```bash
npm run zip          # 生成 release/northstar-<version>.zip，上传 Chrome Web Store
```

推送版本标签后，会自动打包、创建 GitHub Release 并提交到 Chrome 应用商店，详见 [docs/releasing.md](docs/releasing.md)（英文）。

## 权限说明

| 权限 | 用途 |
|---|---|
| `bookmarks` | 读取、整理收藏夹 |
| `history` | 本机计算「常用」与「沉睡」，从不上传 |
| `storage` / `unlimitedStorage` | 保存设置、收件箱、雷达缓存、链接检测结果 |
| `favicon` | 显示网站图标 |
| `search` | 搜索框回车时使用用户的默认搜索引擎 |
| `alarms` | 后台定时刷新雷达 |
| `contextMenus` / `tabs` | 右键和快捷键「存入收件箱」，搜索已打开的标签页 |
| 可选：网站访问 | 仅在用户订阅信息源、检测链接或读取网页做摘要时按需申请 |

## 架构

```
src/
  background.ts          Service Worker：定时抓取、右键/快捷键/工具栏存入收件箱
  lib/
    storage.ts           chrome.storage.local 的类型化封装 + Preact 订阅 hook（跨页面实时同步）
    bookmarks.ts         书签树、历史、回收站、归档、导出 HTML
    checker.ts           链接检测（HEAD→GET，识别 404/跳转/登录墙/跳回首页/内网）
    health.ts            体检规则
    organize.ts          增量整理：上次整理之后的新书签 → 查重 / 检测 / AI 建议 / 自动归位
    interests.ts         从书签推断兴趣主题、提取 GitHub 仓库
    feeds/               信息源适配器（一个文件即可新增）、RSS 解析、打分合并引擎、预设包
    ai/                  Chrome 内置模型 / Claude / OpenAI 兼容
  newtab/                Preact UI（首页、雷达、收件箱、知识库、设置、引导）
  i18n/                  中英双语
```

**新增信息源**：在 `src/lib/feeds/adapters.ts` 实现 `Adapter`（`origins()` 声明需要的站点权限，`fetch()` 返回条目），再注册到 `ADAPTERS`。

**打分**：标题命中主题 +12，摘要命中 +6，热度取对数，多个源同时出现额外加分；展示时按约 36 小时半衰衰减。

## 翻译

界面文字直接写成 `t('中文', 'English')`；其他语言在 `public/i18n/<locale>.json`，以英文原文为键。

```bash
npm run i18n:extract   # 更新 i18n/strings.json（全部字符串，英文 → 中文）
npm run i18n:check     # 各语言缺失与占位符不一致（npm run zip 也会检查）
node scripts/i18n.mjs missing ja   # 生成 i18n/missing-ja.json，只含待翻译的部分
```

商店名称与简介的各语言版本在 `public/_locales/<locale>/messages.json`。

## 隐私

见 [PRIVACY.md](PRIVACY.md)（英文）。

## 路线图

见 [docs/ROADMAP.md](docs/ROADMAP.md)（英文）。欢迎通过 [功能建议](https://github.com/openjyhub/northstar/issues/new/choose) 提出想法。

## 许可证

源代码采用 [MIT](LICENSE) 协议。Northstar 名称、Logo 和图标不在 MIT 授权范围内，衍生版本请使用自己的名称和图标，详见 [TRADEMARKS.md](TRADEMARKS.md)。

安全问题请见 [SECURITY.md](SECURITY.md)，参与贡献请见 [CONTRIBUTING.md](CONTRIBUTING.md)。
