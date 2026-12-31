// Prova della sveglia nel vero runtime di Cloudflare (workerd), con il server push simulato.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.WK ? `${process.env.WK}/` : import.meta.url);
const { Miniflare, Response } = require('miniflare'), ece = require('http_ece'), { createECDH, randomBytes } = require('node:crypto');
const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const sent = []; let answer = 201;
const root = fileURLToPath(new URL('../src/', import.meta.url));
const mf = new Miniflare({
  modulesRoot: root, modules: ['index.js', 'time.js', 'webpush.js'].map(p => ({ type: 'ESModule', path: root + p })), compatibilityDate: '2026-04-01',
  durableObjects: { ALARM: { className: 'Alarm', useSQLite: true } },
  bindings: { APP_URL: 'https://tommasocerbini.github.io/segnalibro/', PAIR_CODE: 'CODICE', VAPID_KEY: JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey)) },
  outboundService: async r => { sent.push({ url: r.url, h: r.headers, body: Buffer.from(await r.arrayBuffer()), at: Date.now() }); return new Response('', { status: answer }); },
});
const call = (m, p, body, code = 'CODICE') => mf.dispatchFetch(`https://x${p}`, { method: m, headers: { Authorization: `Bearer ${code}` }, body: body && JSON.stringify(body) });
const ua = createECDH('prime256v1'); ua.generateKeys(); const auth = randomBytes(16);
const subscription = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') } };
const at = ms => new Date(ms).toISOString().slice(11, 16), dev = { subscription, time: at(Date.now() + 36e5), tz: 'UTC' };
assert.equal((await call('PUT', '/device', dev, 'SBAGLIATO')).status, 401);
assert.equal((await call('GET', '/')).status, 404);
assert.equal((await call('OPTIONS', '/device', undefined, '')).status, 204);
for (const bad of [{ ...dev, time: '25:00' }, { ...dev, tz: 'X/Y' }, { ...dev, subscription: { ...subscription, endpoint: 'https://male.example/x' } }, { ...dev, subscription: { ...subscription, endpoint: 'https://male.example/.push.apple.com' } }, {}]) assert.equal((await call('PUT', '/device', bad)).status, 400);
assert.equal((await call('POST', '/test')).status, 502); // nessun telefono
const r = await call('PUT', '/device', dev); assert.equal(r.status, 200);
assert.ok(Math.abs((await r.json()).next - Date.now() - 36e5) < 61e3);
assert.equal((await call('POST', '/test')).status, 200);
const msg = JSON.parse(ece.decrypt(sent[0].body, { version: 'aes128gcm', privateKey: ua, authSecret: auth.toString('base64url') }));
assert.equal(msg.web_push, 8030); assert.equal(msg.notification.navigate, 'https://tommasocerbini.github.io/segnalibro/');
assert.match(sent[0].h.get('authorization'), /^vapid t=/);
// allarme vero: al prossimo minuto, puntuale
const next = Math.floor(Date.now() / 6e4) * 6e4 + 6e4, target = next - Date.now() < 1500 ? next + 6e4 : next;
await call('PUT', '/device', { ...dev, time: at(target) });
await new Promise(ok => setTimeout(ok, target - Date.now() + 1500));
assert.equal(sent.length, 2, 'l’allarme deve inviare una sola notifica'); assert.ok(sent[1].at >= target && sent[1].at - target < 1500);
answer = 410; assert.equal((await call('POST', '/test')).status, 502); answer = 201;
assert.equal((await call('POST', '/test')).status, 502); assert.equal(sent.length, 3); // iscrizione scaduta rimossa
await call('PUT', '/device', dev); assert.equal((await call('DELETE', '/device')).status, 200); assert.equal((await call('POST', '/test')).status, 502);
console.log('sveglia OK'); await mf.dispose();
