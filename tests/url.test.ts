import { describe, expect, it } from 'vitest';
import { githubRepo, hostOf, isWebUrl, normUrl, originPattern, safeUrl } from '../src/lib/url';

describe('normUrl', () => {
  it('drops www, trailing slashes, hash and tracking parameters', () => {
    expect(normUrl('https://www.Example.com/a/b/?utm_source=x&id=3&fbclid=y#top')).toBe('example.com/a/b?id=3');
  });
  it('treats http and https as the same page', () => {
    expect(normUrl('http://example.com/x')).toBe(normUrl('https://example.com/x/'));
  });
  it('leaves non-web and invalid URLs unchanged', () => {
    expect(normUrl('chrome://settings')).toBe('chrome://settings');
    expect(normUrl('not a url')).toBe('not a url');
  });
});

describe('host helpers', () => {
  it('hostOf strips www and returns empty for invalid input', () => {
    expect(hostOf('https://www.github.com/x')).toBe('github.com');
    expect(hostOf('nope')).toBe('');
  });
  it('originPattern only accepts http(s)', () => {
    expect(originPattern('https://api.example.com/v1?q=1')).toBe('https://api.example.com/*');
    expect(originPattern('ftp://example.com')).toBeNull();
  });
});

describe('safeUrl', () => {
  it('keeps http(s) links and drops script or data links', () => {
    expect(isWebUrl('HTTPS://a.b')).toBe(true);
    expect(safeUrl('https://a.b/c')).toBe('https://a.b/c');
    expect(safeUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeUrl('data:text/html,x')).toBeUndefined();
    expect(safeUrl(42)).toBeUndefined();
  });
});

describe('githubRepo', () => {
  it('extracts owner/repo', () => {
    expect(githubRepo('https://github.com/preactjs/preact/issues/1')).toBe('preactjs/preact');
    expect(githubRepo('https://www.github.com/vitejs/vite.git')).toBe('vitejs/vite');
  });
  it('ignores reserved GitHub paths and other hosts', () => {
    expect(githubRepo('https://github.com/topics/rust')).toBeNull();
    expect(githubRepo('https://gitlab.com/a/b')).toBeNull();
  });
});
