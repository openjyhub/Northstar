import { describe, expect, it } from 'vitest';
import { compileRules, displayScore, isZh, mixByLang, scoreItem, topicMatchers } from '../src/lib/feeds/engine';
import type { FeedItem, SourceConfig, Topic } from '../src/lib/types';

const topic = (name: string, keywords: string[], id = name.toLowerCase()): Topic => ({ id, name, keywords, enabled: true });

describe('topic matching and scoring', () => {
  const tms = topicMatchers([topic('Go', ['go', 'golang']), topic('Rust', ['rust']), { ...topic('Off', ['vite']), enabled: false }]);

  it('matches ASCII keywords on word boundaries only', () => {
    expect(scoreItem({ url: 'u', title: 'Google ships a new browser' }, tms).matched).toEqual([]);
    expect(scoreItem({ url: 'u', title: 'Go 1.30 released' }, tms).matched).toEqual(['Go']);
  });
  it('weighs a title match above a summary match', () => {
    const inTitle = scoreItem({ url: 'u', title: 'Rust in production' }, tms);
    const inSummary = scoreItem({ url: 'u', title: 'Production notes', summary: 'We use rust' }, tms);
    expect(inTitle.base).toBeGreaterThan(inSummary.base);
    expect(inSummary.matched).toEqual(['Rust']);
  });
  it('ignores disabled topics and adds popularity', () => {
    expect(scoreItem({ url: 'u', title: 'vite 9' }, tms).matched).toEqual([]);
    const hot = scoreItem({ url: 'u', title: 'x', points: 999, comments: 99 }, tms);
    expect(hot.base).toBeGreaterThan(10);
  });
});

describe('compileRules', () => {
  const src = (rules: SourceConfig['rules']): SourceConfig => ({ id: 's', type: 'rss', name: 's', enabled: true, params: {}, filter: false, rules });
  it('compiles case-insensitive regexes and the points threshold', () => {
    const r = compileRules(src({ include: 'rust|wasm', exclude: 'hiring', minPoints: 50 }));
    expect(r.include?.test('RUST news')).toBe(true);
    expect(r.exclude?.test('We are Hiring')).toBe(true);
    expect(r.minPoints).toBe(50);
  });
  it('ignores invalid or empty patterns', () => {
    const r = compileRules(src({ include: '(', exclude: '  ' }));
    expect(r.include).toBeNull();
    expect(r.exclude).toBeNull();
  });
});

describe('language mixing', () => {
  it('detects Chinese titles', () => {
    expect(isZh({ title: '大模型推理优化实践' })).toBe(true);
    expect(isZh({ title: 'LLM inference in practice' })).toBe(false);
  });
  it('interleaves to the target share and keeps order within a language', () => {
    const items = ['e1', 'e2', 'e3', 'e4', '中文一号标题', '中文二号标题'].map(title => ({ title }));
    const out = mixByLang(items, 0.5).map(x => x.title);
    expect(out.slice(0, 4)).toEqual(['中文一号标题', 'e1', '中文二号标题', 'e2']);
    expect(out).toHaveLength(6);
  });
  it('does nothing when share is 0', () => {
    const items = [{ title: 'a' }, { title: '中文标题测试' }];
    expect(mixByLang(items, 0)).toBe(items);
  });
});

describe('displayScore', () => {
  const item = (age: number): FeedItem => ({
    id: 'x', url: 'u', title: 't', publishedAt: 1_000_000_000_000 - age * 36e5, fetchedAt: 0,
    sourceIds: [], sourceNames: [], matched: [], baseScore: 10,
  });
  it('decays with age', () => {
    const now = 1_000_000_000_000;
    expect(displayScore(item(0), now)).toBe(11);
    expect(displayScore(item(36), now)).toBeLessThan(displayScore(item(1), now));
  });
});
