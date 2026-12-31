import * as THREE from 'three';
import { GRAPHICS as G, PHYSICS as P, RUN } from './config.ts';
import { SECTIONS } from './sections.ts';
import { Run, type GameEvent } from './game.ts';
import { Bot } from './bot.ts';
import { Input } from './input.ts';
import { FollowCamera } from './camera.ts';
import { buildWorld } from './world.ts';
import { FLAGS } from './flags.ts';
import { GLOW_LAYER, OVERLAY_LAYER } from './layers.ts';
import { Player } from './player.ts';
import { Particles } from './effects.ts';
import { Sound } from './audio.ts';
import { createEnvironment, createSky } from './sky.ts';
import { installFog } from './fog.ts';
import { blobTexture } from './textures.ts';
import { UI } from './ui.ts';
import { Post } from './post.ts';
import { createRays } from './rays.ts';
import { createLightRing } from './lightring.ts';
import { START } from './course.ts';
import { canAddToIphoneHomeScreen, createFpsWatch, createWakeLock, lockPage, registerServiceWorker } from './device.ts';

installFog();
lockPage();

// ---------- saved records ----------
const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(`skylog.${key}`);
      return v === null ? fallback : (JSON.parse(v) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(`skylog.${key}`, JSON.stringify(value));
    } catch { /* private mode: play on without saving */ }
  },
};

const run = new Run({ sections: SECTIONS });
registerServiceWorker(() => run.state === 'ready'); // updates only between runs
let best = store.get('bestCoins', 0); // most coins banked in one run
let totalCoins = store.get('totalCoins', 0);
let bestAtStart = best;
let counted = 0; // coins of this run already added to the total

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = G.exposure;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff, 0, 1); // see fog.ts
const sky = createSky();
scene.add(sky.mesh);
scene.environment = createEnvironment(renderer);
scene.environmentIntensity = G.light.environment;

const hemi = new THREE.HemisphereLight('#ffffff', '#9cc4ee', G.light.sky);
const sun = new THREE.DirectionalLight('#fff6e8', G.light.sun);
const sunOffset = new THREE.Vector3(14, 30, 12);
sun.castShadow = true;
sun.shadow.camera.left = sun.shadow.camera.bottom = -26;
sun.shadow.camera.right = sun.shadow.camera.top = 26;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 90;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 3;
scene.add(hemi, sun, sun.target);

let flag = FLAGS.find((f) => f.id === store.get('flag', 'israel')) ?? FLAGS[0];
const world = buildWorld(flag);
scene.add(world.group);
const player = new Player();
scene.add(player.root);
const rays = createRays();
scene.add(rays.group);
let raysOn = 0; // section the light shafts are placed over
const particles = new Particles();
scene.add(particles.mesh);
const light = createLightRing();
scene.add(light.group);

const blob = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }),
);
blob.rotation.x = -Math.PI / 2;
blob.renderOrder = 1;
scene.add(blob);

// ---------- quality ----------
type Quality = 'low' | 'high';
let quality: Quality = store.get<Quality>('quality', 'high');
let post: Post | null = null;

// ---------- game state ----------
let paused = false;
let countdown = 0; // seconds left of the 3-2-1 after resuming on a touch screen
const input = new Input(renderer.domElement, {
  logX: () => run.body.x,
  live: () => !paused,
  running: () => run.state === 'running',
  takeoff: () => (run.body.grounded || run.body.coyote > 0 ? run.jumps : null),
  halfWidth: Math.max(START.w, ...SECTIONS.flatMap((s) => [...s.pieces, ...s.routes.flatMap((r) => r.pieces)])
    .map((p) => Math.abs(p.x) * 2 + p.w)) / 2,
});
const wakeLock = createWakeLock();
const tooSlow = createFpsWatch();
let tipping = false; // the Home Screen tip is on this end card
const cam = new FollowCamera();
cam.camera.layers.enable(GLOW_LAYER);
cam.camera.layers.enable(OVERLAY_LAYER);
const sound = new Sound(store.get('muted', false));
const position = new THREE.Vector3();
const previous = new THREE.Vector3();
const render = new THREE.Vector3();
const target = new THREE.Vector3();
let accumulator = 0;
let bot: Bot | null = null;

/** Put the picture straight onto the player (start, respawn, restart). */
function snap() {
  const b = run.body;
  previous.set(b.x, b.y, b.z);
  render.copy(previous);
  accumulator = 0;
  player.reset();
  cam.snap(render);
  input.retarget(b.x);
}

function saveBest() {
  if (run.banked <= best) return;
  if (best === bestAtStart) ui.bounceBest(); // the first time this run
  best = run.banked;
  store.set('bestCoins', best);
}

function restart() {
  run.reset();
  world.clear();
  light.stop();
  bestAtStart = best;
  counted = 0;
  raysOn = 0;
  paused = false;
  countdown = 0;
  input.clearPresses();
  ui.card(false);
  ui.fade(false);
  snap();
}

const ui: UI = new UI({
  restart,
  flag: chooseFlag,
  pause: () => setPaused(true, true),
  resume: () => setPaused(false),
  low() {
    store.set('quality', 'low');
    setQuality('low');
  },
  mute() {
    sound.muted = !sound.muted;
    store.set('muted', sound.muted);
    return sound.muted;
  },
  quality() {
    const next = quality === 'high' ? 'low' : 'high';
    store.set('quality', next);
    setQuality(next);
  },
}, input.touch);
ui.setMuted(sound.muted);
ui.setFlag(flag.id);

/** The flag can be chosen on the start screen and the end card, never during a run. */
function chooseFlag(id: string) {
  const next = FLAGS.find((f) => f.id === id);
  if (!next || paused || (run.state !== 'ready' && run.state !== 'over')) return;
  flag = next;
  store.set('flag', next.id);
  world.setFlag(next);
  ui.setFlag(next.id);
}

const moving = () => run.state === 'running' || run.state === 'dead';

/** `byButton`: the touch pause button also works while standing still, to reach its card. */
function setPaused(on: boolean, byButton = false) {
  input.clearPresses();
  if (on) {
    // nothing to pause on the start screen or when the run is over
    if (!(moving() || run.state === 'countdown' || (byButton && run.state !== 'over') || paused)) return;
    paused = true;
    countdown = 0;
    input.releaseAll();
  } else if (input.touch && moving()) {
    if (!countdown) countdown = 3; // still paused until it runs out
  } else {
    paused = false;
  }
}

addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyP' || e.code === 'Escape') setPaused(!paused || countdown > 0);
  if (e.code === 'KeyR') ui.press('restart');
  if (e.code === 'KeyM') ui.press('mute');
  if (e.code === 'KeyQ') ui.press('quality');
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
  if (digit) chooseFlag(FLAGS[Number(digit[1]) - 1]?.id);
});
// a tap resumes, for touch screens (added after Input's own listener, so this tap never jumps)
addEventListener('pointerdown', (e) => {
  if (paused && !countdown && !(e.target as Element).closest?.('button, .card')) setPaused(false);
});
// browsers only start or resume audio on some of these, and iOS wants the end of a touch
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  addEventListener(type, () => sound.unlock(), true);
}
// turning the phone pauses, then the layout follows
matchMedia('(orientation: portrait)').addEventListener('change', () => {
  if (input.touch) setPaused(true);
  setTimeout(resize, 300); // iOS reports the new size late
});

function handle(event: GameEvent) {
  switch (event.type) {
    case 'jump': sound.jump(); break;
    case 'land':
      sound.land();
      player.land(event.impact);
      break;
    case 'coin':
      sound.coin();
      ui.flipCoin();
      particles.sparkle(position.set(event.coin.x, event.coin.y, event.coin.z));
      break;
    case 'checkpoint': {
      totalCoins += run.banked - counted;
      counted = run.banked;
      store.set('totalCoins', totalCoins);
      saveBest();
      const gate = world.gates.find((g) => g.platform === event.platform);
      if (gate) gate.lit = 0;
      light.start();
      particles.cheer(position.set(run.body.x, run.body.y + 1, run.body.z));
      sound.checkpoint();
      break;
    }
    case 'fall':
      light.stop();
      ui.fade(true);
      break;
    case 'respawn':
      snap();
      particles.respawn(render);
      sound.respawn();
      ui.fade(false);
      break;
    case 'over': {
      ui.fade(false);
      const record = run.banked > bestAtStart;
      ui.card(true, { coins: run.banked, best, total: totalCoins, record });
      tipping = !store.get('homeTip', false) && canAddToIphoneHomeScreen();
      if (tipping) store.set('homeTip', true);
      ui.homeScreenTip(tipping);
      if (record) {
        particles.confetti(position.set(run.body.x, run.anchor.y, run.anchor.z), 200);
        sound.win();
      }
      break;
    }
  }
}

function physicsStep() {
  const pressed = input.take();
  const go = pressed.jump || pressed.tap || pressed.key;
  const command = bot ? bot.controls() : { steer: input.steer(), jump: pressed.jump, go, takeoff: pressed.takeoff };
  const b = run.body;
  previous.set(b.x, b.y, b.z);
  run.step(command);
  if (run.state !== 'running') input.retarget(b.x); // a slide made while standing still is forgotten
  for (const event of run.events) handle(event);
  run.events.length = 0;
}

// ---------- per frame ----------
let clock = 0;
function updateScene(dt: number) {
  clock += dt;
  accumulator += dt;
  while (accumulator >= P.step) {
    accumulator -= P.step;
    physicsStep();
  }
  const body = run.body;
  // interpolate between the last two physics states for smooth motion on any display
  render.copy(previous).lerp(position.set(body.x, body.y, body.z), run.state === 'dead' ? 1 : accumulator / P.step);
  const floorY = run.anchor.y;

  const speed = Math.hypot(body.vx, body.vz);
  player.root.position.copy(render);
  player.update(dt, { speed, grounded: body.grounded, vy: body.vy, heading: speed > 1 ? Math.atan2(body.vx, body.vz) : null });

  target.copy(render);
  target.y = Math.max(target.y, floorY - 5);
  cam.update(target, dt);
  world.update(run, clock);

  // shadow camera follows the player, snapped to texels so edges do not crawl
  const texel = 52 / sun.shadow.mapSize.x;
  const sx = Math.round(render.x / texel) * texel, sz = Math.round((render.z - 8) / texel) * texel;
  sun.target.position.set(sx, floorY, sz);
  sun.position.copy(sun.target.position).add(sunOffset);
  (scene.fog as THREE.Fog).near += (floorY - (scene.fog as THREE.Fog).near) * (1 - Math.exp(-3 * dt));

  // blob shadow on whatever is directly below
  let ground = -Infinity;
  for (const p of run.platforms) {
    if (p.leftFor < 0 && Math.abs(render.x - p.x) < p.w / 2 && Math.abs(render.z - p.z) < p.d / 2 && p.y <= render.y + 0.3) {
      ground = Math.max(ground, p.y);
    }
  }
  blob.visible = ground > -Infinity;
  if (blob.visible) {
    const height = Math.max(render.y - ground, 0);
    blob.position.set(render.x, ground + 0.06, render.z);
    blob.scale.setScalar(2.4 - Math.min(height * 0.18, 0.9));
    blob.material.opacity = 0.6 - Math.min(height * 0.035, 0.25);
  }

  for (const gate of world.gates) {
    if (!gate.platform) {
      gate.glow.level = 0;
      continue;
    }
    if (gate.lit >= 0) gate.lit += dt;
    const t = gate.lit;
    const glow = t < 0 ? 0 : 0.28 + 0.14 * Math.sin(clock * 3.5) + 1.4 * Math.exp(-t * 2.2);
    gate.white.emissiveIntensity = glow * 0.2;
    for (const trim of gate.trims) trim.emissiveIntensity = glow;
    // see through a gate that has come between the camera and the player,
    // or that stands in front of a log waiting out its countdown
    const behind = cam.camera.position.z - gate.position.z;
    const blocking = render.z < gate.position.z - 1 && behind > -3;
    const inTheWay = run.state === 'countdown' && gate.platform === run.anchor;
    const opacity = blocking ? THREE.MathUtils.clamp((behind - 9) / 9, 0.06, 1) : inTheWay ? 0.14 : 1;
    for (const m of gate.materials) m.opacity = opacity;
    const near = Math.abs(behind) < 100;
    // only the flash and pulse bloom, so the flag stays readable
    gate.glow.level = near && opacity > 0.9 ? glow * 0.8 : 0;
  }
  // labels fade out when the camera is about to pass through them
  for (const label of [world.startLabel, ...world.gates.map((g) => g.label)]) {
    const d = label.position.distanceTo(cam.camera.position);
    // and the checkpoint the log is waiting at keeps its label out of the countdown
    const waitingHere = run.state === 'countdown' && world.gates.some((g) => g.label === label && g.platform === run.anchor);
    label.material.opacity = waitingHere ? 0 : THREE.MathUtils.clamp((d - 17) / 9, 0, 1);
  }

  const section = run.sections.find((s) => s.n === run.checkpoint + 1);
  const stairs = section?.def.layout === 2;
  if (stairs && raysOn !== section.n) {
    raysOn = section.n;
    rays.place(section.platforms.filter((p) => p.kind === 'step'));
  }
  particles.update(dt);
  light.update(dt, render, quality === 'high');
  rays.update(dt, clock, quality === 'high' && stairs);
  sky.mesh.position.copy(cam.camera.position);
  sky.uniforms.uTime.value = clock;

  ui.stats(run.banked + run.pending, run.lives, best);
  ui.hint(paused && !input.touch ? 'Paused · P, Esc or tap to resume' : '');
  if (input.touch) ui.pauseState(!paused && run.state !== 'over', paused && !countdown, Math.ceil(countdown));
  ui.demo(run.state === 'ready' && !paused);
  ui.picker(run.state === 'ready' && !paused);
  const waiting = run.state === 'countdown' && !(paused && input.touch);
  ui.respawnCount(waiting ? Math.max(1, Math.ceil(RUN.countdown - run.stateTime)) : 0);
}

function draw() {
  if (post) post.render(scene, cam.camera, [sky.mesh, particles.mesh, blob], world.gates.map((g) => g.glow), world.decals);
  else renderer.render(scene, cam.camera);
}

function resize() {
  const preset = quality === 'high' && input.touch ? G.touchHigh : G[quality];
  renderer.setPixelRatio(Math.min(devicePixelRatio, preset.pixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  cam.resize(innerWidth, innerHeight);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  post?.setSize(size.x, size.y);
}

function setQuality(next: Quality) {
  quality = next;
  if (next === 'high') post ??= new Post(renderer, input.touch ? G.aoSamples.touch : G.aoSamples.desktop);
  else {
    post?.dispose();
    post = null;
  }
  sun.shadow.mapSize.setScalar(G[next].shadowMap);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  ui.setQuality(next);
  resize();
}

addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);
setQuality(quality);
snap();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  setPaused(true);
  input.releaseAll();
});

let then = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const elapsed = (now - then) / 1000;
  then = now;
  if (countdown) {
    countdown = Math.max(countdown - Math.min(elapsed, 0.1), 0);
    if (!countdown) {
      paused = false;
      input.clearPresses();
    }
  }
  wakeLock.set(!paused && !document.hidden && run.state !== 'ready' && run.state !== 'over');
  if (input.touch && tooSlow(elapsed, quality === 'high' && !paused && run.state === 'running')) ui.offerLow();
  // while paused time stands still (the scene is still drawn)
  updateScene(paused ? 0 : Math.min(elapsed, 0.1));
  draw();
});

// ---------- debug hook (dev server only) ----------
if (import.meta.env.DEV) {
  (window as any).__obby = {
    THREE, renderer, scene, run, world, setQuality,
    get quality() { return quality; },
    get paused() { return paused; },
    get countdown() { return countdown; },
    /** `route` picks a coin route per section, -1 for the normal way. */
    autopilot(on: boolean, route?: (n: number) => number) { bot = on ? new Bot(run, route) : null; },
    /** Advance the game by `seconds` without waiting for real time, drawing every `every` frames. */
    sim(seconds: number, hz = 60, every = 0) {
      for (let i = 0; i < seconds * hz; i++) {
        updateScene(1 / hz);
        if (every && i % every === 0) draw();
      }
      draw();
    },
  };
}
