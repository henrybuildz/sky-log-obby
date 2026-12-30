import * as THREE from 'three';
import { CAMERA as C } from './config.ts';

/** Third-person camera: behind and above, always facing down the course. */
export class FollowCamera {
  camera = new THREE.PerspectiveCamera(C.fov, 1, 0.5, 900);
  private focus = new THREE.Vector3();
  private distance = C.distance;

  resize(width: number, height: number) {
    const aspect = width / height;
    // blend toward the portrait settings as the window gets taller
    const t = THREE.MathUtils.clamp((1.2 - aspect) / (1.2 - 9 / 16), 0, 1);
    this.camera.fov = THREE.MathUtils.lerp(C.fov, C.portraitFov, t);
    this.distance = THREE.MathUtils.lerp(C.distance, C.portraitDistance, t);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Jump straight to the player (used on respawn and restart). */
  snap(target: THREE.Vector3) {
    this.focus.copy(target);
    this.update(target, 0);
  }

  update(target: THREE.Vector3, dt: number) {
    this.focus.x += (target.x - this.focus.x) * (1 - Math.exp(-C.follow * dt));
    this.focus.y += (target.y - this.focus.y) * (1 - Math.exp(-C.follow * 0.6 * dt));
    this.focus.z = target.z; // no lag forward, so speed never changes how far you see
    const ly = this.focus.y + C.lookUp;
    const lz = this.focus.z - C.lookAhead;
    this.camera.position.set(this.focus.x, ly + Math.sin(C.pitch) * this.distance, lz + Math.cos(C.pitch) * this.distance);
    this.camera.lookAt(this.focus.x, ly, lz);
  }
}
