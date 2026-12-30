/** Draws the app icon (the log on a blue background) and writes the PNGs. Run: npm run icons */
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

type RGB = [number, number, number];
type Shape = { hit: (x: number, y: number) => boolean; color: (x: number, y: number) => RGB };
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const flat = (h: string) => () => hex(h);

// All art is on a 100 x 100 board.
const ellipse = (cx: number, cy: number, rx: number, ry: number, color: Shape['color']): Shape =>
  ({ hit: (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, color });
/** A thick line with round ends. */
const stroke = (x1: number, y1: number, x2: number, y2: number, r: number, c: string): Shape => ({
  hit: (x, y) => {
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) <= r;
  },
  color: flat(c),
});

const LEFT = 33, RIGHT = 67, TOP = 17, BOTTOM = 68, CAP = 6;
/** Bark: darker toward the sides, with wavy grooves. */
const bark = (x: number, y: number): RGB => {
  const side = Math.abs((x - 50) / 17);
  const groove = Math.sin(x * 1.25 + Math.sin(y * 0.22) * 1.6) > 0.72 ? 0.74 : 1;
  const light = (1.08 - side * side * 0.42) * groove;
  return hex('#9a6436').map((v) => Math.min(255, v * light)) as RGB;
};

const art: Shape[] = [
  // legs, big bare feet and toes
  stroke(43, 68, 41, 81, 2.6, '#6d4428'), stroke(57, 68, 59, 81, 2.6, '#6d4428'),
  ellipse(37, 84, 11, 6, flat('#e2a56c')), ellipse(63, 84, 11, 6, flat('#e2a56c')),
  ...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) =>
    ellipse(50 + s * (21.5 - i * 4.6), 87.6 + (i === 0 || i === 3 ? -0.8 : 0), i === 3 ? 3 : 2.3, i === 3 ? 2.9 : 2.3, flat('#f0bb85')))),
  // arms and hands
  stroke(34, 45, 22, 52, 2.2, '#6d4428'), stroke(22, 52, 20, 63, 2, '#6d4428'), ellipse(20, 65, 3.8, 4.2, flat('#e2a56c')),
  stroke(66, 45, 78, 38, 2.2, '#6d4428'), stroke(78, 38, 82, 27, 2, '#6d4428'), ellipse(82.5, 25, 3.8, 4.2, flat('#e2a56c')),
  // trunk and its cut top
  { hit: (x, y) => x >= LEFT && x <= RIGHT && y >= TOP && y <= BOTTOM, color: bark },
  ellipse(50, BOTTOM, 17, CAP, bark),
  ellipse(50, TOP, 17, CAP, flat('#7a4b27')),
  ...([[15.2, '#ecd3a0'], [11.6, '#c9a468'], [10, '#ecd3a0'], [6.4, '#c9a468'], [5, '#ecd3a0'], [1.8, '#c9a468']] as const)
    .map(([r, c]) => ellipse(50, TOP, r, r * (CAP / 17), flat(c))),
  // face
  ...[-1, 1].flatMap((s) => [
    ellipse(50 + s * 6.6, 35, 5.2, 6, flat('#ffffff')),
    ellipse(50 + s * 6, 35.8, 2.4, 2.9, flat('#14100e')),
    ellipse(50 + s * 6 + 0.9, 34.6, 0.9, 0.9, flat('#ffffff')),
    stroke(50 + s * 2.8, 29.4, 50 + s * 11, 26.4, 1.3, '#14100e'),
  ]),
  { hit: (x, y) => y > 48 && ((x - 50) / 8) ** 2 + ((y - 48) / 7) ** 2 <= 1, color: flat('#14100e') }, // mouth
  { hit: (x, y) => x >= 47.8 && x <= 52.4 && y >= 48 && y <= 51.2, color: flat('#ffffff') }, // one proud tooth
  stroke(50, 40.5, 50, 43.5, 2.3, '#6d4428'), // nose
];

/** Blue, lighter behind the head. */
const background = (x: number, y: number): RGB => {
  const t = Math.min(1, Math.hypot(x - 50, y - 34) / 68);
  const near = hex('#3f9be8'), far = hex('#0038b8');
  return near.map((v, i) => v + (far[i] - v) * t) as RGB;
};

/** `zoom` under 1 leaves a margin, for icons that the system crops to a circle. */
function png(size: number, zoom: number) {
  const SS = 4; // samples per pixel side, for smooth edges
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const sum = [0, 0, 0];
      for (let i = 0; i < SS * SS; i++) {
        const bx = ((px + ((i % SS) + 0.5) / SS) / size) * 100;
        const by = ((py + (Math.floor(i / SS) + 0.5) / SS) / size) * 100;
        const x = (bx - 50) / zoom + 50, y = (by - 50) / zoom + 52; // art is centred on (50, 52)
        const top = [...art].reverse().find((s) => s.hit(x, y));
        const c = top ? top.color(x, y) : background(bx, by);
        for (let k = 0; k < 3; k++) sum[k] += c[k];
      }
      for (let k = 0; k < 3; k++) raw[py * (size * 3 + 1) + 1 + px * 3 + k] = Math.round(sum[k] / (SS * SS));
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../public/icons/', import.meta.url);
for (const [name, size, zoom] of [
  ['apple-touch-icon.png', 180, 1.04], ['icon-192.png', 192, 1.08], ['icon-512.png', 512, 1.08],
  ['maskable-192.png', 192, 0.86], ['maskable-512.png', 512, 0.86],
] as const) {
  writeFileSync(new URL(name, out), png(size, zoom));
  console.log(`public/icons/${name} ${size}x${size}`);
}
