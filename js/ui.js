// Elementi d'interfaccia riutilizzabili: icone, fogli, avvisi, animazione, grafico.
import { diffDays } from './dates.js';
import { lastStudyDay, series } from './logic.js';
import { esc, fmtShort } from './format.js';
import { mascot } from './mascot.js';

const P = {
  today: '<path d="M7 3h10v18l-5-4-5 4z"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3.5 4.8v13.4c3.5-.3 6.5.2 8.5 1.8 2-1.6 5-2.1 8.5-1.800V4.800C17 4.5 14 5 12 6.500zM12 6.500V20"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="M5 12.500l4.5 4.500L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
  pen: '<path d="M4 20l1-4.5L16 4.500a2 2 0 013 0l.5.5a2 2 0 010 3L8.5 19z"/><path d="M14 6.500l3.5 3.5"/>', trash: '<path d="M4.5 7h15M9 7V4.500h6V7M6.5 7l1 13h9l1-13M10.5 11v5M13.5 11v5"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.900L12 16.900l-5.2 2.8 1-5.900L3.5 9.700l5.9-.8z"/>',
  flame: '<path d="M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-2.5 1.5-4 2.5-5.5.5 1.5 1 2 2 2.500C10 8 10.5 5 12 3z"/>', bolt: '<path d="M13 3L5.5 13.500H11L10 21l8-11h-5.500z"/>',
  moon: '<path d="M19.5 14.500A8 8 0 019.5 4.500a8 8 0 1010 10z"/>', trophy: '<path d="M8 4h8v6a4 4 0 01-8 0zM8 6H4.500c0 3 1.5 5 4 5M16 6h3.500c0 3-1.5 5-4 5M12 14v4M8.5 20.500h7"/>', flag: '<path d="M6 21V4M6 5h11l-2.5 4L17 13H6"/>',
  share: '<path d="M12 15V3M8 6.500L12 3l4 3.500M7 10H5.500v10.500h13V10H17"/>',
  down: '<path d="M12 4v12M7.5 12l4.5 4 4.5-4M5 20h14"/>', bell: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 21h4"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="3"/><path d="M11 18.500h2"/>', more: '<path d="M6 12v0M12 12v0M18 12v0" stroke-width="3.5"/>',
  addbox: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.5 12h7"/>', refresh: '<path d="M20 12a8 8 0 11-2.5-5.800M20 3v4.500h-4.5"/>',
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

/* ---------- fogli ---------- */

/** Apre un foglio. `draw` restituisce l'HTML interno e può essere richiamato con sheet.redraw(). */
export function openSheet({ title, draw, tall = false, typing = false, onClose }) {
  const el = document.createElement('dialog');
  el.className = [tall && 'tall', typing && 'typing'].filter(Boolean).join(' ');
  const id = `t${Math.random().toString(36).slice(2)}`;
  el.setAttribute('aria-labelledby', id);
  const sheet = {
    el,
    redraw() {
      const top = el.querySelector('.sb')?.scrollTop ?? 0;
      el.innerHTML = `<div class="sh"><h2 id="${id}">${esc(title)}</h2><button class="icon" data-close aria-label="Chiudi">${icon('x')}</button></div>${draw()}`;
      const body = el.querySelector('.sb');
      if (body) body.scrollTop = top;
    },
    close() {
      if (el.classList.contains('closing')) return;
      if (el.contains(document.activeElement)) document.activeElement.blur(); // chiude la tastiera
      el.classList.add('closing');
      setTimeout(() => { el.close(); el.remove(); onClose?.(); }, 190);
    },
  };
  el.addEventListener('cancel', e => { e.preventDefault(); sheet.close(); });
  el.addEventListener('click', e => { if (el.classList.contains('opening')) return; if (e.target === el || e.target.closest('[data-close]')) sheet.close(); });
  sheet.redraw();
  document.body.append(el);
  // un doppio tocco non deve premere ciò che compare sotto il dito
  el.classList.add('opening');
  setTimeout(() => el.classList.remove('opening'), 350);
  el.showModal();
  if (document.activeElement?.matches('dialog input')) document.activeElement.blur();
  return sheet;
}

export const topSheet = () => [...document.querySelectorAll('dialog[open]:not(.closing)')].at(-1);

export function confirmSheet({ title, text, yes, danger = false }) {
  return new Promise(res => {
    let ok = false;
    const s = openSheet({
      title, onClose: () => res(ok),
      draw: () => `<div class="sb"><p>${esc(text)}</p><button class="btn ${danger ? 'fill-danger' : 'main'}" data-yes>${esc(yes)}</button><button class="btn" data-close>Annulla</button></div>`,
    });
    s.el.querySelector('[data-yes]').onclick = () => { ok = true; s.close(); };
  });
}

/* ---------- avvisi ---------- */

let current;
export function toast(text, { action, onAction, sticky = false, ms = 5000 } = {}) {
  if (!sticky) current?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  if (action) el.querySelector('button').onclick = () => { el.remove(); onAction(); };
  let host = document.getElementById('toasts');
  const dlg = topSheet(); // dentro un foglio modale l'avviso deve stare nel foglio
  if (dlg && !sticky) {
    host = dlg.querySelector('.toasts') ?? dlg.appendChild(Object.assign(document.createElement('div'), { className: 'toasts' }));
    host.setAttribute('role', 'status');
  }
  host.append(el);
  if (!sticky) { current = el; setTimeout(() => el.remove(), ms); }
  return el;
}

export function celebrate(text, sub = '') {
  document.querySelector('.party')?.remove();
  const el = document.createElement('div');
  el.className = 'party';
  const pg = Array.from({ length: 16 }, (_, i) =>
    `<i class="pg" style="left:${(i * 37 + 7) % 100}%;animation-delay:${(i % 6) * 0.09}s;--dx:${((i * 53) % 90) - 45}px;--rt:${((i * 97) % 500) - 250}deg"></i>`).join('');
  el.innerHTML = `${pg}<div class="big">${mascot('happy', 1)}</div><div class="tx"><span>${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></div>`;
  (topSheet() ?? document.body).append(el);
  setTimeout(() => el.remove(), 2750);
}

/* ---------- grafico ---------- */

const W = 340, H = 214, L = 34, R = 12, T = 12, B = 24;
function niceTicks(max) {
  const raw = max / 4, mag = 10 ** Math.floor(Math.log10(raw || 1));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw && Number.isInteger(s)) ?? Math.ceil(raw));
  const out = [];
  for (let v = 0; v <= max; v += step) out.push(v);
  return out;
}

export function chart(exam, today) {
  const s = series(exam, today), span = Math.max(1, diffDays(s.from, s.to));
  const x = d => L + (W - L - R) * diffDays(s.from, d) / span;
  const y = v => T + (H - T - B) * (1 - v / exam.total);
  const path = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)} ${y(p.y).toFixed(1)}`).join('');
  const end = s.done.at(-1), last = lastStudyDay(exam), grid = niceTicks(exam.total);
  const rx = Math.max(L, x(last)), showNow = today > s.from && today < s.to;
  const area = s.done.length > 1 ? `<path d="${path(s.done)}L${x(end.d)} ${y(0)}L${x(s.done[0].d)} ${y(0)}Z" fill="var(--c)" opacity=".12"/>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pagine cumulate: piano iniziale e pagine fatte" data-chart="${esc(exam.id)}">
    ${exam.delta ? `<rect x="${rx}" y="${T}" width="${W - R - rx}" height="${H - T - B}" fill="var(--sunk)" rx="4"/>` : ''}
    ${grid.map(v => `<path d="M${L} ${y(v)}H${W - R}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${showNow ? `<path d="M${x(today)} ${T}V${H - B}" stroke="var(--muted)" opacity=".5"/>` : ''}
    ${area}
    <path d="${path(s.plan)}" fill="none" stroke="var(--muted)" stroke-width="1.75" stroke-dasharray="6 4" stroke-linejoin="round"/>
    <path d="${path(s.done)}" fill="none" stroke="var(--c)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(end.d)}" cy="${y(end.y)}" r="5" fill="var(--c)" stroke="var(--card)" stroke-width="2"/>
    <g data-cursor></g>
    <text x="${L}" y="${H - 6}">${fmtShort(s.from)}</text>
    <text x="${W - R}" y="${H - 6}" text-anchor="end">esame ${fmtShort(s.to)}</text>
  </svg>`;
}

/** Tocca o trascina sul grafico per leggere un giorno. */
export function chartScrub(svg, exam, today, out) {
  const s = series(exam, today), span = Math.max(1, diffDays(s.from, s.to));
  const cur = svg.querySelector('[data-cursor]');
  const at = (pts, d) => pts.findLast(p => p.d <= d)?.y;
  const days = new Map([...s.plan, ...s.done].map(p => [diffDays(s.from, p.d), p.d]));
  const move = e => {
    const r = svg.getBoundingClientRect();
    const vx = (e.clientX - r.left) / r.width * W;
    let i = Math.round((vx - L) / (W - L - R) * span);
    const known = [...days.keys()];
    i = known.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a), known[0]);
    const d = days.get(i), cx = L + (W - L - R) * i / span;
    const plan = d >= s.plan[0].d ? at(s.plan, d) : null, done = d <= s.done.at(-1).d ? at(s.done, d) : null;
    const y = v => T + (H - T - B) * (1 - v / exam.total);
    cur.innerHTML = `<path d="M${cx} ${T}V${H - B}" stroke="var(--ink)"/>` +
      (plan != null ? `<circle cx="${cx}" cy="${y(plan)}" r="4" fill="var(--muted)" stroke="var(--card)" stroke-width="2"/>` : '') +
      (done != null ? `<circle cx="${cx}" cy="${y(done)}" r="5" fill="var(--c)" stroke="var(--card)" stroke-width="2"/>` : '');
    out.textContent = [fmtShort(d), plan != null && `piano ${plan}`, done != null && `fatte ${done}`].filter(Boolean).join(' · ');
  };
  svg.onpointerdown = svg.onpointermove = move;
}
