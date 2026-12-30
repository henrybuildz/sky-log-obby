/** Soft slanted light shafts over a Sky Stairs section (High quality only). Plain additive planes, no extra pass. */
import * as THREE from 'three';
import { GRAPHICS as G } from './config.ts';
import { OVERLAY_LAYER } from './layers.ts';
import type { Platform } from './course.ts';

export function createRays() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uFade: { value: 0 }, uTime: { value: 0 }, uOpacity: { value: G.godRayOpacity } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vSeed;
      varying float vDist;
      void main() {
        vUv = uv;
        vSeed = modelMatrix[3].z;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFade, uTime, uOpacity;
      varying vec2 vUv;
      varying float vSeed;
      varying float vDist;
      void main() {
        float across = pow(sin(vUv.x * 3.14159), 3.0);
        float along = smoothstep(0.0, 0.45, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
        float shimmer = 0.75 + 0.25 * sin(uTime * 0.6 + vSeed);
        float near = smoothstep(6.0, 24.0, vDist); // never wash out what is right in front
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.75), across * along * shimmer * near * uOpacity * uFade);
      }`,
  });
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1);
  const rays = Array.from({ length: 9 }, () => {
    const ray = new THREE.Mesh(geo, material);
    ray.rotation.z = -0.42;
    ray.layers.set(OVERLAY_LAYER);
    group.add(ray);
    return ray;
  });
  group.visible = false;

  return {
    group,
    /** Move the shafts over another section. */
    place(steps: Platform[]) {
      rays.forEach((ray, i) => {
        const p = steps[Math.floor((i / rays.length) * steps.length)];
        const side = i % 2 ? 1 : -1;
        ray.position.set(side * (7 + (i % 3) * 2.5) - 3, p.y + 9, p.z - 3);
        ray.scale.set(3 + (i % 3) * 1.6, 42, 1);
      });
    },
    update(dt: number, time: number, active: boolean) {
      const u = material.uniforms;
      u.uFade.value += ((active ? 1 : 0) - u.uFade.value) * (1 - Math.exp(-2 * dt));
      u.uTime.value = time;
      group.visible = u.uFade.value > 0.01;
    },
  };
}
