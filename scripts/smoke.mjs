// End-to-end smoke test: load dist/ in a throwaway Chrome profile with demo data, open every view and
// fail on page errors, console errors or an empty view. No network: sources point at a local server.
//
//   npm run build
//   npm run smoke
//
// Set CHROME_PATH if Chrome is not in a standard location.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { BOOKMARKS, storage } from './demo/data.mjs';

const dist = resolve('dist');
if (!existsSync(join(dist, 'manifest.json'))) throw new Error('dist/ not found. Run: npm run build');
const chromePath = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(p => existsSync(p));
if (!chromePath) throw new Error('Chrome not found. Set CHROME_PATH.');

const profile = mkdtempSync(join(tmpdir(), 'northstar-smoke-'));
// A copy of dist/ that may read the local server, because permission prompts cannot be clicked
const ext = join(profile, 'ext');
cpSync(dist, ext, { recursive: true });
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
manifest.host_permissions = ['http://127.0.0.1/*'];
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest));

const server = createServer((req, res) => {
  if (req.url?.endsWith('.svg')) res.writeHead(200, { 'content-type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 1"/>');
  else res.writeHead(200, { 'content-type': 'application/rss+xml' }).end('<?xml version="1.0"?><rss version="2.0"><channel><title>demo</title></channel></rss>');
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const problems = [];
let where = 'startup';
const report = text => { problems.push(`${where}: ${text}`); };

const browser = await puppeteer.launch({
  executablePath: chromePath, headless: true, pipe: true, userDataDir: profile,
  enableExtensions: [ext], defaultViewport: { width: 1280, height: 800 },
});
try {
  const target = await browser.waitForTarget(t => t.type() === 'service_worker' && t.url().startsWith('chrome-extension://'), { timeout: 30000 });
  const id = new URL(target.url()).host;
  const worker = await target.worker();
  worker?.on('console', m => { if (m.type() === 'error') report(`background: ${m.text()}`); });

  const page = await browser.newPage();
  page.on('pageerror', e => report(e.message));
  page.on('console', m => { if (m.type() === 'error') report(m.text()); });

  const open = async (name, hash, ready) => {
    where = name;
    await page.goto('about:blank');
    await page.goto(`chrome-extension://${id}/newtab.html${hash}`);
    await page.waitForFunction(sel => (document.querySelector(sel)?.textContent || '').trim().length > 20, { timeout: 10000 }, ready)
      .catch(() => report(`"${ready}" did not render`));
    await new Promise(r => setTimeout(r, 300)); // let late effects run
    console.log('opened', name);
  };

  await open('onboarding', '', '#app');
  where = 'onboarding (role)';
  const next = () => page.click('.ob-actions .btn-primary');
  await next();
  await page.click('.ob-roles input[value="security"]');
  await next();
  await page.waitForFunction(() => document.querySelectorAll('.ob-step .chip-btn.on').length === 2, { timeout: 5000 }).catch(() => report('the role did not preselect its topics'));
  await next();
  await page.waitForFunction(() => document.querySelectorAll('.packs .pack.on').length >= 3, { timeout: 5000 }).catch(() => report('the role did not preselect its sources'));
  await page.evaluate(async (folders, data) => {
    for (const [title, items] of folders) {
      const f = await chrome.bookmarks.create({ parentId: '1', title });
      for (const [name, url] of items) await chrome.bookmarks.create({ parentId: f.id, title: name, url });
    }
    await chrome.storage.local.set(data);
  }, BOOKMARKS, storage(Date.now(), base));

  for (const layout of ['minimal', 'full', 'standard']) {
    await page.evaluate(async homeLayout => {
      const { settings } = await chrome.storage.local.get('settings');
      await chrome.storage.local.set({ settings: { ...settings, homeLayout } });
    }, layout);
    await open(`home (${layout})`, '#/home', 'main.view-home');
  }
  await open('radar', '#/radar', 'main.view-radar');
  await open('inbox', '#/inbox', 'main.view-inbox');
  for (const s of ['browse', 'health', 'trash']) await open(`library/${s}`, `#/library/${s}`, 'main.view-library');
  for (const s of ['general', 'topics', 'sources', 'ai', 'data', 'advanced', 'about']) await open(`settings/${s}`, `#/settings/${s}`, 'main.view-settings .set-sec');
} finally {
  await browser.close();
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.map(p => `- ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('\nSmoke test passed');
