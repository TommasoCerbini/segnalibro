import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encrypt, unb64, b64, vapid } from '../worker/src/webpush.js';
import { nextFire, validTime, validZone } from '../worker/src/time.js';
import { reminderText } from '../js/reminder.js';
import * as L from '../js/logic.js';
import { PUSH_URL } from '../js/config.js';

test('cifratura: esempio della RFC 8291', async () => {
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', p = unb64(pub);
  const EC = { name: 'ECDH', namedCurve: 'P-256' };
  const jwk = { kty: 'EC', crv: 'P-256', x: b64(p.slice(1, 33)), y: b64(p.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' };
  const pair = { publicKey: await crypto.subtle.importKey('raw', p, EC, true, []), privateKey: await crypto.subtle.importKey('jwk', jwk, EC, false, ['deriveBits']) };
  const out = await encrypt('When I grow up, I want to be a watermelon',
    { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, { pair, salt: unb64('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('firma VAPID verificabile', async () => {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const h = await vapid('https://web.push.apple.com/abc', await crypto.subtle.exportKey('jwk', k.privateKey), 'https://esempio.it/');
  const [, a, c, s, pub] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
  const claims = JSON.parse(Buffer.from(c, 'base64url'));
  assert.equal(claims.aud, 'https://web.push.apple.com'); assert.ok(claims.exp - Date.now() / 1000 < 86400);
  assert.equal(unb64(pub).length, 65);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k.publicKey, unb64(s), new TextEncoder().encode(`${a}.${c}`)));
});

test('orario: fuso e ora legale', () => {
  const iso = (n, t, z = 'Europe/Rome') => new Date(nextFire(Date.parse(n), t, z)).toISOString();
  assert.equal(iso('2027-01-01T10:00:00Z', '21:00'), '2027-01-01T20:00:00.000Z');
  assert.equal(iso('2027-01-01T20:00:00Z', '21:00'), '2027-01-02T20:00:00.000Z');
  assert.equal(iso('2027-03-27T20:00:01Z', '21:00'), '2027-03-28T19:00:00.000Z'); // da qui ora legale
  assert.equal(iso('2027-10-30T19:00:01Z', '21:00'), '2027-10-31T20:00:00.000Z');
  assert.equal(iso('2027-01-01T23:30:00Z', '00:15'), '2027-01-02T23:15:00.000Z');
  assert.ok(validTime('09:05') && !validTime('24:00') && validZone('Europe/Rome') && !validZone('Marte/Nord'));
});

test('testo della notifica', () => {
  const T = '2026-12-31', e = L.createExam({ id: 'a', name: 'Prova', color: 0, date: '2027-01-14', total: 166, initial: 0, delta: 4, start: T }, L.emptyState().settings, T);
  const t = (x, d = T) => reminderText({ ...L.emptyState(), exams: x ? [x] : [] }, d);
  assert.equal(t(), 'Nessun esame in programma.');
  assert.equal(t(e), 'Oggi 17 pagine. Segna quelle che hai fatto.');
  assert.equal(t(L.setLog(e, T, 10)), 'Ti mancano 7 pagine per finire la giornata.');
  assert.equal(t(L.setLog(e, T, 16)), 'Ti manca 1 pagina per finire la giornata.');
  assert.equal(t(L.setLog(e, T, 17)), 'Giornata completata. Ottimo lavoro!');
  assert.equal(t(e, '2027-01-14'), 'Oggi c’è Prova. In bocca al lupo!');
  assert.equal(t(e, '2027-01-15'), 'Com’è andato Prova? Segna il voto.');
  const done = L.setLog(e, T, 166);
  assert.equal(t(done, '2027-01-11'), 'Oggi si ripassa: 166 pagine da rivedere.');
  assert.equal(t(L.setReviewed(done, '2027-01-11', true), '2027-01-11'), 'Ripasso fatto. Ottimo lavoro!');
  assert.match(t(e, '2027-01-11'), /Restano 166 pagine/);
});

test('la CSP consente la sveglia', () => {
  if (PUSH_URL) assert.ok(readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes(`connect-src 'self' ${PUSH_URL};`));
});
