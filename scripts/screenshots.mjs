// Store screenshots from fixed demo data (scripts/demo/data.mjs) in a throwaway Chrome profile.
// Never touches your own profile or bookmarks.
//
//   npm run build
//   npm i --no-save puppeteer-core
//   node scripts/screenshots.mjs            # writes release/screenshots/*.png (1280×800)
//
// Set CHROME_PATH if Chrome is not in a standard location.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { BOOKMARKS, LOOSE_BOOKMARKS, storage } from './demo/data.mjs';

let puppeteer;
try {
  puppeteer = (await import('puppeteer-core')).default;
} catch {
  console.error('puppeteer-core is not installed. Run: npm i --no-save puppeteer-core');
  process.exit(1);
}

const dist = resolve('dist');
if (!existsSync(join(dist, 'manifest.json'))) {
  console.error('dist/ not found. Run: npm run build');
  process.exit(1);
}
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(p => existsSync(p));
if (!chrome) {
  console.error('Chrome not found. Set CHROME_PATH.');
  process.exit(1);
}

const out = resolve('release/screenshots');
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'northstar-shots-'));

// A copy of dist/ with access to the local demo server, so no "grant access" banner appears
const ext = join(profile, 'ext');
cpSync(dist, ext, { recursive: true });
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
manifest.host_permissions = ['http://127.0.0.1/*'];
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest));

// Abstract cover images generated on the fly, served locally
const PALETTES = [['#0f766e', '#2dd4bf'], ['#1e3a8a', '#60a5fa'], ['#7c2d12', '#fb923c'], ['#4c1d95', '#a78bfa'], ['#134e4a', '#5eead4']];
const cover = n => {
  const [a, b] = PALETTES[n % PALETTES.length];
  const circles = Array.from({ length: 6 }, (_, i) => {
    const x = (n * 97 + i * 173) % 1200, y = (n * 61 + i * 89) % 630, r = 60 + ((n + i) * 37) % 180;
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${0.05 + (i % 3) * 0.04}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="630" fill="url(#g)"/>${circles}</svg>`;
};
const server = createServer((req, res) => {
  if (/^\/feeds\//.test(req.url || '')) { // empty but valid feed: refreshes succeed and keep the demo items
    res.writeHead(200, { 'content-type': 'application/rss+xml' }).end('<?xml version="1.0"?><rss version="2.0"><channel><title>demo</title></channel></rss>');
    return;
  }
  const m = /\/cover-(\d+)\.svg$/.exec(req.url || '');
  if (!m) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': 'image/svg+xml' }).end(cover(+m[1]));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const imageBase = `http://127.0.0.1:${server.address().port}`;
const W = 1280, HGT = 800;

const browser = await puppeteer.launch({
  executablePath: chrome, headless: true, pipe: true, userDataDir: profile,
  enableExtensions: [ext], defaultViewport: { width: W, height: HGT },
});
try {
  const sw = await browser.waitForTarget(t => t.type() === 'service_worker' && t.url().startsWith('chrome-extension://'), { timeout: 15000 });
  const id = new URL(sw.url()).host;
  const page = await browser.newPage();
  await page.goto(`chrome-extension://${id}/newtab.html`);

  const data = storage(Date.now(), imageBase);
  // Sources point at the local server too
  await page.evaluate(async (BOOKMARKS, LOOSE, data) => {
    const bar = '1';
    for (const [folder, items] of BOOKMARKS) {
      const f = await chrome.bookmarks.create({ parentId: bar, title: folder });
      for (const [title, url] of items) await chrome.bookmarks.create({ parentId: f.id, title, url });
    }
    for (const [title, url] of LOOSE) await chrome.bookmarks.create({ parentId: bar, title, url });
    const cur = (await chrome.storage.local.get('settings')).settings || {};
    await chrome.storage.local.set({ ...data, settings: { ...cur, ...data.settings } });
  }, BOOKMARKS, LOOSE_BOOKMARKS, data);

  // Visit the real (non-example) bookmarked sites once so Chrome has their favicons
  const visit = await browser.newPage();
  const real = [...BOOKMARKS.flatMap(([, items]) => items), ...LOOSE_BOOKMARKS].map(([, u]) => u).filter(u => !/example\.(com|org|net)/.test(u));
  for (const u of new Set(real)) await visit.goto(u, { waitUntil: 'load', timeout: 15000 }).catch(() => {});
  await visit.close();

  const shot = async (name, hash, theme = 'light') => {
    await page.evaluate(async theme => {
      const { settings } = await chrome.storage.local.get('settings');
      await chrome.storage.local.set({ settings: { ...settings, theme } });
    }, theme);
    await page.goto(`chrome-extension://${id}/newtab.html${hash}`);
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForFunction(async () => !(await chrome.storage.local.get('feedMeta')).feedMeta?.running, { timeout: 20000 }).catch(() => {});
    await new Promise(r => setTimeout(r, 3500)); // let toasts fade
    await page.screenshot({ path: join(out, `${name}.png`) });
    console.log('saved', name);
  };
  // Store order: the two reasons to install come first
  await shot('1-library-health', '#/library/health');
  await shot('2-radar', '#/radar');
  await shot('3-home', '#/home');
  await shot('4-inbox', '#/inbox');
  await shot('5-home-dark', '#/home', 'dark');
} finally {
  await browser.close();
  server.close();
  rmSync(profile, { recursive: true, force: true });
}
console.log(`Screenshots in ${out}`);
