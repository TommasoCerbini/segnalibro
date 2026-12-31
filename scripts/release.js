// Aggiorna versione e lista dei file nel service worker. Con --check verifica soltanto.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const ls = (dir, re) => readdirSync(new URL(dir, root)).filter(f => re.test(f)).sort().map(f => `./${dir}${f}`);
const files = ['./index.html', './manifest.webmanifest', ...ls('css/', /\.css$/), ...ls('js/', /\.js$/), ...ls('icons/', /\.png$/)];
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const strip = s => s.replace(/^const VERSION = .*$/m, '').replace(/^const FILES = .*$/m, '');
const h = createHash('sha256').update(strip(sw));
for (const f of files) h.update(f).update(readFileSync(new URL(f, root)));
const version = h.digest('hex').slice(0, 10);
const out = sw.replace(/^const VERSION = .*$/m, `const VERSION = '${version}';`)
  .replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(['./', ...files])};`);
if (process.argv.includes('--check')) {
  if (out !== sw) { console.error('sw.js non aggiornato: esegui "npm run release".'); process.exit(1); }
} else { writeFileSync(new URL('sw.js', root), out); console.log('Versione', version); }
