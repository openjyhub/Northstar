// i18n tooling.
//   node scripts/i18n.mjs extract   → i18n/strings.json: every t(zh, en) / { zh, en } pair in src, keyed by English
//   node scripts/i18n.mjs check     → per locale, list keys missing from public/i18n/<locale>.json (exit 1 if any)
//   node scripts/i18n.mjs missing <locale> → write i18n/missing-<locale>.json with just the missing pairs
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const LOCALES = ['zh-TW', 'ja', 'ko', 'es', 'pt-BR', 'de', 'fr'];
const STR = String.raw`'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"`;
const PAIR = new RegExp(String.raw`\bt\(\s*(${STR})\s*,\s*(${STR})\s*\)`, 'g');
const OBJ = new RegExp(String.raw`\bzh:\s*(${STR})\s*,\s*en:\s*(${STR})`, 'g');
const TOPIC = new RegExp(String.raw`\bname:\s*(${STR}),\s*zh:\s*(${STR})`, 'g');

// Single-quoted literal → JSON string in one pass: unescape \', escape bare ", keep other escapes as-is
const unquote = s => (s[0] === '"' ? JSON.parse(s)
  : JSON.parse('"' + s.slice(1, -1).replace(/\\([\s\S])|"/g, (m, c) => (c === undefined ? '\\"' : c === "'" ? "'" : m)) + '"'));
const files = dir => readdirSync(dir).flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
});

function extract() {
  const out = new Map();
  for (const f of files('src')) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(PAIR)) out.set(unquote(m[2]), unquote(m[1]));
    for (const m of src.matchAll(OBJ)) out.set(unquote(m[2]), unquote(m[1]));
    for (const m of src.matchAll(TOPIC)) out.set(unquote(m[1]), unquote(m[2]));
  }
  return Object.fromEntries([...out].sort((a, b) => a[0].localeCompare(b[0])).map(([en, zh]) => [en, zh]));
}

const load = loc => (existsSync(`public/i18n/${loc}.json`) ? JSON.parse(readFileSync(`public/i18n/${loc}.json`, 'utf8')) : {});
const cmd = process.argv[2];
const strings = extract();
mkdirSync('i18n', { recursive: true });
if (cmd === 'extract') {
  writeFileSync('i18n/strings.json', JSON.stringify(strings, null, 2) + '\n');
  console.log('extracted', Object.keys(strings).length, 'strings → i18n/strings.json');
} else if (cmd === 'check') {
  let bad = 0;
  for (const loc of LOCALES) {
    const d = load(loc);
    const missing = Object.keys(strings).filter(k => !d[k]);
    const stale = Object.keys(d).filter(k => !(k in strings));
    const ph = Object.keys(strings).filter(k => d[k] && (k.match(/\{\w+\}/g) || []).sort().join() !== (d[k].match(/\{\w+\}/g) || []).sort().join());
    console.log(`${loc}: ${missing.length} missing, ${stale.length} unused, ${ph.length} placeholder mismatches`);
    if (ph.length) console.log('  placeholders:', ph.slice(0, 5));
    bad += missing.length + ph.length;
  }
  process.exit(bad ? 1 : 0);
} else if (cmd === 'missing') {
  const loc = process.argv[3];
  const d = load(loc);
  const miss = Object.fromEntries(Object.entries(strings).filter(([k]) => !d[k]));
  writeFileSync(`i18n/missing-${loc}.json`, JSON.stringify(miss, null, 2) + '\n');
  console.log(loc, Object.keys(miss).length, 'missing → i18n/missing-' + loc + '.json');
} else {
  console.log('usage: node scripts/i18n.mjs extract | check | missing <locale>');
}
