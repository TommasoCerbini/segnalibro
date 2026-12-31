// Aggiorna versione e lista dei file nel service worker. Con --check verifica soltanto.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const ls = (dir, re) => readdirSync(new URL(dir, root)).filter(f => re.test(f)).sort().map(f => `./${dir}${f}`);
const check = process.argv.includes('--check');

// sw-lib.js: i moduli usati dal service worker, uniti in un solo script classico.
const lib = `// Generato da "npm run release" da js/*.js: non modificare.\nself.segnalibro = (() => {\n${
  ['dates', 'logic', 'format', 'reminder', 'db'].map(m => readFileSync(new URL(`js/${m}.js`, root), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n')
}\nreturn { load, parseState, reminderText, todayISO };\n})();\n`;
const libUrl = new URL('sw-lib.js', root);
if (!check) writeFileSync(libUrl, lib);
else if (readFileSync(libUrl, 'utf8') !== lib) { console.error('sw-lib.js non aggiornato: esegui "npm run release".'); process.exit(1); }

const files = ['./index.html', './manifest.webmanifest', ...ls('css/', /\.css$/), ...ls('js/', /\.js$/), ...ls('icons/', /\.png$/)];
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const strip = s => s.replace(/^const VERSION = .*$/m, '').replace(/^const FILES = .*$/m, '');
const h = createHash('sha256').update(strip(sw)).update(lib);
for (const f of files) h.update(f).update(readFileSync(new URL(f, root)));
const version = h.digest('hex').slice(0, 10);
const out = sw.replace(/^const VERSION = .*$/m, `const VERSION = '${version}';`)
  .replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(['./', ...files])};`);
if (check) {
  if (out !== sw) { console.error('sw.js non aggiornato: esegui "npm run release".'); process.exit(1); }
} else { writeFileSync(new URL('sw.js', root), out); console.log('Versione', version); }
