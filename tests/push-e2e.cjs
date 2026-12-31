// Notifiche nell'app reale: aggiornamento dalla prima versione pubblicata, attivazione, testo composto sul telefono.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { execSync } = require('child_process');
const NEW = path.join(__dirname, '..'), OLD = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-')), SHOTS = process.env.SHOTS;
execSync(`git archive eef8df7 | tar x -C ${OLD}`, { cwd: NEW });
let root = OLD; const calls = [];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  let p = q.url.split('?')[0].replace(/^\/app\//, '/'); if (p === '/') p = '/index.html';
  if (p.startsWith('/_push')) {
    let b = ''; q.on('data', d => { b += d; }); q.on('end', () => {
      const ok = q.headers.authorization === 'Bearer GIUSTO';
      if (ok) calls.push([q.method, p, b && JSON.parse(b)]);
      r.writeHead(ok ? 200 : 401, { 'content-type': 'application/json' }); r.end('{}');
    }); return;
  }
  const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(f)] ?? 'text/plain' });
  r.end(p === '/js/config.js' ? `export const PUSH_URL='http://localhost:${srv.address().port}/app/_push';export const VAPID_PUBLIC='BAAA';` : fs.readFileSync(f));
});
(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const url = `http://localhost:${srv.address().port}/app/`, browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, locale: 'it-IT', timezoneId: 'Europe/Rome', permissions: ['notifications'] });
  await c.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: true });
    let sub = null; const mk = () => ({ endpoint: 'https://web.push.apple.com/x', toJSON: () => ({ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'a', auth: 'b' } }), unsubscribe: async () => { sub = null; } });
    PushManager.prototype.getSubscription = async () => sub; PushManager.prototype.subscribe = async () => (sub = mk());
    Notification.requestPermission = async () => window.__perm ?? 'granted';
  });
  const p = await c.newPage(), errs = []; p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.click('[data-act=new]');
  const iso = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 14); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`; });
  await p.fill('[name=name]', 'Storia'); await p.fill('[name=date]', iso); await p.fill('[name=total]', '166'); await p.click('[data-save]');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(300);
  // chi ha già installato l'app riceve la nuova versione e conserva i dati
  root = NEW; await p.click('[data-tab=settings]'); await p.click('[data-act=update]');
  await p.getByText('Nuova versione disponibile').waitFor({ timeout: 8000 });
  await Promise.all([p.waitForNavigation(), p.click('.toast:has-text("Nuova") button')]);
  await p.getByText("Storia").first().waitFor(); await p.click('[data-tab=settings]'); await p.getByText('Non attiva').waitFor();
  const toastGone = () => p.waitForTimeout(350);
  await p.click('[data-act=reminder]'); await toastGone(); if (SHOTS) await p.screenshot({ path: `${SHOTS}/50-notifica.png` });
  await p.fill('[data-push=time]', '20:30'); await p.fill('[data-push=code]', 'sbagliato'); await p.click('[data-act=push-on]'); await p.getByText('Il codice non è corretto').waitFor();
  await p.evaluate(() => { window.__perm = 'denied'; }); await p.click('[data-act=push-on]'); await p.getByText('Le notifiche sono bloccate').waitFor();
  await p.evaluate(() => { window.__perm = 'granted'; }); await p.fill('[data-push=code]', 'giu-sto'); await p.click('[data-act=push-on]');
  await p.getByText('Invia una prova').waitFor(); if (SHOTS) { await toastGone(); await p.screenshot({ path: `${SHOTS}/51-attiva.png` }); }
  assert.deepEqual(calls.at(-1), ['PUT', '/_push/device', { subscription: { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'a', auth: 'b' } }, time: '20:30', tz: 'Europe/Rome' }]);
  await p.click('[data-act=push-test]'); await p.getByText('Inviata').waitFor(); assert.equal(calls.at(-1)[1], '/_push/test');
  await p.fill('[data-push=time]', '21:15'); await p.click('[data-act=push-save]'); await p.getByText('Notifica alle 21:15').waitFor(); assert.equal(calls.at(-1)[2].time, '21:15');
  await p.click('dialog [data-close]'); await toastGone(); await p.getByText('Ogni giorno alle 21:15').waitFor();
  // impulso vero al service worker: testo dai dati locali
  await p.click('[data-tab=today]'); await p.click('[data-act=add][data-n="10"]'); await p.waitForTimeout(200);
  const cdp = await c.newCDPSession(p); let reg; cdp.on('ServiceWorker.workerRegistrationUpdated', e => { reg = e.registrations.find(x => !x.isDeleted)?.registrationId ?? reg; });
  // headless non mostra notifiche: si intercetta quella che il service worker chiede di mostrare
  const sw = c.serviceWorkers().at(-1);
  await sw.evaluate(() => { self.shown = []; self.registration.showNotification = async (t, o) => { self.shown.push(o.body); }; });
  await cdp.send('ServiceWorker.enable'); await p.waitForTimeout(300);
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(url).origin, registrationId: reg, data: '{"web_push":8030}' }); await p.waitForTimeout(600);
  const n = await sw.evaluate(() => self.shown);
  assert.deepEqual(n, ['Ti mancano 7 pagine per finire la giornata.']);
  await p.click('[data-tab=settings]'); await p.click('[data-act=reminder]'); await p.click('[data-act=push-off]'); await p.getByText('Codice di attivazione').waitFor(); assert.equal(calls.at(-1)[0], 'DELETE');
  assert.deepEqual(errs, []); console.log('notifiche OK'); await browser.close(); srv.close(); fs.rmSync(OLD, { recursive: true });
})().catch(e => { console.error(e); process.exit(1); });
