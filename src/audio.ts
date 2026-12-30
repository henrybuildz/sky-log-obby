/** Tiny synth: every sound is made on the fly with Web Audio. */
export class Sound {
  muted: boolean;
  private ctx: AudioContext | null = null;
  constructor(muted: boolean) { this.muted = muted; }

  /** Browsers only allow audio after a user gesture. */
  unlock() {
    this.ctx ??= new AudioContext();
    // iOS also has "interrupted", after a call or an app switch
    const state: string = this.ctx.state;
    if (state !== 'running' && state !== 'closed') this.ctx.resume().catch(() => {});
  }

  private tone(from: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  jump() { this.tone(280, 620, 0.16, 'square', 0.05); }
  land() { this.tone(160, 60, 0.11, 'sine', 0.22); }
  checkpoint() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.14, i * 0.08)); }
  coin() { this.tone(988, 988, 0.07, 'square', 0.06); this.tone(1319, 1319, 0.22, 'square', 0.06, 0.07); }
  respawn() { this.tone(520, 130, 0.28, 'sawtooth', 0.05); this.tone(300, 750, 0.2, 'sine', 0.1, 0.22); }
  win() { [523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.28, 'triangle', 0.15, i * 0.12)); }
}
