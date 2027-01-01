// Logica di calcolo: funzioni pure, nessun accesso a DOM, orologio o archivio.
import { addDays, diffDays, isISO, maxISO, minISO, weekday } from './dates.js';

export const DEFAULT_DELTA = 4;
export const BACKUP_EVERY_DAYS = 14;
export const SCHEMA = 2;
export const COLORS = 6;

export const emptyState = () => ({
  schema: SCHEMA,
  exams: [],
  settings: { freeWeekdays: [], freeDates: [], reviewWeekdays: [], reviewDates: [], studyDates: [] },
  meta: { lastBackup: null, backupSnooze: null, firstUse: null },
});

/* ---------- tipo di giornata ---------- */

/** Tipo fisso di un giorno della settimana: 'study', 'review' o 'free'. */
export const weeklyType = (settings, d) =>
  settings.freeWeekdays.includes(weekday(d)) ? 'free' : settings.reviewWeekdays.includes(weekday(d)) ? 'review' : 'study';

/** Tipo del giorno d: la scelta sulla singola data vince sulla regola settimanale. */
export const dayType = (settings, d) =>
  settings.freeDates.includes(d) ? 'free' : settings.reviewDates.includes(d) ? 'review'
    : settings.studyDates.includes(d) ? 'study' : weeklyType(settings, d);

export const isFree = (settings, d) => dayType(settings, d) === 'free';
/** Senza pagine nuove: libero o di ripasso. */
export const isOff = (settings, d) => dayType(settings, d) !== 'study';

const DATES = { free: 'freeDates', review: 'reviewDates', study: 'studyDates' }, WEEKDAYS = { free: 'freeWeekdays', review: 'reviewWeekdays' };

/** Cambia un singolo giorno, anche contro la regola settimanale. */
export function setDayType(settings, d, type) {
  const out = { ...settings };
  for (const k of Object.values(DATES)) out[k] = settings[k].filter(x => x !== d);
  if (type !== weeklyType(settings, d)) out[DATES[type]] = [...out[DATES[type]], d].sort();
  return out;
}

/** Accende o spegne un giorno fisso; lo stesso giorno non può essere insieme libero e di ripasso. */
export function toggleWeekday(settings, wd, type) {
  const on = settings[WEEKDAYS[type]].includes(wd), out = { ...settings };
  for (const k of Object.values(WEEKDAYS)) out[k] = settings[k].filter(x => x !== wd);
  if (!on) out[WEEKDAYS[type]] = [...out[WEEKDAYS[type]], wd].sort();
  // le eccezioni "si studia" valgono solo finché resta la regola che le ha create
  out.studyDates = settings.studyDates.filter(d => weekday(d) !== wd);
  return out;
}

/* ---------- piano ---------- */

export const lastStudyDay = exam => addDays(exam.date, -exam.delta - 1);

export function range(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const studyDays = (from, to, settings) => range(from, to).filter(d => !isOff(settings, d));

/** Divide in parti intere uguali; i primi giorni prendono la pagina in più. */
export function distribute(pages, days) {
  const plan = {};
  if (!days.length) return plan;
  const base = Math.floor(pages / days.length);
  const extra = pages % days.length;
  days.forEach((d, i) => { plan[d] = base + (i < extra ? 1 : 0); });
  return plan;
}

const sumLog = (exam, test) =>
  Object.entries(exam.log).reduce((s, [d, n]) => (test(d) ? s + n : s), 0);

/** Pagine fatte fino a d compreso (incluse quelle iniziali), mai oltre il totale. */
export const doneThrough = (exam, d) =>
  Math.min(exam.total, exam.initial + sumLog(exam, x => x <= d));

export const totalDone = exam => Math.min(exam.total, exam.initial + sumLog(exam, () => true));
export const remaining = exam => exam.total - totalDone(exam);
export const hasLog = (exam, d) => Object.hasOwn(exam.log, d);
export const currentPlan = exam => exam.plans[exam.plans.length - 1];

const makePlan = (exam, since, days, pages, doneStart) => ({
  since, total: exam.total, initial: exam.initial, doneStart, frozen: false, days: distribute(pages, days),
});

/** Crea un esame con il suo piano iniziale. */
export function createExam(input, settings, today) {
  const exam = { ...input, log: {}, plans: [], reviewed: [], grade: null, gradeAsk: null };
  const days = studyDays(exam.start, lastStudyDay(exam), settings);
  exam.plans = [makePlan(exam, minISO(exam.start, today), days, exam.total - exam.initial, exam.initial)];
  return exam;
}

/**
 * Nuovo piano da oggi, dopo una modifica a esame o giorni liberi.
 * `before` è l'esame prima della modifica: se la quota di oggi era già completata
 * resta tale, e il nuovo piano distribuisce il resto da domani.
 */
export function replan(exam, settings, today, before = exam) {
  const from = maxISO(today, exam.start);
  const days = studyDays(from, lastStudyDay(exam), settings);
  const doneStart = doneThrough(exam, addDays(today, -1));
  const left = exam.total - doneStart;
  const logged = Math.min(exam.log[today] ?? 0, left);
  const oldQuota = quotaOn(before, today);
  // se oggi non è (più) un giorno di studio non ha quota: le pagine segnate sono in anticipo
  const keepToday = days.includes(today) && oldQuota > 0 && logged >= oldQuota;
  let plan;
  if (keepToday) {
    plan = makePlan(exam, today, days.filter(d => d > today), left - logged, doneStart);
    plan.days = { [today]: logged, ...plan.days };
    plan.frozen = true;
  } else {
    plan = makePlan(exam, today, days, left, doneStart);
  }
  return { ...exam, plans: [...exam.plans.filter(p => p.since < today), plan] };
}

const PLAN_FIELDS = ['date', 'total', 'initial', 'delta', 'start'];

export function editExam(exam, changes, settings, today) {
  const next = { ...exam, ...changes };
  if (next.date !== exam.date) next.grade = next.gradeAsk = null; // nuovo appello, nuovo voto
  return PLAN_FIELDS.some(k => next[k] !== exam[k]) ? replan(next, settings, today, exam) : next;
}

/** Cambia i giorni liberi e ricalcola solo gli esami attivi il cui calendario cambia davvero. */
export function applySettings(state, settings, today) {
  const exams = state.exams.map(e => {
    if (isPast(e, today)) return e;
    const from = maxISO(today, e.start), to = lastStudyDay(e);
    const same = range(from, to).every(d => isOff(settings, d) === isOff(state.settings, d));
    return same ? e : replan(e, settings, today);
  });
  return { ...state, settings, exams };
}

/** Il piano in vigore nel giorno d. */
const planOn = (exam, d) => exam.plans.findLast(p => p.since <= d) ?? exam.plans[0];

/**
 * Quota del giorno d: pagine rimaste all'inizio di d, divise sui giorni rimasti.
 * Non dipende da ciò che si inserisce in d, quindi resta ferma durante la giornata.
 */
export function quotaOn(exam, d) {
  const p = planOn(exam, d);
  if (!p || !Object.hasOwn(p.days, d)) return 0;
  if (p.frozen && d === p.since) return p.days[d];
  const left = p.total - Math.min(p.total, p.initial + sumLog(exam, x => x < d));
  const n = Object.keys(p.days).filter(x => x >= d).length;
  return Math.ceil(left / n);
}

/** Previsione da oggi in poi: oggi la quota ferma, poi le pagine rimaste ridistribuite. */
export function forecast(exam, today) {
  const p = currentPlan(exam);
  const quota = quotaOn(exam, today);
  const days = Object.keys(p.days).filter(d => d > today).sort();
  const todayPages = hasLog(exam, today) ? exam.log[today] : quota;
  const left = Math.max(0, exam.total - doneThrough(exam, addDays(today, -1)) - todayPages);
  return { [today]: quota, ...distribute(left, days) };
}

/** Pagine previste in un giorno qualsiasi, passato o futuro. */
export const plannedOn = (exam, d, today) =>
  d <= today ? quotaOn(exam, d) : forecast(exam, today)[d] ?? 0;

/**
 * Scarto rispetto al piano iniziale (o all'ultimo ricalcolo):
 * positivo = avanti, negativo = indietro. Oggi conta solo se ha un inserimento.
 */
export function gap(exam, today) {
  const p = currentPlan(exam);
  const ref = hasLog(exam, today) ? today : addDays(today, -1);
  if (ref < p.since) return 0;
  const planned = Object.entries(p.days).reduce((s, [d, n]) => (d <= ref ? s + n : s), 0);
  return doneThrough(exam, ref) - p.doneStart - planned;
}

/* ---------- inserimento ---------- */

/** Massimo inseribile in d senza superare il totale dell'esame. */
export const maxLog = (exam, d) => Math.max(0, exam.total - exam.initial - sumLog(exam, x => x !== d));

/** n = null cancella l'inserimento (diverso da 0, che è un inserimento). */
export function setLog(exam, d, n) {
  const log = { ...exam.log };
  if (n === null) delete log[d];
  else log[d] = Math.min(maxLog(exam, d), Math.max(0, Math.floor(n)));
  return { ...exam, log };
}

/* ---------- stato ---------- */

export const isPast = (exam, today) => exam.date < today;

/**
 * past      esame passato (archivio)
 * exam      l'esame è oggi
 * done      pagine finite
 * future    lo studio non è ancora iniziato
 * nodays    pagine rimaste ma nessun giorno di studio
 * free      oggi è libero, si riprende più avanti
 * review    oggi è di ripasso, si riprende più avanti
 * study     oggi si studia
 */
export function status(exam, today, settings) {
  if (isPast(exam, today)) return 'past';
  if (exam.date === today) return 'exam';
  const quota = quotaOn(exam, today);
  if (remaining(exam) === 0) return quota > 0 ? 'study' : 'done';
  const days = Object.keys(currentPlan(exam).days);
  if (!days.some(d => d >= today)) return 'nodays';
  if (today < exam.start) return 'future';
  return days.includes(today) ? 'study' : dayType(settings, today) === 'review' ? 'review' : 'free';
}

export const isReviewDay = (exam, d) => d > lastStudyDay(exam) && d < exam.date;

/* ---------- ripasso ---------- */

/** In d è previsto un ripasso di questo esame: giorno scelto durante lo studio o ripasso finale. */
export const reviewDue = (exam, d, settings) =>
  d >= exam.start && d < exam.date && (isReviewDay(exam, d) || dayType(settings, d) === 'review');

export const isReviewed = (exam, d) => exam.reviewed.includes(d);
export const setReviewed = (exam, d, on) => ({ ...exam, reviewed: on ? [...new Set([...exam.reviewed, d])].sort() : exam.reviewed.filter(x => x !== d) });

/** Pagine da rivedere in d: tutte quelle fatte prima, e quante sono nuove dall'ultimo ripasso. */
export function toReview(exam, d) {
  const before = addDays(d, -1), all = doneThrough(exam, before), last = exam.reviewed.findLast(x => x < d);
  return { all, fresh: last ? all - doneThrough(exam, addDays(last, -1)) : all, first: !last };
}

/** Ripassi di oggi con qualcosa da rivedere. */
const reviewsOn = (exams, d, settings) => exams.filter(e => !isPast(e, d) && reviewDue(e, d, settings) && toReview(e, d).all > 0);
export const reviewLeft = (exams, d, settings) => reviewsOn(exams, d, settings).filter(e => !isReviewed(e, d)).reduce((n, e) => n + toReview(e, d).all, 0);

/* ---------- voto e storico ---------- */

/** Voto: '18'…'30', '30L' con lode, 'ok' idoneo, 'no' non superato, null da inserire. */
export const GRADES = [...Array.from({ length: 13 }, (_, i) => String(18 + i)), '30L', 'ok', 'no'];
export const needsGrade = (exam, today) => isPast(exam, today) && !exam.grade && !(exam.gradeAsk > today);

/** Media aritmetica dei voti numerici; la lode vale 30. */
export function average(exams) {
  const v = exams.map(e => parseInt(e.grade, 10)).filter(n => n >= 18);
  return v.length ? { mean: v.reduce((a, b) => a + b, 0) / v.length, count: v.length } : null;
}

/** Com'è andato lo studio di un esame. */
export function recap(exam, today) {
  const logs = Object.entries(exam.log).filter(([, n]) => n > 0).sort(), sum = logs.reduce((n, x) => n + x[1], 0);
  const planned = [...new Set(exam.plans.flatMap(p => Object.keys(p.days)))].filter(d => d < today && d < exam.date && quotaOn(exam, d) > 0);
  return {
    days: logs.length, perDay: logs.length ? Math.round(sum / logs.length) : 0, reviews: exam.reviewed.length,
    best: logs.reduce((a, x) => (!a || x[1] > a.n ? { d: x[0], n: x[1] } : a), null),
    skipped: planned.filter(d => !exam.log[d]).length, from: logs[0]?.[0] ?? null, to: logs.at(-1)?.[0] ?? null,
  };
}

/** Come uscire da "nessun giorno disponibile": delta più grande che funziona, giorni liberi usabili. */
export function suggestFix(exam, settings, today) {
  const from = maxISO(today, exam.start);
  let delta = null;
  for (let k = Math.min(exam.delta - 1, diffDays(from, exam.date) - 1); k >= 0; k--) {
    if (studyDays(from, addDays(exam.date, -k - 1), settings).length) { delta = k; break; }
  }
  const freeDays = range(from, lastStudyDay(exam)).filter(d => isOff(settings, d));
  return { delta, freeDays };
}

/** Anteprima durante la compilazione. */
export function preview(input, settings, today) {
  const left = Math.max(0, input.total - input.initial);
  const last = lastStudyDay(input);
  const from = maxISO(today, input.start), days = studyDays(from, last, settings);
  if (!left) return { kind: 'done' };
  if (!days.length) return { kind: 'nodays', ...suggestFix(input, settings, today) };
  return { kind: 'ok', perDay: Math.max(1, Math.round(left / days.length)), days: days.length, last: days[days.length - 1], left, reviews: range(from, last).filter(d => dayType(settings, d) === 'review').length };
}

/** Riepilogo della giornata su tutti gli esami. */
export function daySummary(exams, today) {
  let quota = 0, done = 0, covered = 0;
  for (const e of exams) {
    if (isPast(e, today)) continue;
    const q = quotaOn(e, today), l = e.log[today] ?? 0;
    quota += q; done += l; covered += Math.min(q, l);
  }
  return { quota, done, left: quota - covered, progress: quota ? covered / quota : 0, complete: quota > 0 && covered === quota };
}

/** Attivo: lo studio è iniziato (o ci sono già pagine segnate) e l'esame non è passato. */
export const isActive = (exam, today) => !isPast(exam, today) && (exam.start <= today || Object.values(exam.log).some(n => n > 0));

/** Avanzamento dell'intero esame. 100% solo quando è davvero finito. */
export function progress(exam) {
  const done = totalDone(exam);
  return { done, total: exam.total, ratio: done / exam.total, percent: Math.floor(100 * done / exam.total) };
}

/**
 * Com'è la giornata: unica fonte per schermata Oggi, mascotte, notifica e serie.
 * todo, partial, complete: ci sono pagine previste
 * extra: niente di previsto, ma pagine fatte lo stesso
 * reviewed: il ripasso di oggi è fatto
 * exam, stuck, free, review, finished, waiting, none: niente di previsto e niente di fatto
 */
export function dayKind(exams, today, settings) {
  const s = daySummary(exams, today), all = exams.filter(e => !isPast(e, today)).map(e => status(e, today, settings));
  const due = reviewsOn(exams, today, settings);
  if (s.complete) return 'complete';
  if (s.quota) return s.done ? 'partial' : 'todo';
  if (all.includes('exam')) return 'exam';
  if (all.includes('nodays')) return 'stuck';
  if (due.length && due.every(e => isReviewed(e, today))) return 'reviewed';
  if (s.done) return 'extra';
  if (all.includes('free')) return 'free';
  if (due.length || all.includes('review')) return 'review';
  return all.includes('done') ? 'finished' : all.length ? 'waiting' : 'none';
}

/** Punti per il grafico: pagine cumulate a fine giornata. */
export function series(exam, today) {
  const p = currentPlan(exam);
  const planDays = Object.keys(p.days).sort();
  const logs = Object.keys(exam.log).sort();
  const first = [exam.start, p.since, logs[0] ?? exam.start].reduce(minISO);
  const from = addDays(first, -1);
  const planFrom = addDays(planDays[0] ?? p.since, -1);
  let acc = p.doneStart;
  const plan = [{ d: planFrom, y: acc }];
  if (planDays.length) {
    for (const d of range(planDays[0], planDays[planDays.length - 1])) plan.push({ d, y: acc += p.days[d] ?? 0 });
  }
  const end = minISO(hasLog(exam, today) ? today : addDays(today, -1), exam.date);
  const done = [{ d: from, y: Math.min(exam.initial, exam.total) }];
  if (end > from) for (const d of range(first, end)) done.push({ d, y: doneThrough(exam, d) });
  return { from, to: exam.date, plan, done };
}

/* ---------- backup ---------- */

export function backupDue(state, today) {
  if (!state.exams.length) return false;
  if (state.meta.backupSnooze && today < state.meta.backupSnooze) return false;
  const last = state.meta.lastBackup ?? state.meta.firstUse;
  return !!last && diffDays(last, today) >= BACKUP_EVERY_DAYS;
}

const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const fail = msg => { throw new Error(msg); };
const pagesMap = m => isObj(m) && Object.entries(m).every(([d, n]) => isISO(d) && int(n, 0, 1e5));
const isoList = l => [...new Set((Array.isArray(l) ? l : []).filter(isISO))].sort();

const wdList = l => [...new Set((Array.isArray(l) ? l : []).filter(n => int(n, 0, 6)))].sort();

/** Controlla e ripulisce dati letti da un file: accetta solo i campi conosciuti. */
export function parseState(raw) {
  if (!isObj(raw) || !Array.isArray(raw.exams) || !isObj(raw.settings)) fail('Questo file non è un backup di Segnalibro.');
  if (!int(raw.schema, 1, 1e6)) fail('Questo file non è un backup di Segnalibro.');
  if (raw.schema > SCHEMA) fail('Il backup viene da una versione più recente. Aggiorna l’app e riprova.');
  const ids = new Set();
  const exams = raw.exams.map((e, i) => {
    const bad = () => fail(`Il backup è danneggiato (esame ${i + 1}).`);
    if (!isObj(e) || typeof e.id !== 'string' || !/^[\w-]{1,64}$/.test(e.id) || ids.has(e.id)) bad();
    ids.add(e.id);
    if (typeof e.name !== 'string' || !e.name.trim() || !isISO(e.date) || !isISO(e.start) || e.start > e.date) bad();
    if (!int(e.total, 1, 1e5) || !int(e.initial, 0, e.total) || !int(e.delta, 0, 365)) bad();
    if (!pagesMap(e.log) || !Array.isArray(e.plans) || !e.plans.length) bad();
    const plans = e.plans.map(p => {
      if (!isObj(p) || !isISO(p.since) || !int(p.total, 1, 1e5) || !int(p.initial, 0, 1e5) || !int(p.doneStart, 0, 1e5) || !pagesMap(p.days)) bad();
      return { since: p.since, total: p.total, initial: p.initial, doneStart: p.doneStart, frozen: p.frozen === true, days: { ...p.days } };
    }).sort((a, b) => (a.since < b.since ? -1 : 1));
    return {
      id: e.id, name: e.name.trim().slice(0, 60), color: int(e.color, 0, COLORS - 1) ? e.color : i % COLORS,
      date: e.date, start: e.start, total: e.total, initial: e.initial, delta: e.delta, log: { ...e.log }, plans,
      // dallo schema 2
      reviewed: isoList(e.reviewed), grade: GRADES.includes(e.grade) ? e.grade : null, gradeAsk: isISO(e.gradeAsk) ? e.gradeAsk : null,
    };
  });
  const s = raw.settings, m = isObj(raw.meta) ? raw.meta : {};
  const date = v => (isISO(v) ? v : null);
  return {
    schema: SCHEMA, exams,
    settings: {
      freeWeekdays: wdList(s.freeWeekdays), freeDates: isoList(s.freeDates),
      reviewWeekdays: wdList(s.reviewWeekdays).filter(n => !wdList(s.freeWeekdays).includes(n)), reviewDates: isoList(s.reviewDates), // dallo schema 2
      studyDates: isoList(s.studyDates),
    },
    meta: { lastBackup: date(m.lastBackup), backupSnooze: date(m.backupSnooze), firstUse: date(m.firstUse) },
  };
}
