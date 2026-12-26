// Project-level settings that forks are expected to change.

/** Public source repository, linked from Settings → About. */
export const REPO_URL = 'https://github.com/openjyhub/northstar';

/** Chrome Web Store review page, offered once after the first bulk cleanup. Leave empty to never ask. */
export const STORE_REVIEW_URL = 'https://chromewebstore.google.com/detail/mcmodfaliemeeamaagejjnfnnnjochbd/reviews';

/**
 * Page opened after the extension is uninstalled (a short "why did you leave?" survey), chosen by the
 * browser UI language: a key matches the language prefix (zh-CN, zh-TW → zh), otherwise `default`.
 * Leave a value empty to open nothing. Only the extension version and the UI language are appended
 * as query parameters (v, lang); nothing else is sent.
 */
export const UNINSTALL_SURVEY_URLS: Record<string, string> = {
  default: 'https://tally.so/r/jeMvb6',
  zh: 'https://tally.so/r/zEzLj1',
};
