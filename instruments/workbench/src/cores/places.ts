// Where it is played: a plan, in metres, of what sends the sound back (flat faces: walls, cliffs; and
// round things: trunks, boulders), heard as delayed, duller copies. Faces reflect as mirrors (image
// sources, Allen & Berkley 1979), up to a few times over; a trunk scatters a little from where it stands.
// The air takes the highs over distance. The plan is flat (no ground or ceiling), and the reverberation
// between the echoes is the engine's room (post.ts), not this.

export interface Face {
  a: [number, number];
  b: [number, number];
  /** share of the sound sent back */
  r: number;
}
export interface Trunk {
  x: number;
  y: number;
  radius: number;
}
export interface PlaceSpec {
  name: string;
  source: [number, number];
  listener: [number, number];
  faces: Face[];
  trunks: Trunk[];
  /** how many times over the faces mirror */
  order: number;
  /** the room's size and liveness that go with it, 0…1 */
  room: number;
  /** a walled room's sides, m: it has standing waves of its own to draw */
  box?: [number, number];
}

const walls = (w: number, h: number, r: number): Face[] => {
  const c: [number, number][] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  return c.map((a, i) => ({ a, b: c[(i + 1) % 4], r }));
};
const forest = (): Trunk[] => {
  // the same wood every time: a golden-angle scatter, clear of the players and the listener
  const out: Trunk[] = [];
  for (let i = 1; out.length < 70; i++) {
    const rho = 4 + 5.2 * Math.sqrt(i);
    const th = i * 2.39996;
    out.push({ x: rho * Math.cos(th), y: rho * Math.sin(th), radius: 0.15 + 0.3 * ((i * 0.618) % 1) });
  }
  return out;
};

export const PLACES: Record<string, PlaceSpec> = {
  room: { name: 'a small room', source: [0, -2], listener: [0, 2], faces: [], trunks: [], order: 0, room: 0.3 },
  hall: { name: 'a concert hall', source: [0, -9], listener: [3, 6], faces: walls(22, 32, 0.72), trunks: [], order: 3, room: 0.8, box: [22, 32] },
  cave: { name: 'a cave', source: [-3, -4], listener: [4, 7], faces: [{ a: [-14, -9], b: [2, -15], r: 0.85 }, { a: [2, -15], b: [15, -3], r: 0.85 }, { a: [15, -3], b: [9, 14], r: 0.85 }, { a: [9, 14], b: [-12, 11], r: 0.85 }, { a: [-12, 11], b: [-14, -9], r: 0.85 }], trunks: [], order: 3, room: 1 },
  canyon: { name: 'a canyon', source: [-12, 0], listener: [8, 30], faces: [{ a: [-55, -200], b: [-55, 200], r: 0.8 }, { a: [70, -200], b: [70, 200], r: 0.8 }], trunks: [], order: 7, room: 0.1 },
  mountains: { name: 'between mountains', source: [0, 0], listener: [0, 25], faces: [{ a: [-260, -80], b: [-120, -300], r: 0.7 }, { a: [80, -420], b: [380, -260], r: 0.65 }, { a: [330, 90], b: [250, 420], r: 0.55 }], trunks: [], order: 2, room: 0 },
  forest: { name: 'a forest', source: [0, 0], listener: [1, 12], faces: [], trunks: forest(), order: 0, room: 0.05 },
};

export interface Echo {
  /** seconds after the direct sound */
  delay: number;
  left: number;
  right: number;
  /** where it seems to come from (m): for the picture */
  from: [number, number];
}

const SOUND = 343;
const mirror = ([x, y]: [number, number], f: Face): [number, number] => {
  const dx = f.b[0] - f.a[0];
  const dy = f.b[1] - f.a[1];
  const t = ((x - f.a[0]) * dx + (y - f.a[1]) * dy) / (dx * dx + dy * dy);
  return [2 * (f.a[0] + t * dx) - x, 2 * (f.a[1] + t * dy) - y];
};
/** whether the straight way from p to q passes through the face */
const crosses = (p: [number, number], q: [number, number], f: Face): boolean => {
  const side = (a: [number, number], b: [number, number], c: [number, number]) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  return side(p, q, f.a) !== side(p, q, f.b) && side(f.a, f.b, p) !== side(f.a, f.b, q);
};

export function echoes(p: PlaceSpec, most = 90): Echo[] {
  const { source, listener } = p;
  const direct = Math.hypot(source[0] - listener[0], source[1] - listener[1]);
  const out: Echo[] = [];
  const add = (from: [number, number], path: number, gain: number) => {
    const g = (gain * direct) / path;
    if (g < 0.008 || path - direct < 0.3) return;
    const pan = Math.atan2(from[0] - listener[0], Math.abs(from[1] - listener[1]) + 1) / (Math.PI / 2);
    out.push({ delay: (path - direct) / SOUND, left: g * Math.sqrt((1 - pan) / 2), right: g * Math.sqrt((1 + pan) / 2), from });
  };
  // images of the source in the faces, and images of those
  const walk = (image: [number, number], refl: number, depth: number, last: Face | null) => {
    if (depth >= p.order) return;
    for (const f of p.faces) {
      if (f === last) continue;
      const next = mirror(image, f);
      // heard only if the way from the image to the listener goes through that face
      if (crosses(next, listener, f)) add(next, Math.hypot(next[0] - listener[0], next[1] - listener[1]), refl * f.r);
      walk(next, refl * f.r, depth + 1, f);
    }
  };
  walk(source, 1, 0, null);
  for (const t of p.trunks) {
    const a = Math.hypot(t.x - source[0], t.y - source[1]);
    const b = Math.hypot(t.x - listener[0], t.y - listener[1]);
    // a cylinder spreads what it catches: its share grows with the root of radius over distance
    add([t.x, t.y], a + b, Math.min(0.8, Math.sqrt(t.radius / (2 * b)) * 4) * Math.min(1, (a + b) / (2 * a)));
  }
  return out.sort((a, b) => Math.hypot(b.left, b.right) - Math.hypot(a.left, a.right)).slice(0, most);
}

export class Place {
  private buf: Float64Array;
  private at = 0;
  private taps: { d: number; l: number; r: number; k: number }[] = [];
  private lp = new Float64Array(0);

  constructor(private readonly fs: number) {
    this.buf = new Float64Array(Math.ceil(6 * fs));
  }

  set(p: PlaceSpec): void {
    this.taps = echoes(p)
      .filter((e) => e.delay < 5.9)
      // the air: less of the highs the further it has come
      .map((e) => ({ d: Math.max(1, Math.round(e.delay * this.fs)), l: e.left, r: e.right, k: 1 - Math.exp((-2 * Math.PI * (600 + 9000 * Math.exp(-e.delay * 1.6))) / this.fs) }));
    this.lp = new Float64Array(this.taps.length);
    this.buf.fill(0);
  }

  /** adds the echoes of what is in L and R to them */
  process(L: Float64Array, R: Float64Array, len: number): void {
    const { buf, taps, lp } = this;
    if (!taps.length) return;
    const n = buf.length;
    for (let t = 0; t < len; t++) {
      buf[this.at] = 0.5 * (L[t] + R[t]);
      let l = 0;
      let r = 0;
      for (let i = 0; i < taps.length; i++) {
        const e = taps[i];
        let j = this.at - e.d;
        if (j < 0) j += n;
        let v = lp[i] + e.k * (buf[j] - lp[i]);
        if (v < 1e-20 && v > -1e-20) v = 0;
        lp[i] = v;
        l += e.l * v;
        r += e.r * v;
      }
      L[t] += l;
      R[t] += r;
      this.at = this.at + 1 === n ? 0 : this.at + 1;
    }
  }
}
