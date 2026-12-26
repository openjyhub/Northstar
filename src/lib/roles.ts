// Roles offered in setup: each one preselects topics and source packs, which the next steps let people change
import type { InterestSuggestion } from './interests';
import { getLocale, readsChinese } from '../i18n';
import { SOURCE_PACKS } from './feeds/presets';

export type RoleId = 'developer' | 'security' | 'research' | 'general';

export interface Role {
  id: RoleId;
  icon: string;
  name: { zh: string; en: string };
  desc: { zh: string; en: string };
  topics: string[];
  packs: string[];
  /** Extra packs for people who read Chinese */
  zhPacks?: string[];
}

export const ROLES: Role[] = [
  {
    id: 'developer', icon: 'code',
    name: { zh: '开发者', en: 'Developer' },
    desc: { zh: '编程、开源项目、AI 编程与云原生', en: 'Programming, open source, AI coding and cloud native' },
    topics: ['ai-coding', 'llm', 'frontend', 'typescript', 'database', 'k8s'],
    packs: ['global', 'ai'],
  },
  {
    id: 'security', icon: 'shield',
    name: { zh: '安全从业者', en: 'Security professional' },
    desc: { zh: '漏洞、勒索与入侵事件、威胁研究', en: 'Vulnerabilities, ransomware and breaches, threat research' },
    topics: ['security', 'identity'],
    packs: ['global', 'security', 'sec-news'],
    zhPacks: ['cn-sec'],
  },
  {
    id: 'research', icon: 'book',
    name: { zh: '研究人员或学生', en: 'Researcher or student' },
    desc: { zh: 'AI 论文、研究机构动态与科学新闻', en: 'AI papers, research labs and science news' },
    topics: ['ml', 'llm', 'ai-general', 'cv'],
    packs: ['ai', 'research'],
  },
  {
    id: 'general', icon: 'bookmark',
    name: { zh: '日常办公', en: 'Everyday work' },
    desc: { zh: '好用的 AI 工具、新产品与科技动态', en: 'Useful AI tools, new products and tech news' },
    topics: ['ai-general', 'ai-tools', 'office'],
    packs: ['global', 'ai-apps'],
  },
];

/** Popular topics preselected when bookmarks give too few hints */
export const DEFAULT_TOPICS = ['ai-general', 'llm', 'ai-coding', 'security', 'frontend'];

/** Topics to preselect: the role's, plus the strongest interests found in bookmarks */
export function defaultTopics(sugg: InterestSuggestion[], role?: Role): Set<string> {
  const found = sugg.map(s => s.def.id);
  if (role) return new Set([...role.topics, ...found.slice(0, 3)]);
  // Few bookmarks → few hints: fall back to popular topics so Radar is useful from day one
  return new Set(found.length >= 3 ? found.slice(0, 6) : [...found, ...DEFAULT_TOPICS]);
}

/** Packs to preselect: the role's (or global ones), the user's region, and packs matching chosen topics */
export function defaultPacks(topicIds: Set<string>, role?: Role): Set<string> {
  const loc = getLocale();
  const s = new Set(role?.packs ?? ['global', 'ai']);
  for (const p of SOURCE_PACKS) if (p.locales?.some(l => loc === l || loc.startsWith(l + '-'))) s.add(p.key);
  if (readsChinese()) for (const k of ['cn', ...(role?.zhPacks ?? [])]) s.add(k);
  if (topicIds.has('dotnet')) s.add('dotnet');
  if (topicIds.has('python')) s.add('python');
  if (topicIds.has('k8s') || topicIds.has('cloud')) s.add('devops');
  if (topicIds.has('security') || topicIds.has('identity')) s.add('security');
  return s;
}
