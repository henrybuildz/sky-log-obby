/**
 * Replaces three.js fog with distance fog plus height fog (thicker below the course),
 * both fading into the sky colour along the view ray. Must run before materials compile.
 *
 * three.js only refreshes its own fog uniforms, so `scene.fog.near` is reused to carry
 * the height of the platform the player is on. The distance range is fixed here.
 */
import * as THREE from 'three';
import { SKY_GLSL } from './sky.ts';

export function installFog() {
  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vFogRay;
#endif`;
  // mvPosition exists in every material (meshes, instanced meshes and sprites)
  THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`;
  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform float fogNear; // = floor height
  varying vec3 vFogRay;
  ${SKY_GLSL}
#endif`;
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  float fogDist = length(vFogRay);
  float farFog = smoothstep(55.0, 230.0, fogDist);
  float below = fogNear - (cameraPosition.y + vFogRay.y);
  float lowFog = smoothstep(3.0, 45.0, below) * 0.9;
  vec3 fogSky = linearToOutputTexel(vec4(skyColor(vFogRay / max(fogDist, 0.001)), 1.0)).rgb;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogSky, max(farFog, lowFog));
#endif`;
}
