import { PHYSICS as P } from './config.ts';
import type { Platform } from './course.ts';

export const SLAB_HEIGHT = 2;
export const BASE_HEIGHT = 0.5;
export const GATE_HEIGHT = 9;
export const GATE_POST = 1.1;

export interface Box { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }

export interface Body {
  x: number; y: number; z: number; // y = feet
  vx: number; vy: number; vz: number;
  grounded: boolean;
  coyote: number;
  buffer: number;
}

export interface Controls { steer: number; speed: number; jump: boolean } // jump = pressed this step

export interface StepEvents { jumped: boolean; landed: number } // landed = impact speed, 0 if none

export function createBody(x = 0, y = 0, z = 0): Body {
  return { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true, coyote: P.coyoteTime, buffer: 0 };
}

/** Gate position on a checkpoint platform (shared by rendering and collision). */
export function gateLayout(p: { x: number; z: number; w: number; d: number }) {
  return { z: p.z - p.d * 0.15, halfSpan: p.w / 2 - GATE_POST / 2 - 0.2 };
}

/** The solid box of one platform. Gates are not solid: the log runs straight through. */
export function platformBoxes(p: Platform): Box[] {
  return [{
    minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minY: p.y - SLAB_HEIGHT - BASE_HEIGHT, maxY: p.y,
    minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2,
  }];
}

const approach = (v: number, target: number, delta: number) =>
  v < target ? Math.min(v + delta, target) : Math.max(v - delta, target);

function overlaps(b: Body, box: Box) {
  const r = P.playerHalfWidth;
  return b.x + r > box.minX && b.x - r < box.maxX && b.z + r > box.minZ && b.z - r < box.maxZ &&
    b.y + P.playerHeight > box.minY && b.y < box.maxY - 1e-6;
}

function moveHorizontal(b: Body, axis: 'x' | 'z', delta: number, boxes: Box[]) {
  if (delta === 0) return;
  b[axis] += delta;
  for (const box of boxes) {
    if (!overlaps(b, box)) continue;
    if (b.vy <= 0 && box.maxY - b.y <= P.ledgeAssist) { b.y = box.maxY; continue; }
    const r = P.playerHalfWidth;
    if (axis === 'x') { b.x = delta > 0 ? box.minX - r : box.maxX + r; b.vx = 0; }
    else { b.z = delta > 0 ? box.minZ - r : box.maxZ + r; b.vz = 0; }
  }
}

/** Advance exactly one fixed timestep. Deterministic, so frame rate never changes a jump. */
export function stepBody(b: Body, c: Controls, boxes: Box[], dt: number = P.step): StepEvents {
  const events: StepEvents = { jumped: false, landed: 0 };
  const accel = (b.grounded ? P.groundAccel : P.airAccel) * dt;
  b.vx = approach(b.vx, c.steer * P.steerSpeed, accel);
  b.vz = -c.speed; // always forward: nothing the player does changes it

  if (c.jump) b.buffer = P.jumpBuffer;
  b.coyote = b.grounded ? P.coyoteTime : b.coyote - dt;
  if (b.buffer > 0 && b.coyote > 0) {
    b.vy = P.jumpVelocity;
    b.buffer = 0;
    b.coyote = 0;
    b.grounded = false;
    events.jumped = true;
  }
  b.buffer -= dt;

  moveHorizontal(b, 'x', b.vx * dt, boxes);
  moveHorizontal(b, 'z', b.vz * dt, boxes);

  const wasGrounded = b.grounded;
  const dy = b.vy * dt - 0.5 * P.gravity * dt * dt; // exact parabola
  const fallSpeed = -b.vy;
  b.vy = Math.max(b.vy - P.gravity * dt, -P.maxFallSpeed);
  b.y += dy;
  b.grounded = false;
  for (const box of boxes) {
    if (!overlaps(b, box)) continue;
    if (dy <= 0) {
      b.y = box.maxY;
      b.grounded = true;
      if (!wasGrounded) events.landed = Math.max(fallSpeed, 0.01);
    } else {
      b.y = box.minY - P.playerHeight;
    }
    b.vy = 0;
  }
  return events;
}
