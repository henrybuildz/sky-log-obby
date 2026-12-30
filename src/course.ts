/**
 * Turns a section design into platforms and coins. The course runs toward -Z.
 *
 * Designs are written in SECONDS (how long a platform lasts, how long a gap takes to
 * cross) and become distances using the running speed at that point, so a section
 * plays the same, and takes the same time, at any speed.
 */
import { PHYSICS as P, RUN } from './config.ts';

export interface Piece {
  x: number; // sideways position of the centre
  w: number; // width
  len: number; // seconds spent running over it
  gap: number; // seconds from the previous platform's far end to this one
  rise: number; // height change from the previous platform
}
/** A platform of a coin route. `y` is its height, not a change. */
export interface BonusPiece { x: number; w: number; len: number; y: number }
/** Splits off after piece `from` and rejoins at piece `to`. Its gaps are spread evenly. */
export interface Route { from: number; to: number; coins: number; pieces: BonusPiece[] }
export interface SectionDef {
  layout: number; // 0 Zigzag, 1 Planks, 2 Sky Stairs
  level: number; // 0 Easy, 1 Medium, 2 Hard
  pieces: Piece[];
  endGap: number; // seconds of gap before the checkpoint platform
  routes: Route[];
}

export const LAYOUTS = ['Zigzag', 'Planks', 'Sky Stairs'];
export const LEVELS = ['Easy', 'Medium', 'Hard'];

export type Kind = 'start' | 'step' | 'bonus' | 'checkpoint';
export interface Platform {
  x: number; y: number; z: number; // y = top surface, z = centre
  w: number; d: number;
  kind: Kind;
  section: number; // 1-based; the start platform is 0
  index: number; // piece number within the section or route
  route: number; // coin route number, or -1
}
export interface Coin { x: number; y: number; z: number; route: number; taken: boolean }
export interface Section {
  n: number;
  def: SectionDef;
  mirror: boolean;
  startZ: number; // far end of the checkpoint before it
  endZ: number; // far end of its own checkpoint
  platforms: Platform[];
  coins: Coin[];
}

export type SpeedAt = (distance: number) => number;
export const speedAt: SpeedAt = (distance) => {
  const t = Math.min(Math.max(distance / RUN.rampDistance, 0), 1);
  return RUN.minSpeed + (RUN.maxSpeed - RUN.minSpeed) * Math.sin((t * Math.PI) / 2);
};

/** Seconds a jump lasts when it lands `rise` higher than it started. */
export const airtime = (rise: number) =>
  (P.jumpVelocity + Math.sqrt(Math.max(P.jumpVelocity ** 2 - 2 * P.gravity * rise, 0))) / P.gravity;

export const START: Platform = { x: 0, y: 0, z: 4, w: 20, d: 24, kind: 'start', section: 0, index: 0, route: -1 };

export function buildSection(def: SectionDef, n: number, startZ: number, mirror: boolean, speed: SpeedAt = speedAt): Section {
  const side = mirror ? -1 : 1;
  const platforms: Platform[] = [];
  const coins: Coin[] = [];
  let z = startZ;
  let y = 0;
  const main = def.pieces.map((piece, index): Platform => {
    const v = speed(-z);
    z -= piece.gap * v;
    const d = piece.len * v;
    y += piece.rise;
    const p: Platform = { x: piece.x * side, y, z: z - d / 2, w: piece.w, d, kind: 'step', section: n, index, route: -1 };
    z -= d;
    return p;
  });
  platforms.push(...main);

  const v = speed(-z);
  z -= def.endGap * v;
  const d = Math.max(RUN.checkpointTime * v, 22);
  platforms.push({ x: 0, y: 0, z: z - d / 2, w: 14, d, kind: 'checkpoint', section: n, index: def.pieces.length, route: -1 });
  z -= d;

  def.routes.forEach((route, r) => {
    const a = main[route.from], b = main[route.to];
    const from = a.z - a.d / 2;
    const length = from - (b.z + b.d / 2);
    const pace = speed(-from);
    const used = route.pieces.reduce((sum, p) => sum + p.len * pace, 0);
    const gap = (length - used) / (route.pieces.length + 1);
    let at = from;
    const bonus = route.pieces.map((piece, index): Platform => {
      const depth = piece.len * pace;
      at -= gap;
      const p: Platform = {
        x: piece.x * side, y: piece.y, z: at - depth / 2, w: piece.w, d: depth,
        kind: 'bonus', section: n, index, route: r,
      };
      at -= depth;
      return p;
    });
    platforms.push(...bonus);
    // coins spread evenly along the route, floating over its platforms
    for (let i = 0; i < route.coins; i++) {
      const u = ((i + 0.5) / route.coins) * bonus.length;
      const p = bonus[Math.floor(u)];
      let along = route.coins > bonus.length ? u % 1 : 0.5; // 0 = near end, 1 = far end
      // after a drop you are still in the air over the near end, so the coin sits further on
      const before = Math.floor(u) ? bonus[Math.floor(u) - 1] : a;
      if (before.y > p.y + 1) along = 0.6 + along * 0.4;
      coins.push({ x: p.x, y: p.y + 2, z: p.z + p.d * (0.5 - along) * 0.8, route: r, taken: false });
    }
  });
  return { n, def, mirror, startZ, endZ: z, platforms, coins };
}

export interface Pick { def: SectionDef; mirror: boolean }

/** How likely Easy, Medium and Hard are for section `n`: it gets harder slowly. */
function odds(n: number, previous: SectionDef | null): number[] {
  if (n <= 3) return [1, 0, 0];
  if (n <= 8 || previous?.level === 2) return [0.5, 0.5, 0]; // never two Hard in a row
  return [0.3, 0.45, 0.25];
}

/** Chooses section `n` (1-based): first a difficulty, then a section of it, never the same one twice running. */
export function pickSection(all: SectionDef[], n: number, previous: SectionDef | null, random = Math.random): Pick {
  let roll = random();
  const weights = odds(n, previous);
  let level = 0;
  while (level < 2 && roll >= weights[level]) roll -= weights[level++];
  const allowed = all.filter((s) => s.level === level && s !== previous);
  const list = allowed.length ? allowed : all; // only when testing with a short list
  return { def: list[Math.floor(random() * list.length)], mirror: random() < 0.5 };
}
