// Pack dist into a zip for Chrome Web Store upload
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const { version } = JSON.parse(readFileSync('dist/manifest.json', 'utf8'));
mkdirSync('release', { recursive: true });
const out = resolve(`release/northstar-${version}.zip`);
rmSync(out, { force: true });
if (process.platform === 'win32') {
  // Pass top-level names so entries have no ./ prefix; Windows bsdtar picks zip from the extension (Git Bash GNU tar cannot)
  execFileSync(join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', out, '-C', 'dist', ...readdirSync('dist')], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-r', '-X', out, '.'], { cwd: 'dist', stdio: 'inherit' });
}
console.log('packed', out);
