import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, diffDays, isISO, todayISO, weekday } from '../js/dates.js';
import * as L from '../js/logic.js';
import * as G from '../js/game.js';
import { fmtDay, fmtFull, gapText, il, previewText } from '../js/format.js';

const S = (o = {}) => ({ ...L.emptyState().settings, ...o });
const base = { id: 'a', name: 'Prova', color: 0, date: '2027-01-14', total: 166, initial: 0, delta: 4, start: '2026-12-31' };
const mk = (o = {}, s = S(), today = '2026-12-31') => L.createExam({ ...base, ...o }, s, today);
const sum = m => Object.values(m).reduce((a, b) => a + b, 0);
const count = (m, n) => Object.values(m).filter(x => x === n).length;

test('OBBLIGATORIO 1: ultimo giorno 09/01, 10 giorni, 6×17 + 4×16', () => {
  const p = L.currentPlan(mk()).days;
  assert.equal(L.lastStudyDay(base), '2027-01-09');
  assert.equal(Object.keys(p).length, 10);
  assert.equal(Object.keys(p).sort().at(-1), '2027-01-09');
  assert.deepEqual(Object.keys(p).sort().map(d => p[d]), [17, 17, 17, 17, 17, 17, 16, 16, 16, 16]);
  assert.equal(sum(p), 166);
});

test('OBBLIGATORIO 2: domenica libera, 9 giorni, 4×19 + 5×18', () => {
  const p = L.currentPlan(mk({}, S({ freeWeekdays: [6] }))).days;
  assert.equal(Object.keys(p).length, 9);
  assert.ok(!('2027-01-03' in p));
  assert.equal(count(p, 19), 4); assert.equal(count(p, 18), 5); assert.equal(sum(p), 166);
});

test('OBBLIGATORIO 3: 10 pagine invece di 17 → scarto -7, domani 18', () => {
  const e = L.setLog(mk(), '2026-12-31', 10);
  assert.equal(L.gap(e, '2026-12-31'), -7);
  assert.equal(gapText(-7), 'Sei indietro di 7 pagine');
  assert.equal(L.quotaOn(e, '2027-01-01'), 18);
  assert.equal(L.forecast(e, '2026-12-31')['2027-01-01'], 18);
  assert.equal(L.gap(e, '2027-01-01'), -7);
});

test('la quota di oggi non cambia mentre inserisco', () => {
  let e = mk();
  for (const n of [1, 6, 16, 17, 40]) { e = L.setLog(e, '2026-12-31', n); assert.equal(L.quotaOn(e, '2026-12-31'), 17); }
});

test('oggi entra nello scarto solo dopo un inserimento; zero esplicito conta', () => {
  let e = mk();
  assert.equal(L.gap(e, '2026-12-31'), 0);
  e = L.setLog(e, '2026-12-31', 17);
  assert.equal(L.gap(e, '2027-01-01'), 0);
  e = L.setLog(e, '2027-01-01', 0);
  assert.equal(L.gap(e, '2027-01-01'), -17);
  assert.equal(L.gap(L.setLog(e, '2027-01-01', null), '2027-01-01'), 0);
});

test('giorni senza inserimento valgono 0', () => {
  const e = mk();
  assert.equal(L.gap(e, '2027-01-02'), -34);
  assert.equal(L.quotaOn(e, '2027-01-02'), 21); // 166 / 8
});

test('correzione di un giorno passato', () => {
  const e = L.setLog(mk(), '2026-12-31', 17);
  assert.equal(L.gap(e, '2027-01-02'), -17);
  const f = L.setLog(e, '2027-01-01', 17);
  assert.equal(L.gap(f, '2027-01-02'), 0);
  assert.equal(L.quotaOn(f, '2027-01-02'), 17);
});

test('pagine in un giorno libero: quota 0 e scarto positivo', () => {
  const s = S({ freeWeekdays: [6] });
  let e = mk({}, s);
  for (const d of ['2026-12-31', '2027-01-01', '2027-01-02']) e = L.setLog(e, d, L.quotaOn(e, d));
  assert.equal(L.status(e, '2027-01-03', s), 'free');
  e = L.setLog(e, '2027-01-03', 5);
  assert.equal(L.quotaOn(e, '2027-01-03'), 0);
  assert.equal(L.gap(e, '2027-01-03'), 5);
});

test('modifica: ricalcola e riparte da zero per lo scarto', () => {
  let e = L.setLog(mk(), '2026-12-31', 10);
  e = L.editExam(e, { total: 200 }, S(), '2027-01-01');
  assert.equal(L.gap(e, '2027-01-01'), 0);
  assert.equal(sum(L.currentPlan(e).days), 190);
  assert.equal(L.quotaOn(e, '2027-01-01'), 22); // 190 / 9
  assert.equal(L.quotaOn(e, '2026-12-31'), 17); // il passato non si riscrive
  e = L.setLog(e, '2027-01-01', 20);
  assert.equal(L.gap(e, '2027-01-01'), -2);
});

test('modifica dopo aver completato oggi: oggi resta completato', () => {
  let e = L.setLog(mk(), '2026-12-31', 20);
  e = L.editExam(e, { delta: 2 }, S(), '2026-12-31');
  assert.equal(L.quotaOn(e, '2026-12-31'), 20);
  assert.equal(L.gap(e, '2026-12-31'), 0);
  assert.equal(L.quotaOn(e, '2027-01-01'), 14); // 146 / 11
  assert.equal(L.currentPlan(e).days['2027-01-01'], 14);
});

test('nome e colore non toccano il piano', () => {
  const e = mk();
  assert.equal(L.editExam(e, { name: 'X', color: 3 }, S(), '2027-01-02').plans, e.plans);
});

test('giorni liberi: ricalcolo solo degli esami coinvolti', () => {
  const st = { ...L.emptyState(), exams: [mk(), mk({ id: 'b', date: '2027-01-08' }), mk({ id: 'c', date: '2026-12-31', start: '2026-12-01' })] };
  const out = L.applySettings(st, L.setDayType(st.settings, '2027-01-07', 'free'), '2027-01-01');
  assert.notEqual(out.exams[0], st.exams[0]);
  assert.equal(out.exams[1], st.exams[1]);
  assert.equal(out.exams[2], st.exams[2]);
  assert.equal(sum(L.currentPlan(out.exams[0]).days), 166);
  assert.equal(L.gap(out.exams[0], '2027-01-01'), 0);
});

test('giorno singolo contro la regola settimanale', () => {
  let s = L.toggleWeekday(S(), 6, 'free');
  assert.ok(L.isFree(s, '2027-01-03'));
  s = L.setDayType(s, '2027-01-03', 'study');
  assert.ok(!L.isFree(s, '2027-01-03')); assert.ok(L.isFree(s, '2027-01-10'));
  s = L.setDayType(s, '2027-01-03', 'free');
  assert.deepEqual(s, S({ freeWeekdays: [6] }));
  s = L.setDayType(s, '2027-01-05', 'free');
  assert.ok(L.isFree(s, '2027-01-05'));
});

test('nessun giorno disponibile: suggerimenti', () => {
  const e = mk({ date: '2027-01-04' });
  assert.equal(L.status(e, '2026-12-31'), 'nodays');
  assert.deepEqual(L.suggestFix(e, S(), '2026-12-31'), { delta: 3, freeDays: [] });
  const all = S({ freeWeekdays: [0, 1, 2, 3, 4, 5, 6] });
  const f = L.suggestFix(mk({}, all), all, '2026-12-31');
  assert.equal(f.delta, null); assert.equal(f.freeDays.length, 10);
  assert.equal(L.preview({ ...base, date: '2027-01-04' }, S(), '2026-12-31').kind, 'nodays');
});

test('pagine rimaste nei giorni di ripasso', () => {
  const e = L.setLog(mk(), '2026-12-31', 100);
  assert.equal(L.status(e, '2027-01-10'), 'nodays');
  assert.equal(L.suggestFix(e, S(), '2027-01-10').delta, 3);
  const f = L.editExam(e, { delta: 3 }, S(), '2027-01-10');
  assert.equal(L.quotaOn(f, '2027-01-10'), 66);
});

test('pagine finite in anticipo e limite al totale', () => {
  let e = L.setLog(mk(), '2026-12-31', 999);
  assert.equal(e.log['2026-12-31'], 166);
  assert.equal(L.status(e, '2027-01-01'), 'done');
  assert.equal(L.quotaOn(e, '2027-01-01'), 0);
  assert.equal(sum(L.forecast(e, '2027-01-01')), 0);
});

test('stati: futuro, giorno d’esame, archivio', () => {
  assert.equal(L.status(mk({ start: '2027-01-05' }), '2026-12-31'), 'future');
  assert.equal(L.status(mk(), '2027-01-14'), 'exam');
  assert.equal(L.status(mk(), '2027-01-15'), 'past');
  assert.ok(L.isReviewDay(base, '2027-01-10') && L.isReviewDay(base, '2027-01-13'));
  assert.ok(!L.isReviewDay(base, '2027-01-09') && !L.isReviewDay(base, '2027-01-14'));
});

test('meno pagine che giorni, e pagine già fatte', () => {
  const p = L.currentPlan(mk({ total: 10, initial: 6 })).days;
  assert.equal(sum(p), 4); assert.equal(Object.keys(p).length, 10);
  assert.equal(L.totalDone(mk({ initial: 30 })), 30);
});

test('anteprima come da esempio', () => {
  assert.equal(previewText(L.preview(base, S(), '2026-12-31')), 'Circa 17 pagine al giorno fino al 9 gennaio');
  assert.equal(previewText(L.preview({ ...base, date: '2027-01-13' }, S(), '2026-12-31')), 'Circa 18 pagine al giorno fino all’8 gennaio');
});

test('date in italiano', () => {
  assert.equal(fmtDay('2027-01-01'), '1° gennaio'); assert.equal(fmtFull('2027-01-01'), 'Venerdì 1° gennaio');
  assert.equal(fmtDay('2027-01-11'), '11 gennaio'); assert.equal(il(fmtDay('2027-01-08')), 'l’8 gennaio');
});

test('riepilogo di giornata su più esami', () => {
  const a = L.setLog(mk(), '2026-12-31', 30), b = mk({ id: 'b' });
  const r = L.daySummary([a, b], '2026-12-31');
  assert.deepEqual([r.quota, r.done, r.left, r.complete], [34, 30, 17, false]);
});

test('progresso per esame: attivi solo quelli iniziati', () => {
  const a = L.setLog(mk(), '2026-12-31', 165), later = mk({ id: 'b', start: '2027-01-05' });
  assert.deepEqual(L.progress(a), { done: 165, total: 166, ratio: 165 / 166, percent: 99 });
  assert.equal(L.progress(L.setLog(a, '2026-12-31', 166)).percent, 100);
  assert.ok(L.isActive(a, '2026-12-31') && !L.isActive(a, '2027-01-15'));
  assert.ok(!L.isActive(later, '2026-12-31') && L.isActive(later, '2027-01-05') && L.isActive(L.setLog(later, '2026-12-31', 1), '2026-12-31'));
});

test('nessun giorno libero di partenza', () => assert.deepEqual(L.emptyState().settings, { freeWeekdays: [], freeDates: [], reviewWeekdays: [], reviewDates: [], studyDates: [] }));

test('oggi reso libero con pagine già fatte: niente quota, tutto anticipo', () => {
  const T = '2026-12-31', st = { ...L.emptyState(), exams: [L.setLog(mk(), T, 17)] };
  const out = L.applySettings(st, L.setDayType(st.settings, T, 'free'), T), e = out.exams[0];
  assert.deepEqual([L.quotaOn(e, T), L.gap(e, T), L.dayKind(out.exams, T, out.settings)], [0, 17, 'extra']);
  assert.equal(L.quotaOn(e, '2027-01-01'), 17); // 149 / 9
  assert.equal(G.stats(out, T).streak, 1);
  const back = L.applySettings(out, L.setDayType(out.settings, T, 'study'), T);
  assert.deepEqual([L.quotaOn(back.exams[0], T), L.dayKind(back.exams, T, back.settings)], [17, 'complete']);
});

test('gioco: serie, livelli, traguardi', () => {
  const st = (exams, settings = S()) => ({ ...L.emptyState(), exams, settings });
  let e = mk({}, S({ freeWeekdays: [6] })); const set = S({ freeWeekdays: [6] });
  const g0 = G.stats(st([e], set), '2026-12-31');
  assert.deepEqual([g0.streak, g0.xp, g0.level, g0.title], [0, 0, 1, 'Matricola']);
  for (const d of ['2026-12-31', '2027-01-01', '2027-01-02']) e = L.setLog(e, d, L.quotaOn(e, d));
  assert.equal(G.stats(st([e], set), '2027-01-02').streak, 3);
  assert.equal(G.stats(st([e], set), '2027-01-04').streak, 3); // domenica libera e oggi in corso non interrompono
  assert.equal(G.stats(st([e], set), '2027-01-05').streak, 0); // lunedì mancato
  assert.equal(G.stats(st([e], set), '2027-01-05').best, 3);
  const g = G.stats(st([e], set), '2027-01-04');
  assert.equal(g.xp, g.pages * 10 + 150);
  assert.deepEqual(g.week.map(w => w.state), ['open', 'next', 'next', 'next', 'next', 'next', 'next']);
  assert.deepEqual(G.rewards(g0, g), ['Livello 4: Lettore', 'Traguardo: Si parte', 'Traguardo: Costanza']);
  const fix = L.setLog(e, '2027-01-01', null); // correggere aggiorna anche la serie
  assert.deepEqual([G.stats(st([fix], set), '2027-01-02').streak, G.stats(st([fix], set), '2027-01-02').best], [0, 1]);
  assert.deepEqual([G.levelOf(149).level, G.levelOf(150).level, G.levelOf(350).level], [1, 2, 3]);
  assert.equal(G.stats(L.emptyState(), '2026-12-31').streak, 0);
});

test('date: cambio ora legale, bisestili, ora tarda', () => {
  assert.equal(addDays('2027-03-27', 1), '2027-03-28'); assert.equal(addDays('2027-03-28', 1), '2027-03-29');
  assert.equal(diffDays('2027-03-01', '2027-04-01'), 31); assert.equal(diffDays('2027-10-01', '2027-11-30'), 60);
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(todayISO(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(todayISO(new Date(2027, 0, 1, 0, 1)), '2027-01-01');
  assert.equal(weekday('2027-01-03'), 6); assert.equal(weekday('2027-01-04'), 0);
  assert.ok(!isISO('2027-02-30')); assert.ok(isISO('2027-02-28'));
});

test('promemoria backup ogni 14 giorni', () => {
  const st = { ...L.emptyState(), exams: [mk()] };
  st.meta = { firstUse: '2026-12-31', lastBackup: null, backupSnooze: null };
  assert.ok(!L.backupDue(st, '2027-01-13')); assert.ok(L.backupDue(st, '2027-01-14'));
  st.meta.backupSnooze = '2027-01-16'; assert.ok(!L.backupDue(st, '2027-01-14'));
  st.meta.lastBackup = '2027-01-14'; assert.ok(!L.backupDue(st, '2027-01-20'));
});

test('backup: andata e ritorno, file estranei rifiutati', () => {
  const st = { ...L.emptyState(), exams: [L.setLog(mk(), '2026-12-31', 10)] };
  assert.deepEqual(L.parseState(JSON.parse(JSON.stringify(st))), st);
  for (const bad of [null, [], {}, { exams: [], settings: {} }, { ...st, schema: 99 }, { ...st, exams: [{ ...st.exams[0], id: '"><img>' }] },
    { ...st, exams: [{ ...st.exams[0], total: '166' }] }, { ...st, exams: [{ ...st.exams[0], log: { ieri: 3 } }] }]) assert.throws(() => L.parseState(bad));
});

test('simulazioni casuali: somme esatte, scarto coerente, fine nei tempi', () => {
  let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 400; i++) {
    const today0 = addDays('2026-10-20', rnd(200));
    const settings = S({ freeWeekdays: rnd(2) ? [rnd(7)] : [] });
    const total = 1 + rnd(900);
    let e = mk({ date: addDays(today0, 6 + rnd(60)), start: addDays(today0, rnd(3)), total, initial: rnd(total), delta: rnd(4) }, settings, today0);
    const p0 = L.currentPlan(e).days;
    if (!Object.keys(p0).length) continue;
    assert.equal(sum(p0), total - e.initial);
    const v = Object.values(p0); assert.ok(Math.max(...v) - Math.min(...v) <= 1);
    const last = Object.keys(p0).sort().at(-1);
    for (let d = today0; d <= last; d = addDays(d, 1)) {
      const q = L.quotaOn(e, d);
      const f = L.forecast(e, d);
      assert.equal(f[d], q);
      assert.equal(sum(f), L.remaining(e));
      if (d === last) e = L.setLog(e, d, q); // l'ultimo giorno la quota chiude tutto
      else if (rnd(4)) e = L.setLog(e, d, rnd(2 * q + 2));
      assert.equal(L.quotaOn(e, d), q);
    }
    assert.equal(L.remaining(e), 0);
    assert.equal(L.gap(e, addDays(last, 1)), 0);
  }
});

test('giorno di ripasso: le pagine passano agli altri giorni e si vede cosa rivedere', () => {
  const T = '2027-01-02', st = { ...L.emptyState(), exams: [L.setLog(L.setLog(mk(), '2026-12-31', 17), '2027-01-01', 17)] };
  const out = L.applySettings(st, L.setDayType(st.settings, T, 'review'), T), e = out.exams[0], s = out.settings;
  assert.equal(L.quotaOn(e, T), 0); assert.equal(L.status(e, T, s), 'review');
  const f = L.forecast(e, T); assert.equal(sum(f), 132); assert.equal(f['2027-01-03'], 19); // 132 / 7
  assert.deepEqual(L.toReview(e, T), { all: 34, fresh: 34, first: true });
  assert.equal(L.dayKind([e], T, s), 'review');
  const r = L.setReviewed(e, T, true);
  assert.equal(L.dayKind([r], T, s), 'reviewed');
  assert.equal(G.stats({ ...out, exams: [r] }, T).streak, 3); assert.equal(G.stats(out, T).streak, 2); // non farlo non interrompe
  const later = L.setLog(r, '2027-01-03', 19);
  assert.deepEqual(L.toReview(later, '2027-01-10'), { all: 53, fresh: 19, first: false });
  assert.ok(L.reviewDue(later, '2027-01-10', s) && !L.reviewDue(later, '2027-01-14', s) && !L.reviewDue(later, '2027-01-04', s));
  assert.deepEqual(L.setReviewed(r, T, false).reviewed, []);
});

test('tipo di giornata: regola settimanale, eccezioni, mai due tipi insieme', () => {
  let s = L.toggleWeekday(S(), 6, 'review');
  assert.deepEqual(['2027-01-03', '2027-01-04'].map(d => L.dayType(s, d)), ['review', 'study']);
  s = L.setDayType(s, '2027-01-03', 'free'); assert.equal(L.dayType(s, '2027-01-03'), 'free');
  s = L.setDayType(s, '2027-01-03', 'study'); assert.equal(L.dayType(s, '2027-01-03'), 'study');
  s = L.setDayType(s, '2027-01-03', 'review'); assert.deepEqual(s, S({ reviewWeekdays: [6] }));
  s = L.toggleWeekday(s, 6, 'free'); assert.deepEqual(s, S({ freeWeekdays: [6] }));
  assert.equal(L.preview(base, L.toggleWeekday(S(), 6, 'review'), '2026-12-31').reviews, 1);
});

test('voto: si chiede dal giorno dopo, media, nuovo appello', () => {
  const e = mk(), D = '2027-01-15';
  assert.ok(!L.needsGrade(e, '2027-01-14') && L.needsGrade(e, D));
  assert.ok(!L.needsGrade({ ...e, gradeAsk: '2027-01-18' }, '2027-01-17') && L.needsGrade({ ...e, gradeAsk: '2027-01-18' }, '2027-01-18'));
  const g = x => ({ ...e, grade: x });
  assert.ok(!L.needsGrade(g('28'), D));
  assert.deepEqual(L.average([g('27'), g('30L'), g('ok'), g('no'), g(null)]), { mean: 28.5, count: 2 });
  assert.equal(L.average([g('ok')]), null);
  assert.equal(L.editExam(g('no'), { date: '2027-02-10' }, S(), D).grade, null);
  assert.equal(L.editExam(g('25'), { name: 'X' }, S(), D).grade, '25');
  let h = L.setLog(L.setLog(e, '2026-12-31', 17), '2027-01-02', 30); h = L.setReviewed(h, '2027-01-11', true);
  assert.deepEqual(L.recap(h, D), { days: 2, perDay: 24, reviews: 1, best: { d: '2027-01-02', n: 30 }, skipped: 8, from: '2026-12-31', to: '2027-01-02' });
});

test('backup dello schema 1: dati intatti e campi nuovi vuoti', () => {
  const e = L.setLog(mk(), '2026-12-31', 8), { reviewed, grade, gradeAsk, ...v1 } = e;
  const out = L.parseState({ schema: 1, exams: [v1], settings: { freeWeekdays: [6], freeDates: ['2026-12-31'], studyDates: [] }, meta: {} });
  assert.deepEqual(out.exams[0], e); assert.equal(out.schema, 2);
  assert.deepEqual(out.settings, S({ freeWeekdays: [6], freeDates: ['2026-12-31'] }));
  const full = { ...out, exams: [{ ...L.setReviewed(e, '2027-01-02', true), grade: '30L' }], settings: S({ reviewWeekdays: [2], reviewDates: ['2027-01-04'] }) };
  assert.deepEqual(L.parseState(JSON.parse(JSON.stringify(full))), full);
  assert.equal(L.parseState({ ...full, exams: [{ ...full.exams[0], grade: '31' }] }).exams[0].grade, null);
});
