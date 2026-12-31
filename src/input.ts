/**
 * Keyboard, plus touch. The first finger steers by sliding, and jumps only if it was a tap.
 * A second finger jumps the moment it touches.
 */
import { PHYSICS as P, TOUCH } from './config.ts';

/** Buttons and cards are never part of the game. */
const NOT_THE_GAME = 'button, .card';

export interface Game {
  /** Where the log is now, sideways. */
  logX(): number;
  /** False while paused: a finger may then steer later, but presses nothing. */
  live(): boolean;
  halfWidth: number; // the steering target stays within the course
  /** True while the log is running: otherwise a touch starts or skips, and never jumps. */
  running(): boolean;
  /** If the log could jump right now, a mark that stays the same until it has jumped. */
  takeoff(): number | null;
}

interface Finger {
  id: number;
  x: number; // where it is, sideways
  startX: number;
  startY: number;
  since: number; // ms
  tap: boolean; // may still turn out to be a tap
  takeoff: number | null; // as of touch down
  from: number; // the dead zone is measured from here
  steering: boolean; // has left the dead zone
}

export class Input {
  // ?touch lets the dev server show the touch layout in a wide window
  touch = matchMedia('(pointer: coarse)').matches || (import.meta.env.DEV && location.search.includes('touch'));
  private keys = new Set<string>();
  private queued = { jump: false, tap: false, key: false };
  private fingers: Finger[] = []; // oldest first: that one steers
  private takeoff: number | null = null; // of the tap waiting to be read
  private target = 0;
  private game: Game;

  constructor(surface: HTMLElement, game: Game) {
    this.game = game;
    if (this.touch) document.body.classList.add('touch');

    const JUMP = ['Space', 'KeyW', 'ArrowUp'];
    const NOT_A_START = ['KeyP', 'Escape', 'KeyM', 'KeyQ', 'KeyR', 'Tab', 'F5'];
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // leave Cmd+R and friends alone
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); // no scrolling or button "clicks"
      this.keys.add(e.code);
      if (e.repeat) return;
      if (JUMP.includes(e.code)) this.queued.jump = true;
      // digits choose a flag, and Enter on a focused button presses that button
      const forUi = /^(Digit|Numpad)[0-9]$/.test(e.code) || (e.code.endsWith('Enter') && e.target instanceof HTMLButtonElement);
      if (!forUi && !NOT_A_START.includes(e.code) && !e.code.startsWith('Shift')) this.queued.key = true;
    });
    addEventListener('keyup', (e) => {
      if (e.code === 'Space') e.preventDefault();
      this.keys.delete(e.code);
    });
    addEventListener('blur', () => {
      this.keys.clear();
      this.releaseAll();
    });

    addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest?.(NOT_THE_GAME)) return;
      if (e.pointerType === 'mouse') {
        if (e.target === surface && game.live()) this.queued.tap = true;
        return;
      }
      this.lift(e.pointerId);
      const first = !this.fingers.length;
      if (first) this.target = game.logX();
      // a second finger means the one already down is there to steer, not to tap
      else for (const f of this.fingers) f.tap = false;
      this.fingers.push({
        id: e.pointerId, x: e.clientX, startX: e.clientX, startY: e.clientY, since: e.timeStamp,
        tap: first && game.live() && game.running(), takeoff: game.takeoff(), from: e.clientX, steering: false,
      });
      if (!game.live()) return;
      if (!game.running()) this.queued.tap = true; // starts the run, or skips the countdown
      else if (!first) this.queued.jump = true; // second finger: on touch down, no waiting
    });
    addEventListener('pointermove', (e) => {
      const finger = this.fingers.find((f) => f.id === e.pointerId);
      if (!finger) return;
      if (Math.hypot(e.clientX - finger.startX, e.clientY - finger.startY) > TOUCH.tapDistance) finger.tap = false;
      let moved = e.clientX - finger.x;
      finger.x = e.clientX;
      if (finger !== this.fingers[0]) return;
      if (!finger.steering) {
        // only what goes beyond the dead zone counts, so steering starts without a step
        const off = e.clientX - finger.from;
        if (Math.abs(off) <= TOUCH.deadZone) return;
        finger.steering = true;
        moved = off - Math.sign(off) * TOUCH.deadZone;
      }
      const limit = game.halfWidth;
      this.target = Math.max(-limit, Math.min(limit, this.target + moved * TOUCH.touchSteer));
    });
    addEventListener('pointerup', (e) => {
      const finger = this.fingers.find((f) => f.id === e.pointerId);
      if (finger?.tap && game.live() && e.timeStamp - finger.since <= TOUCH.tapTime * 1000 &&
        Math.hypot(e.clientX - finger.startX, e.clientY - finger.startY) <= TOUCH.tapDistance) {
        this.queued.jump = true;
        this.takeoff = finger.takeoff;
      }
      this.lift(e.pointerId);
    });
    addEventListener('pointercancel', (e) => this.lift(e.pointerId)); // never a jump
    // a second safety net: once the screen says no finger is left, none is
    const noneLeft = (e: TouchEvent) => { if (!e.touches.length) this.releaseAll(); };
    addEventListener('touchend', noneLeft);
    addEventListener('touchcancel', noneLeft);
  }

  private lift(id: number) {
    const wasSteering = this.fingers[0]?.id === id;
    this.fingers = this.fingers.filter((f) => f.id !== id);
    const next = this.fingers[0];
    // a finger taking over gets its own dead zone, from where it is now
    if (wasSteering && next) {
      next.from = next.x;
      next.steering = false;
    }
  }

  releaseAll() {
    this.fingers.length = 0;
  }

  /** Aim at where the log is: after a respawn, and while it is not running. */
  retarget(x: number) {
    this.target = x;
  }

  /** Sideways steering, -1 (left) to 1 (right). */
  steer() {
    const k = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const keys = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
    if (keys || !this.fingers.length) return keys;
    // The fastest speed from which the log can still stop on the target: it brakes a little
    // more gently than the physics allows, and eases in over the last bit, so it never overshoots.
    const gap = this.target - this.game.logX();
    const soft = TOUCH.brake / TOUCH.ease;
    const speed = Math.sqrt(2 * TOUCH.brake * Math.abs(gap) + soft * soft) - soft;
    return Math.sign(gap) * Math.min(speed / P.steerSpeed, 1);
  }

  /** Presses since the last call: jump, a tap on the game, or any other key. */
  take() {
    const q = { ...this.queued, takeoff: this.takeoff };
    this.clearPresses();
    return q;
  }

  clearPresses() {
    this.queued.jump = this.queued.tap = this.queued.key = false;
    this.takeoff = null;
  }
}
