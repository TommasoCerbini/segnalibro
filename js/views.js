// Le quattro schermate: ricevono lo stato e restituiscono HTML.
import { addDays, diffDays, fromISO, toISO, weekday } from './dates.js';
import * as L from './logic.js';
import { countdown, days, esc, fino, fmtDay, fmtFull, fmtMonth, fmtYear, gapText, gradeText, il, pages } from './format.js';
import { chart, icon } from './ui.js';
import { line, mascot } from './mascot.js';
import { stats } from './game.js';

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name));
export const active = (st, today) => st.exams.filter(e => !L.isPast(e, today)).sort(byDate);
const archive = (st, today) => st.exams.filter(e => L.isPast(e, today)).sort(byDate).reverse();

const gapLine = (e, today) => { const g = L.gap(e, today); return `<p class="small ${g < 0 ? 'warn' : 'muted'}">${gapText(g)}</p>`; };
const quick = (e, today) => `<div class="quick"><button data-act="add" data-id="${e.id}" data-n="-1" ${e.log[today] ? '' : 'disabled'} aria-label="Togli 1 pagina, ${esc(e.name)}">−1</button>
  ${[1, 5, 10].map(n => `<button data-act="add" data-id="${e.id}" data-n="${n}" ${L.remaining(e) ? '' : 'disabled'} aria-label="Aggiungi ${pages(n)}, ${esc(e.name)}">+${n}</button>`).join('')}</div>`;
const editBtn = (e, d, label = 'Modifica') => `<button class="chip" data-act="entry" data-id="${e.id}" data-d="${d}" aria-label="Modifica le pagine, ${esc(e.name)}">${icon('pen')}${label}</button>`;

export function fixes(fix, id) {
  const out = [];
  if (fix.delta !== null) out.push(`<button class="btn" data-act="fix-delta" data-id="${id}" data-n="${fix.delta}">${fix.delta ? `Riduci il ripasso finale a ${days(fix.delta)}` : 'Togli il ripasso finale'}</button>`);
  if (fix.freeDays.length) out.push(`<button class="btn" data-act="fix-free" data-id="${id}">${fix.freeDays.length === 1 ? `Studia anche ${il(fmtDay(fix.freeDays[0]))}` : `Studia anche nei ${fix.freeDays.length} giorni senza pagine`}</button>`);
  return out.join('');
}

const reviewText = (e, d) => {
  const { all, fresh, first } = L.toReview(e, d);
  if (!all) return 'Ancora niente da ripassare.';
  return `Ripassa ${all === 1 ? 'la pagina fatta' : `le ${all} pagine fatte`} finora${first || !fresh || fresh === all ? '' : `, ${fresh} ${fresh === 1 ? 'nuova' : 'nuove'} dall’ultimo ripasso`}.`;
};

/** Dopo l'esame: chiede il voto finché non c'è. */
const gradeCard = e => `<section class="card exam c${e.color}"><header><i class="mark"></i><h2>Com’è andato ${esc(e.name)}?</h2><p class="small muted">Esame del ${fmtDay(e.date)}</p></header>
  <button class="btn main" data-act="grade" data-id="${e.id}">Segna il voto</button><button class="btn" data-act="grade-later" data-id="${e.id}">Non lo so ancora</button></section>`;

/** Foglio del voto. */
export const gradeSheet = e => {
  const b = (g, label = g) => `<button data-grade="${g}" aria-pressed="${e.grade === g}">${label}</button>`;
  return `<div class="sb"><div class="grades">${L.GRADES.slice(0, 13).map(g => b(g)).join('')}${b('30L', '30L')}</div>
    <div class="row2 grades wide">${b('ok', 'Idoneo')}${b('no', 'Non superato')}</div>${e.grade ? '<button class="btn danger" data-grade="">Togli il voto</button>' : ''}</div>`;
};

function todayCard(e, st, today) {
  const status = L.status(e, today, st.settings), quota = L.quotaOn(e, today), done = e.log[today] ?? 0, left = L.remaining(e);
  const head = sub => `<header><i class="mark"></i><h2>${esc(e.name)}</h2><span class="days">${countdown(today, e.date)}</span>${sub}</header>`;
  const card = html => `<section class="card exam c${e.color}">${html}</section>`;
  const mark = `<button class="link" data-act="entry" data-id="${e.id}" data-d="${today}">${icon('plus')}Segna pagine</button>`;

  if (status === 'study') {
    const ok = done >= quota;
    return card(`${head(gapLine(e, today))}
      <div class="today"><p><span class="num">${done}</span> di ${quota} ${quota === 1 ? 'pagina fatta' : 'pagine fatte'}</p>${editBtn(e, today)}</div>
      <div class="bar"><i data-k="t${e.id}" style="--p:${Math.min(1, done / quota)}"></i></div>
      ${quick(e, today)}
      ${ok ? `<div class="okrow pop">${icon('check')}${left ? 'Fatto per oggi' : 'Programma finito'}</div>`
        : `<button class="btn main" data-act="all" data-id="${e.id}">Fatto tutto</button>`}`);
  }
  if (status === 'nodays') {
    const fix = L.suggestFix(e, st.settings, today), any = fix.delta !== null || fix.freeDays.length;
    return card(`${head(`<p class="small muted">${done ? `Oggi ${pages(done)}` : `Ripasso finale ${days(e.delta)}`}</p>`)}
      <div class="note"><b>${left === 1 ? 'Resta 1 pagina' : `Restano ${left} pagine`}, ma non ci sono giorni di studio.</b>${any ? fixes(fix, e.id) : '<span>L’esame è troppo vicino per ripartire le pagine: segna quelle che riesci a fare.</span>'}</div>
      ${done ? `<div class="today"><p>Oggi hai fatto ${pages(done)}</p>${editBtn(e, today)}</div>` : ''}${quick(e, today)}`);
  }
  const next = Object.entries(L.forecast(e, today)).filter(([d, n]) => d > today && n).sort()[0];
  const resume = next ? `Riprendi ${diffDays(today, next[0]) === 1 ? 'domani' : fmtFull(next[0]).toLowerCase()} con ${pages(next[1])}.` : '';
  const due = L.reviewDue(e, today, st.settings), rev = due && L.toReview(e, today).all > 0;
  const text = {
    exam: 'Oggi è il giorno. In bocca al lupo!',
    done: due ? `Pagine finite. ${reviewText(e, today)}` : 'Pagine finite in anticipo.',
    review: `${done ? `${gapText(L.gap(e, today))}. ` : ''}${reviewText(e, today)} ${resume}`,
    free: done ? `${gapText(L.gap(e, today))}. ${resume}` : `Oggi è libero. ${resume}`,
    future: `Inizi ${countdown(today, e.start)}${next ? ` con ${pages(next[1])}` : ''}.`,
  }[status];
  return card(`${head(`<p class="small muted">${text}</p>`)}${done ? `<div class="today"><p><span class="num">${done}</span> ${done === 1 ? 'pagina fatta' : 'pagine fatte'}${status === 'exam' ? '' : ' in più'}</p>${editBtn(e, today)}</div>` : ''}${rev ? (L.isReviewed(e, today) ? `<div class="okrow pop">${icon('check')}Ripasso fatto</div>` : `<button class="btn main" data-act="review" data-id="${e.id}" data-d="${today}">Ho ripassato</button>`) : ''}${status === 'exam' ? `<button class="btn" data-act="grade" data-id="${e.id}">${e.grade ? `Voto: ${gradeText(e.grade)}` : 'Segna il voto'}</button>` : ''}${!done && left ? `<div>${mark}</div>` : ''}`);
}

const WD = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
const TYPE = { free: 'libero', review: 'di ripasso', study: 'di studio' };
/** Perché un giorno è libero o di ripasso: lo decide sempre chi usa l'app, e l'app dice dove. */
const why = (st, d) => { const t = L.dayType(st.settings, d); return st.settings[`${t}Dates`].includes(d) ? 'L’hai scelto tu.' : `Hai scelto ${WD[weekday(d)]} come giorno ${TYPE[t]}.`; };

export function viewToday(st, today, poke = 0) {
  const exams = active(st, today), ask = archive(st, today).filter(e => L.needsGrade(e, today)).map(gradeCard).join('');
  if (!exams.length && ask) return { html: `<div class="head"><div><p class="muted">${fmtFull(today)}</p><h1>Oggi</h1></div></div><div class="stack">${ask}</div>` };
  if (!exams.length) return {
    html: `<div class="empty"><div class="hello">${mascot('ready')}</div><h1>${st.exams.length ? 'Nessun esame in arrivo' : 'Il tuo prossimo esame?'}</h1>
      <p class="muted">Inserisci data e pagine: il piano giorno per giorno lo fa Segnalibro.</p></div>`,
    cta: ['new', 'Aggiungi esame'],
  };
  const s = L.daySummary(exams, today), g = stats(st, today), on = exams.filter(e => L.isActive(e, today));
  const at = e => L.status(e, today, st.settings), type = L.dayType(st.settings, today), toRev = L.reviewLeft(exams, today, st.settings);
  const kind = L.dayKind(exams, today, st.settings), off = type !== 'study' && exams.some(e => ['free', 'review'].includes(at(e)));
  const mood = { complete: 'happy', extra: 'happy', reviewed: 'happy', review: 'focus', exam: 'happy', partial: 'focus', todo: 'ready', stuck: 'worry', waiting: 'ready' }[kind] ?? 'sleep';
  const [y, m, d0] = today.split('-').map(Number);
  const say = line({ exam: 'exam', extra: 'extra', waiting: 'wait', review: 'review' }[kind] ?? mood, y + m + d0 + poke);
  const big = (title, sub = '') => `<h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}`;
  const did = s.done ? `Oggi hai fatto ${pages(s.done)}.` : '';
  const starts = exams.filter(e => at(e) === 'future').map(e => e.start).sort()[0];
  const text = {
    complete: () => big('Giornata completata!', `Hai fatto ${s.quota === 1 ? 'la pagina' : `tutte le ${s.quota} pagine`} di oggi${s.done > s.quota ? `, più ${s.done - s.quota} extra` : ''}.`),
    extra: () => big(`${pages(s.done)} in più!`, `${off ? `Oggi era ${TYPE[type]}` : 'Oggi non erano previste'}, quindi è tutto anticipo.`),
    exam: () => big('Oggi c’è l’esame!', did),
    stuck: () => big('Il piano va sistemato', did),
    free: () => big('Oggi è libero', why(st, today)),
    review: () => big('Oggi si ripassa', toRev ? `${pages(toRev)} da rivedere, nessuna nuova.` : 'Nessuna pagina nuova.'),
    reviewed: () => big('Ripasso fatto!', s.done ? `E anche ${pages(s.done)} in più.` : 'Quello che hai ripassato, resta.'),
    finished: () => big('Pagine finite!', 'Hai chiuso in anticipo.'),
    waiting: () => big(`Si parte ${countdown(today, starts)}`, 'Per ora niente pagine.'),
  }[kind] ?? (() => `<p>${s.done ? (s.left === 1 ? 'Oggi ti manca' : 'Oggi ti mancano') : s.left === 1 ? 'Oggi ti aspetta' : 'Oggi ti aspettano'}</p><span class="num${s.left > 99 ? ' long' : ''}">${s.left}</span><b>${s.left === 1 ? 'pagina' : 'pagine'}${s.done ? ` su ${s.quota}` : ''}</b>`);
  const rank = e => ({ study: L.quotaOn(e, today) > (e.log[today] ?? 0) ? 1 : 3, nodays: 2, exam: 0 }[at(e)] ?? (L.reviewDue(e, today, st.settings) && !L.isReviewed(e, today) ? 1 : 4));
  const cards = exams.map((e, i) => [rank(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return {
    html: `<div class="head"><div><p class="muted">${fmtFull(today)}</p><h1>Oggi</h1></div>
      <button class="score" data-act="game" aria-label="I tuoi progressi: ${days(g.streak)} di fila, livello ${g.level}"><span class="${g.streak ? 'hot' : ''}">${icon('flame')}${g.streak}</span><span>Liv. ${g.level}</span></button></div><div class="stack">
      <section class="hero" data-kind="${kind}" aria-label="Riepilogo di oggi"><div class="now"><div class="txt">${text()}${off && kind !== 'reviewed' ? `<button class="chip" data-act="day-type" data-t="study" data-d="${today}">Oggi voglio studiare</button>` : ''}</div>
        <p class="say">${say}</p><button class="palbtn" data-act="poke" aria-label="Segno, la mascotte">${mascot(mood, s.quota ? s.progress : mood === 'happy' ? 1 : 0, 'day')}</button></div>
        ${on.length ? `<div class="all">${on.map(e => { const p = L.progress(e); return `<button class="c${e.color}" data-act="open" data-id="${e.id}" aria-label="${esc(e.name)}: ${p.done} di ${p.total} pagine, ${p.percent}%"><span><b>${esc(e.name)}</b><em>${p.done} di ${p.total}</em><strong>${p.percent}%</strong></span><span class="bar"><i data-k="h${e.id}" style="--p:${p.ratio}"></i></span></button>`; }).join('')}</div>` : ''}</section>
      ${ask}${L.backupDue(st, today) ? `<section class="note calm"><b>È ora di un backup</b><span class="small">Bastano due tocchi per non rischiare di perdere i dati.</span><div class="row2"><button class="btn" data-act="export">Fai backup</button><button class="btn" data-act="snooze">Più tardi</button></div></section>` : ''}
      ${cards.map(c => todayCard(c[2], st, today)).join('')}
      ${['todo', 'partial'].includes(kind) && on.some(e => L.toReview(e, today).all) ? `<button class="btn" data-act="day-type" data-t="review" data-d="${today}">${icon('refresh')}Oggi preferisco ripassare</button>` : ''}</div>`,
  };
}

/* ---------- calendario ---------- */

export function viewCalendar(st, today, month) {
  const [y, m] = month.split('-').map(Number), first = `${month}-01`;
  const n = new Date(y, m, 0, 12).getDate();
  const fc = new Map(st.exams.map(e => [e.id, L.isPast(e, today) ? {} : L.forecast(e, today)]));
  let planned = 0, done = 0, cells = '';
  for (let i = 0; i < n; i++) {
    const d = addDays(first, i);
    let p = 0, k = 0, ex, rev;
    for (const e of st.exams) {
      if (e.date === d) ex = e;
      if (L.isReviewDay(e, d)) rev ??= e;
      k += e.log[d] ?? 0;
      p += d <= today ? L.quotaOn(e, d) : fc.get(e.id)[d] ?? 0;
    }
    planned += p; done += k;
    const type = L.dayType(st.settings, d), free = type === 'free', past = d < today, checked = st.exams.some(e => L.isReviewed(e, d));
    const rip = checked || (type === 'review' && st.exams.some(e => L.reviewDue(e, d, st.settings)));
    const cls = ['cell', d === today && 'now', ex ? `ex c${ex.color}` : rev ? `rev c${rev.color}` : rip ? 'rip' : free && 'free',
      d <= today && k > 0 && k >= p && 'ok', past && p > 0 && k < p && 'miss'].filter(Boolean).join(' ');
    const tag = ex ? 'Esame' : (rev || rip) && !p && !k ? 'Ripasso' : free && !p && !k ? 'Libero' : '';
    const val = d <= today && (p || k) ? `<span class="v">${k}</span>${p ? `<span>di ${p}</span>` : ''}` : p ? `<span class="v">${p}</span>` : '';
    const label = [fmtFull(d), ex && `esame ${ex.name}`, (rev || rip) && (checked ? 'ripasso fatto' : 'ripasso'), free && 'libero', d <= today && k && `${k} fatte`, p && `${p} previste`].filter(Boolean).join(', ');
    cells += `<button class="${cls}" ${i ? '' : `style="grid-column:${weekday(d) + 1}"`} data-act="day" data-d="${d}" aria-label="${esc(label)}"><b>${i + 1}</b>${tag && val ? `<span>${tag}</span>${val.split('</span>')[0]}</span>` : tag ? `<span>${tag}</span>${checked ? icon('check') : ''}` : val}</button>`;
  }
  return {
    html: `<div class="month"><h1>${fmtMonth(first)}</h1>${month !== today.slice(0, 7) ? '<button class="link" data-act="month" data-n="0">Oggi</button>' : ''}
      <button class="icon" data-act="month" data-n="-1" aria-label="Mese precedente">${icon('left')}</button><button class="icon" data-act="month" data-n="1" aria-label="Mese successivo">${icon('right')}</button></div>
      <div class="cal">${['L', 'M', 'M', 'G', 'V', 'S', 'D'].map(x => `<span class="wd" aria-hidden="true">${x}</span>`).join('')}${cells}</div>
      <p class="muted small sum">${planned || done ? `Questo mese: ${done} fatte su ${planned} previste. ` : ''}Tocca un giorno per scegliere studio, ripasso o libero, o per correggerlo.</p>`,
  };
}
export const shiftMonth = (month, n) => { const [y, m] = month.split('-').map(Number); return toISO(new Date(y, m - 1 + n, 1, 12)).slice(0, 7); };

/** Esami da mostrare nel foglio di un giorno. */
export const examsOn = (st, d, today) => st.exams.filter(e => d <= e.date &&
  (d === today || L.hasLog(e, d) || d >= e.start) && (d <= today || L.plannedOn(e, d, today) > 0 || L.reviewDue(e, d, st.settings) || e.date === d)).sort(byDate);

export function daySheet(st, d, today) {
  const type = L.dayType(st.settings, d), list = examsOn(st, d, today);
  // in fondo: il tipo di giornata deve essere una scelta, non un tocco per sbaglio
  const hint = { study: 'Si fanno pagine nuove.', review: 'Niente pagine nuove: si spostano sugli altri giorni.', free: 'Giorno di riposo: le pagine si spostano sugli altri giorni.' }[type];
  const toggle = d >= today ? `<div class="stack" style="gap:8px"><p class="muted small">Tipo di giornata, per tutti gli esami</p><div class="seg">${[['study', 'Studio'], ['review', 'Ripasso'], ['free', 'Libero']].map(([t, l]) => `<button data-act="day-type" data-d="${d}" data-t="${t}" aria-pressed="${t === type}">${l}</button>`).join('')}</div>
    <p class="muted small">${hint}${type === 'study' ? '' : ` ${why(st, d)}`}</p></div>` : '';
  const rows = list.map(e => {
    const p = L.plannedOn(e, d, today);
    if (e.date === d) return `<div class="line c${e.color}"><div><b>${esc(e.name)}</b><p class="small muted">Giorno dell’esame</p></div></div>`;
    const due = L.reviewDue(e, d, st.settings), on = L.isReviewed(e, d), info = p ? `${p} previste` : due ? 'Ripasso' : type === 'free' ? 'Giorno libero' : 'Nessuna pagina prevista';
    return `<div class="line"><div><b>${esc(e.name)}</b><p class="small muted">${info}</p>${L.hasLog(e, d) ? `<button class="link small" data-act="clear" data-id="${e.id}" data-d="${d}">Cancella</button>` : ''}${d <= today && (on || (due && L.toReview(e, d).all)) ? `<button class="link small" data-act="review" data-id="${e.id}" data-d="${d}" aria-pressed="${on}">${on ? `${icon('check')}Ripasso fatto` : 'Segna ripasso'}</button>` : ''}</div>${d <= today ? `<div class="step">
      <button data-act="day-step" data-id="${e.id}" data-d="${d}" data-n="-1" aria-label="Una pagina in meno">${icon('minus')}</button>
      <input inputmode="numeric" pattern="[0-9]*" maxlength="5" placeholder="–" value="${e.log[d] ?? ''}" data-day-input data-id="${e.id}" data-d="${d}" aria-label="Pagine fatte, ${esc(e.name)}">
      <button data-act="day-step" data-id="${e.id}" data-d="${d}" data-n="1" aria-label="Una pagina in più">${icon('plus')}</button></div>` : ''}</div>`;
  }).join('');
  return `<div class="sb">${rows ? `${d <= today && list.some(e => e.date !== d) ? '<p class="muted small">Pagine fatte</p>' : ''}${rows}` : `<p class="muted">${st.exams.length ? 'Nessuno studio previsto.' : 'Nessun esame inserito.'}</p>`}${toggle}</div>`;
}

/* ---------- esami ---------- */

const badge = e => `<span class="vote${e.grade ? e.grade === 'no' ? ' no' : ' yes' : ''}">${e.grade ? gradeText(e.grade) : 'Voto?'}</span>`;
const item = (e, today) => {
  const done = L.totalDone(e), left = L.remaining(e), past = L.isPast(e, today);
  return `<button class="card item c${e.color}" data-act="open" data-id="${e.id}"><header><i class="mark"></i><h2>${esc(e.name)}</h2>${past ? badge(e) : `<span class="days">${countdown(today, e.date)}</span>`}
    <p class="small muted">${fmtYear(e.date)} · ${left ? `${done} di ${e.total} pagine` : `${pages(e.total)}, tutte fatte`}</p></header><div class="bar"><i style="--p:${done / e.total}"></i></div></button>`;
};
export function viewExams(st, today) {
  const a = active(st, today), old = archive(st, today), avg = L.average(old);
  return {
    html: `<div class="head"><h1>Esami</h1></div><div class="stack">${a.map(e => item(e, today)).join('') || '<p class="muted card">Nessun esame in programma. Aggiungi il primo: servono nome, data e pagine.</p>'}
      ${old.length ? `<div class="hist"><h2>Storico</h2>${avg ? `<p class="muted small">Media aritmetica <b>${avg.mean.toLocaleString('it-IT', { maximumFractionDigits: 2 })}</b>, ${avg.count === 1 ? '1 voto' : `${avg.count} voti`}</p>` : ''}</div>${old.map(e => item(e, today)).join('')}` : ''}</div>`,
    cta: ['new', 'Aggiungi esame'],
  };
}

export function detail(e, st, today) {
  const past = L.isPast(e, today), done = L.totalDone(e), left = L.remaining(e), st8 = L.status(e, today, st.settings), rc = L.recap(e, today);
  const next = Object.entries(past ? {} : L.forecast(e, today)).filter(([d, n]) => n && (d > today || !L.hasLog(e, today))).sort()[0];
  const cp = L.currentPlan(e), all = [...new Set([...e.plans.flatMap(p => Object.keys(p.days)), ...Object.keys(e.log), ...e.reviewed])].sort()
    .filter(d => L.hasLog(e, d) || L.isReviewed(e, d) || L.plannedOn(e, d, today));
  return `<div class="sb c${e.color}">
    <p class="muted">${fmtFull(e.date)}${past ? ` ${e.date.slice(0, 4)}` : ` · ${countdown(today, e.date)}`}</p>
    ${past ? `<button class="card votebox" data-act="grade" data-id="${e.id}"><span><small>Voto</small><b class="num">${e.grade ? gradeText(e.grade) : 'Da segnare'}</b></span>${icon('pen')}</button>
    <h2>Come hai studiato</h2>${rc.from ? `<p class="muted small" style="margin-top:-8px">D${fino(rc.from)} ${fino(rc.to)}</p>` : ''}
    <div class="stats"><div><span class="num">${rc.days}</span>${rc.days === 1 ? 'giorno di studio' : 'giorni di studio'}</div><div><span class="num">${rc.perDay}</span>pagine al giorno</div><div><span class="num">${rc.reviews}</span>${rc.reviews === 1 ? 'ripasso fatto' : 'ripassi fatti'}</div>
      <div><span class="num">${done}</span>pagine su ${e.total}</div><div><span class="num">${rc.best?.n ?? 0}</span>${rc.best ? `record, ${fmtDay(rc.best.d)}` : 'record'}</div><div><span class="num">${rc.skipped}</span>${rc.skipped === 1 ? 'giorno saltato' : 'giorni saltati'}</div></div>` : `<div class="stats"><div><span class="num">${done}</span>fatte</div><div><span class="num">${left}</span>rimaste</div><div><span class="num">${next ? next[1] : 0}</span>al giorno</div></div>`}
    ${st8 === 'nodays' ? `<div class="note"><b>Non ci sono giorni di studio per le pagine rimaste.</b>${fixes(L.suggestFix(e, st.settings, today), e.id)}</div>` : ''}
    <section class="card chart"><h2>${past || !left ? 'Pagine cumulate' : gapText(L.gap(e, today))}</h2>
      <div class="legend"><span class="p"><i></i>piano iniziale</span><span><i></i>pagine fatte</span></div>
      ${chart(e, today)}<p class="small muted" data-read>${e.delta ? `In grigio: ${days(e.delta)} di ripasso finale. ` : ''}Tocca il grafico per i valori.</p></section>
    ${e.plans.length > 1 ? `<p class="small muted">Piano ricalcolato ${il(fmtYear(cp.since))}, dopo una modifica.</p>` : ''}
    <details class="card" style="padding-block:6px"><summary>Giorno per giorno${icon('right')}</summary><table><tr><th>Giorno</th><th>Previste</th><th>Fatte</th></tr>
      ${all.map(d => `<tr><td>${fmtDay(d)}</td><td>${L.plannedOn(e, d, today) || (L.isReviewed(e, d) ? 'Ripasso' : '–')}</td><td>${d <= today && d < e.date ? `<button class="cellbtn" data-act="entry" data-id="${e.id}" data-d="${d}" aria-label="Modifica ${fmtDay(d)}">${e.log[d] ?? (d < today ? 0 : '–')}${icon('pen')}</button>` : ''}</td></tr>`).join('')}</table></details>
    ${e.grade === 'no' && past ? `<button class="btn main" data-act="retry" data-id="${e.id}">Prepara il prossimo appello</button>` : ''}
    <button class="btn ${past ? '' : 'main'}" data-act="edit" data-id="${e.id}">Modifica</button>
    <button class="btn danger" data-act="delete" data-id="${e.id}">Elimina esame</button></div>`;
}

/* ---------- progressi ---------- */

const WL = ['L', 'M', 'M', 'G', 'V', 'S', 'D'], WS = { done: 'fatto', miss: 'mancato', open: 'in corso', rest: 'riposo', next: 'da venire' };
export function game(st, today) {
  const g = stats(st, today), n = g.badges.filter(b => b.have).length;
  return `<div class="sb"><section class="lvl"><div><p>Livello ${g.level}</p><h2>${g.title}</h2><p class="small">Ti mancano ${g.need - g.into} punti al livello ${g.level + 1}</p></div>${mascot(g.streak ? 'happy' : 'ready', .15)}<div class="bar"><i style="--p:${g.into / g.need}"></i></div></section>
    <section class="card stack"><div class="fire"><span class="${g.streak ? 'hot' : ''}">${icon('flame')}</span><div><h2>${g.streak === 1 ? '1 giorno' : `${g.streak} giorni`} di fila</h2><p class="muted small">${g.best > g.streak ? `Il tuo record è ${days(g.best)}` : g.streak ? 'È il tuo record' : 'Completa la giornata per iniziare una serie'}</p></div></div>
      <div class="wk">${g.week.map((w, i) => `<div class="${w.state}${w.d === today ? ' now' : ''}" aria-label="${fmtFull(w.d)}: ${WS[w.state]}"><i>${w.state === 'done' ? icon('check') : ''}</i>${WL[i]}</div>`).join('')}</div>
      <p class="muted small">I giorni liberi e di ripasso non interrompono la serie. Un ripasso fatto la allunga.</p></section>
    <div class="stats"><div><span class="num">${g.pages}</span>pagine</div><div><span class="num">${g.daysDone}</span>${g.daysDone === 1 ? 'giornata' : 'giornate'}</div><div><span class="num">${g.xp}</span>punti</div></div>
    <section class="card stack"><h2>Traguardi <span class="muted">${n} di ${g.badges.length}</span></h2><div class="badges">${g.badges.map(b => `<div class="${b.have ? 'have' : ''}"><i>${icon(b.icon)}</i><b>${b.name}</b><span>${b.have || b.goal === 1 ? b.how : `${b.how} (${b.value}/${b.goal})`}</span></div>`).join('')}</div></section>
    <p class="muted small">10 punti a pagina, 50 per ogni giornata completata o ripasso fatto. Le pagine fatte prima di usare l’app non contano.</p></div>`;
}

/* ---------- impostazioni ---------- */

export function viewSettings(st, today, env) {
  const block = (t, title, sub, full) => {
    const f = st.settings[`${t}Weekdays`], single = st.settings[`${t}Dates`].filter(d => d >= today);
    return `<section class="card stack"><div><h2>${title}</h2><p class="muted small">${f.length === 7 ? full : f.length ? `Ogni ${f.map(i => WD[i]).join(', ')}` : sub}</p></div>
      <div class="week">${WD.map((w, i) => `<button data-act="weekday" data-t="${t}" data-n="${i}" aria-pressed="${f.includes(i)}" aria-label="${title}: ${w}">${w[0].toUpperCase()}</button>`).join('')}</div>
      ${single.length ? `<div><p class="muted small">Date singole, tocca per toglierle:</p><div class="dates">${single.map(d => `<button class="chip" data-act="day-type" data-d="${d}" data-t="${L.weeklyType(st.settings, d)}" aria-label="Togli ${fmtDay(d)}">${fmtDay(d)}${icon('x')}</button>`).join('')}</div></div>` : '<p class="muted small">Per una singola data, toccala nel calendario.</p>'}</section>`;
  };
  return {
    html: `<div class="head"><h1>Impostazioni</h1></div><div class="stack">
    ${block('free', 'Giorni liberi', 'Nessun giorno fisso della settimana', 'Tutti: così non resta tempo per studiare')}
    ${block('review', 'Giorni di ripasso', 'Rivedi le pagine già fatte, senza farne di nuove', 'Tutti: così non resta tempo per le pagine nuove')}
    <section class="card group"><button class="nav" data-act="reminder">${icon('bell')}<span>Notifica giornaliera<small>${env.push ? `Ogni giorno alle ${esc(env.push.time)}` : 'Non attiva'}</small></span>${icon('right')}</button></section>
    <section class="card group">
      <button class="nav" data-act="export">${icon('share')}<span>Fai un backup<small>${st.meta.lastBackup ? `Ultimo: ${fmtYear(st.meta.lastBackup)}` : 'Mai fatto'}</small></span></button>
      <button class="nav" data-act="import">${icon('down')}<span>Ripristina un backup<small>Scegli il file JSON salvato</small></span></button>
      ${env.standalone ? '' : `<button class="nav" data-act="install">${icon('phone')}<span>Installa sull’iPhone</span>${icon('right')}</button>`}</section>
    <p class="muted small" style="padding:0 4px">I dati restano solo su questo telefono${env.persisted ? ', in archiviazione protetta' : ''}. Se elimini l’app dalla schermata Home si cancellano: fai prima un backup.</p>
    <div><button class="link" data-act="update">${icon('refresh')}Cerca aggiornamenti</button></div></div>`,
  };
}

/** Foglio del promemoria. p: registrazione salvata o null; ui: { time, code, busy, error }. */
export function reminder(p, ui) {
  const err = ui.error ? `<div class="note" role="alert">${ui.error}</div>` : '';
  const alt = '<button class="link" data-act="guide" style="justify-self:center">Preferisco Comandi Rapidi</button>';
  if (!ui.supported) return `<div class="sb"><div class="note"><b>Apri Segnalibro dalla schermata Home</b><span>Le notifiche funzionano solo nell’app installata, con iOS 16.4 o successivo.</span></div>${alt}</div>`;
  const time = `<label class="field"><span>Orario, ogni giorno</span><input type="time" data-push="time" value="${esc(ui.time)}" required></label>`;
  if (p) return `<div class="sb">${err}${time}<p class="muted small">La notifica ti dice quante pagine mancano. Il testo lo compone l’iPhone: esami e pagine non escono dal telefono.</p>
    <button class="btn ${ui.time === p.time ? '' : 'main'}" data-act="${ui.time === p.time ? 'push-test' : 'push-save'}" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Un attimo…' : ui.time === p.time ? 'Invia una prova' : 'Salva orario'}</button>
    <button class="btn danger" data-act="push-off" ${ui.busy ? 'disabled' : ''}>Disattiva</button></div>`;
  return `<div class="sb">${err}${time}<label class="field"><span>Codice di attivazione</span><input data-push="code" value="${esc(ui.code)}" placeholder="Te lo dà Claude" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="20"></label>
    <p class="muted small">Il codice serve una volta sola: impedisce ad altri di usare la tua sveglia.</p>
    <button class="btn main" data-act="push-on" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Un attimo…' : 'Attiva notifica'}</button>${alt}</div>`;
}

export const NOTIFY_TEXT = 'Apri l’app e segna le pagine di oggi';
export function guide(v) {
  const steps = v === 27 ? [
    'Apri l’app <b>Comandi</b> (Comandi Rapidi) e tocca <b>+</b> per creare un nuovo comando.',
    'Cerca l’azione <b>Mostra notifica</b> e aggiungila. Come testo incolla la frase copiata qui sopra.',
    'Tra le azioni apri la categoria <b>Automazione</b> e scegli <b>Ora del giorno</b>.',
    'Imposta l’orario che preferisci, ripetizione <b>ogni giorno</b>.',
    'Scegli <b>Esegui immediatamente</b>, così parte senza chiederti conferma.',
    'Dai un nome al comando e salva.',
  ] : [
    'Apri l’app <b>Comandi</b> (Comandi Rapidi) e tocca <b>Automazione</b> in basso.',
    'Tocca <b>+</b>, poi scegli <b>Ora del giorno</b>.',
    'Imposta l’orario, <b>Ogni giorno</b> ed <b>Esegui immediatamente</b>. Tocca <b>Avanti</b>.',
    'Scegli <b>Nuova automazione vuota</b>.',
    'Cerca l’azione <b>Mostra notifica</b> e aggiungila. Come testo incolla la frase copiata qui sopra.',
    'Tocca <b>Fine</b>.',
  ];
  return `<div class="sb"><p>In alternativa alla notifica di Segnalibro puoi usare Comandi Rapidi: lo imposti una volta sola.</p>
    <div class="line"><div><p class="small muted">Testo della notifica</p><b>${NOTIFY_TEXT}</b></div><button class="btn" style="width:auto;min-height:48px;flex:none" data-act="copy">Copia</button></div>
    <div class="seg"><button data-act="guide-v" data-n="27" aria-pressed="${v === 27}">iOS 27</button><button data-act="guide-v" data-n="26" aria-pressed="${v !== 27}">iOS 26 o prima</button></div>
    <ol class="guide">${steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <div class="note"><b>Aggiungi solo la notifica</b><span>Non usare “Apri URL”: il link si aprirebbe in Safari, dove i dati sono separati da quelli dell’app sulla schermata Home. Quando arriva l’avviso, apri tu Segnalibro dalla sua icona.</span></div>
    <p class="small muted">I nomi dei pulsanti possono cambiare un po’ da una versione di iOS all’altra.</p></div>`;
}

export const gate = () => `<div class="gate"><img src="./icons/icon-192.png" alt="" width="76" height="76"><div><h1>Installa Segnalibro</h1>
  <p class="muted" style="margin-top:8px">Fallo prima di inserire gli esami: l’app sulla schermata Home ha dati separati da Safari.</p></div>
  <ol class="guide"><li>In Safari tocca <b>Condividi</b> ${icon('share')}. Se non lo vedi, tocca prima ${icon('more')}.</li>
  <li>Scorri e tocca <b>Aggiungi alla schermata Home</b> ${icon('addbox')}.</li>
  <li>Lascia attivo <b>Apri come app web</b>, se compare, e tocca <b>Aggiungi</b>.</li>
  <li>Chiudi Safari e apri <b>Segnalibro</b> dalla schermata Home.</li></ol>
  <button class="link" data-act="skip-install" style="justify-self:center">Continua comunque nel browser</button></div>`;
