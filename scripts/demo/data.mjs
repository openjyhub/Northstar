// Fixed demo data for store screenshots and manual regression checks.
// Everything here is fictional: sources, headlines and CVE numbers are made up and use reserved
// example domains, so screenshots never show anyone's real bookmarks or real news.

const H = 36e5;
const D = 24 * H;

/** Bookmarks: [folder, [[title, url], ...]] under the bookmarks bar, plus a few loose ones */
export const BOOKMARKS = [
  ['Old projects', [
    ['Team wiki: onboarding checklist', 'https://wiki.example.com/onboarding'],
    ['Conference 2021: all talks', 'https://conf2021.example.org/talks'],
    ['Icon set (free download)', 'https://icons.example.net/free'],
    ['CSS grid generator', 'https://tools.example.org/css-grid'],
    ['Release checklist template', 'https://example.net/templates/release'],
    ['Beta dashboard', 'https://beta.example.com/dashboard'],
    ['Weekend hackathon notes', 'https://notes.example.org/hackathon'],
    ['API playground (old)', 'http://api.example.net/playground'],
    ['Style guide v1', 'http://design.example.com/v1'],
  ]],
  ['Dev', [
    ['MDN Web Docs', 'https://developer.mozilla.org/'],
    ['TypeScript Handbook', 'https://www.typescriptlang.org/docs/'],
    ['Vite', 'https://vite.dev/'],
    ['Preact', 'https://preactjs.com/'],
    ['Go by Example', 'https://gobyexample.com/'],
    ['Python docs', 'https://docs.python.org/3/'],
    ['Can I use', 'https://caniuse.com/'],
    ['regex101', 'https://regex101.com/'],
  ]],
  ['AI', [
    ['Hugging Face', 'https://huggingface.co/'],
    ['arXiv cs.AI', 'https://arxiv.org/list/cs.AI/recent'],
    ['Ollama', 'https://ollama.com/'],
    ['Model Context Protocol', 'https://modelcontextprotocol.io/'],
    ['Papers with Code', 'https://paperswithcode.com/'],
    ['Prompt patterns (notes)', 'https://example.com/notes/prompt-patterns'],
  ]],
  ['Cloud', [
    ['Kubernetes docs', 'https://kubernetes.io/docs/home/'],
    ['Docker docs', 'https://docs.docker.com/'],
    ['OpenTelemetry', 'https://opentelemetry.io/docs/'],
    ['PostgreSQL docs', 'https://www.postgresql.org/docs/'],
    ['Old wiki (moved)', 'http://wiki.example.org/start'],
  ]],
  ['Design', [
    ['Figma', 'https://www.figma.com/'],
    ['Refactoring UI notes', 'https://example.com/notes/refactoring-ui'],
    ['Color palette tool', 'https://example.net/palette'],
  ]],
  ['Read later', [
    ['Building local-first apps', 'https://example.com/blog/local-first'],
    ['A gentle intro to vector search', 'https://example.org/posts/vector-search'],
    ['Designing calm software', 'https://example.net/essays/calm-software'],
    ['MDN Web Docs', 'https://developer.mozilla.org/'],
  ]],
];
export const LOOSE_BOOKMARKS = [
  ['Dead project page', 'https://gone.example.com/project'],
  ['Prompt patterns (notes)', 'https://example.com/notes/prompt-patterns'],
  ['Building local-first apps', 'https://example.com/blog/local-first'],
  ['GitHub', 'https://github.com/'],
  ['Stack Overflow', 'https://stackoverflow.com/'],
];

/** Link-check results so the health view has something to show */
export function linkStatus(now) {
  const checkedAt = now - 2 * H;
  const all = [...BOOKMARKS.flatMap(([, items]) => items), ...LOOSE_BOOKMARKS].map(([, url]) => [url, { status: 'ok', code: 200, checkedAt }]);
  const dead = ['https://gone.example.com/project', 'https://wiki.example.com/onboarding', 'https://conf2021.example.org/talks', 'https://icons.example.net/free', 'https://tools.example.org/css-grid', 'https://beta.example.com/dashboard', 'https://notes.example.org/hackathon'];
  const moved = [['http://wiki.example.org/start', 'https://docs.example.org/'], ['http://api.example.net/playground', 'https://api.example.net/playground'], ['http://design.example.com/v1', 'https://design.example.com/']];
  return {
    ...Object.fromEntries(all),
    ...Object.fromEntries(dead.map(url => [url, { status: 'dead', code: 404, checkedAt }])),
    ...Object.fromEntries(moved.map(([url, finalUrl]) => [url, { status: 'redirect', code: 301, finalUrl, checkedAt }])),
  };
}

const TOPICS = [
  { id: 'ai-general', name: 'AI (general)', keywords: ['ai', 'genai', 'artificial intelligence'], enabled: true },
  { id: 'llm', name: 'LLM', keywords: ['llm', 'model', 'transformer'], enabled: true },
  { id: 'ai-coding', name: 'AI coding', keywords: ['ai coding', 'code generation', 'copilot'], enabled: true },
  { id: 'security', name: 'Security', keywords: ['security', 'vulnerability', 'cve', 'ransomware'], enabled: true },
  { id: 'frontend', name: 'Frontend', keywords: ['react', 'css', 'vite', 'frontend'], enabled: true },
];

const SOURCES = [
  ['demo-dev', 'Dev Digest'],
  ['demo-ai', 'AI Weekly Notes'],
  ['demo-papers', 'Paper Radar'],
  ['demo-sec', 'Security Wire'],
  ['demo-web', 'Frontend Field Notes'],
];
const sources = base => SOURCES.map(([id, name]) => ({ id, type: 'rss', name, enabled: true, params: { url: `${base || 'https://example.com'}/feeds/${id}.xml` }, filter: false }));

// [source, hours ago, title, summary, topics, points, comments]
const ITEMS = [
  ['demo-ai', 1, 'Small open models now match last year’s frontier on coding benchmarks', 'A look at how distillation and better data closed the gap, and what it means for running assistants locally.', ['AI (general)', 'LLM', 'AI coding'], 1240, 312],
  ['demo-papers', 2, 'Long-context retrieval without a vector database', 'The paper compares plain long-context prompting with classic retrieval on 40 real-world tasks.', ['LLM'], 0, 0],
  ['demo-dev', 3, 'Shipping a browser extension in a weekend: lessons learned', 'Manifest V3 service workers, storage quotas and the review process, from first commit to store listing.', ['Frontend'], 486, 97],
  ['demo-ai', 4, 'Evaluating AI agents on real tickets instead of toy tasks', 'Why agent benchmarks drift from production, and a lightweight harness to measure what matters.', ['AI (general)', 'AI coding'], 820, 154],
  ['demo-web', 5, 'CSS anchor positioning is ready for production', 'Tooltips, popovers and menus without JavaScript layout code. Support tables and fallbacks inside.', ['Frontend'], 392, 61],
  ['demo-papers', 6, 'Structured outputs reduce tool-call errors by 70%', 'Constrained decoding against a JSON schema makes multi-step tool use far more reliable.', ['LLM', 'AI coding'], 0, 0],
  ['demo-dev', 8, 'Go 1.27 adds iterator helpers to the standard library', 'New functions in slices and maps make range-over-func code shorter and easier to read.', ['AI coding'], 655, 140],
  ['demo-ai', 10, 'Running a 14B model on a laptop: a practical guide', 'Quantization levels, memory budgets and the tradeoffs between speed and quality.', ['LLM'], 978, 233],
  ['demo-web', 12, 'A faster dev server: what changed in the new bundler', 'Cold starts dropped from seconds to milliseconds. Here is how the module graph is cached.', ['Frontend'], 301, 44],
  ['demo-papers', 14, 'Self-checking code generation with executable specs', 'Models that write tests first and then iterate until they pass produce fewer silent bugs.', ['AI coding', 'LLM'], 0, 0],
  ['demo-sec', 1, 'Critical vulnerability in ExampleCMS allows remote code execution (CVE-2026-90001)', 'Unauthenticated attackers can upload a crafted plugin. A patch is available in version 4.2.3.', ['Security'], 0, 0],
  ['demo-sec', 3, 'Ransomware group claims attack on fictional logistics firm Northwind Freight', 'The group posted sample files on its leak site and set a seven-day deadline.', ['Security'], 0, 0],
  ['demo-sec', 5, 'Zero-day in DemoVPN gateway exploited in the wild', 'Administrators are urged to apply the emergency fix and rotate credentials.', ['Security'], 0, 0],
  ['demo-sec', 9, 'Data breach at example retailer exposes 1.2M customer records', 'Names, emails and order histories were accessed through a misconfigured storage bucket.', ['Security'], 0, 0],
  ['demo-sec', 20, 'New phishing kit targets developer accounts with fake CI alerts', 'Researchers describe a campaign that steals session tokens from code hosting users.', ['Security'], 0, 0],
];

/** base: local server for covers and (empty) feeds, so refreshes succeed without network */
export function storage(now, base) {
  const feedItems = ITEMS.map(([src, ago, title, summary, matched, points, comments], i) => ({
    id: `example.com/demo/${i}`,
    url: `https://example.com/demo/${i}`,
    title, summary,
    publishedAt: now - ago * H,
    fetchedAt: now - ago * H,
    points: points || undefined,
    comments: comments || undefined,
    image: base && i % 3 === 0 ? `${base}/cover-${i}.svg` : undefined,
    sourceIds: [src],
    sourceNames: [SOURCES.find(s => s[0] === src)[1]],
    matched,
    baseScore: 12 * matched.length + (points ? Math.log10(points) * 6 : 0),
  }));
  return {
    settings: { onboarded: true, feedRefreshMin: 0, theme: 'light', lang: 'en', clockFormat: '12h', homeLayout: 'standard' },
    topics: TOPICS,
    sources: sources(base),
    feedItems,
    feedMeta: { lastRefresh: now - 10 * 60e3, errors: {}, running: false },
    feedState: { read: {}, hidden: {} },
    inbox: [
      { id: 'i1', url: 'https://example.com/blog/local-first', title: 'Building local-first apps', addedAt: now - 3 * H, source: 'page' },
      { id: 'i2', url: 'https://example.org/talks/agents-in-production', title: 'Talk: agents in production, one year later', addedAt: now - 6 * H, source: 'link' },
      { id: 'i3', url: 'https://example.net/guides/otel-tracing', title: 'Practical OpenTelemetry tracing for small teams', addedAt: now - 1 * D, source: 'feed' },
      { id: 'i4', url: 'https://example.com/notes/keyboard-first-ui', title: 'Notes on keyboard-first UI design', addedAt: now - 2 * D, source: 'manual' },
    ],
    status: linkStatus(now),
  };
}
