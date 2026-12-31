/**
 * Every flag is one entry in FLAGS. The world, the gates and the picker are all drawn from it,
 * so a new flag needs only a new entry (and a drawing function, if it has an emblem).
 *
 * Stripes are listed from the flag's top edge to its bottom edge. On the platforms the top edge
 * is on the player's left and the pole side is nearest to the player.
 */

/** Black is not quite black, so shadows still show on it. */
const BLACK = '#1A1A1A';
const WHITE = '#ffffff';

/** Equal bands that fill the flag. */
interface Bands { kind: 'bands'; colors: string[] }
/** One thin stripe inside each long edge. `width` is a share of the flag's height (the platform's width). */
interface Edges {
  kind: 'edges';
  color: string;
  width: number;
  inset: number; // from the edge to the stripe's middle, in stripe widths
}

export interface Emblem {
  /** Draws into a 256 x 256 square, upright. It is never stretched. */
  draw(g: CanvasRenderingContext2D): void;
  onGate: number; // size on the gate's 2.2 high crossbar
  onFlag: number; // size on a small flag, as a share of its height
}

export interface Flag {
  id: string;
  name: string;
  stripes: Bands | Edges; // on a white field
  emblem?: Emblem;
  /** Colour of a triangle with its base on the pole side. */
  triangle?: string;
  line: string; // thin lines on the slab sides, and the pillar caps
  base: string; // the block under each slab
  pillar: string; // must stand out from the blue sky
  trim: [string, string]; // gate posts: left, right
}

/** Outlined Star of David. */
const star: Emblem = {
  onGate: 0.98,
  onFlag: 0.6,
  draw(g) {
    g.strokeStyle = '#0038B8';
    g.lineWidth = 20;
    g.lineJoin = 'miter';
    for (const turn of [0, Math.PI]) {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = turn - Math.PI / 2 + (i * Math.PI * 2) / 3;
        g.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
      }
      g.closePath();
      g.stroke();
    }
  },
};

/** Crowned eagle with spread wings, head turned to the left. */
const eagle: Emblem = {
  onGate: 2,
  onFlag: 0.76,
  draw(g) {
    g.fillStyle = g.strokeStyle = BLACK;
    g.lineJoin = g.lineCap = 'round';
    const shape = (points: number[]) => {
      g.beginPath();
      for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
      g.closePath();
      g.fill();
    };
    // one wing, then its mirror image: a raised arm with long feathers hanging from it
    for (const side of [1, -1]) {
      g.save();
      g.translate(128, 0);
      g.scale(side, 1);
      g.translate(-128, 0);
      shape([
        116, 112, 92, 88, 66, 62, 36, 42, 8, 38,
        30, 62, 6, 72, 36, 88, 14, 104, 46, 112, 28, 134, 60, 134, 50, 160, 80, 150, 80, 176, 100, 156, 120, 164,
      ]);
      // leg and claws
      g.lineWidth = 13;
      g.beginPath();
      g.moveTo(112, 170);
      g.lineTo(86, 196);
      g.stroke();
      g.lineWidth = 7;
      for (const [x, y] of [[66, 196], [72, 212], [90, 216]]) {
        g.beginPath();
        g.moveTo(86, 196);
        g.lineTo(x, y);
        g.stroke();
      }
      g.restore();
    }
    // body and fanned tail
    g.beginPath();
    g.ellipse(128, 140, 26, 44, 0, 0, Math.PI * 2);
    g.fill();
    shape([114, 168, 142, 168, 176, 232, 154, 222, 146, 246, 128, 228, 110, 246, 102, 222, 80, 232]);
    // neck, head and hooked beak
    shape([112, 120, 110, 80, 142, 80, 146, 120]);
    g.beginPath();
    g.arc(124, 76, 20, 0, Math.PI * 2);
    g.fill();
    shape([110, 62, 80, 70, 72, 92, 86, 82, 112, 90]);
    g.fillStyle = WHITE;
    g.beginPath();
    g.arc(117, 72, 4.5, 0, Math.PI * 2);
    g.fill();
    // crown
    g.fillStyle = BLACK;
    shape([100, 50, 94, 14, 112, 32, 128, 6, 144, 32, 162, 14, 156, 50]);
  },
};

/** In alphabetical order, as the picker shows them and keys 1, 2, 3... choose them. */
export const FLAGS: Flag[] = [
  {
    id: 'israel', name: 'Israel', emblem: star,
    stripes: { kind: 'edges', color: '#0038B8', width: 0.11, inset: 1.15 },
    line: '#2f7be0', base: '#0a2a72', pillar: '#1b62d6', trim: ['#0038B8', '#0038B8'],
  },
  {
    id: 'palestine', name: 'Palestine', triangle: '#ED2E38',
    stripes: { kind: 'bands', colors: [BLACK, WHITE, '#009639'] },
    line: '#009639', base: '#0b4a25', pillar: '#00702b', trim: ['#009639', '#ED2E38'],
  },
  {
    id: 'prussia', name: 'Prussia', emblem: eagle,
    stripes: { kind: 'edges', color: BLACK, width: 0.11, inset: 0.5 },
    line: BLACK, base: BLACK, pillar: BLACK, trim: [BLACK, BLACK],
  },
  {
    id: 'russia', name: 'Russia',
    stripes: { kind: 'bands', colors: [WHITE, '#0039A6', '#D52B1E'] },
    line: '#D52B1E', base: '#70170f', pillar: '#D52B1E', trim: ['#0039A6', '#D52B1E'],
  },
  {
    id: 'ukraine', name: 'Ukraine',
    stripes: { kind: 'bands', colors: ['#0057B7', '#FFD700'] },
    line: '#0057B7', base: '#003a7a', pillar: '#FFD700', trim: ['#0057B7', '#FFD700'],
  },
];

/** The flag as it normally hangs: pole on the left, top edge up. */
export function drawFlag(g: CanvasRenderingContext2D, flag: Flag, w: number, h: number) {
  g.fillStyle = WHITE;
  g.fillRect(0, 0, w, h);
  const s = flag.stripes;
  if (s.kind === 'bands') {
    s.colors.forEach((color, i) => {
      g.fillStyle = color;
      g.fillRect(0, (i * h) / s.colors.length, w, h / s.colors.length + 0.5);
    });
  } else {
    const t = h * s.width;
    g.fillStyle = s.color;
    for (const y of [t * s.inset, h - t * s.inset]) g.fillRect(0, y - t / 2, w, t);
  }
  if (flag.triangle) {
    g.fillStyle = flag.triangle;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.min(w * 0.4, h * 0.67), h / 2);
    g.lineTo(0, h);
    g.fill();
  }
  if (flag.emblem) {
    const size = h * flag.emblem.onFlag;
    g.save();
    g.translate((w - size) / 2, (h - size) / 2);
    g.scale(size / 256, size / 256);
    flag.emblem.draw(g);
    g.restore();
  }
}
