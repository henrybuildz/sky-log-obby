/** The hero: a tall log with skinny limbs and very big bare feet. Animated by hand. */
import * as THREE from 'three';
import { barkTextures, ringsTexture } from './textures.ts';

export interface Pose { speed: number; grounded: boolean; vy: number; heading: number | null }

const std = (color: string, roughness = 0.6, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });

export class Player {
  root = new THREE.Group();
  private body = new THREE.Group(); // squash happens here, about the feet
  private bob = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; foot: THREE.Group }[] = [];
  private arms: { shoulder: THREE.Group; elbow: THREE.Group; side: number }[] = [];
  private phase = 0;
  private squash = 0;
  private air = 0;
  private run = 0;
  private time = 0;

  constructor() {
    const bark = barkTextures();
    const barkMat = std('#ffffff', 0.8, { map: bark.map, normalMap: bark.normalMap, normalScale: new THREE.Vector2(1.3, 1.3) });
    const limb = std('#6d4428', 0.7);
    const skin = std('#e2a56c', 0.55);
    const white = std('#ffffff', 0.25);
    const black = std('#14100e', 0.25);
    const sphere = new THREE.SphereGeometry(1, 16, 12);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[],
      pos: number[], scale: number[] = [1, 1, 1]) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.fromArray(pos);
      m.scale.fromArray(scale);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const pivot = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };

    this.root.add(this.body);
    this.body.add(this.bob);

    const rings = std('#ffffff', 0.5, { map: ringsTexture() });
    add(this.bob, new THREE.CylinderGeometry(0.66, 0.7, 2.35, 24), [barkMat, rings, barkMat], [0, 2.22, 0]);

    for (const s of [-1, 1]) {
      // face
      add(this.bob, sphere, white, [s * 0.25, 2.75, 0.6], [0.2, 0.23, 0.14]);
      add(this.bob, sphere, black, [s * 0.23, 2.73, 0.735], [0.085, 0.1, 0.05]);
      add(this.bob, sphere, white, [s * 0.23 + 0.03, 2.77, 0.785], [0.025, 0.025, 0.015]);
      const brow = add(this.bob, new THREE.BoxGeometry(0.3, 0.07, 0.08), black, [s * 0.26, 3.07, 0.65]);
      brow.rotation.z = s * 0.22;

      // leg
      const hip = pivot(this.bob, s * 0.32, 1.12);
      add(hip, new THREE.CylinderGeometry(0.13, 0.12, 0.5, 8), limb, [0, -0.25, 0]);
      const knee = pivot(hip, 0, -0.5);
      add(knee, new THREE.CylinderGeometry(0.115, 0.11, 0.44, 8), limb, [0, -0.22, 0]);
      const foot = pivot(knee, 0, -0.44);
      add(foot, sphere, skin, [s * 0.03, -0.01, 0.24], [0.34, 0.19, 0.55]);
      for (let t = 0; t < 4; t++) {
        const big = s * (t - 1.5) < -1 ? 1.35 : 1;
        add(foot, sphere, skin, [s * 0.03 + (t - 1.5) * 0.16, -0.06, 0.74 - Math.abs(t - 1.5) * 0.05],
          [0.09 * big, 0.09 * big, 0.11 * big]);
      }
      this.legs.push({ hip, knee, foot });

      // arm
      const shoulder = pivot(this.bob, s * 0.66, 2.35);
      add(shoulder, new THREE.CylinderGeometry(0.1, 0.09, 0.62, 8), limb, [0, -0.31, 0]);
      const elbow = pivot(shoulder, 0, -0.62);
      add(elbow, new THREE.CylinderGeometry(0.085, 0.08, 0.55, 8), limb, [0, -0.27, 0]);
      add(elbow, sphere, skin, [0, -0.62, 0], [0.17, 0.2, 0.14]);
      this.arms.push({ shoulder, elbow, side: s });
    }
    const mouth = add(this.bob, new THREE.TorusGeometry(0.25, 0.05, 8, 20, Math.PI), black, [0, 2.3, 0.68]);
    mouth.rotation.z = Math.PI;
    add(this.bob, new THREE.BoxGeometry(0.17, 0.12, 0.04), white, [0.02, 2.19, 0.7]); // one proud tooth
    const nose = add(this.bob, new THREE.CylinderGeometry(0.06, 0.1, 0.34, 8), limb, [0, 2.52, 0.78]);
    nose.rotation.x = Math.PI / 2;
  }

  land(impact: number) {
    this.squash = Math.min(impact / 24, 1) * 0.3;
  }

  reset() {
    this.squash = this.air = this.run = 0;
    this.root.rotation.y = Math.PI; // face down the course
  }

  update(dt: number, p: Pose) {
    this.time += dt;
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    if (p.heading !== null) {
      const diff = Math.atan2(Math.sin(p.heading - this.root.rotation.y), Math.cos(p.heading - this.root.rotation.y));
      this.root.rotation.y += diff * ease(16);
    }
    this.run += ((p.grounded ? Math.min(p.speed / 14, 1) : 0) - this.run) * ease(14);
    this.air += ((p.grounded ? 0 : 1) - this.air) * ease(18);
    this.phase += dt * p.speed * 0.95;

    const run = this.run, air = this.air, ground = 1 - air;
    this.legs.forEach(({ hip, knee, foot }, i) => {
      const a = this.phase + i * Math.PI;
      const swing = -Math.sin(a) * 1.15 * run;
      const bend = Math.max(0, Math.cos(a)) * 1.5 * run;
      const jumpHip = i === 0 ? -1.55 : 0.3; // one knee up
      const jumpKnee = i === 0 ? 1.9 : 0.35;
      hip.rotation.x = swing * ground + jumpHip * air;
      knee.rotation.x = bend * ground + jumpKnee * air;
      foot.rotation.x = -(hip.rotation.x + knee.rotation.x) * 0.55;
    });
    this.arms.forEach(({ shoulder, elbow, side }, i) => {
      const a = this.phase + i * Math.PI;
      const idle = Math.sin(this.time * 2.2) * 0.06;
      shoulder.rotation.x = Math.sin(a) * 1.25 * run * ground;
      shoulder.rotation.z = side * ((0.28 + idle) * ground + 1.65 * air);
      elbow.rotation.x = -(0.25 + 0.9 * run) * ground - 0.2 * air;
      elbow.rotation.z = side * 0.45 * air;
    });
    this.bob.position.y = Math.abs(Math.cos(this.phase)) * 0.22 * run + Math.sin(this.time * 2.2) * 0.025 * (1 - run);
    this.bob.rotation.x = 0.16 * run * ground;
    this.bob.rotation.z = Math.sin(this.phase) * 0.07 * run;

    this.squash *= Math.exp(-10 * dt);
    const stretch = this.squash > 0.01 ? -this.squash : Math.min(Math.max(p.vy, 0) / 18, 1) * 0.08 * air;
    this.body.scale.set(1 - stretch * 0.6, 1 + stretch, 1 - stretch * 0.6);
  }
}
