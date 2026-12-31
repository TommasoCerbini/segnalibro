import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('il service worker è aggiornato ai file dell’app', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/release.js', import.meta.url)), '--check']);
});
