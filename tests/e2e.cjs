// Prova dell'app reale a misura iPhone. Schermate in $SHOTS (facoltativo).
const LIMIT = 8000;
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let patchSw = s => s;
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/app\//, '/'); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(f)] ?? 'text/plain' });
  r.end(p === '/sw.js' ? patchSw(fs.readFileSync(f, 'utf8')) : fs.readFileSync(f));
});
(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const url = `http://localhost:${srv.address().port}/app/`;
  const browser = await chromium.launch();
  const ctx = async (scheme = 'light', standalone = true, size = { width: 393, height: 852 }) => {
    const c = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: scheme, locale: 'it-IT', timezoneId: 'Europe/Rome', acceptDownloads: true });
    if (standalone) await c.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    const p = await c.newPage(); p.setDefaultTimeout(LIMIT); p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && p.errs.push(m.text()));
    await p.clock.setFixedTime(new Date('2026-12-31T18:00:00+01:00'));
    await p.goto(url); return p;
  };
  // tastiera iOS simulata: si riduce solo la parte visibile, e la pagina può spostarsi
  const keyboard = (p, h, top = 0) => p.evaluate(([h, top]) => {
    const v = window.visualViewport;
    for (const [k, x] of [['height', h], ['offsetTop', top]]) Object.defineProperty(v, k, { configurable: true, get: () => x });
    v.dispatchEvent(new Event('resize'));
  }, [h, top]);
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(450); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const has = async (p, t, sel = 'body') => { await p.locator(sel).getByText(t).first().waitFor({ timeout: 3000 }); };
  const overflow = async p => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'scorrimento orizzontale');
  const add = async (p, name, date, total) => {
    await p.click('[data-act=tab][data-tab=exams]'); await p.click('[data-act=new]');
    await p.fill('[name=name]', name); await p.fill('[name=date]', date); await p.fill('[name=total]', String(total));
  };
  const tab = (p, t) => p.click(`[data-tab=${t}]`);

  // Safari, prima dell'installazione
  let g = await ctx('light', false); await has(g, 'Installa Segnalibro'); await shot(g, '01-installa'); await g.context().close();

  const p = await ctx();
  await has(p, 'Il tuo prossimo esame?'); await shot(p, '02-vuoto');
  await p.click('[data-act=new]'); await p.click('[data-save]'); await has(p, 'Scrivi il nome'); await shot(p, '03-errori'); await p.click('dialog [data-close]'); await p.waitForTimeout(300);
  await add(p, 'Storia Moderna', '2027-01-14', 166);
  await has(p, 'Circa 17 pagine al giorno fino al 9 gennaio', 'dialog'); await shot(p, '04-form');
  await p.click('dialog summary'); await shot(p, '05-form-opzioni');
  await p.click('[data-save]'); await has(p, 'Oggi ti aspettano'); await shot(p, '06-oggi');
  assert.equal(await p.locator('.hero .now .num').innerText(), '17');

  assert.match(await p.locator('.hero .all').innerText(), /Storia Moderna\s*0 di 166\s*0%/);

  // con la tastiera il foglio resta tutto nella parte visibile
  await p.click('[data-tab=exams]'); await p.click('[data-act=new]'); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => document.activeElement.matches('input')), false, 'la tastiera non deve aprirsi da sola');
  await p.click('[name=name]');
  for (const top of [0, 120]) {
    await keyboard(p, 516, top); await p.waitForTimeout(80);
    const box = s => p.locator(s).evaluate(e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; });
    const [a, b] = await box('dialog'), [n] = await box('[data-f=name]'), [, save] = await box('[data-save]'), [, tot] = await box('[data-f=total]'), [foot] = await box('.sf');
    assert.ok(a >= top && b <= top + 516.5 && n > a && save < b && tot <= foot, JSON.stringify({ top, a, b, n, save, tot, foot }));
    if (!top) await shot(p, '05b-tastiera');
  }
  await keyboard(p, 852); await p.click('dialog [data-close]'); await p.waitForTimeout(300); await p.click('[data-tab=today]');

  // caso obbligatorio 3
  await p.click('[data-act=add][data-n="10"]');
  await has(p, 'Sei indietro di 7 pagine'); await has(p, 'pagine su 17'); await shot(p, '07-meno7');
  assert.equal(await p.locator('.hero .now .num').innerText(), '7');
  await p.click('[data-act=add][data-n="-1"]'); await has(p, 'Sei indietro di 8 pagine'); await p.click('[data-act=add][data-n="1"]');
  await p.click('[data-act=poke]');
  await tab(p, 'calendar');
  assert.match(await p.locator('[data-d="2026-12-31"]').getAttribute('aria-label'), /10 fatte, 17 previste/);
  await p.click('[aria-label="Mese successivo"]');
  assert.match(await p.locator('[data-d="2027-01-01"]').getAttribute('aria-label'), /18 previste/);
  await shot(p, '08-gennaio');

  // giorno dopo: quota 18; giorno libero ricalcola
  await p.clock.setFixedTime(new Date('2027-01-01T08:00:00+01:00')); await p.reload();
  await has(p, 'Oggi ti'); assert.equal(await p.locator('.hero .now .num').innerText(), '18');
  await tab(p, 'calendar'); await p.click('[data-d="2027-01-03"]'); await shot(p, '09-foglio-giorno');
  await p.click('dialog [data-t=free]'); await p.waitForTimeout(200);
  assert.equal(await p.locator('dialog [data-t=free]').getAttribute('aria-pressed'), 'true');
  await p.click('dialog [data-close]'); await p.waitForTimeout(300);
  assert.match(await p.locator('[data-d="2027-01-03"]').getAttribute('aria-label'), /libero/);
  // correzione di un giorno passato
  await p.click('[aria-label="Mese precedente"]'); await p.click('[data-d="2026-12-31"]');
  await p.fill('dialog [data-day-input]', '30'); await p.locator('dialog [data-day-input]').blur(); await p.waitForTimeout(200);
  await p.click('dialog [data-close]'); await p.waitForTimeout(300);
  assert.match(await p.locator('[data-d="2026-12-31"]').getAttribute('aria-label'), /30 fatte/);
  await tab(p, 'today'); assert.equal(await p.locator('.hero .now .num').innerText(), '17'); // 136 / 8

  // il caso segnalato: oggi libero con pagine già fatte. Tutto deve dire la stessa cosa.
  await p.click('[data-act=add][data-n="5"]'); await tab(p, 'calendar'); await p.dblclick('[data-d="2027-01-01"]'); await p.waitForTimeout(400);
  assert.equal(await p.locator('dialog [data-t=study]').getAttribute('aria-pressed'), 'true'); // il doppio tocco non ha cambiato nulla
  await shot(p, '09b-oggi-foglio'); await p.click('dialog [data-t=free]'); await p.waitForTimeout(200); await p.click('dialog [data-close]'); await p.waitForTimeout(300);
  await tab(p, 'today'); await has(p, '5 pagine in più!'); await has(p, 'Sei avanti di 5 pagine'); assert.equal(await p.getByText('niente pagine').count(), 0); assert.equal(await p.locator('.pal.sleep').count(), 0); await p.waitForTimeout(2600); await shot(p, '09c-libero-con-pagine');
  await tab(p, 'settings'); await shot(p, '09d-date'); await tab(p, 'today');
  await p.click('.hero [data-act=day-type]'); await has(p, 'Oggi ti mancano'); await p.click('[data-act=entry]'); await p.click('[data-clear]'); await has(p, 'Oggi ti aspettano'); await p.waitForTimeout(300);

  // oggi di ripasso: le pagine si spostano, poi si torna indietro
  await p.click('[data-t=review]'); await has(p, 'Oggi si ripassa'); await has(p, 'Ripassa le 30 pagine fatte finora'); await p.waitForTimeout(300); await shot(p, '09e-ripasso');
  await p.click('.card [data-act=review]'); await has(p, 'Ripasso fatto!'); await p.waitForTimeout(2800); await shot(p, '09f-ripassato');
  await tab(p, 'calendar'); assert.match(await p.locator('[data-d="2027-01-01"]').getAttribute('aria-label'), /ripasso fatto/); await shot(p, '09g-cal');
  await p.click('[data-d="2027-01-01"]'); await p.waitForTimeout(400); await shot(p, '09h-foglio'); await p.click('dialog [data-act=review]'); await p.click('dialog [data-t=study]'); await p.click('dialog [data-close]'); await p.waitForTimeout(300);
  await tab(p, 'today'); await has(p, 'Oggi ti aspettano');

  // numero libero, completamento, annulla
  await p.click('[data-act=entry]'); await p.fill('#n', '2'); await p.click('dialog .entry [data-n="1"]'); await shot(p, '10-numero'); await p.click('[data-ok]'); await has(p, 'pagine su 17');
  await p.waitForTimeout(300); await p.click('[data-act=entry]'); await shot(p, '10b-cancella'); await p.click('[data-clear]'); await has(p, 'Inserimento cancellato'); await has(p, 'Oggi ti aspettano');
  await p.locator('.toast button').click(); await has(p, 'pagine su 17');
  await p.waitForTimeout(300);
  await p.click('[data-act=all]'); await has(p, 'Giornata completata!'); if (SHOTS) { await p.waitForTimeout(500); await shot(p, '11-festa'); }
  await shot(p, '11b-completa'); await p.click('[data-act=game]'); await shot(p, '11c-progressi'); await p.locator('dialog .sb').evaluate(e => e.scrollTo(0, 9999)); await shot(p, '11d-traguardi'); await p.click('dialog [data-close]'); await p.waitForTimeout(300);
  await p.click('[data-act=add][data-n="-1"]'); await has(p, 'Oggi ti manca'); await p.click('[data-act=entry]'); await p.fill('#n', '3'); await p.click('[data-ok]'); await has(p, 'Oggi ti mancano'); await p.waitForTimeout(300);

  // secondo esame, nessun giorno disponibile
  await add(p, 'Analisi <b>II</b>', '2027-01-05', 60);
  await has(p, 'Nessun giorno di studio disponibile', 'dialog'); await shot(p, '12-nessun-giorno');
  await p.click('dialog [data-act=fix-delta]'); await has(p, 'Circa 60 pagine', 'dialog');
  await p.click('dialog summary'); await p.click('[data-delta="-1"]'); await p.click('[data-delta="-1"]'); await p.click('[data-save]');
  await p.waitForTimeout(400); await shot(p, '13-due-esami'); await overflow(p);
  await tab(p, 'exams'); await shot(p, '14-esami');
  await p.click('[data-act=open]:has-text("Storia")'); await p.locator('[data-chart]').click({ position: { x: 90, y: 100 } });
  assert.match(await p.locator('[data-read]').innerText(), /piano \d+/); await shot(p, '15-dettaglio');
  await p.locator('dialog details summary').click(); await p.locator('dialog .cellbtn').first().click(); await p.fill('#n', '28'); await p.click('[data-ok]'); await p.waitForTimeout(300);
  await p.locator('dialog .cellbtn').first().getByText('28').waitFor(); await shot(p, '15b-giorni'); await p.locator('dialog .cellbtn').first().click(); await p.fill('#n', '30'); await p.click('[data-ok]'); await p.waitForTimeout(300);
  await p.click('dialog [data-act=edit]'); await p.fill('[name=total]', '200'); await p.click('[data-save]'); await p.waitForTimeout(400);
  await p.click('dialog [data-act=delete]'); await has(p, 'Eliminare Storia'); await shot(p, '16-elimina');
  await p.locator('dialog').last().getByText('Annulla').click(); await p.waitForTimeout(300);
  await p.locator('dialog [data-close]').click(); await p.waitForTimeout(300);

  // impostazioni, guida, backup
  await tab(p, 'settings'); await p.click('[data-act=weekday][data-t=free][data-n="6"]'); await shot(p, '17-impostazioni');
  await p.click('[data-act=reminder]'); await p.waitForTimeout(300); await p.click('[data-act=guide]'); await shot(p, '18-guida'); await p.locator('dialog [data-close]').last().click(); await p.waitForTimeout(300); await p.click('dialog [data-close]'); await p.waitForTimeout(300);
  await p.evaluate(() => { navigator.canShare = () => false; });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=export]')]);
  const file = await dl.path(), saved = JSON.parse(fs.readFileSync(file));
  assert.equal(saved.exams.length, 2);
  const imp = async (pg, content) => { const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.click('[data-act=import]')]); await fc.setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(content) }); };
  await imp(p, '{"a":1}'); await has(p, 'non è un backup');
  // tre percorsi indipendenti, in parallelo
  const dark = async () => {
  const q = await ctx('dark'); await tab(q, 'settings'); await imp(q, fs.readFileSync(file)); await has(q, 'Backup ripristinato');
  await q.clock.setFixedTime(new Date('2027-01-16T08:00:00+01:00')); await q.reload(); 
  // dopo l'esame: voto, storico, dettaglio
  await has(q, 'Com’è andato Storia Moderna?'); await shot(q, '24-chiede-voto');
  await q.locator('[data-act=grade-later]').first().click(); await has(q, 'Te lo richiedo'); await q.locator('.toast button').click(); await q.waitForTimeout(200);
  const ask = t => q.locator(`.exam:has-text("${t}") [data-act=grade]`).click();
  await ask('Storia'); await shot(q, '25-voto'); await q.click('[data-grade="28"]'); await has(q, '28!'); await q.waitForTimeout(600); await shot(q, '26-festa-voto');
  await ask('Analisi'); await q.waitForTimeout(400); await q.click('[data-grade="no"]'); await q.waitForTimeout(3000); await has(q, 'Nessun esame in arrivo');
  await tab(q, 'exams'); await has(q, 'Storico'); await has(q, 'Media aritmetica'); await shot(q, '27-storico');
  await q.click('[data-act=open]:has-text("Storia")'); await has(q, 'Come hai studiato'); await shot(q, '28-dettaglio-storico'); await q.click('dialog [data-close]'); await q.waitForTimeout(300);
  await q.click('[data-act=open]:has-text("Analisi")'); await q.click('[data-act=retry]'); assert.equal(await q.locator('[name=total]').inputValue(), '60'); await q.waitForTimeout(300);
  await q.locator('dialog [data-close]').last().click(); await q.waitForTimeout(300); await q.click('dialog [data-close]'); await q.waitForTimeout(300);
  await q.clock.setFixedTime(new Date('2027-01-15T08:00:00+01:00')); await q.reload(); await tab(q, 'settings');
  await q.clock.setFixedTime(new Date('2027-01-02T08:00:00+01:00')); await q.reload();
  await has(q, 'Oggi ti'); await shot(q, '20-scuro-oggi'); await tab(q, 'calendar'); await shot(q, '21-scuro-cal');
  await tab(q, 'exams'); await q.click('[data-act=open]:has-text("Storia")'); await shot(q, '22-scuro-dettaglio');
  await q.clock.setFixedTime(new Date('2027-01-10T08:00:00+01:00')); await q.reload(); await has(q, 'non ci sono giorni di studio'); await shot(q, '23-scuro-avviso');
  await q.clock.setFixedTime(new Date('2027-01-14T08:00:00+01:00')); await q.reload(); await has(q, 'In bocca al lupo'); return q; };

  // schermo piccolo
  const small = async () => {
  const s = await ctx('light', true, { width: 320, height: 568 }); await tab(s, 'settings'); await imp(s, fs.readFileSync(file)); await has(s, 'ripristinato');
  for (const t of ['today', 'calendar', 'exams', 'settings']) { await tab(s, t); await overflow(s); await shot(s, `30-piccolo-${t}`); }
  return s; };

  // offline e aggiornamento, dati intatti
  const update = async () => {
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(300);
  await p.context().setOffline(true); await p.reload(); await has(p, 'Oggi ti'); await p.context().setOffline(false);
  patchSw = x => x.replace(/VERSION = '/, "VERSION = 'nuova-");
  await p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await has(p, 'Nuova versione disponibile'); await shot(p, '40-aggiornamento');
  await Promise.all([p.waitForNavigation(), p.click('.toast:has-text("Nuova") button')]);
  await has(p, 'Storia Moderna'); await has(p, 'Analisi <b>II</b>');
  assert.equal((await p.evaluate(() => caches.keys())).length, 1); return p; };
  for (const x of await Promise.all([dark(), small(), update()])) assert.deepEqual(x.errs, []);
  console.log('e2e OK'); await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
