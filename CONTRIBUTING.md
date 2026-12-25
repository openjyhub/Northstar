# Contributing

Thanks for helping improve Northstar.

## Issues

Use the issue forms: **Bug report**, **Feature request**, **Feed source** or **Translation**. Security problems go to a private advisory (see [SECURITY.md](SECURITY.md)), never a public issue.

- Search existing issues first.
- Never include API keys, bookmarks, browsing history or private URLs.
- New issues get `needs-triage`. After review they become `confirmed`, `needs-info` (closed after 14 days without a reply), `duplicate` or `wontfix`.

Labels are defined in `.github/labels.json`. To create them in a new repository:

```bash
node -e "for (const l of require('./.github/labels.json')) console.log(['label','create',l.name,'--color',l.color,'--description',l.description,'--force'].map(a=>JSON.stringify(a)).join(' '))" | xargs -L1 gh
```

## Development

```bash
npm ci
npm run dev      # rebuilds dist/ on change; load dist/ via chrome://extensions → Load unpacked
npm run build    # type-check and production build
npm test         # unit tests (Vitest)
npm run smoke    # load dist/ in Chrome and open every page
```

Requires Node.js 20 or later.

## Before you open a pull request

- `npm test`, `npm run build`, `npm run smoke` and `npm run i18n:check` pass. Add or update tests in `tests/` for logic changes.
- Code comments and identifiers are in English.
- No API keys, personal data or real bookmarks in code, tests, screenshots or fixtures.
- New permissions in `public/manifest.json` are explained in the pull request and reflected in `PRIVACY.md`.

## Translations

UI strings are written inline as `t('中文', 'English')`. Other languages live in `public/i18n/<locale>.json`, keyed by the English text.

```bash
npm run i18n:extract              # refresh i18n/strings.json
node scripts/i18n.mjs missing ja  # list strings still missing for a locale
npm run i18n:check                # verify every locale
```

Store listing texts are in `public/_locales/<locale>/messages.json` (the description is limited to 132 characters).
