/** One pooled, instanced particle system for bursts, wood chips, sparkles and confetti. */
import * as THREE from 'three';

interface Particle {
  life: number; max: number; gravity: number; drag: number;
  pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; size: THREE.Vector3;
}

const MAX = 420;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export class Particles {
  mesh: THREE.InstancedMesh;
  private list: Particle[] = [];
  private next = 0;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();

  constructor() {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.45;');
    };
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, MAX);
    this.mesh.frustumCulled = false;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.color.set('#fff'));
      this.list.push({
        life: 0, max: 1, gravity: 0, drag: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        rot: new THREE.Euler(), spin: new THREE.Vector3(), size: new THREE.Vector3(),
      });
    }
  }

  private emit(pos: THREE.Vector3, vel: number[], size: number[], color: string, life: number, gravity: number, drag: number) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    const p = this.list[i];
    p.life = p.max = life;
    p.gravity = gravity;
    p.drag = drag;
    p.pos.copy(pos);
    p.vel.fromArray(vel);
    p.size.fromArray(size);
    p.rot.set(rand(0, 6), rand(0, 6), rand(0, 6));
    p.spin.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
    this.mesh.setColorAt(i, this.color.set(color));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** A few cyan sparks for a checkpoint. */
  cheer(at: THREE.Vector3) {
    for (let i = 0; i < 14; i++) {
      const a = rand(0, Math.PI * 2), v = rand(3, 7), s = rand(0.1, 0.2);
      this.emit(at, [Math.cos(a) * v, rand(3, 9), Math.sin(a) * v - 12], [s, s, s],
        pick(['#35d6ff', '#bff3ff', '#ffffff']), rand(0.35, 0.7), 14, 1.5);
    }
  }

  sparkle(at: THREE.Vector3) {
    for (let i = 0; i < 16; i++) {
      const s = rand(0.08, 0.2);
      this.emit(at, [rand(-6, 6), rand(-2, 8), rand(-6, 6)], [s, s, s], pick(['#ffd23f', '#fff3b0', '#ffffff']), rand(0.3, 0.7), 10, 3);
    }
  }

  respawn(at: THREE.Vector3) {
    const p = at.clone();
    p.y += 1.5;
    for (let i = 0; i < 22; i++) {
      this.emit(p, [rand(-6, 6), rand(1, 9), rand(-6, 6)], [rand(0.25, 0.5), 0.1, rand(0.12, 0.2)],
        pick(['#8a5a32', '#c89258', '#5a3820', '#e8c88c']), rand(0.5, 0.9), 25, 1);
      const s = rand(0.1, 0.2);
      this.emit(p, [rand(-5, 5), rand(-1, 7), rand(-5, 5)], [s, s, s], pick(['#35d6ff', '#6ab8ff']), rand(0.4, 0.8), 4, 3);
    }
  }

  confetti(center: THREE.Vector3, count: number) {
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      p.set(center.x + rand(-12, 12), center.y + rand(9, 18), center.z + rand(-12, 8));
      this.emit(p, [rand(-3, 3), rand(-2, 3), rand(-3, 3)], [0.45, 0.05, 0.25],
        pick(['#ff4d6d', '#ffd23f', '#3ddc84', '#35a7ff', '#b26bff', '#ffffff']), rand(3, 5), 5, 1.6);
    }
  }

  update(dt: number) {
    let changed = false;
    this.list.forEach((p, i) => {
      if (p.life <= 0) return;
      changed = true;
      p.life -= dt;
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(Math.exp(-p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.copy(p.size).multiplyScalar(p.life <= 0 ? 0 : Math.min(1, (p.life / p.max) * 3));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    if (changed) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
