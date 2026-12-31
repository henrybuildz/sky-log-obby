/** Every texture in the game is drawn here, in code. */
import * as THREE from 'three';
import { drawFlag, type Emblem, type Flag } from './flags.ts';

const FONT = "800 64px ui-rounded, 'SF Pro Rounded', Nunito, 'Arial Rounded MT Bold', system-ui, sans-serif";

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, color = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A flag's emblem on a transparent background. */
export const emblemTexture = (emblem: Emblem) => canvas(256, 256, (g) => emblem.draw(g));

/** The whole flag, upright, on a `w` x `h` picture. A thin rim sets white edges off from white slabs. */
export const flagTexture = (flag: Flag, w: number, h: number, rim = false) =>
  canvas(w, h, (g) => {
    drawFlag(g, flag, w, h);
    if (!rim) return;
    g.strokeStyle = '#7d8aa8';
    g.lineWidth = 8;
    g.strokeRect(0, 0, w, h);
  });

/** Floating name plate. `num` draws the blue number circle. */
export function labelTexture(text: string, num?: string) {
  return canvas(640, 144, (g) => {
    g.font = FONT;
    const textW = g.measureText(text).width;
    const circle = num ? 108 : 0;
    const w = textW + circle + (num ? 80 : 110);
    const x = (640 - w) / 2;
    g.fillStyle = 'rgba(255,255,255,0.84)';
    g.beginPath();
    g.roundRect(x, 8, w, 128, 64);
    g.fill();
    g.fillStyle = '#0B1F4D';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText(text, x + (num ? 46 : 55), 75);
    if (num) {
      const cx = x + w - 64;
      g.fillStyle = '#1565E8';
      g.beginPath();
      g.arc(cx, 72, 52, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = FONT.replace('64px', '54px');
      g.fillText(num, cx, 75);
    }
  });
}

/** Soft dark disc used as the drop shadow under the player. */
export const blobTexture = () =>
  canvas(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    r.addColorStop(0, 'rgba(0,10,40,0.9)');
    r.addColorStop(0.65, 'rgba(0,10,40,0.55)');
    r.addColorStop(1, 'rgba(0,10,40,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(64, 64, 55, 0, Math.PI * 2);
    g.stroke();
  });

/** Growth rings for the flat cut top of the log. */
export const ringsTexture = () =>
  canvas(256, 256, (g) => {
    g.fillStyle = '#ecd3a0';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#c69a5c';
    for (let r = 14; r < 118; r += 17) {
      g.lineWidth = 3 + (r % 3);
      g.beginPath();
      g.ellipse(128 + (r % 7), 128 - (r % 5), r, r * 0.95, r * 0.1, 0, Math.PI * 2);
      g.stroke();
    }
    g.strokeStyle = '#5a3820';
    g.lineWidth = 18;
    g.beginPath();
    g.arc(128, 128, 126, 0, Math.PI * 2);
    g.stroke();
  });

// Periodic value noise, so the bark wraps around the log without a seam.
function noise(x: number, y: number, px: number, py: number) {
  const hash = (i: number, j: number) => {
    const s = Math.sin((((i % px) + px) % px) * 127.1 + (((j % py) + py) % py) * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * u;
  const b = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * u;
  return a + (b - a) * v;
}

/** Procedural bark: a colour map plus a normal map built from the same height field. */
export function barkTextures() {
  const S = 256;
  const height = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const warp = noise(u * 6, v * 8, 6, 8) * 1.6;
      const ridge = 1 - Math.abs(noise(u * 16 + warp, v * 4, 16, 4) * 2 - 1);
      height[y * S + x] = Math.pow(ridge, 2) * 0.75 + noise(u * 64, v * 32, 64, 32) * 0.25;
    }
  }
  const at = (x: number, y: number) => height[((y + S) % S) * S + ((x + S) % S)];
  const paint = (pixel: (x: number, y: number) => [number, number, number], color: boolean) => {
    const t = canvas(S, S, (g) => {
      const img = g.createImageData(S, S);
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const i = (y * S + x) * 4;
          img.data.set([...pixel(x, y), 255], i);
        }
      }
      g.putImageData(img, 0, 0);
    }, color);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const map = paint((x, y) => {
    const h = at(x, y);
    return [58 + h * 82, 34 + h * 55, 20 + h * 34];
  }, true);
  const normalMap = paint((x, y) => {
    const dx = (at(x - 1, y) - at(x + 1, y)) * 3;
    const dy = (at(x, y + 1) - at(x, y - 1)) * 3; // canvas rows run downward
    const l = Math.hypot(dx, dy, 1);
    return [(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128];
  }, false);
  return { map, normalMap };
}
