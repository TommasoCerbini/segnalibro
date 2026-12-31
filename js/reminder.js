// Testo della notifica, composto sul telefono con i dati locali.
import { daySummary, isPast, remaining, status } from './logic.js';
import { pages } from './format.js';

export function reminderText(state, today) {
  const exams = state.exams.filter(e => !isPast(e, today));
  if (!exams.length) return 'Nessun esame in programma.';
  const exam = exams.find(e => e.date === today);
  if (exam) return `Oggi c’è ${exam.name}. In bocca al lupo!`;
  const s = daySummary(exams, today);
  if (s.complete) return 'Giornata completata. Ottimo lavoro!';
  if (s.quota && !s.done) return `Oggi ${pages(s.quota)}. Segna quelle che hai fatto.`;
  if (s.quota) return `Ti ${s.left === 1 ? 'manca' : 'mancano'} ${pages(s.left)} per finire la giornata.`;
  if (exams.some(e => status(e, today) === 'nodays')) return `Restano ${pages(exams.reduce((n, e) => n + remaining(e), 0))} da sistemare. Apri l’app.`;
  return 'Oggi niente pagine da fare.';
}
