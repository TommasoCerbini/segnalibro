// Date "civili" come stringhe YYYY-MM-DD, sempre nel fuso locale. Mai UTC.
const pad = n => String(n).padStart(2, '0');

export const toISO = d => `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Mezzogiorno locale: lontano dai cambi d'ora legale. */
export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export const todayISO = (now = new Date()) => toISO(now);

export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return toISO(new Date(y, m - 1, d + n, 12));
}

/** Giorni interi da a fino a b (b - a). */
export const diffDays = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 864e5);

/** 0 = lunedì … 6 = domenica */
export const weekday = iso => (fromISO(iso).getDay() + 6) % 7;

export function isISO(s) {
  return typeof s === 'string' && /^(19|2\d)\d\d-\d\d-\d\d$/.test(s) && toISO(fromISO(s)) === s;
}

export const maxISO = (a, b) => (a > b ? a : b);
export const minISO = (a, b) => (a < b ? a : b);
