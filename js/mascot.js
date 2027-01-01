// Segno, la mascotte: un segnalibro di stoffa che si allunga con le pagine fatte.
const INK = '#2B1208';
const eye = x => `<g class="eye"><ellipse cx="${x}" cy="62" rx="9" ry="11" fill="#fff"/><circle cx="${x + 1}" cy="64" r="5" fill="${INK}"/><circle cx="${x + 3}" cy="61.5" r="1.7" fill="#fff"/></g>`;
const arc = (x, y, up) => `<path d="M${x - 8} ${y}q8 ${up ? -11 : 9} 16 0" class="ln"/>`;
const arm = (side, d) => `<g class="arm ${side}"><path d="${d}"/></g>`;
const FACE = {
  ready: `${eye(47)}${eye(73)}<path d="M52 80q8 8 16 0" class="ln"/>`,
  focus: `${eye(47)}${eye(73)}<path d="M53 80q7 5 14 0" class="ln"/>`,
  happy: `${arc(47, 65, true)}${arc(73, 65, true)}<path d="M50 77h20q-1 13-10 13t-10-13z" fill="${INK}"/><path d="M55 87q5-4 10 0-2 3-5 3t-5-3z" fill="#FF5E7A"/>`,
  sleep: `${arc(47, 62)}${arc(73, 62)}<ellipse cx="60" cy="82" rx="4" ry="5" fill="${INK}"/>`,
  worry: `${eye(47)}${eye(73)}<path d="M37 47l13-4M83 47l-13-4" class="ln"/><path d="M53 85q7-7 14 0" class="ln"/><path class="drop" d="M89 42q6 8 0 11-6-3 0-11z" fill="#9BD8FF"/>`,
};
const ARMS = {
  ready: arm('l', 'M26 88q-14 6-15 18') + arm('r wave', 'M94 88q15-4 17-20'),
  focus: arm('l', 'M26 90q-8 14 12 17') + arm('r', 'M94 90q8 14-12 17'),
  happy: arm('l', 'M26 84q-15-6-17-24') + arm('r', 'M94 84q15-6 17-24'),
  sleep: arm('l', 'M26 92q-9 7-9 20') + arm('r', 'M94 92q9 7 9 20'),
  worry: arm('l', 'M26 90q-13 1-10-14') + arm('r', 'M94 90q13 1 10-14'),
};
const PROP = {
  focus: '<g class="book"><path d="M60 98q-12-7-27-3v20q15-4 27 3 12-7 27-3V95q-15-4-27 3z" fill="#F4FBF8" stroke="#0B6B50" stroke-width="3" stroke-linejoin="round"/><path d="M60 98v20" stroke="#0B6B50" stroke-width="2.5"/><path d="M40 102l12 2M40 108l12 2M80 102l-12 2M80 108l-12 2" stroke="#9BBFB2" stroke-width="2" stroke-linecap="round"/></g>',
  sleep: '<g class="zz"><path d="M98 50h9l-9 10h9M108 32h7l-7 8h7"/></g>',
  happy: '<g class="stars" fill="#FFD45E"><path d="M12 34l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.500z"/><path d="M107 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g>',
};
const drawing = mood => `<svg viewBox="0 -4 120 154" aria-hidden="true">
  <g class="arms">${mood === 'focus' ? '' : ARMS[mood]}</g>
  <path d="M27-6H93V140L60 118 27 140Z" fill="#FF8557" stroke="#FF8557" stroke-width="5" stroke-linejoin="round"/>
  <path d="M83-8H95V139l-12-8z" fill="#E8683A" opacity=".45"/>
  <ellipse cx="36" cy="77" rx="5.5" ry="3.5" fill="#FF5E5E" opacity=".55"/><ellipse cx="84" cy="77" rx="5.5" ry="3.5" fill="#FF5E5E" opacity=".55"/>
  ${FACE[mood]}${PROP[mood] ?? ''}${mood === 'focus' ? `<g class="arms">${ARMS.focus}</g>` : ''}</svg>`;

/** progress 0–1: quanto pende il nastro. */
export const mascot = (mood, progress = 0, key = '') =>
  `<span class="pal ${mood}"><span class="hang"><i class="strap" ${key ? `data-k="${key}"` : ''} style="--p:${progress}"></i>${drawing(mood)}</span></span>`;

const LINES = {
  ready: ['Pronti? Si comincia dalla prima.', 'Bastano 5 pagine per prendere il ritmo.', 'Io tengo il segno, tu leggi.', 'Una pagina alla volta.'],
  focus: ['Vai così, tengo il segno!', 'Buon ritmo, non mollare.', 'Ogni pagina mi allunga un po’.', 'Ci siamo quasi.'],
  happy: ['Grande! Oggi hai vinto tu.', 'Che giornata! Ora stacca.', 'Sono lunghissimo, grazie a te.', 'Missione compiuta.'],
  sleep: ['Oggi si riposa. Ronf…', 'Anche i segnalibri dormono.', 'Ricarica le energie.'],
  worry: ['Qui serve un piano: guarda sotto.', 'Niente panico, sistemiamo le date.'],
  extra: ['Pagine a sorpresa? Mi piaci.', 'Queste non te le aspettavi nemmeno tu.', 'Vantaggio messo da parte!'],
  review: ['Quello che ripassi, resta.', 'Torniamo alle prime pagine?', 'Rileggere oggi è ricordare all’esame.'],
  wait: ['Io sono pronto quando vuoi.', 'Per ora mi stiracchio un po’.'],
  exam: ['Respira. Sai più di quanto credi.', 'In bocca al lupo! Io tifo per te.'],
};
export const line = (kind, n) => LINES[kind][n % LINES[kind].length];
