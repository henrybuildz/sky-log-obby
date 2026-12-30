import { PHYSICS as P, RUN } from '../src/config.ts';
import { LAYOUTS, LEVELS, airtime, pickSection, speedAt, type SectionDef, type SpeedAt } from '../src/course.ts';
import { Run } from '../src/game.ts';
import { Bot } from '../src/bot.ts';
import { SECTIONS } from '../src/sections.ts';

let failures = 0;
const fail = (where: string, what: string) => { failures++; console.log(`  FAIL ${where}: ${what}`); };

/** Plays one section once. Returns what happened. */
function play(def: SectionDef, mirror: boolean, speed: number, route: number) {
  const run = new Run({ sections: [def], speed: () => speed, pick: () => ({ def, mirror }) });
  const bot = new Bot(run, () => route);
  const onRoute = new Set<number>();
  let t = 0;
  for (; t < 60 && run.checkpoint === 0 && run.state !== 'dead'; t += P.step) {
    run.step(bot.controls());
    const under = run.platforms.find((p) => p.section === 1 && p.route >= 0 && run.body.grounded &&
      Math.abs(run.body.y - p.y) < 0.01 && Math.abs(run.body.z - p.z) < p.d / 2 && Math.abs(run.body.x - p.x) < p.w / 2 + 0.7);
    if (under) onRoute.add(under.index);
  }
  return { done: run.checkpoint === 1, t: run.time, coins: run.banked, onRoute: onRoute.size, z: run.body.z, run };
}

/** Static rules: every jump fits, landings last long enough, nothing collides. */
function inspect(def: SectionDef, speed: number, name: string) {
  const run = new Run({ sections: [def], speed: () => speed, pick: () => ({ def, mirror: false }) });
  const section = run.sections[0];
  const main = section.platforms.filter((p) => p.route < 0);
  const paths = [main, ...def.routes.map((r, i) =>
    [...main.slice(0, r.from + 1), ...section.platforms.filter((p) => p.route === i), ...main.slice(r.to)])];
  paths.forEach((path, i) => {
    const where = `${name} ${i ? `route ${i}` : 'normal'} at ${speed}`;
    path.slice(1).forEach((p, j) => {
      const a = path[j];
      const gap = (a.z - a.d / 2 - (p.z + p.d / 2)) / speed;
      const air = airtime(p.y - a.y);
      const len = p.d / speed;
      if (p.y - a.y > 2.6) fail(where, `jump ${j + 1} rises ${(p.y - a.y).toFixed(1)}`);
      if (gap < 0.2 || gap > air - 0.12) fail(where, `jump ${j + 1}: gap ${gap.toFixed(2)}s, airtime ${air.toFixed(2)}s`);
      if (len < 0.45 - 1e-9) fail(where, `platform ${j + 1} lasts ${len.toFixed(2)}s`);
      if (len < air - gap - 0.05) fail(where, `platform ${j + 1} is too short to catch a late jump`);
    });
  });
  for (const p of section.platforms) {
    if (Math.abs(p.x) + p.w / 2 > 18.5) fail(name, 'platform too far sideways');
    for (const q of section.platforms) {
      if (p === q || (p.route === q.route)) continue;
      if (Math.abs(p.z - q.z) < (p.d + q.d) / 2 && Math.abs(p.x - q.x) < (p.w + q.w) / 2 + 1) fail(name, 'a coin route runs into another platform');
    }
  }
  const seconds = (section.platforms[0].z + section.platforms[0].d / 2 - section.endZ + def.pieces[0].gap * speed) / speed;
  if (seconds < 15 || seconds > 20) fail(name, `section takes ${seconds.toFixed(1)}s`);
  return seconds;
}

for (const def of SECTIONS) {
  const name = `${LAYOUTS[def.layout]} ${LEVELS[def.level]}`;
  const before = failures;
  let seconds = 0;
  if (def.routes.length < 1 || def.routes.length > 2) fail(name, 'needs 1 or 2 coin routes');
  for (const r of def.routes) if (r.coins < 3 || r.coins > 5) fail(name, 'a route needs 3 to 5 coins');
  for (const speed of [RUN.minSpeed, RUN.maxSpeed]) {
    seconds = inspect(def, speed, name);
    for (const mirror of [false, true]) {
      for (let route = -1; route < def.routes.length; route++) {
        const where = `${name} ${route < 0 ? 'normal' : `route ${route + 1}`}${mirror ? ' mirrored' : ''} at ${speed}`;
        const out = play(def, mirror, speed, route);
        const want = route < 0 ? 0 : def.routes[route].coins;
        if (!out.done) fail(where, `bot fell at z=${out.z.toFixed(0)}`);
        else if (out.coins !== want) fail(where, `collected ${out.coins} of ${want} coins`);
        if (out.done && route >= 0 && out.onRoute !== def.routes[route].pieces.length) fail(where, 'bot skipped part of the route');
      }
    }
  }
  console.log(`${failures === before ? 'ok  ' : 'FAIL'} ${name}: ${seconds.toFixed(1)}s, ${def.routes.length} coin route(s)`);
}

// ---------- many sections in a row, without stopping ----------
const title = (d: SectionDef) => `${LAYOUTS[d.layout]} ${LEVELS[d.level]}`;

/** A repeatable random number generator, so a failure can be played again. */
function seeded(seed: number) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

/** Plays `order` back to back. `route(n)` is the coin route for section `n`, or -1. */
function chain(where: string, order: (n: number, previous: SectionDef | null) => { def: SectionDef; mirror: boolean },
  count: number, speed: SpeedAt, route: (n: number, def: SectionDef) => number) {
  const run = new Run({ sections: SECTIONS, speed, pick: order });
  const taken: number[] = [];
  const names: string[] = [];
  const bot = new Bot(run, (n) => {
    const def = run.sections.find((s) => s.n === n)!.def;
    const r = route(n, def);
    taken[n - 1] = r < 0 ? 0 : def.routes[r].coins;
    names[n - 1] = title(def);
    return r;
  });
  let previousZ = run.body.z;
  let started = false;
  for (let t = 0; t < count * 25 && run.checkpoint < count && run.state !== 'dead'; t += P.step) {
    run.step(bot.controls());
    // once running, the log never slows down, and its speed changes only gradually
    const moved = (previousZ - run.body.z) / P.step;
    previousZ = run.body.z;
    if (started && Math.abs(moved - run.pace) > 0.5) return fail(where, `speed ${moved.toFixed(1)} instead of ${run.pace.toFixed(1)} in ${names[run.checkpoint]}`);
    started = run.state === 'running';
  }
  const want = taken.slice(0, run.checkpoint).reduce((a, b) => a + b, 0);
  if (run.checkpoint < count) fail(where, `bot fell in section ${run.checkpoint + 1}: ${names[run.checkpoint - 1]} then ${names[run.checkpoint]}`);
  else if (run.banked !== want) fail(where, `banked ${run.banked} of ${want} coins`);
}

const before = failures;

// every section followed by every other one, at top speed, on every mix of routes and mirrors
let transitions = 0;
for (const a of SECTIONS) {
  for (const b of SECTIONS) {
    if (a === b) continue; // the game never repeats a section
    transitions++;
    for (let ra = -1; ra < a.routes.length; ra++) {
      for (let rb = -1; rb < b.routes.length; rb++) {
        for (let m = 0; m < 4; m++) {
          const pair = [{ def: a, mirror: (m & 1) > 0 }, { def: b, mirror: (m & 2) > 0 }];
          chain(`${title(a)} -> ${title(b)}, routes ${ra + 1}/${rb + 1}, mirror ${m}`,
            (n) => pair[Math.min(n, 2) - 1], 2, () => RUN.maxSpeed, (n) => (n === 1 ? ra : rb));
        }
      }
    }
  }
}

// long random runs, picked by the game's own rules
const LONG = 30;
let longRuns = 0;
for (let seed = 1; seed <= 12; seed++) {
  for (const [label, speed] of [['ramping speed', speedAt], ['top speed', () => RUN.maxSpeed]] as const) {
    for (const way of ['normal', 'coin']) {
      const random = seeded(seed * 7919);
      chain(`${LONG} sections, seed ${seed}, ${label}, ${way} route`,
        (n, previous) => pickSection(SECTIONS, n, previous, random), LONG, speed,
        (n, def) => (way === 'normal' ? -1 : (n + seed) % def.routes.length));
      longRuns++;
    }
  }
}
if (failures === before) console.log(`ok   ${transitions} transitions at top speed, ${longRuns} runs of ${LONG} sections without stopping`);

console.log(failures ? `${failures} problem(s)` : `all ${SECTIONS.length} sections OK at speed ${RUN.minSpeed} and ${RUN.maxSpeed}, both ways round`);
process.exit(failures ? 1 : 0);
