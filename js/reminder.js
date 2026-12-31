// Testo della notifica, composto sul telefono con i dati locali.
import { dayKind, daySummary, isPast, remaining, status } from './logic.js';
import { pages } from './format.js';

export function reminderText(state, today) {
  const exams = state.exams.filter(e => !isPast(e, today));
  if (!exams.length) return 'Nessun esame in programma.';
  const s = daySummary(exams, today);
  switch (dayKind(exams, today)) {
    case 'complete': return 'Giornata completata. Ottimo lavoro!';
    case 'todo': return `Oggi ${pages(s.quota)}. Segna quelle che hai fatto.`;
    case 'partial': return `Ti ${s.left === 1 ? 'manca' : 'mancano'} ${pages(s.left)} per finire la giornata.`;
    case 'exam': return `Oggi c’è ${exams.find(e => e.date === today).name}. In bocca al lupo!`;
    case 'stuck': return `Restano ${pages(exams.filter(e => status(e, today) === 'nodays').reduce((n, e) => n + remaining(e), 0))} da sistemare. Apri l’app.`;
    case 'extra': return `Oggi hai fatto ${pages(s.done)} in più. Sei già avanti!`;
    case 'free': return 'Oggi è un tuo giorno libero. Riposati.';
    case 'review': return 'Oggi si ripassa, niente pagine nuove.';
    default: return 'Oggi niente pagine da fare.';
  }
}
