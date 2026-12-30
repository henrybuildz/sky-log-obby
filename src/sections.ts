/**
 * The nine sections: three layouts, each designed three times. Times are in seconds
 * (see course.ts). Run `npm run check-level` after any change.
 */
import type { BonusPiece, Piece, Route, SectionDef } from './course.ts';

const at = (x: number, w: number, len: number, gap: number, rise = 0): Piece => ({ x, w, len, gap, rise });
const repeat = (n: number, make: (i: number) => Piece) => Array.from({ length: n }, (_, i) => make(i));
/** A coin route: after piece `from`, over its own platforms [x, width, seconds, height], back at piece `to`. */
const route = (from: number, to: number, coins: number, pieces: [number, number, number, number][]): Route => ({
  from, to, coins, pieces: pieces.map(([x, w, len, y]): BonusPiece => ({ x, w, len, y })),
});

// ---------- Layout 1: Zigzag (even pieces on the left, odd on the right) ----------
const zigzagEasy: SectionDef = {
  layout: 0, level: 0, endGap: 0.32,
  pieces: repeat(13, (i) => at(i % 2 ? 4 : -4, 8, 0.95, 0.32)),
  routes: [route(2, 6, 3, [[-12, 4.5, 0.6, 1.2], [-13, 4.5, 0.6, 1.6], [-13, 4.5, 0.6, 1.6], [-12, 4.5, 0.6, 1.2]])],
};

const zigzagMedium: SectionDef = {
  layout: 0, level: 1, endGap: 0.4,
  pieces: repeat(14, (i) => at(i % 2 ? 4.2 : -4.2, 7, 0.75, 0.36)),
  routes: [
    route(1, 5, 4, [[12, 3.5, 0.48, 1.6], [13.5, 3.5, 0.48, 1.8], [13.5, 3.5, 0.48, 1.8], [12, 3.5, 0.48, 1.4]]),
    route(8, 12, 4, [[-12, 3.5, 0.48, 1.4], [-13.5, 3.5, 0.48, 1.8], [-13.5, 3.5, 0.48, 2.2], [-12, 3.5, 0.48, 1.4]]),
  ],
};

// a stuttering rhythm: long stride over the gap, then a quick one
const zigzagHard: SectionDef = {
  layout: 0, level: 2, endGap: 0.4,
  pieces: repeat(16, (i) => at(i % 2 ? 4.4 : -4.4, 5.5, i % 2 ? 0.7 : 0.6, i % 2 ? 0.34 : 0.42)),
  routes: [
    route(2, 6, 5, [[-12, 2.8, 0.46, 1.6], [-13.5, 2.8, 0.46, 2], [-13.5, 2.8, 0.46, 2], [-12, 2.8, 0.46, 1.4]]),
    route(9, 13, 5, [[12, 2.8, 0.46, 1.8], [14, 2.8, 0.46, 2.4], [14, 2.8, 0.46, 2.4], [12, 2.8, 0.46, 1.6]]),
  ],
};

// ---------- Layout 2: Planks (long beams, small platforms between) ----------
const planksEasy: SectionDef = {
  layout: 1, level: 0, endGap: 0.32,
  pieces: repeat(10, (i) => (i % 2 ? at(0, 7, 0.8, 0.32) : at(i % 4 ? 3 : -3, 5, 1.6, 0.32))),
  routes: [route(1, 5, 3, [[10.5, 4.5, 0.65, 0.8], [11.5, 4.5, 0.65, 1.2], [12, 4.5, 0.65, 1.4], [11.5, 4.5, 0.65, 1.2], [10.5, 4.5, 0.65, 0.8]])],
};

const planksMedium: SectionDef = {
  layout: 1, level: 1, endGap: 0.4,
  pieces: repeat(12, (i) => (i % 2 ? at(i % 4 === 1 ? 1 : -1, 6.5, 0.65, 0.36) : at(i % 4 ? 3.8 : -3.8, 4.4, 1.4, 0.36))),
  routes: [
    route(1, 5, 4, [[10, 3.2, 0.55, 1.4], [11.5, 3.2, 0.55, 1.8], [11.5, 3.2, 0.55, 1.8], [11.5, 3.2, 0.55, 1.8], [10, 3.2, 0.55, 1.2]]),
    route(7, 11, 4, [[-10, 3.2, 0.55, 1.4], [-11.5, 3.2, 0.55, 1.8], [-11.5, 3.2, 0.55, 2.2], [-11.5, 3.2, 0.55, 1.8], [-10, 3.2, 0.55, 1.2]]),
  ],
};

const planksHard: SectionDef = {
  layout: 1, level: 2, endGap: 0.42,
  pieces: repeat(12, (i) => (i % 2 ? at(i % 4 === 1 ? 1.5 : -1.5, 5.5, 0.6, 0.4) : at(i % 4 ? 4.2 : -4.2, 3.8, 1.25, 0.34))),
  routes: [
    route(1, 5, 5, [[10, 2.8, 0.48, 1.4], [12, 2.6, 0.48, 2], [13.5, 2.6, 0.48, 2], [12, 2.6, 0.48, 2], [10.5, 2.8, 0.48, 1.4]]),
    route(7, 11, 5, [[-10, 2.8, 0.48, 1.4], [-12, 2.6, 0.48, 2.2], [-13.5, 2.6, 0.48, 2.2], [-12, 2.6, 0.48, 2.2], [-10.5, 2.8, 0.48, 1.4]]),
  ],
};

// ---------- Layout 3: Sky Stairs (up, across the top, back down to where you began) ----------
/** `steps` up, a platform on top, the same number down, then one level platform. */
const stairs = (steps: number, rise: number, top: number, piece: (i: number) => Piece) =>
  repeat(steps * 2 + 2, (i) => ({
    ...piece(i), rise: i < steps ? rise : i > steps && i <= steps * 2 ? -rise : 0,
    ...(i === steps ? { len: top } : {}),
  }));

const stairsEasy: SectionDef = {
  layout: 2, level: 0, endGap: 0.3,
  pieces: stairs(6, 1.4, 1.2, (i) => at(i % 2 ? 1.5 : -1.5, 12, 0.85, 0.3)),
  routes: [route(4, 8, 3, [[11.5, 4.5, 0.6, 8.6], [12, 4.5, 0.6, 10], [12, 4.5, 0.6, 10], [11.5, 4.5, 0.6, 8.4]])],
};

const stairsMedium: SectionDef = {
  layout: 2, level: 1, endGap: 0.36,
  pieces: stairs(7, 1.6, 1, (i) => at(i % 2 ? 2.6 : -2.6, 8, 0.7, 0.33)),
  routes: [
    route(1, 5, 4, [[11, 3.4, 0.48, 4.9], [12, 3.4, 0.48, 6.7], [12, 3.4, 0.48, 8.5], [11, 3.4, 0.48, 9.8]]),
    route(9, 13, 4, [[11, 3.4, 0.6, 7.6], [12, 3.4, 0.6, 5.9], [11, 3.4, 0.6, 3.9]]),
  ],
};

const stairsHard: SectionDef = {
  layout: 2, level: 2, endGap: 0.4,
  pieces: stairs(7, 1.7, 0.8, (i) => at(i % 2 ? 3.4 : -3.4, 6, 0.65, 0.34)),
  routes: [
    route(1, 5, 5, [[12, 3.2, 0.5, 5.4], [13, 3.2, 0.5, 7.2], [13, 3.2, 0.5, 9], [12, 3.2, 0.5, 10.6]]),
    route(9, 13, 5, [[12, 3.2, 0.6, 9.3], [13, 3.2, 0.6, 7.1], [12, 3.2, 0.6, 4.5]]),
  ],
};

export const SECTIONS: SectionDef[] = [
  zigzagEasy, zigzagMedium, zigzagHard,
  planksEasy, planksMedium, planksHard,
  stairsEasy, stairsMedium, stairsHard,
];
