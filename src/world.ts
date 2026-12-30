/**
 * Draws the run. Everything comes from fixed pools that are made once and reused,
 * so a long run costs no more memory or draw calls than a short one.
 */
import * as THREE from 'three';
import type { Platform } from './course.ts';
import type { Live, Run } from './game.ts';
import { RUN } from './config.ts';
import { BASE_HEIGHT, GATE_HEIGHT, GATE_POST, SLAB_HEIGHT, gateLayout } from './physics.ts';
import { FLAG_BLUE, labelTexture, starTexture } from './textures.ts';
import { GLOW_LAYER, OVERLAY_LAYER } from './layers.ts';
import type { Glow } from './post.ts';

const PLATFORMS = 128; // most that can exist at once
const COINS = 96;
const GATES = 5;
const PILLARS = 52; // pairs
const PILLAR_SPACING = 9.5;

const std = (color: string, roughness = 0.35, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitPlane = new THREE.PlaneGeometry(1, 1);
const dummy = new THREE.Object3D();
const zero = new THREE.Matrix4().makeScale(0, 0, 0);

function setAt(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number,
  sx: number, sy: number, sz: number, rx = 0, ry = 0) {
  dummy.position.set(x, y, z);
  dummy.scale.set(sx, sy, sz);
  dummy.rotation.set(rx, ry, 0);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}

function instanced(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, count: number, cast: boolean, receive: boolean) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, zero);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; // instances move, so no fixed bounds
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

/** How far a platform has shaken or dropped since the player left it. */
function offset(p: Live) {
  if (p.leftFor < 0) return { x: 0, y: 0 };
  if (p.leftFor < RUN.shakeTime) return { x: Math.sin(p.leftFor * 90) * 0.16, y: Math.sin(p.leftFor * 67) * 0.1 };
  const f = p.leftFor - RUN.shakeTime;
  return { x: 0, y: -25 * f * f };
}

export interface Gate {
  platform: Live | null;
  materials: THREE.MeshStandardMaterial[];
  position: THREE.Vector3;
  label: THREE.Sprite;
  group: THREE.Group;
  glow: Glow;
  lit: number; // seconds since reached, -1 = not yet
}

export function buildWorld() {
  const group = new THREE.Group();
  const white = std('#ffffff');
  const blue = std(FLAG_BLUE);
  const line = std('#2f7be0');
  const base = std('#0a2a72');
  const starMap = starTexture();
  const star = std('#ffffff', 0.35, {
    map: starMap, transparent: false, alphaTest: 0.45,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  // one slot per platform in each of these
  const slabs = instanced(group, unitBox, white, PLATFORMS, true, true);
  const bases = instanced(group, unitBox, base, PLATFORMS, true, true);
  const stripes = instanced(group, unitBox, blue, PLATFORMS * 2, false, true);
  const lines = instanced(group, unitBox, line, PLATFORMS * 2, false, true);
  const stars = instanced(group, unitPlane, star, PLATFORMS * 5, false, true);
  const parts: [THREE.InstancedMesh, number][] = [[slabs, 1], [bases, 1], [stripes, 2], [lines, 2], [stars, 5]];

  const write = (i: number, p: Platform, ox: number, oy: number) => {
    const x = p.x + ox, y = p.y + oy, { z, w, d } = p;
    setAt(slabs, i, x, y - SLAB_HEIGHT / 2, z, w, SLAB_HEIGHT, d);
    setAt(bases, i, x, y - SLAB_HEIGHT - BASE_HEIGHT / 2, z, w + 0.7, BASE_HEIGHT, d + 0.7);
    // flag on top: stripes along the left and right edges, star in the middle
    const stripe = THREE.MathUtils.clamp(w * 0.11, 0.3, 2);
    for (let s = 0; s < 2; s++) {
      setAt(stripes, i * 2 + s, x + (s ? 1 : -1) * (w / 2 - stripe * 1.15), y, z, stripe, 0.04, d - 0.04);
      setAt(lines, i * 2 + s, x, s ? y - 0.16 : y - SLAB_HEIGHT + 0.16, z, w + 0.07, 0.13, d + 0.07);
    }
    const size = Math.min((w - stripe * 3.4) * 0.98, d * 0.66, 9);
    setAt(stars, i * 5, x, y + 0.025, z, size, size, 1, -Math.PI / 2);
    // a small star on each side face
    const sy = y - SLAB_HEIGHT / 2, s = 1.05;
    setAt(stars, i * 5 + 1, x, sy, z + d / 2 + 0.02, s, s, 1);
    setAt(stars, i * 5 + 2, x, sy, z - d / 2 - 0.02, s, s, 1, 0, Math.PI);
    setAt(stars, i * 5 + 3, x + w / 2 + 0.02, sy, z, s, s, 1, 0, Math.PI / 2);
    setAt(stars, i * 5 + 4, x - w / 2 - 0.02, sy, z, s, s, 1, 0, -Math.PI / 2);
  };
  const hide = (i: number) => {
    for (const [mesh, n] of parts) for (let k = 0; k < n; k++) mesh.setMatrixAt(i * n + k, zero);
  };

  const slots = new Map<Live, number>();
  const free = Array.from({ length: PLATFORMS }, (_, i) => PLATFORMS - 1 - i);

  // gates
  const gateDecals: THREE.Mesh[] = [];
  const gates: Gate[] = Array.from({ length: GATES }, () => {
    const { decals, ...gate } = buildGate(star);
    gateDecals.push(...decals);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false }));
    label.scale.set(9.6, 2.16, 1);
    label.layers.set(OVERLAY_LAYER);
    label.visible = false;
    gate.group.visible = false;
    group.add(gate.group, label);
    return { ...gate, label, platform: null, lit: -1 };
  });

  const startLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture('Start'), depthWrite: false, toneMapped: false }));
  startLabel.scale.set(9.6, 2.16, 1);
  startLabel.layers.set(OVERLAY_LAYER);
  startLabel.position.set(0, 7, -5);
  group.add(startLabel);

  const coinMesh = instanced(group, new THREE.CylinderGeometry(0.85, 0.85, 0.22, 24),
    std('#ffc61a', 0.25, { metalness: 0.55, emissive: '#8a5a00', emissiveIntensity: 0.55 }), COINS, true, false);

  const pillars = instanced(group, unitBox, std('#1b62d6', 0.3), PILLARS * 2, false, false);
  const caps = instanced(group, unitBox, line, PILLARS * 2, false, false);
  const pillarAt: number[] = new Array(PILLARS).fill(-1);

  const heightAt = (run: Run, z: number) => {
    let before: Live | null = null;
    for (const p of run.platforms) {
      if (p.route >= 0) continue;
      if (p.z - p.d / 2 <= z) {
        if (!before || p.z + p.d / 2 >= z) return p.y;
        const a = before.z - before.d / 2, b = p.z + p.d / 2;
        return THREE.MathUtils.lerp(before.y, p.y, THREE.MathUtils.clamp((a - z) / (a - b), 0, 1));
      }
      before = p;
    }
    return before?.y ?? 0;
  };

  function updatePillars(run: Run) {
    const here = Math.floor(-run.body.z / PILLAR_SPACING);
    let changed = false;
    for (let k = here - 4; k < here - 4 + PILLARS; k++) {
      const slot = ((k % PILLARS) + PILLARS) % PILLARS;
      if (pillarAt[slot] === k) continue;
      pillarAt[slot] = k;
      changed = true;
      const z = -k * PILLAR_SPACING;
      // the pillars line the Planks and Sky Stairs sections; the rest is open sky
      const along = run.sections.find((q) => z <= q.startZ && z > q.endZ);
      if (!along || along.def.layout === 0) {
        for (const mesh of [pillars, caps]) for (let s = 0; s < 2; s++) mesh.setMatrixAt(slot * 2 + s, zero);
        continue;
      }
      const top = heightAt(run, z) + 9 + (((k % 3) + 3) % 3) * 2.2;
      for (let s = 0; s < 2; s++) {
        setAt(pillars, slot * 2 + s, s ? 20 : -20, top - 30, z, 0.75, 60, 0.75);
        setAt(caps, slot * 2 + s, s ? 20 : -20, top + 0.2, z, 1.05, 0.4, 1.05);
      }
    }
    if (changed) pillars.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
  }

  function updatePlatforms(run: Run) {
    const alive = new Set(run.platforms);
    let changed = false;
    for (const [p, i] of slots) {
      if (alive.has(p)) continue;
      hide(i);
      slots.delete(p);
      free.push(i);
      changed = true;
    }
    for (const p of run.platforms) {
      let i = slots.get(p);
      // only new platforms and ones that are shaking or falling need rewriting
      if (i !== undefined && p.leftFor < 0) continue;
      if (i === undefined) {
        i = free.pop();
        if (i === undefined) continue;
        slots.set(p, i);
      }
      const o = offset(p);
      write(i, p, o.x, o.y);
      changed = true;
    }
    if (changed) for (const [mesh] of parts) mesh.instanceMatrix.needsUpdate = true;
  }

  function updateGates(run: Run) {
    for (const gate of gates) {
      if (gate.platform && !run.platforms.includes(gate.platform)) {
        gate.platform = null;
        gate.group.visible = gate.label.visible = false;
      }
    }
    for (const p of run.platforms) {
      if (p.kind !== 'checkpoint') continue;
      let gate = gates.find((g) => g.platform === p);
      if (!gate) {
        gate = gates.find((g) => !g.platform);
        if (!gate) continue;
        gate.platform = p;
        gate.lit = p.section <= run.checkpoint ? 10 : -1;
        gate.group.visible = gate.label.visible = true;
        gate.label.material.map?.dispose();
        gate.label.material.map = labelTexture('Checkpoint', String(p.section).padStart(2, '0'));
        gate.label.material.needsUpdate = true;
      }
      const o = offset(p);
      gate.position.set(p.x + o.x, p.y + o.y, gateLayout(p).z);
      gate.group.position.copy(gate.position);
      gate.label.position.set(gate.position.x, gate.position.y + GATE_HEIGHT + 1.7, gate.position.z);
    }
  }

  function updateCoins(run: Run, time: number) {
    let n = 0;
    for (const s of run.sections) {
      if (s.n <= run.checkpoint) continue;
      for (const c of s.coins) {
        if (c.taken || c.z > run.body.z + 6 || n >= COINS) continue;
        // standing on its edge, spinning about the vertical axis
        dummy.position.set(c.x, c.y + Math.sin(time * 3 + c.z) * 0.15, c.z);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(Math.PI / 2, 0, time * 3.2 + c.z);
        dummy.updateMatrix();
        coinMesh.setMatrixAt(n++, dummy.matrix);
      }
    }
    coinMesh.count = n;
    coinMesh.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    gates,
    startLabel,
    /** flat details: left out of ambient occlusion, which would draw the star cut-outs as solid squares */
    decals: [stripes, lines, stars, ...gateDecals] as THREE.Object3D[],
    update(run: Run, time: number) {
      updatePlatforms(run);
      updateGates(run);
      updateCoins(run, time);
      updatePillars(run);
      startLabel.visible = run.platforms.some((p) => p.kind === 'start' && p.leftFor < 0);
    },
    /** Forget what the pools hold, for a new run. */
    clear() {
      for (const [, i] of slots) {
        hide(i);
        free.push(i);
      }
      slots.clear();
      for (const [mesh] of parts) mesh.instanceMatrix.needsUpdate = true;
      for (const gate of gates) {
        gate.platform = null;
        gate.group.visible = gate.label.visible = false;
      }
      pillarAt.fill(-1);
    },
    get used() { return slots.size; },
  };
}

function buildGate(sharedStar: THREE.MeshStandardMaterial) {
  const group = new THREE.Group();
  // built around the origin, then moved onto whichever checkpoint needs it
  const { halfSpan } = gateLayout({ x: 0, z: 0, w: 14, d: 0 });
  // each gate owns its materials so it can light up, and fade, on its own
  const star = sharedStar.clone();
  const white = std('#ffffff', 0.35, { emissive: '#27c8ff', emissiveIntensity: 0 });
  const blue = std(FLAG_BLUE, 0.35, { emissive: '#19b6ff', emissiveIntensity: 0 });
  const box = (mat: THREE.Material, pos: number[], scale: number[], cast: boolean) => {
    const mesh = new THREE.Mesh(unitBox, mat);
    mesh.position.fromArray(pos);
    mesh.scale.fromArray(scale);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const glowing: THREE.Mesh[] = [];
  const decals: THREE.Mesh[] = [];
  const trim = (pos: number[], scale: number[]) => {
    const m = box(blue, pos, scale, false);
    decals.push(m);
    glowing.push(m);
  };
  for (const s of [-1, 1]) {
    const x = s * halfSpan;
    glowing.push(box(white, [x, GATE_HEIGHT / 2, 0], [GATE_POST, GATE_HEIGHT, GATE_POST], true));
    for (const t of [-1, 1]) trim([x + t * 0.3, (GATE_HEIGHT - 2.2) / 2, 0], [0.17, GATE_HEIGHT - 2.2, GATE_POST + 0.06]);
  }
  const barW = halfSpan * 2 + GATE_POST + 0.3;
  const barY = GATE_HEIGHT - 1.1;
  glowing.push(box(white, [0, barY, 0], [barW, 2.2, GATE_POST + 0.2], true));
  for (const t of [-1, 1]) trim([0, barY + t * 0.68, 0], [barW + 0.04, 0.32, GATE_POST + 0.26]);
  for (const t of [-1, 1]) {
    const m = new THREE.Mesh(unitPlane, star);
    m.position.set(0, barY, t * (GATE_POST / 2 + 0.13));
    m.scale.set(0.98, 0.98, 1);
    m.rotation.y = t > 0 ? 0 : Math.PI;
    group.add(m);
    decals.push(m);
  }
  for (const m of [white, blue, star]) m.transparent = true;
  for (const m of glowing) m.layers.enable(GLOW_LAYER);
  const glow: Glow = { meshes: glowing, level: 0 };
  return { decals, group, glow, materials: [white, blue, star], position: new THREE.Vector3() };
}
