/** The rules of a run. No graphics here, so `npm run check-level` plays exactly this. */
import { PHYSICS as P, RUN } from './config.ts';
import { START, buildSection, pickSection, speedAt, type Coin, type Pick, type Platform, type Section, type SectionDef, type SpeedAt } from './course.ts';
import { createBody, gateLayout, platformBoxes, stepBody, type Box } from './physics.ts';

export interface Live extends Platform {
  boxes: Box[];
  leftFor: number; // seconds since the player left it behind, -1 = not yet
}
export type State = 'ready' | 'running' | 'countdown' | 'dead' | 'over';
export interface Command {
  steer: number;
  jump: boolean;
  go: boolean; // start, or skip the countdown
  /** For a tap: `jumps` as it was when the finger touched, if the log could jump then. */
  takeoff?: number | null;
}

export type GameEvent =
  | { type: 'jump' }
  | { type: 'land'; impact: number }
  | { type: 'coin'; coin: Coin }
  | { type: 'checkpoint'; platform: Platform }
  | { type: 'fall' }
  | { type: 'respawn' }
  | { type: 'over' };

export interface Options {
  sections: SectionDef[];
  speed?: SpeedAt;
  pick?: (n: number, previous: SectionDef | null) => Pick;
}

export class Run {
  speed: SpeedAt;
  private pick: NonNullable<Options['pick']>;
  body = createBody();
  state: State = 'ready';
  stateTime = 0;
  lives = RUN.lives;
  time = 0;
  distance = 0;
  banked = 0; // coins safe
  pending = 0; // coins lost if you fall before the next checkpoint
  checkpoint = 0; // number of the last section finished
  anchor!: Live; // the platform of that checkpoint: never falls
  platforms: Live[] = [];
  sections: Section[] = [];
  events: GameEvent[] = [];
  jumps = 0; // jumps made, so one tap can never make two
  private groundY = 0; // height the log last stood at
  private near: Box[] = [];

  constructor(options: Options) {
    this.speed = options.speed ?? speedAt;
    this.pick = options.pick ?? ((n, previous) => pickSection(options.sections, n, previous));
    this.reset();
  }

  reset() {
    this.lives = RUN.lives;
    this.time = this.distance = this.banked = this.pending = this.checkpoint = 0;
    this.events.length = 0;
    this.sections = [];
    this.anchor = this.live(START);
    this.platforms = [this.anchor];
    this.generate(0);
    this.place();
    this.enter('ready');
  }

  /** Forward speed right now. */
  get pace() { return this.speed(-this.body.z); }

  private live(p: Platform): Live {
    return { ...p, boxes: platformBoxes(p), leftFor: -1 };
  }

  private enter(state: State) {
    this.state = state;
    this.stateTime = 0;
  }

  private add(section: Section) {
    this.sections.push(section);
    for (const p of section.platforms) this.platforms.push(this.live(p));
  }

  private generate(z: number) {
    for (;;) {
      const last = this.sections[this.sections.length - 1];
      const endZ = last ? last.endZ : START.z - START.d / 2;
      if (endZ < z - RUN.generateAhead) return;
      const n = last ? last.n + 1 : 1;
      const { def, mirror } = this.pick(n, last?.def ?? null);
      this.add(buildSection(def, n, endZ, mirror, this.speed));
    }
  }

  private place() {
    const a = this.anchor;
    Object.assign(this.body, createBody(a.x, a.y, a.kind === 'start' ? 0 : a.z));
    this.groundY = a.y;
  }

  /** Put back everything past the last checkpoint, exactly as it was. */
  private respawn() {
    const n = this.checkpoint;
    const ahead = this.sections.filter((s) => s.n > n);
    this.sections = this.sections.filter((s) => s.n <= n);
    this.anchor.leftFor = -1;
    this.platforms = [this.anchor];
    for (const s of ahead) this.add(buildSection(s.def, s.n, s.startZ, s.mirror, this.speed));
    this.pending = 0;
    this.place();
  }

  step(cmd: Command, dt: number = P.step) {
    const b = this.body;
    this.stateTime += dt;
    this.crumble(dt);
    if (this.state === 'over') return;
    if (this.state === 'dead') {
      if (this.stateTime < P.respawnDelay) return;
      if (this.lives <= 0) {
        this.enter('over');
        this.events.push({ type: 'over' });
        return;
      }
      this.respawn();
      this.enter('countdown');
      this.events.push({ type: 'respawn' });
      return;
    }

    let jump = cmd.jump;
    let steer = cmd.steer;
    let speed = 0;
    if (this.state === 'running') {
      speed = this.pace;
      this.time += dt;
    } else { // standing still: on the start platform, or counting down after a fall
      steer = 0;
      jump = false; // the press that sets you off is not also a jump
      const counting = this.state === 'countdown';
      if (counting ? this.stateTime >= RUN.countdown || (cmd.go && this.stateTime >= RUN.skipGuard) : cmd.go) this.enter('running');
    }

    this.near.length = 0;
    for (const p of this.platforms) {
      if (p.leftFor < RUN.shakeTime && Math.abs(p.z - b.z) < p.d / 2 + 6) this.near.push(...p.boxes);
    }
    // A tap jumps when the finger lifts. If the log could jump when the finger touched, has
    // not jumped since, and has only run off the edge meanwhile, the jump still counts.
    const late = jump && cmd.takeoff === this.jumps && !b.grounded && b.vy <= 0;
    if (late) b.coyote = P.coyoteTime;
    const sunk = late ? Math.max(this.groundY - b.y, 0) : 0; // how far it has dropped off the edge
    const events = stepBody(b, { steer, speed, jump }, this.near, dt);
    if (events.jumped) {
      this.jumps++;
      // having sunk a little, it jumps harder by just enough to reach the usual height
      if (sunk) b.vy = Math.sqrt(b.vy ** 2 + 2 * P.gravity * sunk);
      this.events.push({ type: 'jump' });
    }
    if (b.grounded) this.groundY = b.y;
    if (events.landed > 8) this.events.push({ type: 'land', impact: events.landed });
    this.distance = Math.max(this.distance, -b.z);
    this.generate(b.z);
    this.collect();

    if (this.state === 'running') this.passGate();
    if (b.y < this.anchor.y - P.fallLimit) {
      this.lives--;
      this.pending = 0;
      this.enter('dead');
      this.events.push({ type: 'fall' });
    }
  }

  /** A checkpoint counts the moment the log goes through its gate, on the ground or in the air. */
  private passGate() {
    const b = this.body;
    const next = this.platforms.find((p) => p.kind === 'checkpoint' && p.section === this.checkpoint + 1);
    if (!next || b.z > gateLayout(next).z) return;
    // not if the log is beside the gate, or already on its way down past the platform
    if (Math.abs(b.x - next.x) > next.w / 2 + P.playerHalfWidth || b.y < next.y - P.ledgeAssist) return;
    this.checkpoint = next.section;
    this.anchor = next;
    this.banked += this.pending;
    this.pending = 0;
    this.sections = this.sections.filter((s) => s.n >= this.checkpoint);
    this.events.push({ type: 'checkpoint', platform: next });
  }

  private collect() {
    const b = this.body;
    for (const s of this.sections) {
      if (s.n <= this.checkpoint) continue;
      for (const c of s.coins) {
        if (c.taken || Math.abs(c.z - b.z) > 1.8 || Math.abs(c.x - b.x) > 1.8) continue;
        if (c.y < b.y - 1.5 || c.y > b.y + P.playerHeight + 0.5) continue;
        c.taken = true;
        this.pending++;
        this.events.push({ type: 'coin', coin: c });
      }
    }
  }

  /** Platforms left behind shake, fall and are dropped. */
  private crumble(dt: number) {
    let gone = false;
    for (const p of this.platforms) {
      if (p === this.anchor) continue;
      if (p.leftFor < 0) {
        if (this.body.z < p.z - p.d / 2 - 1.5 && this.state !== 'dead') p.leftFor = 0;
      } else {
        p.leftFor += dt;
        if (p.leftFor > RUN.shakeTime + RUN.fallTime) gone = true;
      }
    }
    if (gone) this.platforms = this.platforms.filter((p) => p === this.anchor || p.leftFor <= RUN.shakeTime + RUN.fallTime);
  }
}
