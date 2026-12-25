// Print the CHANGELOG.md section of one version; exit 1 when it is missing or empty.
//   node scripts/release-notes.mjs [version]     (default: the version in package.json)
import { readFileSync } from 'node:fs';

const version = process.argv[2] || JSON.parse(readFileSync('package.json', 'utf8')).version;
const sections = readFileSync('CHANGELOG.md', 'utf8').replace(/\r\n/g, '\n').split(/^## /m).slice(1);
const section = sections.find(s => s.split('\n', 1)[0].trim() === version);
const body = section?.slice(section.indexOf('\n')).trim();
if (!body) {
  console.error(`CHANGELOG.md has no notes for ${version}`);
  process.exit(1);
}
console.log(body);
