/** HTML overlay: coins, lives, best, buttons, hints and the end-of-run card. */
import './style.css';
import * as icon from './icons.ts';
import { RUN } from './config.ts';
import { drawFlag, FLAGS } from './flags.ts';

export interface Actions {
  restart(): void;
  flag(id: string): void;
  mute(): boolean; // returns the new muted state
  quality(): void;
  pause(): void;
  resume(): void;
  low(): void; // the player accepted the offer
}

/** One small button per flag, showing it the normal way up. */
function flagButtons() {
  const picture = document.createElement('canvas');
  picture.width = 120;
  picture.height = 80;
  return FLAGS.map((f, i) => {
    drawFlag(picture.getContext('2d')!, f, 120, 80);
    return `<button class="flag" data-flag="${f.id}" aria-label="${f.name} flag" title="${f.name} (${i + 1})">
      <img src="${picture.toDataURL()}" alt=""></button>`;
  }).join('');
}

export class UI {
  private root = document.createElement('div');
  private lowTimer = 0;
  private touch: boolean;

  constructor(actions: Actions, touch: boolean) {
    this.touch = touch;
    this.root.id = 'ui';
    const flags = flagButtons();
    this.root.innerHTML = `
      <div id="stats" class="sign">
        <div id="coinrow" aria-label="Coins">${icon.coin}<b id="coins">0</b></div>
        <div id="lives" role="img">${`<span class="life">${icon.life}${icon.lifeLost}</span>`.repeat(RUN.lives)}</div>
        <div id="bestrow" aria-label="Best"><span id="bestwrap">${icon.trophy}<b id="best">0</b></span></div>
      </div>
      <div id="tools">
        <button id="quality" title="Graphics quality"></button>
        <button id="mute" title="Sound"></button>
        <button id="restart" title="Restart" aria-label="Restart"></button>
      </div>
      <button id="pausebtn" title="Pause" aria-label="Pause" hidden>${icon.pause}</button>
      <button id="lowbtn" hidden>Switch to Low?</button>
      <div id="fade"></div>
      <div id="hint" hidden></div>
      <div id="demo" class="gone" aria-live="polite">
        <div id="steps">${touch ? `
          <div class="step jump">
            <div class="stage"><i class="ripple"></i><span class="hand">${icon.finger}</span></div>
            <p>Tap to jump</p>
          </div>
          <div class="step steer">
            <div class="stage"><i class="arrows">${icon.arrows}</i><i class="trail"></i><span class="hand">${icon.finger}</span></div>
            <p>Swipe to move</p>
          </div>` : `
          <div class="step jump">
            <div class="stage"><span class="key space">${icon.key('Space', 84)}</span></div>
            <p>Press to jump</p>
          </div>
          <div class="step steer">
            <div class="stage"><span class="key a">${icon.key('A')}</span><span class="key d">${icon.key('D')}</span></div>
            <p>Steer</p>
          </div>`}
        </div>
        <div id="startline" class="sign">${touch ? 'Tap to start' : 'Press any key to start'}</div>
      </div>
      <div id="picker" class="flags gone" role="group" aria-label="Flag">${flags}</div>
      <div id="respawn" hidden>
        <b id="respawncount">5</b>
        <span class="sign">${touch ? 'Tap to skip' : 'Press any key to skip'}</span>
      </div>
      <div id="count" hidden></div>
      <div id="pause" class="overlay" hidden>
        <div class="card">
          <h1>Paused</h1>
          <button id="resume" class="main">Resume</button>
          <div id="sheet"></div>
        </div>
      </div>
      <div id="finish" class="overlay" hidden>
        <div class="card">
          <h1>Run over</h1>
          <div id="final" aria-label="Coins this run">${icon.coin}<b id="finalcoins">0</b></div>
          <div id="totals">
            <span aria-label="Best">${icon.trophy}<b id="finalbest">0</b></span>
            <span aria-label="Total coins">${icon.coin}Total <b id="finaltotal">0</b></span>
          </div>
          <div id="note"></div>
          <div class="flags" role="group" aria-label="Flag">${flags}</div>
          <button id="again" class="main">Play Again</button>
          <div id="tip" hidden>Share &gt; Add to Home Screen</div>
        </div>
      </div>`;
    document.body.append(this.root);
    // on touch screens these three live on the pause card
    if (touch) for (const id of ['restart', 'mute', 'quality']) this.el('sheet').append(this.el(id));
    const on = (id: string, fn: () => void) => {
      const el = this.el(id);
      el.addEventListener('click', () => {
        fn();
        el.blur();
      });
      // a second finger (the first is still steering) never produces a click
      el.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch' && !e.isPrimary) el.click(); });
    };
    for (const button of this.root.querySelectorAll<HTMLElement>('.flag')) {
      button.addEventListener('click', () => {
        actions.flag(button.dataset.flag!);
        button.blur();
      });
    }
    on('pausebtn', actions.pause);
    on('resume', actions.resume);
    on('lowbtn', () => {
      this.el('lowbtn').hidden = true;
      actions.low();
    });
    on('again', actions.restart);
    on('quality', actions.quality);
    on('mute', () => this.setMuted(actions.mute()));
    let armed = 0;
    on('restart', () => {
      // two taps, so a run is not lost by accident
      if (armed) {
        clearTimeout(armed);
        armed = 0;
        this.el('restart').innerHTML = this.restartLabel;
        actions.restart();
      } else {
        this.el('restart').textContent = 'Sure?';
        armed = window.setTimeout(() => {
          armed = 0;
          this.el('restart').innerHTML = this.restartLabel;
        }, 2500);
      }
    });
    this.el('restart').innerHTML = this.restartLabel;
  }

  private get restartLabel() {
    return this.touch ? `${icon.restart}<span>Restart</span>` : icon.restart;
  }

  private el(id: string) {
    return this.root.querySelector<HTMLElement>(`#${id}`)!;
  }

  private cache = new Map<string, string>();
  private text(id: string, value: string) {
    if (this.cache.get(id) === value) return;
    this.cache.set(id, value);
    this.el(id).textContent = value;
  }

  private livesShown: number = RUN.lives;

  stats(coins: number, lives: number, best: number) {
    this.text('coins', String(coins));
    this.text('best', String(best));
    if (lives === this.livesShown && this.cache.has('lives')) return;
    this.cache.set('lives', '');
    this.livesShown = lives;
    this.el('lives').setAttribute('aria-label', `${lives} of ${RUN.lives} lives`);
    this.el('lives').querySelectorAll('.life').forEach((el, i) => el.classList.toggle('lost', i >= lives));
  }

  /** Play a short animation from its start. */
  private animate(el: Element, name: string) {
    el.classList.remove(name);
    void (el as HTMLElement).offsetWidth; // so the browser notices it went
    el.classList.add(name);
  }

  flipCoin() { this.animate(this.el('coinrow').firstElementChild!, 'flip'); }
  bounceBest() { this.animate(this.el('bestwrap'), 'bounce'); }

  /** The flag buttons of the start screen. */
  picker(show: boolean) { this.el('picker').classList.toggle('gone', !show); }

  setFlag(id: string) {
    for (const b of this.root.querySelectorAll<HTMLElement>('.flag')) b.setAttribute('aria-pressed', String(b.dataset.flag === id));
  }

  /** The animated how-to-play of the start screen. It fades out when the run starts. */
  demo(show: boolean) { this.el('demo').classList.toggle('gone', !show); }

  /** The countdown after a fall; 0 hides it. */
  respawnCount(seconds: number) {
    this.el('respawn').hidden = !seconds;
    if (seconds) this.text('respawncount', String(seconds));
  }

  hint(text: string) {
    this.text('hint', text);
    this.el('hint').hidden = !text;
  }

  /** Press a button from its keyboard shortcut, so both behave the same. */
  press(id: 'restart' | 'mute' | 'quality') { this.el(id).click(); }
  setMuted(muted: boolean) {
    const label = `Sound ${muted ? 'off' : 'on'}`;
    this.el('mute').innerHTML = (muted ? icon.soundOff : icon.soundOn) + (this.touch ? `<span>${label}</span>` : '');
    this.el('mute').setAttribute('aria-label', label);
  }

  setQuality(q: 'low' | 'high') {
    this.text('quality', (this.touch ? 'Quality: ' : '') + (q === 'high' ? 'HQ' : 'LQ'));
    this.el('quality').setAttribute('aria-label', `Graphics quality: ${q}`);
    if (q === 'low') this.el('lowbtn').hidden = true;
  }

  /** The pause button and pause card of touch screens. `count` is the 3-2-1 after resuming. */
  pauseState(button: boolean, card: boolean, count: number) {
    this.el('pausebtn').hidden = !button;
    this.el('pause').hidden = !card;
    this.el('count').hidden = !count;
    if (count) this.text('count', String(count));
  }

  homeScreenTip(show: boolean) { this.el('tip').hidden = !show; }

  /** A small offer that goes away by itself. */
  offerLow() {
    this.el('lowbtn').hidden = false;
    clearTimeout(this.lowTimer);
    this.lowTimer = window.setTimeout(() => (this.el('lowbtn').hidden = true), 8000);
  }
  fade(on: boolean) { this.el('fade').classList.toggle('on', on); }

  card(show: boolean, result?: { coins: number; best: number; total: number; record: boolean }) {
    this.el('finish').hidden = !show;
    if (!result) return;
    this.text('finalcoins', String(result.coins));
    this.text('finalbest', String(result.best));
    this.text('finaltotal', String(result.total));
    this.text('note', result.record ? 'New best!' : '');
  }
}
