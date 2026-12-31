// Iscrizione alle notifiche. Alla sveglia arrivano solo indirizzo push, orario e fuso.
import * as db from './db.js';
import { PUSH_URL, VAPID_PUBLIC } from './config.js';

const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const permission = () => (supported() ? Notification.permission : 'default');
export const read = async () => (await db.load('push').catch(() => null)) ?? null;

export class PushError extends Error { constructor(kind) { super(kind); this.kind = kind; } }

async function call(method, path, code, body) {
  let r;
  try {
    r = await fetch(PUSH_URL + path, { method, headers: { Authorization: `Bearer ${code}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  } catch { throw new PushError('network'); }
  if (r.status === 401) throw new PushError('code');
  if (!r.ok) throw new PushError('server');
  return r.json();
}

async function subscription() {
  const { pushManager } = await navigator.serviceWorker.ready;
  return await pushManager.getSubscription() ?? pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(VAPID_PUBLIC) });
}

async function register(code, time, today) {
  let sub;
  try { sub = (await subscription()).toJSON(); } catch { throw new PushError('subscribe'); }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await call('PUT', '/device', code, { subscription: { endpoint: sub.endpoint, keys: sub.keys }, time, tz });
  const saved = { code, time, tz, endpoint: sub.endpoint, synced: today };
  await db.save('push', saved);
  return saved;
}

/** Da chiamare direttamente dal tocco: iOS mostra la richiesta solo così. */
export async function enable(code, time, today) {
  if (await Notification.requestPermission() !== 'granted') throw new PushError('denied');
  return register(code, time, today);
}
export const test = code => call('POST', '/test', code);
export async function disable(saved) {
  await call('DELETE', '/device', saved.code);
  await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe();
  await db.save('push', null);
}

/** Una volta al giorno, o se cambiano iscrizione e fuso: rinnova la registrazione in silenzio. */
export async function sync(saved, today) {
  if (!saved || permission() !== 'granted') return saved;
  const cur = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (saved.synced === today && cur?.endpoint === saved.endpoint && tz === saved.tz) return saved;
  return register(saved.code, saved.time, today);
}
