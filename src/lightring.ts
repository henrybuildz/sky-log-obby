/**
 * The checkpoint light: a ring that grows and rises around the log, and a thin beam that drops
 * onto it from the sky. Plain additive meshes, so it needs no post-processing. High adds a soft halo.
 * Everything is thin and see-through, so the course ahead stays visible.
 */
import * as THREE from 'three';
import { OVERLAY_LAYER } from './layers.ts';

const LASTS = 0.8;
const BEAM = 46; // height of the beam

export function createLightRing() {
  const group = new THREE.Group();
  group.visible = false;
  const glow = (color: string, geometry: THREE.BufferGeometry) => {
    const material = new THREE.MeshBasicMaterial({
      color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.layers.set(OVERLAY_LAYER); // drawn after ambient occlusion, which must not shade light
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, material };
  };
  const torus = (tube: number) => new THREE.TorusGeometry(1, tube, 8, 48).rotateX(Math.PI / 2);
  const column = (radius: number) => new THREE.CylinderGeometry(radius, radius, 1, 12, 1, true).translate(0, 0.5, 0);
  // normal blending under the bright core, so the light also shows against white platforms
  const edge = glow('#0fa8ff', torus(0.11));
  edge.material.blending = THREE.NormalBlending;
  const ring = glow('#c8f7ff', torus(0.065));
  const beam = glow('#a8ecff', column(0.1));
  const halo = glow('#2fc4ff', torus(0.24));
  const haze = glow('#2fc4ff', column(0.28));
  let age = LASTS;

  return {
    group,
    start() {
      age = 0;
    },
    stop() {
      age = LASTS;
      group.visible = false;
    },
    /** `feet` is where the log is now: the light follows it. */
    update(dt: number, feet: THREE.Vector3, high: boolean) {
      age += dt;
      group.visible = age < LASTS;
      if (!group.visible) return;
      const t = age / LASTS;
      const fade = 1 - t * t;
      group.position.copy(feet);
      const radius = 1 + 1.5 * (1 - (1 - t) ** 2);
      for (const { mesh, material } of [edge, ring, halo]) {
        mesh.scale.set(radius, radius, radius);
        mesh.position.y = 0.15 + 3.6 * t;
        material.opacity = fade * (mesh === halo.mesh ? 0.3 : 0.95);
      }
      // the beam's lower end falls from the sky onto the log's head
      const bottom = 3.4 + (1 - Math.min(age / 0.16, 1)) ** 2 * 22;
      for (const { mesh, material } of [beam, haze]) {
        mesh.position.y = bottom;
        mesh.scale.set(1 - 0.5 * t, BEAM, 1 - 0.5 * t);
        material.opacity = fade * (mesh === haze.mesh ? 0.12 : 0.55);
      }
      halo.mesh.visible = haze.mesh.visible = high;
    },
  };
}
