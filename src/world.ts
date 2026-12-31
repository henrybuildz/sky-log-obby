/**
 * Draws the run. Everything comes from fixed pools that are made once and reused,
 * so a long run costs no more memory or draw calls than a short one.
 */
import * as THREE from 'three';
import type { Platform } from './course.ts';
import type { Live, Run } from './game.ts';
import { RUN } from './config.ts';
import { BASE_HEIGHT, GATE_HEIGHT, GATE_POST, SLAB_HEIGHT, gateLayout } from './physics.ts';
import { FLAGS, type Flag } from './flags.ts';
import { emblemTexture, flagTexture, labelTexture } from './textures.ts';
import { GLOW_LAYER, OVERLAY_LAYER } from './layers.ts';
import type { Glow } from './post.ts';

const PLATFORMS = 128; // most that can exist at once
const COINS = 96;
const GATES = 5;
const PILLARS = 52; // pairs
const PILLAR_SPACING = 9.5;
/** Flat pieces across one platform: bands, or the two edge stripes. */
const STRIPES = Math.max(...FLAGS.map((f) => (f.stripes.kind === 'bands' ? f.stripes.colors.length : 2)));
const BAR_HEIGHT = 2.2;

const std = (color: string, roughness = 0.35, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitPlane = new THREE.PlaneGeometry(1, 1);
// lies flat: a base one unit wide at z = 0, the point one unit ahead
const unitTriangle = new THREE.BufferGeometry()
  .setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 0, -1], 3))
  .setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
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

/** One flag's pictures, drawn when it is first chosen and kept. */
interface Art {
  emblem: THREE.Texture | null; // on top of platforms, and on the gate
  badge: THREE.Texture; // on the slab sides
  banner: THREE.Texture | null; // across the gate, for flags without an emblem
}

export interface Gate {
  platform: Live | null;
  materials: THREE.MeshStandardMaterial[]; // all of them, to fade together
  white: THREE.MeshStandardMaterial;
  trims: THREE.MeshStandardMaterial[];
  setFlag(flag: Flag, art: Art): void;
  position: THREE.Vector3;
  label: THREE.Sprite;
  group: THREE.Group;
  glow: Glow;
  lit: number; // seconds since reached, -1 = not yet
}

export function buildWorld(first: Flag) {
  const group = new THREE.Group();
  const white = std('#ffffff');
  const tinted = std('#ffffff'); // takes each stripe's own colour
  const line = std(first.line);
  const base = std(first.base);
  const triangle = std('#ffffff');
  const decal = () => std('#ffffff', 0.35, {
    transparent: false, alphaTest: 0.45,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const emblemMat = decal(), badgeMat = decal();

  const arts = new Map<string, Art>();
  const artFor = (f: Flag): Art => {
    let art = arts.get(f.id);
    if (!art) {
      const emblem = f.emblem ? emblemTexture(f.emblem) : null;
      art = {
        emblem,
        // Israel and Prussia carry their emblem on the sides, the others a small flag
        badge: emblem ?? flagTexture(f, 192, 128, true),
        banner: emblem ? null : flagTexture(f, 1024, Math.round((1024 * BAR_HEIGHT) / barWidth())),
      };
      arts.set(f.id, art);
    }
    return art;
  };
  emblemMat.map = badgeMat.map = artFor(first).badge;

  // one slot per platform in each of these
  const slabs = instanced(group, unitBox, white, PLATFORMS, true, true);
  const bases = instanced(group, unitBox, base, PLATFORMS, true, true);
  const stripes = instanced(group, unitBox, tinted, PLATFORMS * STRIPES, false, true);
  const lines = instanced(group, unitBox, line, PLATFORMS * 2, false, true);
  const triangles = instanced(group, unitTriangle, triangle, PLATFORMS, false, true);
  const emblems = instanced(group, unitPlane, emblemMat, PLATFORMS, false, true);
  const badges = instanced(group, unitPlane, badgeMat, PLATFORMS * 4, false, true);
  const parts: [THREE.InstancedMesh, number][] = [
    [slabs, 1], [bases, 1], [stripes, STRIPES], [lines, 2], [triangles, 1], [emblems, 1], [badges, 4],
  ];
  const tint = new THREE.Color();
  for (let i = 0; i < PLATFORMS * STRIPES; i++) stripes.setColorAt(i, tint); // made now, before the shader is built
  let flag = first;
  let repaint = false;

  const write = (i: number, p: Platform, ox: number, oy: number) => {
    const x = p.x + ox, y = p.y + oy, { z, w, d } = p;
    setAt(slabs, i, x, y - SLAB_HEIGHT / 2, z, w, SLAB_HEIGHT, d);
    setAt(bases, i, x, y - SLAB_HEIGHT - BASE_HEIGHT / 2, z, w + 0.7, BASE_HEIGHT, d + 0.7);
    for (let k = 0; k < 2; k++) {
      setAt(lines, i * 2 + k, x, k ? y - 0.16 : y - SLAB_HEIGHT + 0.16, z, w + 0.07, 0.13, d + 0.07);
    }
    // the flag on top, stripes running along the course: its top edge is on the left
    const f = flag.stripes;
    const count = f.kind === 'bands' ? f.colors.length : 2;
    const edge = f.kind === 'edges' ? THREE.MathUtils.clamp(w * f.width, 0.3, 2) : 0;
    for (let k = 0; k < STRIPES; k++) {
      const slot = i * STRIPES + k;
      if (k >= count) {
        stripes.setMatrixAt(slot, zero);
        continue;
      }
      if (f.kind === 'bands') {
        const each = (w - 0.04) / count;
        setAt(stripes, slot, x - w / 2 + 0.02 + (k + 0.5) * each, y, z, each, 0.04, d - 0.04);
        stripes.setColorAt(slot, tint.set(f.colors[k]));
      } else {
        const inset = w / 2 - edge * f.inset;
        setAt(stripes, slot, x + (k ? inset : -inset), y, z, edge, 0.04, d - 0.04);
        stripes.setColorAt(slot, tint.set(f.color));
      }
    }
    if (flag.triangle) {
      // base on the near edge; narrowed on short platforms, so its shape never changes
      const length = Math.min((w * 2) / 3, d * 0.45);
      setAt(triangles, i, x, y + 0.03, z + d / 2 - 0.02, length * 1.5 - 0.04, 1, length);
    } else triangles.setMatrixAt(i, zero);
    if (flag.emblem) {
      // as large as fits between the edge stripes
      const room = w - (edge || THREE.MathUtils.clamp(w * 0.11, 0.3, 2)) * 3.4;
      const size = Math.min(room * 0.98, d * 0.66, 9);
      setAt(emblems, i, x, y + 0.025, z, size, size, 1, -Math.PI / 2);
    } else emblems.setMatrixAt(i, zero);
    // a small emblem or flag on each side face
    const sy = y - SLAB_HEIGHT / 2;
    const bw = flag.emblem ? 1.05 : 1.2, bh = flag.emblem ? 1.05 : 0.8;
    const out = flag.emblem ? 0.02 : 0.05; // a small flag sits in front of the lines
    setAt(badges, i * 4, x, sy, z + d / 2 + out, bw, bh, 1);
    setAt(badges, i * 4 + 1, x, sy, z - d / 2 - out, bw, bh, 1, 0, Math.PI);
    setAt(badges, i * 4 + 2, x + w / 2 + out, sy, z, bw, bh, 1, 0, Math.PI / 2);
    setAt(badges, i * 4 + 3, x - w / 2 - out, sy, z, bw, bh, 1, 0, -Math.PI / 2);
  };
  const hide = (i: number) => {
    for (const [mesh, n] of parts) for (let k = 0; k < n; k++) mesh.setMatrixAt(i * n + k, zero);
  };

  const slots = new Map<Live, number>();
  const free = Array.from({ length: PLATFORMS }, (_, i) => PLATFORMS - 1 - i);

  // gates
  const gateDecals: THREE.Mesh[] = [];
  const gates: Gate[] = Array.from({ length: GATES }, () => {
    const { decals, ...gate } = buildGate();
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

  const pillarMat = std(first.pillar, 0.3);
  const pillars = instanced(group, unitBox, pillarMat, PILLARS * 2, false, false);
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
      // only new platforms and ones that are shaking or falling need rewriting (or all, for a new flag)
      if (i !== undefined && p.leftFor < 0 && !repaint) continue;
      if (i === undefined) {
        i = free.pop();
        if (i === undefined) continue;
        slots.set(p, i);
      }
      const o = offset(p);
      write(i, p, o.x, o.y);
      changed = true;
    }
    repaint = false;
    if (changed) {
      for (const [mesh] of parts) mesh.instanceMatrix.needsUpdate = true;
      stripes.instanceColor!.needsUpdate = true;
    }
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

  function setFlag(next: Flag) {
    flag = next;
    repaint = true;
    const art = artFor(next);
    line.color.set(next.line);
    base.color.set(next.base);
    pillarMat.color.set(next.pillar);
    if (next.triangle) triangle.color.set(next.triangle);
    if (art.emblem) emblemMat.map = art.emblem;
    badgeMat.map = art.badge;
    emblems.visible = !!next.emblem;
    triangles.visible = !!next.triangle;
    for (const gate of gates) gate.setFlag(next, art);
  }
  setFlag(first);

  return {
    group,
    setFlag,
    gates,
    startLabel,
    /** flat details: left out of ambient occlusion, which would draw the star cut-outs as solid squares */
    decals: [stripes, lines, triangles, emblems, badges, ...gateDecals] as THREE.Object3D[],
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

const gateSpan = gateLayout({ x: 0, z: 0, w: 14, d: 0 }).halfSpan;
const barWidth = () => gateSpan * 2 + GATE_POST + 0.3;

function buildGate() {
  const group = new THREE.Group();
  // built around the origin, then moved onto whichever checkpoint needs it
  // each gate owns its materials so it can light up, and fade, on its own
  const white = std('#ffffff', 0.35, { emissive: '#27c8ff', emissiveIntensity: 0 });
  const trims = [0, 1].map(() => std('#ffffff', 0.35, { emissive: '#19b6ff', emissiveIntensity: 0 }));
  const emblem = std('#ffffff', 0.35, {
    alphaTest: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const banner = std('#ffffff', 0.35, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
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
  const trim = (side: number, pos: number[], scale: number[]) => {
    const m = box(trims[side], pos, scale, false);
    decals.push(m);
    glowing.push(m);
    return m;
  };
  [-1, 1].forEach((s, side) => {
    const x = s * gateSpan;
    glowing.push(box(white, [x, GATE_HEIGHT / 2, 0], [GATE_POST, GATE_HEIGHT, GATE_POST], true));
    for (const t of [-1, 1]) trim(side, [x + t * 0.3, (GATE_HEIGHT - 2.2) / 2, 0], [0.17, GATE_HEIGHT - 2.2, GATE_POST + 0.06]);
  });
  const barW = barWidth();
  const barY = GATE_HEIGHT - 1.1;
  glowing.push(box(white, [0, barY, 0], [barW, BAR_HEIGHT, GATE_POST + 0.2], true));
  // stripes along the crossbar, for the flags that have edge stripes
  const barStripes = [-1, 1].map((t) => ({ t, mesh: trim(0, [0, barY, 0], [barW + 0.04, 0.32, GATE_POST + 0.26]) }));
  const face = (mat: THREE.Material, t: number) => {
    const m = new THREE.Mesh(unitPlane, mat);
    m.position.set(0, barY, t * (GATE_POST / 2 + 0.13));
    m.rotation.y = t > 0 ? 0 : Math.PI;
    group.add(m);
    decals.push(m);
    return m;
  };
  const emblemFaces = [-1, 1].map((t) => face(emblem, t));
  const bannerFaces = [-1, 1].map((t) => {
    const m = face(banner, t);
    m.scale.set(barW, BAR_HEIGHT, 1);
    return m;
  });

  const setFlag = (flag: Flag, art: Art) => {
    trims.forEach((m, i) => m.color.set(flag.trim[i]));
    for (const { t, mesh } of barStripes) {
      mesh.visible = flag.stripes.kind === 'edges';
      if (flag.stripes.kind === 'edges') mesh.position.y = barY + t * (BAR_HEIGHT / 2 - flag.stripes.inset * 0.365);
    }
    for (const m of emblemFaces) {
      m.visible = !!flag.emblem;
      if (flag.emblem) m.scale.set(flag.emblem.onGate, flag.emblem.onGate, 1);
    }
    for (const m of bannerFaces) m.visible = !!art.banner;
    // a texture has to be there from the start, or the material would need rebuilding
    emblem.map = art.emblem ?? art.badge;
    banner.map = art.banner ?? art.badge;
  };
  const materials = [white, ...trims, emblem, banner];
  for (const m of materials) m.transparent = true;
  for (const m of glowing) m.layers.enable(GLOW_LAYER);
  const glow: Glow = { meshes: glowing, level: 0 };
  return { decals, group, glow, materials, white, trims, setFlag, position: new THREE.Vector3() };
}
