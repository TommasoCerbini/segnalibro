import { addDays, isISO, todayISO } from './dates.js';
import * as L from './logic.js';
import * as db from './db.js';
import * as Push from './push.js';
import * as V from './views.js';
import { cap, days, esc, fmtDay, fmtFull, fmtYear, gradeText, pages, previewText } from './format.js';
import { rewards, stats } from './game.js';
import { celebrate, chartScrub, confirmSheet, icon, openSheet, toast } from './ui.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view'), tabs = $('#tabs');
const env = { standalone: navigator.standalone === true || matchMedia('(display-mode: standalone)').matches, persisted: false, push: null };
let state = L.emptyState(), today = todayISO(), tab = 'today', month = today.slice(0, 7), sheets = [], blocked = false, poke = 0;

/* ---------- stato ---------- */

const exam = id => state.exams.find(e => e.id === id);
const replaceExam = e => ({ ...state, exams: state.exams.map(x => (x.id === e.id ? e : x)) });

function commit(next) {
  if (blocked) return;
  state = next;
  render();
  sheets.forEach(s => s.redraw());
  db.save('state', state).catch(() => toast('Salvataggio non riuscito. Fai un backup e riapri l’app.', { ms: 9000 }));
}

function logPages(id, d, n, { quiet = false } = {}) {
  const before = state, e = exam(id);
  const was = L.daySummary(state.exams, today).complete, had = L.remaining(e), g0 = stats(state, today);
  const next = L.setLog(e, d, n), delta = (next.log[d] ?? 0) - (e.log[d] ?? 0);
  if (n !== null && delta === 0 && L.hasLog(e, d)) {
    if (n > (next.log[d] ?? 0)) toast('Hai già finito tutte le pagine.');
    return;
  }
  commit(replaceExam(next));
  const finished = had > 0 && L.remaining(next) === 0, g1 = stats(state, today);
  const won = delta > 0 ? rewards(g0, g1) : [];
  const complete = d === today && delta > 0 && !was && L.daySummary(state.exams, today).complete;
  if (finished && delta > 0) celebrate(`${e.name}: pagine finite!`, won.join(' · '));
  else if (complete) celebrate('Giornata completata!', won.join(' · ') || (g1.streak > 1 ? `${g1.streak} giorni di fila` : ''));
  else if (won.length) celebrate(won[0], won.slice(1).join(' · '));
  if (!quiet) toast(n === null ? 'Inserimento cancellato' : delta ? `${delta > 0 ? '+' : '−'}${pages(Math.abs(delta))}` : 'Segnato: 0 pagine', { action: 'Annulla', onAction: () => commit(before) });
}

function changeSettings(settings, message) {
  const before = state;
  commit(L.applySettings(state, settings, today));
  toast(message, { action: 'Annulla', onAction: () => commit(before) });
}

/* ---------- disegno ---------- */

const TABS = [['today', 'Oggi', 'today'], ['calendar', 'Calendario', 'cal'], ['exams', 'Esami', 'book'], ['settings', 'Impostazioni', 'gear']];
function render() {
  const showGate = !env.standalone && !state.exams.length && !sessionStorage.getItem('browser');
  tabs.hidden = showGate;
  if (showGate) { view.className = ''; view.innerHTML = V.gate(); return; }
  const old = new Map([...view.querySelectorAll('[data-k]')].map(x => [x.dataset.k, x.style.getPropertyValue('--p')]));
  const out = tab === 'today' ? V.viewToday(state, today, poke) : tab === 'calendar' ? V.viewCalendar(state, today, month)
    : tab === 'exams' ? V.viewExams(state, today) : V.viewSettings(state, today, env);
  const open = !!$('details[open]', view);
  view.className = out.cta ? 'has-cta' : '';
  view.innerHTML = out.html + (out.cta ? `<div class="cta"><button class="btn main" data-act="${out.cta[0]}">${icon('plus')}${out.cta[1]}</button></div>` : '');
  // le barre ripartono dal valore di prima, così il cambiamento si vede
  for (const x of view.querySelectorAll('[data-k]')) {
    const was = old.get(x.dataset.k), now = x.style.getPropertyValue('--p');
    if (was === undefined || was === now) continue;
    x.style.setProperty('--p', was); x.getBoundingClientRect(); x.style.setProperty('--p', now);
  }
  if (open) $('details', view)?.setAttribute('open', '');
  const due = L.backupDue(state, today);
  tabs.innerHTML = TABS.map(([id, label, ic]) => `<button data-act="tab" data-tab="${id}" class="${id === 'settings' && due ? 'dot' : ''}" ${id === tab ? 'aria-current="page"' : ''}>${icon(ic)}${label}</button>`).join('');
}

function sheet(opts) {
  const s = openSheet({ ...opts, onClose: () => { sheets = sheets.filter(x => x !== s); opts.onClose?.(); } });
  sheets.push(s);
  return s;
}

/* ---------- fogli ---------- */

function openDetail(id) {
  const e = exam(id);
  const wire = s => { const svg = $('[data-chart]', s.el); if (svg) chartScrub(svg, exam(id), today, $('[data-read]', s.el)); };
  const s = sheet({ title: e.name, tall: true, draw: () => (exam(id) ? V.detail(exam(id), state, today) : '') });
  const redraw = s.redraw;
  s.redraw = () => {
    if (!exam(id)) return s.close();
    const open = !!$('details[open]', s.el);
    redraw(); $('h2', s.el).textContent = exam(id).name;
    if (open) $('details', s.el).setAttribute('open', '');
    wire(s);
  };
  s.id = id;
  wire(s);
}

/** Cambia o cancella le pagine segnate in un giorno. */
function openEntry(id, d) {
  const e = exam(id), has = L.hasLog(e, d), quota = L.quotaOn(e, d), max = L.maxLog(e, d);
  const s = openSheet({
    title: e.name, typing: true,
    draw: () => `<div class="sb" style="padding-bottom:12px"><label class="muted" for="n">Pagine fatte ${d === today ? 'oggi' : fmtDay(d)}${quota ? `, su ${quota} previste` : ''}</label>
      <div class="entry"><button data-n="-1" aria-label="Una pagina in meno">${icon('minus')}</button><input id="n" class="bigin" inputmode="numeric" pattern="[0-9]*" maxlength="5" value="${has ? e.log[d] : ''}" placeholder="0" autocomplete="off"><button data-n="1" aria-label="Una pagina in più">${icon('plus')}</button></div></div>
      <div class="sf">${has ? `<button class="btn danger" data-clear>${icon('trash')}Cancella inserimento</button>` : ''}<button class="btn main" data-ok>Salva</button></div>`,
  });
  const input = $('#n', s.el), value = () => parseInt(input.value.replace(/\D/g, ''), 10);
  const save = () => {
    const n = value(); s.close();
    if (!Number.isNaN(n)) logPages(id, d, n); else if (has) logPages(id, d, null);
  };
  s.el.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.n) input.value = Math.min(max, Math.max(0, (value() || 0) + Number(b.dataset.n)));
    else if ('ok' in b.dataset) save();
    else if ('clear' in b.dataset) { s.close(); logPages(id, d, null); }
  });
  input.onkeydown = ev => { if (ev.key === 'Enter') save(); };
}

function openGrade(id) {
  const s = openSheet({ title: 'Che voto hai preso?', draw: () => V.gradeSheet(exam(id)) });
  s.el.addEventListener('click', ev => {
    const b = ev.target.closest('[data-grade]'); if (!b || s.el.classList.contains('closing')) return;
    const before = state, e = exam(id), g = b.dataset.grade || null, g0 = stats(state, today);
    s.close();
    if (g === e.grade) return;
    commit(replaceExam({ ...e, grade: g, gradeAsk: null }));
    const won = rewards(g0, stats(state, today)).join(' · ');
    if (g && g !== 'no') celebrate(g === 'ok' ? 'Idoneo!' : `${gradeText(g)}!`, won || e.name);
    toast(!g ? 'Voto tolto' : g === 'no' ? 'Segnato. Al prossimo appello!' : 'Voto salvato', { action: 'Annulla', onAction: () => commit(before) });
  });
}

const nextColor = () => {
  const used = V.active(state, today).map(e => e.color);
  for (let i = 0; i < L.COLORS; i++) if (!used.includes(i)) return i;
  return state.exams.length % L.COLORS;
};
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');

/** from: esame da ripetere, per partire con nome e pagine già scritti. */
function openForm(id, from) {
  const old = id && exam(id);
  const f = old ? { name: old.name, date: old.date, total: String(old.total), initial: String(old.initial), delta: old.delta, start: old.start, color: old.color }
    : { name: from?.name ?? '', date: '', total: from ? String(from.total) : '', initial: '', delta: L.DEFAULT_DELTA, start: today, color: from?.color ?? nextColor() };
  let settings = state.settings;
  const num = v => (v === '' ? 0 : Number(v));
  const input = () => ({ date: f.date, total: num(f.total), initial: num(f.initial), delta: f.delta, start: f.start });
  const check = () => {
    const err = {};
    if (!f.name.trim()) err.name = 'Scrivi il nome';
    if (!isISO(f.date)) err.date = 'Scegli la data';
    else if (f.date < today && f.date !== old?.date) err.date = 'Questa data è già passata';
    if (!num(f.total)) err.total = 'Scrivi quante pagine sono';
    if (num(f.total) && num(f.initial) > num(f.total)) err.initial = 'Più delle pagine totali';
    if (!isISO(f.start)) err.start = 'Scegli la data';
    else if (isISO(f.date) && f.start > f.date) err.start = 'Dopo la data dell’esame';
    return err;
  };
  const field = (k, label, attrs, cls = '') => `<label class="field ${cls}" data-f="${k}"><span>${label}</span><input name="${k}" value="${esc(f[k])}" autocomplete="off" ${attrs}><em hidden></em></label>`;
  const numeric = 'inputmode="numeric" pattern="[0-9]*" maxlength="5"';
  const s = openSheet({
    title: old ? 'Modifica esame' : 'Nuovo esame', tall: true,
    draw: () => `<div class="sb c${f.color}">
      ${field('name', 'Esame', 'placeholder="Nome" maxlength="60" autocapitalize="sentences" enterkeyhint="done"')}
      ${field('date', 'Data dell’esame', `type="date" min="${today}"`, f.date ? '' : 'nodate')}
      ${field('total', 'Pagine totali', `${numeric} placeholder="Quante sono?"`)}
      <details ${old ? 'open' : ''}><summary><span data-sum></span>${icon('right')}</summary><div class="stack">
        <div class="line"><div><b>Ripasso finale</b><p class="small muted">Giorni prima dell’esame</p></div><div class="step"><button data-delta="-1" aria-label="Un giorno in meno">${icon('minus')}</button><output data-delta-out>${f.delta}</output><button data-delta="1" aria-label="Un giorno in più">${icon('plus')}</button></div></div>
        ${field('initial', 'Pagine già fatte', `${numeric} placeholder="0"`)}
        ${field('start', 'Inizio dello studio', 'type="date"')}
        <div class="field"><span>Colore</span><div class="swatches">${Array.from({ length: L.COLORS }, (_, i) => `<button class="c${i}" data-color="${i}" aria-pressed="${i === f.color}" aria-label="Colore ${i + 1}">${icon('check')}</button>`).join('')}</div></div>
      </div></details></div>
      <div class="sf"><div class="prev" aria-live="polite"></div><button class="btn main" data-save>${old ? 'Salva' : 'Aggiungi'}</button></div>`,
  });
  const refresh = () => {
    $('[data-sum]', s.el).textContent = `Ripasso finale ${days(f.delta)}, inizio ${f.start === today ? 'oggi' : isISO(f.start) ? fmtDay(f.start) : '…'}`;
    $('[data-delta-out]', s.el).textContent = f.delta;
    $('[data-f=date]', s.el).classList.toggle('nodate', !f.date);
    const box = $('.prev', s.el), err = check();
    if (err.date || err.total || err.initial || err.start) {
      const msg = (f.date && err.date) || err.initial || (f.start && err.start);
      box.innerHTML = `<small>${msg || 'Con data e pagine vedi subito il piano'}</small>`; return;
    }
    const e = input(); if (old) e.initial = L.doneThrough({ ...old, ...e }, addDays(today, -1));
    const p = L.preview(e, settings, today);
    const fix = p.kind === 'nodays' ? `<div class="note" style="text-align:left;margin-top:8px">${p.delta !== null || p.freeDays.length ? V.fixes(p, '') : '<small>L’esame è troppo vicino: potrai comunque segnare le pagine.</small>'}</div>` : '';
    box.innerHTML = `${previewText(p)}${p.kind === 'ok' ? `<small>${days(p.days)} di studio${p.reviews ? `, ${p.reviews} di ripasso` : ''}${f.delta ? `, poi ${days(f.delta)} di ripasso finale` : ''}</small>` : fix}`;
  };
  const errors = err => {
    for (const el of s.el.querySelectorAll('[data-f]')) {
      const m = err[el.dataset.f], em = $('em', el);
      el.classList.toggle('err', !!m); em.hidden = !m; em.textContent = m ?? '';
    }
  };
  s.el.addEventListener('input', ev => {
    const { name } = ev.target; if (!(name in f)) return;
    if (name === 'total' || name === 'initial') ev.target.value = ev.target.value.replace(/\D/g, '');
    f[name] = ev.target.value;
    const box = ev.target.closest('[data-f]'); box.classList.remove('err'); $('em', box).hidden = true;
    refresh();
  });
  s.el.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('input')) ev.target.blur(); });
  s.el.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.delta) f.delta = Math.min(60, Math.max(0, f.delta + Number(b.dataset.delta)));
    else if (b.dataset.color) {
      f.color = Number(b.dataset.color);
      s.el.querySelectorAll('[data-color]').forEach(x => x.setAttribute('aria-pressed', x === b));
    } else if (b.dataset.act === 'fix-delta') { ev.stopPropagation(); f.delta = Number(b.dataset.n); }
    else if (b.dataset.act === 'fix-free') { ev.stopPropagation(); settings = L.suggestFix(input(), settings, today).freeDays.reduce((x, d) => L.setDayType(x, d, 'study'), settings); }
    else if ('save' in b.dataset) return save();
    else return;
    refresh();
  });
  const save = () => {
    const err = check(); errors(err);
    const bad = Object.keys(err)[0];
    if (bad) {
      const el = $(`[name=${bad}]`, s.el), det = el.closest('details');
      if (det) det.open = true;
      el.focus(); el.scrollIntoView({ block: 'nearest' });
      return;
    }
    const data = { name: f.name.trim(), color: f.color, ...input() };
    const base = settings === state.settings ? state : L.applySettings(state, settings, today);
    if (old) commit({ ...base, exams: base.exams.map(x => (x.id === id ? L.editExam(x, data, settings, today) : x)) });
    else {
      commit({ ...base, exams: [...base.exams, L.createExam({ id: newId(), ...data }, settings, today)], meta: { ...base.meta, firstUse: base.meta.firstUse ?? today } });
      tab = 'today'; render(); scrollTo(0, 0);
      requestPersist();
    }
    s.close();
  };
  refresh();
}

/* ---------- backup ---------- */

const canShare = file => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } };
async function exportBackup() {
  const meta = { ...state.meta, lastBackup: today, backupSnooze: null };
  const text = JSON.stringify({ app: 'segnalibro', exportedAt: today, ...state, meta }, null, 1);
  const name = `segnalibro-${today}.json`;
  const file = new File([text], name, { type: 'application/json' });
  if (canShare(file)) {
    try { await navigator.share({ files: [file] }); }
    catch (e) { if (e.name !== 'AbortError') toast('Condivisione non riuscita. Riprova.'); return; }
  } else {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  }
  commit({ ...state, meta: { ...state.meta, lastBackup: today, backupSnooze: null } });
  toast('Backup fatto');
}

function importBackup() {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true });
  document.body.append(input); // iOS: deve stare nel documento
  input.oncancel = () => input.remove();
  input.onchange = async () => {
    const file = input.files[0]; input.remove();
    if (!file) return;
    let next, raw;
    try {
      if (file.size > 2e7) throw new Error('Il file è troppo grande.');
      try { raw = JSON.parse(await file.text()); } catch { throw new Error('Questo file non è un backup di Segnalibro.'); }
      next = L.parseState(raw);
    } catch (e) { toast(e.message, { ms: 7000 }); return; }
    const n = next.exams.length, when = isISO(raw.exportedAt) ? ` (${fmtYear(raw.exportedAt)})` : '';
    const ok = (!blocked && !state.exams.length) || await confirmSheet({ title: 'Sostituire i dati?', text: `Il backup${when} contiene ${n} ${n === 1 ? 'esame' : 'esami'} e prende il posto di quelli attuali.`, yes: 'Sostituisci', danger: true });
    if (!ok) return;
    const before = state, wasBlocked = blocked;
    blocked = false;
    next.meta.firstUse ??= today;
    commit(next);
    toast('Backup ripristinato', wasBlocked ? {} : { action: 'Annulla', onAction: () => commit(before), ms: 9000 });
  };
  input.click();
}

const requestPersist = async () => { env.persisted = await db.persist(); if (tab === 'settings') render(); };

/* ---------- azioni ---------- */

const PUSH_ERR = {
  network: 'Non riesco a collegarmi. Controlla la connessione e riprova.',
  code: 'Il codice non è corretto. Controllalo e riprova.',
  server: 'La sveglia non ha risposto bene. Riprova fra poco.',
  subscribe: 'L’iPhone non ha concesso l’iscrizione alle notifiche. Chiudi e riapri l’app, poi riprova.',
  denied: '<b>Le notifiche sono bloccate</b><span>Apri le Impostazioni dell’iPhone, poi Notifiche, Segnalibro e attiva Consenti notifiche.</span>',
};
let pushUi, pushSheet;
async function pushDo(job, done) {
  if (pushUi.busy) return;
  // la richiesta di permesso deve partire dentro il tocco: prima il lavoro, poi il ridisegno
  const p = job();
  pushUi.busy = true; pushUi.error = ''; pushSheet.redraw();
  try { await p; pushUi.busy = false; pushSheet.redraw(); render(); toast(done); }
  catch (e) { pushUi.busy = false; pushUi.error = PUSH_ERR[e.kind] ?? PUSH_ERR.server; pushSheet.redraw(); }
}
const syncPush = () => Push.sync(env.push, today).then(p => { env.push = p; }).catch(() => {});

let guideV = 27, guideSheet;
const actions = {
  tab: b => { tab = b.dataset.tab; if (tab === 'calendar') month = today.slice(0, 7); render(); scrollTo(0, 0); },
  new: () => openForm(),
  add: b => { const e = exam(b.dataset.id); logPages(e.id, today, Math.max(0, (e.log[today] ?? 0) + Number(b.dataset.n))); },
  all: b => { const e = exam(b.dataset.id); logPages(e.id, today, Math.max(e.log[today] ?? 0, L.quotaOn(e, today))); },
  entry: b => openEntry(b.dataset.id, b.dataset.d),
  clear: b => logPages(b.dataset.id, b.dataset.d, null),
  game: () => sheet({ title: 'I tuoi progressi', tall: true, draw: () => V.game(state, today) }),
  poke: b => {
    poke++;
    const out = document.createElement('div'); out.innerHTML = V.viewToday(state, today, poke).html;
    $('.say', view).textContent = $('.say', out).textContent;
    const pal = $('.hang', b); pal.classList.remove('hop'); pal.getBoundingClientRect(); pal.classList.add('hop');
  },
  open: b => openDetail(b.dataset.id),
  edit: b => openForm(b.dataset.id),
  async delete(b) {
    const e = exam(b.dataset.id);
    if (!await confirmSheet({ title: `Eliminare ${e.name}?`, text: 'Si cancellano anche pagine, ripassi e voto di questo esame.', yes: 'Elimina', danger: true })) return;
    const before = state;
    commit({ ...state, exams: state.exams.filter(x => x.id !== e.id) });
    setTimeout(() => toast('Esame eliminato', { action: 'Annulla', onAction: () => commit(before) }), 220);
  },
  month: b => { month = Number(b.dataset.n) ? V.shiftMonth(month, Number(b.dataset.n)) : today.slice(0, 7); render(); },
  day: b => { const { d } = b.dataset; sheet({ title: fmtFull(d), draw: () => V.daySheet(state, d, today) }); },
  'day-type': b => {
    const { d, t } = b.dataset;
    if (t === L.dayType(state.settings, d)) return;
    changeSettings(L.setDayType(state.settings, d, t), `${d === today ? 'Oggi' : cap(fmtDay(d))}: ${{ free: 'giorno libero', review: 'giorno di ripasso', study: 'giorno di studio' }[t]}`);
    sheets.at(-1)?.el.querySelector(`[data-act=day-type][data-t=${t}]`)?.focus({ preventScroll: true });
  },
  review: b => {
    const { id, d } = b.dataset, before = state, e = exam(id), on = !L.isReviewed(e, d), g0 = stats(state, today);
    commit(replaceExam(L.setReviewed(e, d, on)));
    const g1 = stats(state, today), won = on ? rewards(g0, g1) : [];
    if (on && d === today && L.dayKind(V.active(state, today), today, state.settings) === 'reviewed') celebrate('Ripasso fatto!', won.join(' · ') || (g1.streak > 1 ? `${g1.streak} giorni di fila` : ''));
    else if (won.length) celebrate(won[0], won.slice(1).join(' · '));
    toast(on ? 'Ripasso segnato' : 'Ripasso tolto', { action: 'Annulla', onAction: () => commit(before) });
  },
  grade: b => openGrade(b.dataset.id),
  'grade-later': b => { const before = state; commit(replaceExam({ ...exam(b.dataset.id), gradeAsk: addDays(today, 3) })); toast('Te lo richiedo fra 3 giorni', { action: 'Annulla', onAction: () => commit(before) }); },
  retry: b => openForm(null, exam(b.dataset.id)),
  'day-step': b => {
    const { id, d, n } = b.dataset, e = exam(id);
    logPages(id, d, Math.max(0, (e.log[d] ?? 0) + Number(n)), { quiet: true });
    $(`[data-act=day-step][data-id="${id}"][data-n="${n}"]`, sheets.at(-1)?.el)?.focus({ preventScroll: true });
  },
  weekday: b => changeSettings(L.toggleWeekday(state.settings, Number(b.dataset.n), b.dataset.t), 'Piano aggiornato'),
  'fix-delta': b => {
    const before = state, n = Number(b.dataset.n);
    commit(replaceExam(L.editExam(exam(b.dataset.id), { delta: n }, state.settings, today)));
    toast(`Ripasso finale: ${days(n)}`, { action: 'Annulla', onAction: () => commit(before) });
  },
  'fix-free': b => {
    const { freeDays } = L.suggestFix(exam(b.dataset.id), state.settings, today);
    changeSettings(freeDays.reduce((s, d) => L.setDayType(s, d, 'study'), state.settings), 'Piano aggiornato');
  },
  export: exportBackup, import: importBackup,
  snooze: () => commit({ ...state, meta: { ...state.meta, backupSnooze: addDays(today, 2) } }),
  reminder: () => {
    pushUi = { supported: Push.supported(), time: env.push?.time ?? '21:00', code: '', busy: false, error: '' };
    pushSheet = openSheet({ title: 'Notifica giornaliera', draw: () => V.reminder(env.push, pushUi) });
  },
  'push-on': () => {
    if (!pushUi.time) return;
    const code = pushUi.code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) { pushUi.error = 'Scrivi il codice di attivazione.'; pushSheet.redraw(); return; }
    pushDo(async () => { env.push = await Push.enable(code, pushUi.time, today); }, `Notifica attiva alle ${pushUi.time}`);
  },
  'push-save': () => pushUi.time && pushDo(async () => { env.push = await Push.enable(env.push.code, pushUi.time, today); }, `Notifica alle ${pushUi.time}`),
  'push-test': () => pushDo(() => Push.test(env.push.code), 'Inviata: arriva fra pochi secondi'),
  'push-off': () => pushDo(async () => { await Push.disable(env.push); env.push = null; }, 'Notifica disattivata'),
  guide: () => { guideSheet = openSheet({ title: 'Notifica giornaliera', tall: true, draw: () => V.guide(guideV) }); },
  'guide-v': b => { guideV = Number(b.dataset.n); guideSheet.redraw(); },
  async copy() {
    try { await navigator.clipboard.writeText(V.NOTIFY_TEXT); toast('Copiato'); } catch { toast('Tieni premuto sul testo per copiarlo'); }
  },
  install: () => openSheet({ title: 'Installa', tall: true, draw: () => `<div class="sb">${V.gate().replace(/<button[\s\S]*?<\/button>/, '')}</div>` }),
  'skip-install': () => { sessionStorage.setItem('browser', '1'); render(); },
  async update() {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg.update();
      if (!reg.installing && !reg.waiting) toast('Hai già l’ultima versione');
      else if (reg.waiting) offerUpdate(reg);
    } catch { toast('Non riesco a controllare. Sei offline?'); }
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) actions[b.dataset.act]?.(b);
});
document.addEventListener('input', e => {
  const k = e.target.dataset?.push; if (!k) return;
  pushUi[k] = e.target.value;
  if (k === 'time' && env.push) { pushSheet.redraw(); }
});
document.addEventListener('change', e => {
  const i = e.target; if (!i.matches('[data-day-input]')) return;
  const v = i.value.replace(/\D/g, '');
  logPages(i.dataset.id, i.dataset.d, v === '' ? null : Number(v), { quiet: true });
});

/* ---------- tempo, tastiera, aggiornamenti ---------- */

function checkDay() {
  const now = todayISO();
  if (now === today) return;
  if (month === today.slice(0, 7)) month = now.slice(0, 7);
  today = now; render(); sheets.forEach(s => s.redraw());
}
setInterval(checkDay, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  checkDay(); syncPush();
  navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {});
});

// Con la tastiera aperta i fogli occupano solo la parte visibile, anche se iOS sposta la pagina.
const vv = window.visualViewport, html = document.documentElement;
function fitKeyboard() {
  if (vv.scale > 1.01) return;
  const open = html.clientHeight - vv.height > 80;
  html.classList.toggle('kb', open);
  html.style.setProperty('--kb', open ? `${Math.max(0, Math.round(html.clientHeight - vv.height - vv.offsetTop))}px` : '0px');
  if (open) html.style.setProperty('--vvh', `${Math.round(vv.height)}px`); else html.style.removeProperty('--vvh');
}
vv?.addEventListener('resize', fitKeyboard); vv?.addEventListener('scroll', fitKeyboard);
// iOS a volte lascia la pagina spostata dopo aver chiuso la tastiera
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input')) scrollTo(0, scrollY); }, 60));

let offered, reloading = false;
function offerUpdate(reg) {
  if (offered?.isConnected) return;
  offered = toast('Nuova versione disponibile', { action: 'Aggiorna', sticky: true, onAction: () => { reloading = true; reg.waiting?.postMessage('SKIP_WAITING'); } });
}
async function startWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
  navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'OPEN_TODAY') { tab = 'today'; checkDay(); render(); } });
  const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(reg); });
  });
}

/* ---------- avvio ---------- */

try {
  const saved = await db.load('state');
  if (saved) state = L.parseState(saved);
  render();
  if (state.exams.length) requestPersist();
} catch (e) {
  // Non sovrascrivere mai dati che non si riescono a leggere.
  blocked = true;
  view.innerHTML = `<div class="stack"><h1>Dati non leggibili</h1><p>${esc(e.message ?? '')}</p><p class="muted">Chiudi e riapri l’app. Se non basta, ripristina un backup: i dati presenti non vengono toccati finché non lo fai.</p>
    <button class="btn main" data-act="import">Ripristina un backup</button></div>`;
}
startWorker().catch(() => {});
Push.read().then(p => { env.push = p; if (tab === 'settings') render(); return syncPush(); });
