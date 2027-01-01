// Gioco: serie, punti, livelli e traguardi. Tutto si ricava dalle pagine segnate,
// quindi correggere un giorno aggiorna anche il gioco e non c'è nulla di nuovo da salvare.
import { addDays, minISO, weekday } from './dates.js';
import { daySummary, isFree, isReviewed, remaining } from './logic.js';

export const XP_PAGE = 10, XP_DAY = 50;
const TITLES = [[20, 'Luminare'], [15, 'Dottore'], [11, 'Secchione'], [8, 'Stacanovista'], [5, 'Studioso'], [3, 'Lettore'], [1, 'Matricola']];
export const titleOf = level => TITLES.find(([l]) => level >= l)[1];

/** Punti per passare dal livello l al successivo: 150, 200, 250… */
const need = l => 100 + 50 * l;
export function levelOf(xp) {
  let level = 1, left = xp;
  while (left >= need(level)) { left -= need(level); level++; }
  return { level, into: left, need: need(level), title: titleOf(level) };
}

const BADGES = [
  ['first', 'Si parte', 'Segna la prima pagina', 'flag', 1, s => s.pages],
  ['streak3', 'Costanza', '3 giorni di fila', 'flame', 3, s => s.best],
  ['streak7', 'Settimana d’oro', '7 giorni di fila', 'flame', 7, s => s.best],
  ['streak14', 'Inarrestabile', '14 giorni di fila', 'flame', 14, s => s.best],
  ['p100', 'Centopagine', '100 pagine studiate', 'book', 100, s => s.pages],
  ['p500', 'Divoratore', '500 pagine studiate', 'book', 500, s => s.pages],
  ['big', 'Maratona', '40 pagine in un giorno', 'bolt', 40, s => s.top],
  ['extra', 'Fuori orario', 'Studia in un giorno libero', 'moon', 1, s => s.extra],
  ['review', 'Memoria di ferro', 'Completa 5 ripassi', 'refresh', 5, s => s.reviews],
  ['finish', 'Ultima pagina', 'Finisci le pagine di un esame', 'trophy', 1, s => s.finished],
  ['passed', 'Promosso', 'Supera un esame', 'check', 1, s => s.passed],
  ['lode', 'Con lode', 'Prendi 30 e lode', 'star', 1, s => s.lode],
];

/** 'done' completato, 'miss' mancato, 'open' oggi in corso, 'rest' niente da fare, 'next' futuro */
function dayState(exams, d, today) {
  if (d > today) return 'next';
  const s = daySummary(exams, d);
  // studiare quando non era previsto, o ripassare, vale come giornata fatta
  return !s.quota ? (s.done || exams.some(e => isReviewed(e, d)) ? 'done' : 'rest') : s.complete ? 'done' : d === today ? 'open' : 'miss';
}

export function stats(state, today) {
  const { exams } = state, perDay = {};
  for (const e of exams) for (const [d, n] of Object.entries(e.log)) perDay[d] = (perDay[d] ?? 0) + n;
  let run = 0, best = 0, daysDone = 0;
  if (exams.length) {
    // i giorni senza pagine previste (liberi, ripasso) non interrompono la serie; oggi in corso nemmeno
    for (let d = exams.map(e => e.plans[0].since).reduce(minISO); d <= today; d = addDays(d, 1)) {
      const s = dayState(exams, d, today);
      if (s === 'done') { run++; daysDone++; best = Math.max(best, run); } else if (s === 'miss') run = 0;
    }
  }
  const pages = Object.values(perDay).reduce((a, b) => a + b, 0);
  const monday = addDays(today, -weekday(today));
  const raw = {
    pages, best, streak: run, daysDone, top: Math.max(0, ...Object.values(perDay)),
    extra: Object.entries(perDay).filter(([d, n]) => n > 0 && isFree(state.settings, d)).length,
    reviews: new Set(exams.flatMap(e => e.reviewed)).size, lode: exams.filter(e => e.grade === '30L').length,
    passed: exams.filter(e => e.grade && e.grade !== 'no').length,
    finished: exams.filter(e => remaining(e) === 0 && Object.values(e.log).some(n => n > 0)).length,
  };
  return {
    ...raw, xp: pages * XP_PAGE + daysDone * XP_DAY, ...levelOf(pages * XP_PAGE + daysDone * XP_DAY),
    week: [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(monday, i); return { d, state: dayState(exams, d, today) }; }),
    badges: BADGES.map(([id, name, how, icon, goal, f]) => ({ id, name, how, icon, goal, value: Math.min(goal, f(raw)), have: f(raw) >= goal })),
  };
}

/** Novità da festeggiare tra prima e dopo un inserimento. */
export function rewards(before, after) {
  const out = [];
  if (after.level > before.level) out.push(`Livello ${after.level}: ${after.title}`);
  for (const b of after.badges) if (b.have && !before.badges.find(x => x.id === b.id).have) out.push(`Traguardo: ${b.name}`);
  return out;
}
