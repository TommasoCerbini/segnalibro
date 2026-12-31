// Prossimo istante in cui nel fuso tz sono le HH:MM. Regge il cambio dell'ora legale.
const parts = (t, timeZone) => Object.fromEntries(new Intl.DateTimeFormat('en-US', {
  timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
}).formatToParts(t).map(p => [p.type, Number(p.value)]));

const offset = (t, tz) => { const p = parts(t, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000; };

export function nextFire(now, time, tz) {
  const [h, m] = time.split(':').map(Number), p = parts(now, tz);
  for (let k = 0; ; k++) {
    const wall = Date.UTC(p.year, p.month - 1, p.day + k, h, m);
    let t = wall - offset(wall, tz);
    t = wall - offset(t, tz);
    if (t > now) return t;
  }
}

export const validTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function validZone(s) {
  if (typeof s !== 'string' || s.length > 60) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: s }); return true; } catch { return false; }
}
