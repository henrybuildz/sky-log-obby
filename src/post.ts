/**
 * High-quality extras, layered on top of the normal render so colours match Low exactly.
 * Low never creates or touches any of this.
 */
import * as THREE from 'three';
import { GRAPHICS as G } from './config.ts';
import { GLOW_LAYER, OVERLAY_LAYER } from './layers.ts';

/** A set of meshes that should bloom, and how brightly right now. */
export interface Glow { meshes: THREE.Mesh[]; level: number }

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const AO = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uProjection;
uniform mat4 uInverse;
uniform vec2 uTexel;
uniform float uRadius;
uniform float uIntensity;
varying vec2 vUv;

vec3 viewPos(vec2 uv) {
  vec4 p = uInverse * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).x * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
void main() {
  if (texture2D(tDepth, vUv).x >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewPos(vUv);
  // normal from the nearer neighbour on each axis, so edges stay clean
  vec3 l = p - viewPos(vUv - vec2(uTexel.x, 0.0)), r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p;
  vec3 d = p - viewPos(vUv - vec2(0.0, uTexel.y)), u = viewPos(vUv + vec2(0.0, uTexel.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
  vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(n, t);
  // 4x4 repeating rotation, removed again by the 4x4 blur
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float turn = (cell.x * 4.0 + cell.y) / 16.0 * 6.2831853;
  float occlusion = 0.0;
  for (int i = 0; i < N; i++) {
    float k = (float(i) + 0.5) / float(N);
    float a = turn + float(i) * 2.3999632;
    float h = 0.25 + 0.7 * fract(float(i) * 0.618);
    float s = sqrt(1.0 - h * h);
    vec3 q = p + (t * cos(a) * s + b * sin(a) * s + n * h) * uRadius * mix(0.2, 1.0, k);
    vec4 c = uProjection * vec4(q, 1.0);
    vec2 at = c.xy / c.w * 0.5 + 0.5;
    if (any(lessThan(at, vec2(0.0))) || any(greaterThan(at, vec2(1.0)))) continue; // no depth off screen
    vec3 hit = viewPos(at);
    float closer = hit.z - q.z;
    occlusion += step(0.06, closer) * (1.0 - smoothstep(uRadius * 0.6, uRadius * 1.6, closer));
  }
  float fade = 1.0 - smoothstep(45.0, 80.0, -p.z);
  gl_FragColor = vec4(vec3(1.0 - occlusion / float(N) * uIntensity * fade), 1.0);
}`;

const AO_COMPOSITE = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  float ao = 0.0;
  for (int x = -2; x < 2; x++)
    for (int y = -2; y < 2; y++)
      ao += texture2D(tInput, vUv + (vec2(x, y) + 0.5) * uTexel).r;
  ao /= 16.0;
  gl_FragColor = vec4(mix(vec3(0.3, 0.42, 0.72), vec3(1.0), ao), 1.0); // cool, toy-like shade
}`;

const BLUR = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb * 0.227;
  for (int i = 1; i <= 4; i++) {
    float w = i == 1 ? 0.1945 : i == 2 ? 0.1216 : i == 3 ? 0.054 : 0.016;
    c += (texture2D(tInput, vUv + uStep * float(i)).rgb + texture2D(tInput, vUv - uStep * float(i)).rgb) * w;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const ADD = /* glsl */ `
uniform sampler2D tInput;
uniform float uStrength;
varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(tInput, vUv).rgb * uStrength, 1.0); }`;

const quadGeo = new THREE.PlaneGeometry(2, 2);
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra,
  });
  const mesh = new THREE.Mesh(quadGeo, material);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

export class Post {
  private depth = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1) });
  private ao = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
  private aoPass = pass(AO, {
    tDepth: { value: this.depth.depthTexture }, uProjection: { value: new THREE.Matrix4() },
    uInverse: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() },
    uRadius: { value: G.ao.radius }, uIntensity: { value: G.ao.intensity },
  });
  private aoBlend = pass(AO_COMPOSITE, { tInput: { value: this.ao.texture }, uTexel: { value: new THREE.Vector2() } },
    { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, transparent: true });
  private glowSource = new THREE.WebGLRenderTarget(1, 1);
  private blurA = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private blurB = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private glowMaterials: THREE.MeshBasicMaterial[] = [];
  private blur = pass(BLUR, { tInput: { value: null }, uStep: { value: new THREE.Vector2() } });
  private add = pass(ADD, { tInput: { value: this.blurB.texture }, uStrength: { value: G.bloom.strength } },
    { blending: THREE.AdditiveBlending, transparent: true });
  private renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer, aoSamples: number) {
    this.renderer = renderer;
    (this.aoPass.mesh.material as THREE.ShaderMaterial).defines = { N: aoSamples };
  }

  setSize(width: number, height: number) {
    const w = Math.max(1, Math.round(width / 2)), h = Math.max(1, Math.round(height / 2));
    this.depth.setSize(w, h);
    this.ao.setSize(w, h);
    this.aoPass.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.aoBlend.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.glowSource.setSize(w, h);
    const bw = Math.max(1, Math.round(w / 2)), bh = Math.max(1, Math.round(h / 2));
    this.blurA.setSize(bw, bh);
    this.blurB.setSize(bw, bh);
  }

  dispose() {
    this.depth.dispose();
    this.ao.dispose();
    this.glowSource.dispose();
    this.blurA.dispose();
    this.blurB.dispose();
  }

  private bloom(scene: THREE.Scene, camera: THREE.PerspectiveCamera, glows: Glow[]) {
    const r = this.renderer;
    const lit = glows.filter((g) => g.level > 0.02);
    if (!lit.length) return;

    // everything writes depth, then only the glowing meshes write colour
    r.setRenderTarget(this.glowSource);
    r.setClearColor(0x000000, 1);
    r.clear();
    scene.overrideMaterial = this.depthOnly;
    r.render(scene, camera);
    scene.overrideMaterial = null;

    const originals: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    lit.forEach((g, i) => {
      const material = (this.glowMaterials[i] ??= new THREE.MeshBasicMaterial({ fog: false }));
      material.color.set('#2fc4ff').multiplyScalar(Math.min(g.level, 1.5));
      for (const mesh of g.meshes) {
        originals.push([mesh, mesh.material]);
        mesh.material = material;
      }
    });
    const hidden = glows.filter((g) => g.level <= 0.02).flatMap((g) => g.meshes).filter((m) => m.visible);
    for (const m of hidden) m.visible = false;
    const mask = camera.layers.mask;
    camera.layers.set(GLOW_LAYER);
    r.render(scene, camera);
    camera.layers.mask = mask;
    for (const m of hidden) m.visible = true;
    for (const [mesh, material] of originals) mesh.material = material;

    let source = this.glowSource.texture;
    for (const spread of [1, 2]) {
      for (const [target, x, y] of [[this.blurA, 1, 0], [this.blurB, 0, 1]] as const) {
        this.blur.uniforms.tInput.value = source;
        this.blur.uniforms.uStep.value.set((x * spread) / target.width, (y * spread) / target.height);
        r.setRenderTarget(target);
        r.render(this.blur.mesh, quadCam);
        source = target.texture;
      }
    }
    r.setRenderTarget(null);
    r.render(this.add.mesh, quadCam);
  }

  /**
   * `noOcclusion` objects (sky, particles, ...) are left out of the depth used by both effects.
   * `flat` details are left out of ambient occlusion only, as some of them also bloom.
   */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, noOcclusion: THREE.Object3D[], glows: Glow[], flat: THREE.Object3D[]) {
    const r = this.renderer;
    const mask = camera.layers.mask;
    camera.layers.disable(OVERLAY_LAYER);
    r.setRenderTarget(null);
    r.render(scene, camera);
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;

    const shown = noOcclusion.filter((o) => o.visible);
    for (const o of shown) o.visible = false;
    const decals = flat.filter((o) => o.visible);
    for (const o of decals) o.visible = false;
    scene.overrideMaterial = this.depthOnly;
    r.setRenderTarget(this.depth);
    r.clear();
    r.render(scene, camera);
    scene.overrideMaterial = null;
    for (const o of decals) o.visible = true;

    this.aoPass.uniforms.uProjection.value.copy(camera.projectionMatrix);
    this.aoPass.uniforms.uInverse.value.copy(camera.projectionMatrixInverse);
    r.setRenderTarget(this.ao);
    r.render(this.aoPass.mesh, quadCam);
    r.setRenderTarget(null);
    r.render(this.aoBlend.mesh, quadCam);

    this.bloom(scene, camera, glows);
    for (const o of shown) o.visible = true;
    r.setRenderTarget(null);

    camera.layers.set(OVERLAY_LAYER);
    r.render(scene, camera); // depth from the first render still hides what it should
    camera.layers.mask = mask;
    r.autoClear = true;
    r.shadowMap.autoUpdate = true;
  }
}
