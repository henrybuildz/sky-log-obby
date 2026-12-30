/** Procedural sky dome: saturated blue void, cyan horizon, soft noise clouds. */
import * as THREE from 'three';

/** Shared with the fog shader so fog fades exactly into the sky behind it. */
export const SKY_GLSL = /* glsl */ `
vec3 skyColor(vec3 dir) {
  vec3 deep = vec3(0.0056, 0.1714, 0.4793);   // #1173B8
  vec3 cyan = vec3(0.2502, 0.6724, 0.8714);   // #89D6F0
  vec3 lower = vec3(0.0030, 0.1070, 0.3600);
  float h = dir.y;
  vec3 base = h > 0.0 ? mix(cyan, deep, smoothstep(0.0, 0.42, h)) : mix(cyan, deep, smoothstep(0.0, 0.3, -h));
  return mix(base, lower, smoothstep(0.55, 1.0, -h));
}`;

export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;
      ${SKY_GLSL}
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y);
        float b = mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y);
        return mix(a, b, f.z);
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = skyColor(d);
        float band = smoothstep(-0.2, -0.03, d.y) * (1.0 - smoothstep(0.04, 0.24, d.y));
        if (band > 0.0) {
          vec3 p = d * vec3(5.0, 14.0, 5.0) + vec3(uTime * 0.02, 0.0, 0.0);
          float n = noise(p) * 0.55 + noise(p * 2.1) * 0.3 + noise(p * 4.3) * 0.15;
          col = mix(col, vec3(0.93, 0.97, 1.0), smoothstep(0.44, 0.72, n) * band);
        }
        gl_FragColor = linearToOutputTexel(vec4(col, 1.0));
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return { mesh, uniforms: mat.uniforms };
}

/** Small environment map for glossy reflections, rendered from the sky plus two soft light panels. */
export function createEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const sky = createSky();
  scene.add(sky.mesh);
  const panel = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.4, 2.2), side: THREE.DoubleSide });
  for (const [x, y, z] of [[30, 45, 20], [-40, 20, -30]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), panel);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0.02, 1, 600).texture;
  pmrem.dispose();
  return texture;
}
