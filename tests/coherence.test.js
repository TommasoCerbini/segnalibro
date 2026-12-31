// Coerenza: dopo sequenze casuali di azioni, tutte le schermate devono raccontare la stessa giornata.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../js/dates.js';
import * as L from '../js/logic.js';
import * as V from '../js/views.js';
import { stats } from '../js/game.js';
import { reminderText } from '../js/reminder.js';
import { gapText } from '../js/format.js';

const text = h => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

function check(st, today, seen) {
  const ex = V.active(st, today); if (!ex.length) return;
  const { html } = V.viewToday(st, today), hero = /<section class="hero"[\s\S]*?<\/section>/.exec(html)[0], ht = text(hero);
  const s = L.daySummary(ex, today), kind = /data-kind="(\w+)"/.exec(hero)[1], cal = V.viewCalendar(st, today, today.slice(0, 7)).html;
  const label = new RegExp(`data-d="${today}" aria-label="([^"]+)"`).exec(cal)[1], note = reminderText(st, today), g = stats(st, today);
  seen.add(kind);
  // riquadro, calendario, notifica e serie sulla stessa somma
  if (s.quota && !s.complete) { assert.match(ht, new RegExp(`(mancano|manca|aspettano|aspetta) ${s.left} pagin`)); assert.match(note, s.done ? new RegExp(`${s.left} pagin`) : new RegExp(`${s.quota} pagin`)); }
  assert.equal(s.quota > 0, label.includes('previste')); assert.equal(s.done > 0, /\d+ fatte/.test(label));
  if (s.done) { assert.doesNotMatch(ht + note, /niente pagine/i); assert.ok(!hero.includes('pal sleep'), kind); assert.doesNotMatch(note, /libero|Riposati/); }
  else assert.doesNotMatch(ht, /hai fatto|in più/i);
  if (kind === 'complete' || (!s.quota && s.done)) assert.ok(g.streak >= 1 && g.week.find(w => w.d === today).state === 'done');
  if (kind === 'free') assert.ok(L.isFree(st.settings, today));
  assert.equal(hero.includes('Oggi voglio studiare'), L.isFree(st.settings, today) && ex.some(e => L.status(e, today) === 'free'));
  // ogni scheda contro il riquadro, il dettaglio e il calcolo
  let left = 0;
  for (const e of ex) {
    const card = text(new RegExp(`<section class="card exam c${e.color}">[\\s\\S]*?</section>`).exec(html)[0]), q = L.quotaOn(e, today), n = e.log[today] ?? 0;
    left += Math.max(0, q - n);
    if (q) assert.ok(card.includes(`${n} di ${q} pagin`), card); else if (n) assert.match(card, new RegExp(`${n} pagin|fatto ${n} `));
    if (n) assert.doesNotMatch(card, /Oggi è libero/);
    if (L.status(e, today) === 'study') { assert.ok(card.includes(gapText(L.gap(e, today)))); assert.ok(!L.isFree(st.settings, today)); }
    const p = L.progress(e); assert.equal(hero.includes(`data-id="${e.id}"`), L.isActive(e, today));
    if (L.isActive(e, today)) assert.ok(ht.includes(`${p.done} di ${p.total}`));
    assert.ok(text(V.detail(e, st, today)).includes(`${p.done} fatte ${p.total - p.done} rimaste`));
    // le pagine del piano da oggi in poi sono esattamente quelle rimaste
    const f = L.forecast(e, today), future = Object.entries(f).reduce((a, [d, x]) => (d > today ? a + x : a), 0), rest = L.remaining(e);
    if (Object.keys(f).some(d => d > today)) assert.equal(future + (L.hasLog(e, today) ? 0 : f[today]), rest);
    for (const [d, x] of Object.entries(f)) if (d > today && x) assert.ok(!L.isFree(st.settings, d), `${d} è libero ma ha pagine`);
  }
  assert.equal(left, s.left);
}

test('dopo azioni casuali tutte le schermate concordano', () => {
  const seen = new Set(); let seed = 11; const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let k = 0; k < 120; k++) {
    let today = addDays('2026-12-20', rnd(60)), st = L.emptyState();
    for (let i = 0; i <= rnd(3); i++) {
      const total = 10 + rnd(300), start = addDays(today, rnd(3) ? 0 : rnd(12));
      st.exams.push(L.createExam({ id: `e${i}`, name: `Esame${i}`, color: i, date: addDays(start, 1 + rnd(25)), total, initial: rnd(2) ? 0 : rnd(total), delta: rnd(6), start }, st.settings, today));
    }
    for (let step = 0; step < 25; step++) {
      const e = st.exams[rnd(st.exams.length)], op = rnd(9), put = x => { st = { ...st, exams: st.exams.map(y => (y.id === x.id ? x : y)) }; };
      if (op <= 1) today = addDays(today, 1);
      else if (op <= 4 && !L.isPast(e, today)) put(L.setLog(e, today, [null, 0, 5, L.quotaOn(e, today), rnd(40)][rnd(5)]));
      else if (op === 5) { const d = addDays(today, -rnd(4)); if (d < e.date) put(L.setLog(e, d, rnd(20))); }
      else if (op === 6) { const d = addDays(today, rnd(3) ? 0 : rnd(9)); st = L.applySettings(st, L.setDayFree(st.settings, d, !L.isFree(st.settings, d)), today); }
      else if (op === 7) st = L.applySettings(st, L.toggleFreeWeekday(st.settings, rnd(7)), today);
      else if (!L.isPast(e, today)) put(L.editExam(e, [{ delta: rnd(6) }, { total: Math.max(e.initial, L.totalDone(e)) + rnd(50) + 1 }, { date: addDays(today, 2 + rnd(20)) }][rnd(3)], st.settings, today));
      check(st, today, seen);
    }
  }
  for (const k of ['todo', 'partial', 'complete', 'extra', 'free', 'review', 'stuck', 'exam', 'waiting', 'finished']) assert.ok(seen.has(k), `mai provato: ${k}`);
});
