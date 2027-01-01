import { diffDays, fromISO } from './dates.js';
const f = o => new Intl.DateTimeFormat('it-IT', o);
const dayMonth = f({ day: 'numeric', month: 'long' }), full = f({ weekday: 'long', day: 'numeric', month: 'long' }),
  withYear = f({ day: 'numeric', month: 'long', year: 'numeric' }), short = f({ day: 'numeric', month: 'short' }),
  month = f({ month: 'long', year: 'numeric' });
const primo = s => s.replace(/(^| )1 /, (_, a) => `${a}1° `);
/** Articolo: "il 9 gennaio", "l’8 gennaio" */
export const il = s => (/^(8|11) /.test(s) ? `l’${s}` : `il ${s}`);
export const fmtDay = d => primo(dayMonth.format(fromISO(d)));
export const fmtFull = d => cap(primo(full.format(fromISO(d))));
export const fmtYear = d => primo(withYear.format(fromISO(d)));
export const fmtShort = d => short.format(fromISO(d));
export const fmtMonth = d => cap(month.format(fromISO(d)));
export const cap = s => s[0].toUpperCase() + s.slice(1);
export const pages = n => `${n} ${n === 1 ? 'pagina' : 'pagine'}`;
export const days = n => `${n} ${n === 1 ? 'giorno' : 'giorni'}`;
export function gapText(g) {
  if (!g) return 'Sei in pari';
  return `Sei ${g > 0 ? 'avanti' : 'indietro'} di ${pages(Math.abs(g))}`;
}
export const gradeText = g => ({ '30L': '30 e lode', ok: 'Idoneo', no: 'Non superato' }[g] ?? g);
/** "al 9 gennaio", "all’8 gennaio" */
export const fino = d => { const n = fromISO(d).getDate(); return `${n === 8 || n === 11 ? 'all’' : 'al '}${fmtDay(d)}`; };
export function countdown(today, date) {
  const n = diffDays(today, date);
  if (n < 0) return il(fmtYear(date));
  return n === 0 ? 'oggi' : n === 1 ? 'domani' : `fra ${n} giorni`;
}
export function previewText(p) {
  if (p.kind === 'done') return 'Pagine già finite';
  if (p.kind === 'nodays') return 'Nessun giorno di studio disponibile';
  return `Circa ${pages(p.perDay)} al giorno fino ${fino(p.last)}`;
}
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
