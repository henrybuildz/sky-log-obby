/** An autopilot that plays through the real rules. Used to prove every route works. */
import type { Command, Live, Run } from './game.ts';

export class Bot {
  run: Run;
  /** which coin route to take in a section, or -1 for the normal route */
  route: (section: number) => number;
  private path: Live[] = [];
  private at = 0;
  private key = '';

  constructor(run: Run, route: (section: number) => number = () => -1) {
    this.run = run;
    this.route = route;
  }

  private plan() {
    const run = this.run;
    const n = run.checkpoint + 1;
    const mine = run.platforms.filter((p) => p.section === n);
    const r = this.route(n);
    const route = run.sections.find((s) => s.n === n)?.def.routes[r];
    const main = mine.filter((p) => p.route < 0);
    this.path = [run.anchor, ...(route
      ? [...main.slice(0, route.from + 1), ...mine.filter((p) => p.route === r), ...main.slice(route.to)]
      : main)];
    this.at = 0;
  }

  controls(): Command {
    const run = this.run, b = run.body;
    if (run.state === 'ready' || run.state === 'countdown') return { steer: 0, jump: false, go: true };
    const key = `${run.checkpoint}:${run.lives}`;
    if (key !== this.key) {
      this.key = key;
      this.plan();
    }
    if (run.state !== 'running') return { steer: 0, jump: false, go: false };
    const under = (p: Live) => b.grounded && Math.abs(b.y - p.y) < 0.01 &&
      Math.abs(b.x - p.x) < p.w / 2 + 0.71 && Math.abs(b.z - p.z) < p.d / 2 + 0.71;
    for (let i = this.path.length - 1; i > this.at; i--) {
      if (under(this.path[i])) { this.at = i; break; }
    }
    const cur = this.path[this.at], next = this.path[this.at + 1] ?? cur;
    // on a platform: drift toward the next one without stepping off the side
    const goal = b.grounded ? Math.min(cur.x + cur.w / 2, Math.max(cur.x - cur.w / 2, next.x)) : next.x;
    const steer = Math.max(-1, Math.min(1, (goal - b.x) * 0.8 - b.vx * 0.05));
    const jump = b.grounded && next !== cur && under(cur) && b.z <= cur.z - cur.d / 2 + 0.2;
    return { steer, jump, go: false };
  }
}
