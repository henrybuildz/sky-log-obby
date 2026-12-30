/**
 * The game's own icons, drawn as small toy pieces: chunky uneven shapes, flat colours, a thick
 * navy outline, a darker copy underneath for thickness and one hard-edged highlight.
 * All on a 32 x 32 board, so they stay sharp at any size and on any screen.
 */
const NAVY = '#0B1F4D';

const svg = (body: string, cls = '') =>
  `<svg class="icon ${cls}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${body}</svg>`;
const shape = (d: string, fill: string, extra = '') =>
  `<path d="${d}" fill="${fill}" stroke="${NAVY}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
const mark = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const line = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** A piece with thickness: its darker side showing below and to the right. */
const piece = (d: string, face: string, side: string, dx = 1.8, dy = 2) =>
  shape(d, side, `transform="translate(${dx} ${dy})"`) + shape(d, face);

// ---------- coin: a fat gold disc, a little from the side, with log rings ----------
export const coin = svg(
  shape('M13 2.8 L18.6 3.2 C25.6 3.8 30 9.2 29.8 16.4 C29.6 23.8 25 29.2 18.4 29.2 L13 29.2 Z', '#C07C00') +
  line('M23 6.5 L27 7.5 M24.6 16 L29 16.2 M23 25.4 L26.6 24.8', '#8F5A00', 1.4) +
  shape('M13 2.8 C19.6 2.7 23.8 8.6 23.7 16.1 C23.6 23.8 19.4 29.3 13 29.2 C6.5 29.1 2.4 23.4 2.5 15.8 C2.6 8.4 6.8 2.9 13 2.8 Z', '#FFC61A') +
  line('M13.2 8 C16.9 8.2 18.9 11.6 18.7 16.2 C18.5 21 16.5 24.2 13 24 C9.5 23.8 7.4 20.6 7.5 15.8 C7.6 11.2 9.7 7.8 13.2 8 Z', '#C07C00', 2) +
  line('M13.3 13 C15 13.2 15.5 14.6 15.3 16.4 C15.1 18.3 14.2 19.3 12.8 19 C11.3 18.6 10.9 17.2 11.1 15.5 C11.3 13.8 12 12.9 13.3 13 Z', '#C07C00', 1.8) +
  mark('M5.4 13.2 C6 9 8.2 5.8 11.6 5.1 L12 7 C9.4 7.9 7.9 10.2 7.3 13.6 Z', '#FFF3B0'),
  'i-coin',
);

// ---------- life: a slice of the log, with its face ----------
// a short slice of the log itself: ringed cut top, bark sides, and the face on the bark
const BODY = 'M2.4 7.4 L3.2 28 C6 32 26 32.2 29.4 27.6 L29.8 7.2 Z';
const TOP = 'M16 1.4 C24 1.2 29.8 3.8 29.8 7.2 C29.8 10.8 23.8 13 15.8 12.8 C8 12.6 2.4 10.6 2.4 7.4 C2.4 4 8.4 1.6 16 1.4 Z';
const RINGS = 'M16 3.8 C21 3.8 24.8 5.2 24.8 7.1 C24.6 9.2 21 10.3 15.8 10.2 C11 10.1 7.6 9 7.6 7.3 C7.6 5.3 11.2 3.8 16 3.8 Z M15.8 6 C18 6 19.6 6.4 19.6 7.1 C19.4 7.9 17.8 8.2 15.8 8.1 C14 8 12.8 7.7 12.8 7.1 C13 6.4 14.2 6 15.8 6 Z';
const eye = (x: number) => `<ellipse cx="${x}" cy="18.6" rx="4.4" ry="4.6" fill="#fff" stroke="${NAVY}" stroke-width="1.3"/>` +
  `<circle cx="${x + (x < 16 ? 0.9 : -0.9)}" cy="19.2" r="2.5" fill="${NAVY}"/>`;
const slice = (bark: string, groove: string, wood: string, ring: string) =>
  shape(BODY, bark) + mark('M25.4 12.4 L28.6 10.8 L28.2 26.8 L25.2 29.4 Z', groove) +
  line('M5.6 24 L6 28', groove, 1.6) + shape(TOP, wood) + line(RINGS, ring, 1.3);

export const life = svg(
  slice('#B9783F', '#80502B', '#F9E3B4', '#B98A4A') +
  eye(10.8) + eye(21.2) +
  line('M6 12.6 L13 14.8 M26 12.6 L19 14.8', NAVY, 2.3) +
  mark('M10.6 24 C14 25 18.4 25 21.8 23.8 C21 30 11.8 30.2 10.6 24 Z', NAVY) +
  mark('M14.6 24.7 h3.4 v2.4 h-3.4 Z', '#fff'),
);

/** The same slice after a fall: grey, eyes shut, and split down from the top. */
export const lifeLost = svg(
  slice('#969DAB', '#6B7281', '#DDE0E6', '#9CA3B1') +
  line('M7.4 19 Q11 21.6 14.4 19 M18 19 Q21.4 21.6 24.8 19', NAVY, 2.2) +
  line('M12.4 27.4 Q16 24.4 19.6 27.4', NAVY, 2.2) +
  shape('M17.4 1.2 L21.6 1.8 L18 8 L20.4 11 L16 17 L16.6 11.6 L14.8 8.4 Z', NAVY, 'style="stroke-width:1"'),
);

// ---------- best: a gold cup on a wooden block ----------
export const trophy = svg(
  line('M8 6.5 C1.5 5.5 2 15.5 10.5 15.5 M23 6.5 C29.8 5.5 29.3 15.5 20.5 15.5', NAVY, 5.6) +
  line('M8 6.5 C1.5 5.5 2 15.5 10.5 15.5 M23 6.5 C29.8 5.5 29.3 15.5 20.5 15.5', '#E8A200', 2) +
  shape('M12.8 17 L18.4 17 L19.4 22.5 L11.8 22.5 Z', '#C07C00') +
  shape('M7.4 3 L24 2.8 C24 11.8 21.4 18.6 15.8 18.6 C10 18.6 7.4 11.8 7.4 3 Z', '#FFC61A') +
  mark('M19.6 4.4 L22.4 4.3 C22.2 10.6 20.8 15.2 18 16.7 C19.4 13.2 19.8 9 19.6 4.4 Z', '#C07C00') +
  mark('M10 4.8 L12.4 4.8 C12.4 9 13 12 14 14.4 C11.6 12.8 10.2 9.2 10 4.8 Z', '#FFF3B0') +
  shape('M7.4 22.4 L24.4 22.2 L25.2 29.6 L6.6 29.8 Z', '#9A6436') +
  mark('M20.8 23.6 L23.2 23.6 L23.8 28.4 L21 28.4 Z', '#6D4428') +
  mark('M8.6 23.8 L18 23.7 L18 25.2 L8.5 25.3 Z', '#C78C55'),
);

// ---------- buttons ----------
const SPEAKER = 'M3 11 L8.6 10.8 L15.6 4 L16.4 26.6 L8.8 20.6 L3.2 20.4 Z';

export const soundOn = svg(
  piece(SPEAKER, '#2F86FF', '#0038B8') + mark('M5 13 L9.6 12.8 L13.8 8.8 L13.9 11.4 L10.2 14.8 L5 15 Z', '#A9D2FF') +
  line('M21.4 11 Q24.4 15.6 21.4 20.4 M25 6.6 Q31.4 15.4 25.2 25', NAVY, 3.2),
);

export const soundOff = svg(
  `<g transform="translate(-1.4 1)">` +
  piece(SPEAKER, '#AAB2C2', '#6C7487') + mark('M5 13 L9.6 12.8 L13.8 8.8 L13.9 11.4 L10.2 14.8 L5 15 Z', '#E3E7EF') +
  `</g>` +
  piece('M17.4 10.4 L21.4 8.4 L24.2 12.2 L27.6 8.6 L31.2 11.2 L27.8 15.6 L31 20.4 L27.2 22.8 L24.2 19 L20.8 22.6 L17.2 20 L20.6 15.4 Z',
    '#FF5A4F', '#B42318', 0.6, 1.6),
);

export const restart = svg(
  piece('M16.6 3.4 C20 3.4 22.8 4.8 24.8 7 L28.4 4.4 L28.6 15.6 L17.8 14.2 L21.2 11.6 C20 10 18.4 9.2 16.4 9.2 C12.8 9.2 10 12 10 15.8 C10 19.6 12.8 22.4 16.4 22.4 C18.8 22.4 20.8 21.2 22 19.4 L27.4 21.8 C25.2 25.8 21.2 28.4 16.2 28.4 C9 28.4 3.6 23 3.6 15.8 C3.6 8.8 9.2 3.4 16.6 3.4 Z',
    '#2F86FF', '#0038B8', 1.4, 1.8) +
  mark('M6.2 13.6 C7 9.6 9.8 6.8 13.6 6 L14 7.8 C11 8.8 8.8 11 8.2 14 Z', '#A9D2FF'),
);

export const pause = svg(
  piece('M6.4 4.6 L12.8 4 L13.4 26.6 L6 27 Z', '#2F86FF', '#0038B8') +
  piece('M18.4 4 L25 4.6 L25.4 27 L18 26.6 Z', '#2F86FF', '#0038B8') +
  mark('M8.2 6.4 L10.2 6.2 L10.3 17 L8 17.4 Z M20.2 6.2 L22.2 6.4 L22.3 17.2 L20.1 17 Z', '#A9D2FF'),
);

// ---------- the start hint: a cartoon hand and keys ----------
/** A pointing hand. Its fingertip is at (16, 3) of the 32 x 32 board. */
export const finger = svg(
  piece('M13.2 5.4 C13.2 2.2 18.8 2.2 18.8 5.4 L18.8 14.2 C19.6 12.6 22.6 13 22.8 15 C23.8 13.8 26.4 14.4 26.6 16.4 C28 15.6 29.8 16.6 29.6 18.8 L28.8 24.4 C28.2 28.6 25.2 30.6 21 30.6 L17.4 30.6 C14.4 30.4 12.8 28.8 11.2 26.4 L6.4 19.6 C5 17.4 7.6 15.2 9.8 17 L13.2 20.4 Z',
    '#FFD9A8', '#D39A62', 1.4, 1.2) +
  line('M22.8 15.4 L22.8 19.4 M26.6 16.8 L26.4 20', '#B9783F', 1.3) +
  mark('M14.6 5.6 C14.8 4.4 15.8 4 16.6 4.2 L15.4 6 L15.4 15 L14.6 15.2 Z', '#FFF1DC'),
  'i-finger',
);

/** A toy keyboard key, `width` units wide on a 32-unit-high board. */
export const key = (label: string, width = 32) =>
  `<svg class="icon" viewBox="0 0 ${width} 32" aria-hidden="true" focusable="false">` +
  shape(`M3 9 Q3 7 5 7 L${width - 5} 7 Q${width - 3} 7 ${width - 3} 9 L${width - 3} 27 Q${width - 3} 29 ${width - 5} 29 L5 29 Q3 29 3 27 Z`, '#0038B8') +
  `<g class="cap">` +
  shape(`M3 5 Q3 2.5 5.5 2.5 L${width - 5.5} 2.2 Q${width - 3} 2.4 ${width - 3} 5 L${width - 3} 21 Q${width - 3} 23.4 ${width - 5.5} 23.4 L5.5 23.6 Q3 23.6 3 21 Z`, '#FFF9EC') +
  line(`M6.4 6 L${Math.min(width - 6.4, 14)} 5.8`, '#C9D8F5', 1.6) +
  `<text x="${width / 2}" y="17.6" text-anchor="middle" font-size="${label.length > 1 ? 11 : 13}" font-weight="800" fill="${NAVY}">${label}</text>` +
  `</g></svg>`;

export const arrows =
  `<svg class="icon" viewBox="0 0 96 16" aria-hidden="true" focusable="false">` +
  shape('M2 8 L12 2 L12 5.6 L26 5.6 L26 10.4 L12 10.4 L12 14 Z', '#2F86FF') +
  shape('M94 8 L84 2 L84 5.6 L70 5.6 L70 10.4 L84 10.4 L84 14 Z', '#2F86FF') + `</svg>`;
