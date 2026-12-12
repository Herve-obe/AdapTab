// Budget of section 9.4: at most 250 000 compressed bytes of JavaScript at the
// first load, alphaTab excluded. The first load is the entry script and the
// chunks it imports statically; the report also lists every other chunk.

import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const LIMIT = 250_000;
const dist = new URL('../dist/', import.meta.url).pathname;
const assets = join(dist, 'assets');

function gzipSize(file) {
  return gzipSync(readFileSync(file), { level: 9 }).length;
}

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const entry = /<script[^>]+src="\.?\/?assets\/([^"]+\.js)"/.exec(html)?.[1];
if (!entry) {
  console.error('check-budget: entry script not found in dist/index.html (run "npm run build" first)');
  process.exit(1);
}

// Static imports reachable from the entry script.
const first = new Set();
const visit = (name) => {
  if (first.has(name)) return;
  first.add(name);
  const source = readFileSync(join(assets, name), 'utf8');
  for (const match of source.matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)) visit(match[1]);
};
visit(entry);

const isAlphaTab = (name) => /^alphaTab/i.test(name);
const all = readdirSync(assets).filter((name) => name.endsWith('.js'));
let firstLoad = 0;
let others = 0;
let alphaTab = 0;
for (const name of all.sort()) {
  const size = gzipSize(join(assets, name));
  const group = isAlphaTab(name) ? 'alphaTab' : first.has(name) ? 'first load' : 'on demand';
  if (group === 'alphaTab') alphaTab += size;
  else if (group === 'first load') firstLoad += size;
  else others += size;
  console.log(`${String(size).padStart(8)}  ${group.padEnd(10)}  ${name}`);
}
const total = firstLoad + others;
console.log(`\nFirst load, without alphaTab: ${firstLoad} bytes compressed`);
console.log(`All application JavaScript, without alphaTab: ${total} bytes compressed (limit ${LIMIT})`);
console.log(`alphaTab (loaded on demand): ${alphaTab} bytes compressed`);
if (total > LIMIT) {
  console.error(`check-budget: ${total} bytes exceed the budget of ${LIMIT} bytes`);
  process.exit(1);
}
