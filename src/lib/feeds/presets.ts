import type { SourceConfig, SourceType, Topic } from '../types';
import { getLocale, readsChinese, t } from '../../i18n';

export interface SourcePreset {
  key: string;
  type: SourceType;
  name: string;
  params: Record<string, string>;
  filter: boolean;
}

export interface SourcePack {
  key: string;
  name: { zh: string; en: string };
  desc: { zh: string; en: string };
  sources: SourcePreset[];
  /** UI locales that get this pack preselected (e.g. 'ja', 'pt') */
  locales?: string[];
}

const s = (key: string, type: SourceType, name: string, params: Record<string, string>, filter = false): SourcePreset => ({ key, type, name, params, filter });

/** ransomware.live: victims newly published by ransomware groups; high volume, so only summarized in the home "Security" section */
export const RANSOM_LIVE = 'ransomware-live';

/** Source preset packs for users worldwide, grouped by region/field */
export const SOURCE_PACKS: SourcePack[] = [
  {
    key: 'global',
    name: { zh: '全球技术社区', en: 'Global tech' },
    desc: { zh: 'Hacker News、Lobsters、GitHub 新晋热门、DEV', en: 'Hacker News, Lobsters, rising GitHub repos, DEV' },
    sources: [
      s('hn-front', 'hn', 'Hacker News', { query: '', minPoints: '100' }, true),
      s('lobsters', 'rss', 'Lobsters', { url: 'https://lobste.rs/rss' }, true),
      s('gh-rising', 'github-search', 'GitHub Rising', { query: 'stars:>50', days: '7' }, true),
      s('devto', 'devto', 'DEV Community', { tag: '' }, true),
    ],
  },
  {
    key: 'ai',
    name: { zh: 'AI 前沿', en: 'AI frontier' },
    desc: { zh: 'AI 讨论、论文、开源与厂商动态', en: 'AI discussions, papers, open source and vendor news' },
    sources: [
      s('hn-ai', 'hn', 'HN · AI', { query: 'LLM OR agent OR Claude OR OpenAI OR AI', minPoints: '80' }),
      s('reddit-llm', 'reddit', 'r/LocalLLaMA', { sub: 'LocalLLaMA', sort: 'top' }),
      s('gh-agent', 'github-search', 'GitHub · AI Agent', { query: 'agent llm stars:>30', days: '14' }),
      s('arxiv-ai', 'rss', 'arXiv cs.AI', { url: 'https://rss.arxiv.org/rss/cs.AI' }, true),
      s('simonw', 'rss', 'Simon Willison', { url: 'https://simonwillison.net/atom/everything/' }),
      s('hf-blog', 'rss', 'Hugging Face Blog', { url: 'https://huggingface.co/blog/feed.xml' }),
      s('openai-news', 'rss', 'OpenAI News', { url: 'https://openai.com/news/rss.xml' }),
      s('google-ai', 'rss', 'Google AI Blog', { url: 'https://blog.google/technology/ai/rss/' }),
    ],
  },
  {
    key: 'ai-apps',
    name: { zh: 'AI 工具与应用', en: 'AI tools & apps' },
    desc: { zh: '新 AI 产品、企业 Agent 实践、独立开发者 / 一人公司', en: 'New AI products, enterprise agents, indie makers / one-person companies' },
    sources: [
      s('producthunt', 'rss', 'Product Hunt', { url: 'https://www.producthunt.com/feed' }, true),
      s('latent-space', 'rss', 'Latent Space', { url: 'https://www.latent.space/feed' }),
      s('bensbites', 'rss', "Ben's Bites", { url: 'https://www.bensbites.com/feed' }),
      s('tldr-ai', 'rss', 'TLDR AI', { url: 'https://tldr.tech/api/rss/ai' }),
      s('show-hn', 'rss', 'Show HN', { url: 'https://hnrss.org/show?points=50' }, true),
      s('woshipm', 'rss', '人人都是产品经理', { url: 'https://www.woshipm.com/feed' }, true),
      s('ifanr', 'rss', '爱范儿', { url: 'https://www.ifanr.com/feed' }, true),
      s('appinn', 'rss', '小众软件', { url: 'https://www.appinn.com/feed/' }, true),
    ],
  },
  {
    key: 'cn',
    name: { zh: '中文技术社区', en: 'Chinese tech' },
    desc: { zh: 'V2EX、阮一峰周刊、少数派、开源中国、Solidot、博客园、36氪', en: 'V2EX, Ruan Yifeng weekly, sspai, OSChina, Solidot, cnblogs, 36kr' },
    sources: [
      s('v2ex-hot', 'v2ex', 'V2EX 最热', { node: '' }),
      s('ruanyf', 'rss', '阮一峰的网络日志', { url: 'https://www.ruanyifeng.com/blog/atom.xml' }),
      s('sspai', 'rss', '少数派', { url: 'https://sspai.com/feed' }, true),
      s('oschina', 'rss', '开源中国', { url: 'https://www.oschina.net/news/rss' }, true),
      s('solidot', 'rss', 'Solidot', { url: 'https://www.solidot.org/index.rss' }, true),
      s('cnblogs', 'rss', '博客园', { url: 'https://feed.cnblogs.com/blog/sitehome/rss' }, true),
      s('36kr', 'rss', '36氪', { url: 'https://www.36kr.com/feed' }, true),
    ],
  },
  {
    key: 'cn-ai',
    name: { zh: '中文 AI 与工程', en: 'Chinese AI & engineering' },
    desc: { zh: 'InfoQ 中文、量子位、雷锋网、极客公园、美团技术团队', en: 'InfoQ China, QbitAI, Leiphone, GeekPark, Meituan Tech' },
    sources: [
      s('infoq-cn', 'rss', 'InfoQ 中文', { url: 'https://www.infoq.cn/feed' }),
      s('qbitai', 'rss', '量子位', { url: 'https://www.qbitai.com/feed' }),
      s('leiphone', 'rss', '雷锋网', { url: 'https://www.leiphone.com/feed' }, true),
      s('geekpark', 'rss', '极客公园', { url: 'https://www.geekpark.net/rss' }, true),
      s('meituan-tech', 'rss', '美团技术团队', { url: 'https://tech.meituan.com/feed/' }),
    ],
  },
  {
    key: 'sec-news',
    name: { zh: '安全新闻与研究', en: 'Security news & research' },
    desc: { zh: '漏洞披露与解读、勒索/入侵事件、威胁研究；ransomware.live 实时汇总勒索团伙新公布的受害者', en: 'Vuln disclosures with analysis, ransomware & breach incidents, threat research; ransomware.live tracks new victims posted by ransomware gangs' },
    sources: [
      s('bleeping', 'rss', 'BleepingComputer', { url: 'https://www.bleepingcomputer.com/feed/' }),
      s('cisa-advisories', 'rss', 'CISA Advisories', { url: 'https://www.cisa.gov/cybersecurity-advisories/all.xml' }),
      s('securityweek', 'rss', 'SecurityWeek', { url: 'https://www.securityweek.com/feed/' }),
      s('darkreading', 'rss', 'Dark Reading', { url: 'https://www.darkreading.com/rss.xml' }),
      s('register-sec', 'rss', 'The Register · Security', { url: 'https://www.theregister.com/security/headlines.atom' }),
      s('databreaches', 'rss', 'DataBreaches.net', { url: 'https://databreaches.net/feed/' }),
      s('risky', 'rss', 'Risky Bulletin', { url: 'https://news.risky.biz/rss/' }),
      s('unit42', 'rss', 'Unit 42', { url: 'https://unit42.paloaltonetworks.com/feed/' }),
      s('talos', 'rss', 'Cisco Talos', { url: 'https://blog.talosintelligence.com/rss/' }),
      s('rapid7', 'rss', 'Rapid7', { url: 'https://www.rapid7.com/blog/rss/' }),
      s('sans-isc', 'rss', 'SANS ISC', { url: 'https://isc.sans.edu/rssfeed.xml' }),
      s('schneier', 'rss', 'Schneier on Security', { url: 'https://www.schneier.com/feed/atom/' }),
      s(RANSOM_LIVE, 'rss', 'ransomware.live', { url: 'https://www.ransomware.live/rss.xml' }),
    ],
  },
  {
    key: 'cn-sec',
    name: { zh: '中文网络安全', en: 'Chinese security' },
    desc: { zh: 'FreeBuf、先知社区、安全客、绿盟、知道创宇 404、奇安信 XLab', en: 'FreeBuf, Xianzhi, Anquanke, NSFOCUS, Knownsec 404, Qianxin XLab' },
    sources: [
      s('freebuf', 'rss', 'FreeBuf', { url: 'https://www.freebuf.com/feed' }),
      s('xianzhi', 'rss', '先知社区', { url: 'https://xz.aliyun.com/feed' }, true),
      s('anquanke', 'rss', '安全客', { url: 'https://api.anquanke.com/data/v1/rss' }),
      s('nsfocus', 'rss', '绿盟科技博客', { url: 'https://blog.nsfocus.net/feed/' }),
      s('seebug-paper', 'rss', '知道创宇 404 Paper', { url: 'https://paper.seebug.org/rss/' }),
      s('qax-xlab', 'rss', '奇安信 XLab', { url: 'https://blog.xlab.qianxin.com/rss/' }),
    ],
  },
  {
    key: 'research',
    name: { zh: '论文与科研', en: 'Papers & research' },
    desc: { zh: 'arXiv 机器学习与自然语言处理、Google Research、BAIR、MIT News、Quanta、Science', en: 'arXiv machine learning and NLP, Google Research, BAIR, MIT News, Quanta, Science' },
    sources: [
      s('arxiv-lg', 'rss', 'arXiv cs.LG', { url: 'https://rss.arxiv.org/rss/cs.LG' }, true),
      s('arxiv-cl', 'rss', 'arXiv cs.CL', { url: 'https://rss.arxiv.org/rss/cs.CL' }, true),
      s('google-research', 'rss', 'Google Research', { url: 'https://research.google/blog/rss/' }),
      s('bair', 'rss', 'BAIR Blog', { url: 'https://bair.berkeley.edu/blog/feed.xml' }),
      s('mit-ai', 'rss', 'MIT News · AI', { url: 'https://news.mit.edu/rss/topic/artificial-intelligence2' }),
      s('quanta', 'rss', 'Quanta Magazine', { url: 'https://www.quantamagazine.org/feed/' }),
      s('science-news', 'rss', 'Science · News', { url: 'https://www.science.org/rss/news_current.xml' }),
    ],
  },
  {
    key: 'dotnet',
    name: { zh: '.NET / 微软生态', en: '.NET & Microsoft' },
    desc: { zh: '.NET 博客、Visual Studio、Azure', en: '.NET blog, Visual Studio, Azure' },
    sources: [
      s('dotnet-blog', 'rss', '.NET Blog', { url: 'https://devblogs.microsoft.com/dotnet/feed/' }),
      s('vs-blog', 'rss', 'Visual Studio Blog', { url: 'https://devblogs.microsoft.com/visualstudio/feed/' }),
      s('azure-blog', 'rss', 'Azure Blog', { url: 'https://azure.microsoft.com/en-us/blog/feed/' }, true),
      s('reddit-dotnet', 'reddit', 'r/dotnet', { sub: 'dotnet+csharp', sort: 'top' }),
    ],
  },
  {
    key: 'python',
    name: { zh: 'Python', en: 'Python' },
    desc: { zh: 'Python 官方博客、r/Python、Real Python', en: 'Python blog, r/Python, Real Python' },
    sources: [
      s('py-blog', 'rss', 'Python Insider', { url: 'https://blog.python.org/feeds/posts/default' }),
      s('reddit-python', 'reddit', 'r/Python', { sub: 'Python', sort: 'top' }),
      s('realpython', 'rss', 'Real Python', { url: 'https://realpython.com/atom.xml' }),
    ],
  },
  {
    key: 'devops',
    name: { zh: '云原生 / DevOps', en: 'Cloud native & DevOps' },
    desc: { zh: 'Kubernetes、CNCF、GitHub Blog', en: 'Kubernetes, CNCF, GitHub Blog' },
    sources: [
      s('k8s-blog', 'rss', 'Kubernetes Blog', { url: 'https://kubernetes.io/feed.xml' }),
      s('cncf', 'rss', 'CNCF Blog', { url: 'https://www.cncf.io/feed/' }, true),
      s('gh-blog', 'rss', 'GitHub Blog', { url: 'https://github.blog/feed/' }),
    ],
  },
  {
    key: 'security',
    name: { zh: '安全', en: 'Security' },
    desc: { zh: 'Krebs、The Hacker News、r/netsec', en: 'Krebs, The Hacker News, r/netsec' },
    sources: [
      s('krebs', 'rss', 'Krebs on Security', { url: 'https://krebsonsecurity.com/feed/' }),
      s('thn', 'rss', 'The Hacker News', { url: 'https://feeds.feedburner.com/TheHackersNews' }, true),
      s('netsec', 'reddit', 'r/netsec', { sub: 'netsec', sort: 'top' }),
    ],
  },
];

/** Regional packs: local-language tech communities, preselected for matching UI locales */
SOURCE_PACKS.push(
  {
    key: 'ja', locales: ['ja'],
    name: { zh: '日本技术社区', en: 'Japanese tech' },
    desc: { zh: 'Qiita、Zenn、Hatena IT 热门、Publickey、gihyo.jp', en: 'Qiita, Zenn, Hatena IT hot entries, Publickey, gihyo.jp' },
    sources: [
      s('qiita', 'rss', 'Qiita', { url: 'https://qiita.com/popular-items/feed' }),
      s('zenn', 'rss', 'Zenn', { url: 'https://zenn.dev/feed' }),
      s('hatena-it', 'rss', 'はてなブックマーク IT', { url: 'https://b.hatena.ne.jp/hotentry/it.rss' }),
      s('publickey', 'rss', 'Publickey', { url: 'https://www.publickey1.jp/atom.xml' }),
      s('gihyo', 'rss', 'gihyo.jp', { url: 'https://gihyo.jp/feed/rss2' }, true),
    ],
  },
  {
    key: 'ko', locales: ['ko'],
    name: { zh: '韩国技术社区', en: 'Korean tech' },
    desc: { zh: 'GeekNews、Naver D2、요즘IT', en: 'GeekNews, Naver D2, Yozm IT' },
    sources: [
      s('geeknews', 'rss', 'GeekNews', { url: 'https://news.hada.io/rss/news' }),
      s('naver-d2', 'rss', 'Naver D2', { url: 'https://d2.naver.com/d2.atom' }),
      s('yozm', 'rss', '요즘IT', { url: 'https://yozm.wishket.com/magazine/feed/' }),
    ],
  },
  {
    key: 'de', locales: ['de'],
    name: { zh: '德语技术媒体', en: 'German tech' },
    desc: { zh: 'heise Developer、heise online、Golem', en: 'heise Developer, heise online, Golem' },
    sources: [
      s('heise-dev', 'rss', 'heise Developer', { url: 'https://www.heise.de/developer/rss/news-atom.xml' }),
      s('heise', 'rss', 'heise online', { url: 'https://www.heise.de/rss/heise-atom.xml' }, true),
      s('golem', 'rss', 'Golem.de', { url: 'https://rss.golem.de/rss.php?feed=ATOM1.0' }, true),
    ],
  },
  {
    key: 'fr', locales: ['fr'],
    name: { zh: '法语技术社区', en: 'French tech' },
    desc: { zh: 'Journal du Hacker、Korben、LinuxFr', en: 'Journal du Hacker, Korben, LinuxFr' },
    sources: [
      s('jdh', 'rss', 'Journal du Hacker', { url: 'https://www.journalduhacker.net/rss' }),
      s('korben', 'rss', 'Korben', { url: 'https://korben.info/feed' }, true),
      s('linuxfr', 'rss', 'LinuxFr.org', { url: 'https://linuxfr.org/news.atom' }),
    ],
  },
  {
    key: 'es', locales: ['es'],
    name: { zh: '西班牙语科技媒体', en: 'Spanish tech' },
    desc: { zh: 'Genbeta、Xataka、Microsiervos', en: 'Genbeta, Xataka, Microsiervos' },
    sources: [
      s('genbeta', 'rss', 'Genbeta', { url: 'https://www.genbeta.com/feedburner.xml' }, true),
      s('xataka', 'rss', 'Xataka', { url: 'https://www.xataka.com/feedburner.xml' }, true),
      s('microsiervos', 'rss', 'Microsiervos', { url: 'https://www.microsiervos.com/index.xml' }, true),
    ],
  },
  {
    key: 'pt', locales: ['pt'],
    name: { zh: '葡萄牙语科技社区', en: 'Portuguese tech' },
    desc: { zh: 'TabNews、Tecnoblog、Canaltech', en: 'TabNews, Tecnoblog, Canaltech' },
    sources: [
      s('tabnews', 'rss', 'TabNews', { url: 'https://www.tabnews.com.br/recentes/rss' }),
      s('tecnoblog', 'rss', 'Tecnoblog', { url: 'https://tecnoblog.net/feed/' }, true),
      s('canaltech', 'rss', 'Canaltech', { url: 'https://canaltech.com.br/rss/' }, true),
    ],
  },
);

/** Dead feed URL → new URL (sources existing users already added switch over on fetch) */
export const FEED_URL_FIXES: Record<string, string | { url: string; name: string }> = {
  'https://36kr.com/feed': 'https://www.36kr.com/feed',
  // SANS full feed is slow (~4.5 s); The Record blocks feed readers (403)
  'https://isc.sans.edu/rssfeed_full.xml': 'https://isc.sans.edu/rssfeed.xml',
  'https://therecord.media/feed': { url: 'https://www.cisa.gov/cybersecurity-advisories/all.xml', name: 'CISA Advisories' },
};

/** Security sources (the home "Security" section includes everything from these) */
export const SECURITY_SOURCE_KEYS = new Set(SOURCE_PACKS.filter(p => ['security', 'sec-news', 'cn-sec'].includes(p.key)).flatMap(p => p.sources.map(x => x.key)));

/** Latin names for sources whose own name is in another script */
const LATIN_NAMES: Record<string, string> = {
  woshipm: 'Woshipm', ifanr: 'ifanr', appinn: 'Appinn',
  'v2ex-hot': 'V2EX Hot', ruanyf: 'Ruan Yifeng', sspai: 'sspai', oschina: 'OSChina', cnblogs: 'cnblogs', '36kr': '36Kr',
  'infoq-cn': 'InfoQ China', qbitai: 'QbitAI', leiphone: 'Leiphone', geekpark: 'GeekPark', 'meituan-tech': 'Meituan Tech',
  xianzhi: 'Xianzhi', anquanke: 'Anquanke', nsfocus: 'NSFOCUS Blog', 'seebug-paper': 'Knownsec 404 Paper', 'qax-xlab': 'Qianxin XLab',
  'hatena-it': 'Hatena Bookmark IT', yozm: 'Yozm IT',
};
const CHINESE_PACKS = ['cn', 'cn-ai', 'cn-sec'];
/** Chinese-language sources that sit in a mixed pack */
const CHINESE_IN_MIXED = new Set(['woshipm', 'ifanr', 'appinn']);
const CHINESE_KEYS = new Set([...CHINESE_IN_MIXED, ...SOURCE_PACKS.filter(p => CHINESE_PACKS.includes(p.key)).flatMap(p => p.sources.map(x => x.key))]);

/** Source name for the current UI language: the original for its readers, otherwise a Latin name; Chinese sources are marked as such */
export function presetLabel(p: SourcePreset): string {
  if (CHINESE_KEYS.has(p.key)) return readsChinese() ? p.name : `${LATIN_NAMES[p.key] ?? p.name} (${t('中文', 'Chinese')})`;
  const native = { 'hatena-it': 'ja', yozm: 'ko' }[p.key];
  return native && native !== getLocale() ? LATIN_NAMES[p.key] : p.name;
}

/** Packs in display order. For people who don't read Chinese, Chinese sources are kept out of mixed packs and listed last. */
export function sourcePacks(): SourcePack[] {
  if (readsChinese()) return SOURCE_PACKS;
  const moved = SOURCE_PACKS.flatMap(p => p.sources.filter(x => CHINESE_IN_MIXED.has(x.key)));
  const chinese = SOURCE_PACKS.filter(p => CHINESE_PACKS.includes(p.key))
    .map(p => (p.key === 'cn' ? { ...p, sources: [...p.sources, ...moved] } : p));
  const rest = SOURCE_PACKS.filter(p => !CHINESE_PACKS.includes(p.key))
    .map(p => ({ ...p, sources: p.sources.filter(x => !CHINESE_IN_MIXED.has(x.key)) }));
  return [...rest, ...chinese];
}

export function presetToSource(p: SourcePreset): SourceConfig {
  return { id: p.key, type: p.type, name: presetLabel(p), params: { ...p.params }, filter: p.filter, enabled: true };
}

/** Topic catalog: used to infer interests from bookmarks and offered as optional topics */
export interface TopicDef {
  id: string;
  /** English name (default) */
  name: string;
  /** Chinese name, shown when the UI is Chinese */
  zh?: string;
  keywords: string[];
  /** Extra hints for recognizing the topic from bookmark titles, folder names and domains */
  hints?: string[];
  /** Synonyms/Chinese aliases: merged in when matching feeds (not written to user topic settings), so existing users get new terms too */
  aliases?: string[];
}

export const TOPIC_CATALOG: TopicDef[] = [
  { id: 'ai-general', name: 'AI (general)', zh: 'AI 综合', keywords: ['ai', 'artificial intelligence', 'genai', 'generative ai', 'openai', 'anthropic', 'deepmind', 'nvidia', 'agi', '人工智能', '生成式'], aliases: ['智能体', '大模型', '具身智能', '英伟达', '算力', 'AI公司', '机器人'] },
  { id: 'ai-agent', name: 'AI Agent', keywords: ['agent', 'agentic', 'mcp', 'multi-agent', 'tool use', '智能体'], hints: ['langchain', 'autogen', 'crewai', 'langgraph', 'dify', 'n8n'], aliases: ['智能体', '多智能体', 'Agent'] },
  { id: 'llm', name: 'LLM', keywords: ['llm', 'gpt', 'claude', 'gemini', 'llama', 'qwen', 'deepseek', 'mistral', 'openai', 'anthropic', '大模型', 'transformer'], aliases: ['大模型', '大语言模型', '语言模型', '千问', '通义', '文心', '豆包', '混元', '智谱', 'kimi', 'glm', 'minimax', '推理模型'] },
  { id: 'rag', name: 'RAG / Vector search', zh: 'RAG / 向量检索', keywords: ['rag', 'retrieval', 'embedding', 'vector database', 'vector db', '向量'], hints: ['milvus', 'qdrant', 'weaviate', 'pinecone'], aliases: ['检索增强', '知识库', '向量数据库', '向量检索'] },
  { id: 'ai-coding', name: 'AI coding', zh: 'AI 编程', keywords: ['copilot', 'cursor', 'claude code', 'codex', 'ai coding', 'code generation', 'vibe coding'], aliases: ['AI 编程', 'AI编程', '编程助手', '代码生成', '编码智能体', 'trae', 'windsurf'] },
  { id: 'ai-tools', name: 'AI tools & apps', zh: 'AI 工具 / 应用', keywords: ['ai tool', 'ai tools', 'ai app', 'chatgpt', 'notebooklm', 'perplexity', 'manus', 'ai assistant', 'ai-powered', 'AI 工具', 'AI 应用', 'AI 产品', 'AI 助手'], aliases: ['效率工具', 'AI 搜索', 'AI 浏览器', 'AI 硬件'] },
  { id: 'enterprise-agent', name: 'Enterprise agents', zh: '企业级 Agent', keywords: ['enterprise ai', 'enterprise agent', 'agent platform', 'agentforce', 'copilot studio', 'bedrock agent', 'vertex ai agent', 'dify', 'coze', 'n8n', 'workflow automation', 'rpa', 'ai adoption', '企业级', '数字员工', 'AI 落地', '智能体平台'], hints: ['dify', 'coze', 'n8n', 'fastgpt', 'maxkb'], aliases: ['扣子', '私有化部署', '企业 AI', '企业AI', '降本增效', '智能客服'] },
  { id: 'opc', name: 'Solo founders / OPC', zh: 'OPC / 一人公司', keywords: ['one-person company', 'one person company', 'opc', 'solopreneur', 'solo founder', 'indie hacker', 'indie maker', 'bootstrapped', 'side project', '一人公司', '超级个体', '独立开发'], aliases: ['独立开发者', '个人开发者', '副业', '出海'] },
  { id: 'ml', name: 'Machine learning', zh: '机器学习', keywords: ['machine learning', 'deep learning', 'pytorch', 'tensorflow', 'diffusion', 'fine-tun', '机器学习', '深度学习'], aliases: ['神经网络', '微调', '预训练', '强化学习'] },
  { id: 'dotnet', name: '.NET / C#', keywords: ['.net', 'dotnet', 'c#', 'csharp', 'asp.net', 'blazor', 'ef core', 'entity framework', 'maui'], hints: ['cnblogs', 'nuget', 'abp', 'aspnetboilerplate', 'orchard', 'vsto', 'owin'] },
  { id: 'python', name: 'Python', keywords: ['python', 'django', 'fastapi', 'flask', 'pandas', 'pydantic', 'uv '], hints: ['pypi'] },
  { id: 'go', name: 'Go', keywords: ['golang', 'go 1.', ' go '], aliases: ['Go 语言', 'Go语言'] },
  { id: 'rust', name: 'Rust', keywords: ['rust', 'cargo', 'tokio'] },
  { id: 'typescript', name: 'TypeScript / Node', keywords: ['typescript', 'node.js', 'nodejs', 'deno', 'bun ', 'npm'] },
  { id: 'frontend', name: 'Frontend', zh: '前端', keywords: ['react', 'vue', 'svelte', 'next.js', 'css', 'vite', 'angular', 'tailwind', '前端'], hints: ['ant.design', 'element'], aliases: ['前端', '小程序', '浏览器'] },
  { id: 'identity', name: 'Identity / Auth', zh: '身份认证', keywords: ['oauth', 'openid', 'oidc', 'saml', 'sso', 'identityserver', 'keycloak', 'passkey', 'jwt', '认证', '授权'], aliases: ['单点登录', '身份认证', '鉴权', '零信任'] },
  { id: 'security', name: 'Security', zh: '安全', keywords: ['security', 'vulnerability', 'cve', 'exploit', 'ransomware', 'zero-day', '漏洞', '安全'], aliases: ['漏洞', '黑客', '勒索', '攻击', '数据泄露', '网络安全', '信息安全', '勒索软件', '木马', '后门', '钓鱼', '供应链攻击', '入侵', '0day', '在野利用', 'breach', 'data breach', 'hacked', 'hackers', 'cyberattack', 'cyber attack', 'malware', 'phishing', 'apt', 'threat actor', 'backdoor', 'botnet', 'infostealer', 'extortion', 'supply chain attack', 'rce', 'patch tuesday', 'flaw', 'spyware'] },
  { id: 'cloud', name: 'Cloud / Azure', zh: '云 / Azure', keywords: ['azure', 'aws', 'gcp', 'cloud', 'serverless', '云原生', '阿里云'], aliases: ['云计算', '云服务', '腾讯云', '华为云', '火山引擎', '无服务器'] },
  { id: 'k8s', name: 'Kubernetes / DevOps', keywords: ['kubernetes', 'k8s', 'docker', 'container', 'devops', 'ci/cd', 'terraform', 'helm'], aliases: ['容器', '云原生', '运维', '可观测', '持续集成'] },
  { id: 'database', name: 'Database', zh: '数据库', keywords: ['postgres', 'mysql', 'sql server', 'sqlite', 'redis', 'mongodb', 'database', 'clickhouse', '数据库'], aliases: ['数据库', '存储引擎'] },
  { id: 'distributed', name: 'Distributed systems', zh: '分布式系统', keywords: ['distributed', 'microservice', 'kafka', 'rabbitmq', 'grpc', 'consensus', '分布式', '微服务'], aliases: ['分布式', '微服务', '高可用', '消息队列'] },
  { id: 'bigdata', name: 'Data engineering', zh: '数据工程', keywords: ['spark', 'flink', 'data pipeline', 'etl', 'lakehouse', 'duckdb', '大数据'], aliases: ['大数据', '数据湖', '数仓', '湖仓'] },
  { id: 'blockchain', name: 'Blockchain', zh: '区块链', keywords: ['blockchain', 'ethereum', 'bitcoin', 'web3', 'smart contract', '区块链'], aliases: ['区块链', '加密货币', '比特币'] },
  { id: 'cv', name: 'Computer vision', zh: '计算机视觉', keywords: ['opencv', 'image processing', 'ocr', 'computer vision', '图像处理'], aliases: ['计算机视觉', '图像识别', '多模态'] },
  { id: 'saas', name: 'SaaS / Startup', zh: 'SaaS / 创业', keywords: ['saas', 'startup', 'pricing', 'b2b', 'product-led', '创业'], aliases: ['SaaS', '创业', '企业服务'] },
  { id: 'office', name: 'Office / Low-code', zh: 'Office / 低代码', keywords: ['office', 'excel', 'vsto', 'power automate', 'low-code', 'sharepoint', '低代码'], aliases: ['低代码', '办公'] },
  { id: 'wechat', name: 'WeChat ecosystem', zh: '微信生态', keywords: ['微信', 'wechat', '小程序', '企业微信'], aliases: ['微信', '小程序', '企业微信', '公众号'] },
];

const ZH_ALIASES = new Map(TOPIC_CATALOG.map(d => [d.id, d.aliases || []]));
/** Chinese aliases for a topic (looked up by topic id; custom topics have none) */
export const topicAliases = (id: string): string[] => ZH_ALIASES.get(id) || [];

/** Topic name in the current UI language */
export const topicLabel = (d: TopicDef): string => t(d.zh || d.name, d.name);

const ZH_KEYWORDS = new Map(TOPIC_CATALOG.map(d => [d.id, new Set(d.keywords.filter(k => /\p{Script=Han}/u.test(k)))]));
/** Built-in Chinese keywords of a topic that are not shown in the current UI language; they still take part in matching */
export const hiddenKeywords = (tp: { id: string; keywords: string[] }): string[] =>
  readsChinese() ? [] : tp.keywords.filter(k => ZH_KEYWORDS.get(tp.id)?.has(k));
export const visibleKeywords = (tp: { id: string; keywords: string[] }): string[] => {
  const hidden = new Set(hiddenKeywords(tp));
  return tp.keywords.filter(k => !hidden.has(k));
};

export function topicFromDef(d: TopicDef): Topic {
  return { id: d.id, name: topicLabel(d), keywords: d.keywords, enabled: true };
}
