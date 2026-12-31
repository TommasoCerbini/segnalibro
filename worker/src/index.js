// Sveglia di Segnalibro: conosce solo l'indirizzo per le notifiche dell'iPhone e l'orario.
// Esami e pagine non arrivano mai qui: il testo lo compone il telefono.
import { DurableObject } from 'cloudflare:workers';
import { nextFire, validTime, validZone } from './time.js';
import { push, unb64 } from './webpush.js';

// Formato "Declarative Web Push": se il telefono non riesce a comporre il testo, iOS mostra questo.
const payload = app => ({
  web_push: 8030, mutable: true,
  notification: { title: 'Segnalibro', body: 'Apri l’app e segna le pagine di oggi', navigate: app, lang: 'it', tag: 'oggi' },
});

const size = (s, n) => { try { return typeof s === 'string' && s.length < 200 && unb64(s).length === n; } catch { return false; } };
function validSub(s) {
  try {
    const u = new URL(s.endpoint);
    return s.endpoint.length < 1000 && u.protocol === 'https:' && !u.port && u.hostname.endsWith('.push.apple.com') && size(s.keys.p256dh, 65) && size(s.keys.auth, 16);
  } catch { return false; }
}

async function sameCode(a, b) {
  const h = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return crypto.subtle.timingSafeEqual(await h(a), await h(b));
}

export default {
  async fetch(req, env) {
    const headers = {
      'Access-Control-Allow-Origin': new URL(env.APP_URL).origin, Vary: 'Origin', 'Cache-Control': 'no-store',
      'Access-Control-Allow-Methods': 'PUT, DELETE, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400',
    };
    const reply = (status, body) => Response.json(body, { status, headers });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const route = `${req.method} ${new URL(req.url).pathname}`;
    if (!['PUT /device', 'DELETE /device', 'POST /test'].includes(route)) return reply(404, { error: 'not_found' });
    const code = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    if (!env.PAIR_CODE || !await sameCode(code, env.PAIR_CODE)) return reply(401, { error: 'code' });

    const alarm = env.ALARM.get(env.ALARM.idFromName('unico'));
    if (route === 'DELETE /device') { await alarm.clear(); return reply(200, { ok: true }); }
    if (route === 'POST /test') { const r = await alarm.send(); return reply(r.status >= 200 && r.status < 300 ? 200 : 502, r); }
    const text = await req.text();
    let d; try { d = text.length < 4000 ? JSON.parse(text) : null; } catch { d = null; }
    if (!d || !validSub(d.subscription) || !validTime(d.time) || !validZone(d.tz)) return reply(400, { error: 'data' });
    const { endpoint, keys: { p256dh, auth } } = d.subscription;
    return reply(200, { next: await alarm.set({ subscription: { endpoint, keys: { p256dh, auth } }, time: d.time, tz: d.tz }) });
  },
};

export class Alarm extends DurableObject {
  async schedule(device) {
    const t = nextFire(Date.now(), device.time, device.tz);
    await this.ctx.storage.setAlarm(t);
    return t;
  }
  async set(device) { await this.ctx.storage.put('device', device); return this.schedule(device); }
  async clear() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async send() {
    const device = await this.ctx.storage.get('device');
    if (!device) return { status: 404, reason: 'no_device' };
    const r = await push(device.subscription, payload(this.env.APP_URL), JSON.parse(this.env.VAPID_KEY), this.env.APP_URL);
    const reason = r.ok ? '' : (await r.text()).slice(0, 200);
    if (!r.ok) console.log('push', r.status, reason);
    if (r.status === 404 || r.status === 410) await this.clear(); // iscrizione scaduta: l'app si registra di nuovo
    return { status: r.status, reason };
  }
  async alarm(info) {
    const device = await this.ctx.storage.get('device');
    if (!device) return;
    let status = 0;
    try { ({ status } = await this.send()); } catch (e) { console.log('push', String(e)); }
    if (status === 404 || status === 410) return;
    // errore temporaneo: Cloudflare riprova da solo; dopo 4 tentativi si passa a domani
    if ((status === 0 || status === 429 || status >= 500) && (info?.retryCount ?? 0) < 4) throw new Error(`push ${status}`);
    await this.schedule(device);
  }
}
