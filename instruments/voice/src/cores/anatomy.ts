// The mouth and the throat as a body has them: a jaw on its hinge, a tongue it carries, lips, a larynx that rides up
// and down, a palate that opens to the nose. What the tube is follows from where they are, so no part of it moves alone:
// the jaw dropped takes the tongue and the lower lip with it, the tongue drawn back narrows the throat as it widens the
// mouth, the larynx let down lengthens everything.
//
// The geometry is the Chimera vocal synth's (jamesondh/chimera-vocal-synth, MIT, © 2026 Jameson Hodge: packages/engine/licenses/chimera-vocal-synth.txt;
// anatomy/human.rs and control/articulators.rs), rewritten in TypeScript and cut to what a wordless voice uses: the
// midsagittal section of a man, its walls crossed by a grid of rays, the gap along each made an area (α·d^β). Its
// articulators are critically damped second-order systems, each at a speed of its own. Left out: the curl of the
// tongue's tip, its side channels, the lip under the teeth, and the soft contact of a tongue pressed to the palate
// (nothing here shuts the way with the tongue). Against its table of vowels: packages/engine/test/anatomy.test.ts.
//
// Centimetres, in the head's frame: x forward, y up, the folds at the origin.

/** where each part is */
export const JAW = 0, TBX = 1, TBY = 2, ROOT = 3, LIPS = 4, PROT = 5, WIDE = 6, VELUM = 7, LARYNX = 8;
export const ARTICS = 9;
/** at rest: jaw open 0.6 cm, the tongue's body in the middle, the lips parted, the nose shut off */
export const NEUTRAL: readonly number[] = [0.6, 2.9, 6.85, 0, 0.7, 0.2, 0.5, -0.15, 0];
const MIN = [-0.1, 1, 4.8, -1, -0.4, -0.2, 0, -0.25, -1.6];
const MAX = [2.6, 4.8, 9.2, 1, 2.4, 1.5, 1, 1.4, 1.6];
/** how fast each can follow (Hz): the lips and the tongue faster than the jaw, the larynx slowest */
export const SPEED: readonly number[] = [10, 12, 12, 9, 11, 11, 11, 12, 8];

/** the parts moving: each a mass drawn to its target, critically damped, so it sets off and arrives gently */
export class Articulators {
  readonly x = Float64Array.from(NEUTRAL);
  readonly v = new Float64Array(ARTICS);
  readonly to = Float64Array.from(NEUTRAL);
  /** put there at once, at rest */
  snap(): void {
    for (let i = 0; i < ARTICS; i++) this.x[i] = Math.min(MAX[i], Math.max(MIN[i], this.to[i]));
    this.v.fill(0);
  }
  /** `pace`: against a speaker's speed (1) */
  step(dt: number, pace: number): void {
    for (let i = 0; i < ARTICS; i++) {
      const w = 2 * Math.PI * SPEED[i] * pace;
      const goal = Math.min(MAX[i], Math.max(MIN[i], this.to[i]));
      // (exact for a goal that stands still over the step: no step is too long for it)
      const e = Math.exp(-w * dt);
      const d = this.x[i] - goal;
      const c = this.v[i] + w * d;
      this.x[i] = goal + (d + c * dt) * e;
      this.v[i] = (this.v[i] - w * c * dt) * e;
    }
  }
}

const DEG = Math.PI / 180;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** template to body: the mouth 0.86 as long as drawn */
const px = (x: number) => (x > 0.5 ? 0.5 + (x - 0.5) * 0.86 : x);

function spline(p: number[][], per: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
  }
  out.push(p[p.length - 1]);
  return out;
}
const WALL = spline([[-1, -1.5], [-1.1, 1.5], [-1.2, 3.6], [-1.3, 5.6], [-1.38, 7.5], [-1.33, 8.9], [-1.05, 10.1], [-0.45, 10.9], [0.4, 11.3]], 4);
const PALATE = spline([[1, 9.6], [1.8, 9.92], [2.7, 10.18], [3.6, 10.3], [4.4, 10.25], [5.1, 10.05], [5.7, 9.72], [6.15, 9.36], [6.5, 9.05], [6.78, 8.7], [6.98, 8.3], [7.12, 7.95]].map(([x, y]) => [px(x), y]), 3);
const HINGE = [-2.5, 10.5];
const PNS = [px(1), 9.75];
const TEETH = [px(6.95), 7.75];
const JAW_R = Math.hypot(TEETH[0] - HINGE[0], TEETH[1] - HINGE[1]);
const TONGUE = 2.25;
const ARC = 18;
/** the tube over the folds, to where the throat opens (cm) */
export const COLLAR = 2.4;
const ROWS = 12;
const FAN = 30;
const FRONT = 6;
const RAYS = ROWS + FAN + 1 + FRONT;
const POINTS = 128;

/** the section through the head, and the tube it makes */
export class Throat {
  /** the tube's length (cm, folds to lips), and the lips' opening (cm²) */
  length = 17;
  lipArea = 1;
  /** where the nose branches off (cm from the folds) */
  velumAt = 9;
  /** the outlines, for a drawing: walls outside (the back of the throat, the palate, the lip) and inside (the tongue …) */
  readonly ox = new Float64Array(POINTS);
  readonly oy = new Float64Array(POINTS);
  nOut = 0;
  readonly ix = new Float64Array(POINTS);
  readonly iy = new Float64Array(POINTS);
  nIn = 0;
  private s = new Float64Array(RAYS);
  private a = new Float64Array(RAYS);
  private mx = new Float64Array(RAYS);
  private my = new Float64Array(RAYS);
  private d = new Float64Array(RAYS);
  private kind = new Uint8Array(RAYS);
  private rays = 0;
  private bx = new Float64Array(40);
  private by = new Float64Array(40);
  private jc = 1;
  private js = 0;

  private out(x: number, y: number): void { this.ox[this.nOut] = x; this.oy[this.nOut++] = y; }
  private inn(x: number, y: number): void { this.ix[this.nIn] = x; this.iy[this.nIn++] = y; }
  /** a cubic from a to d (n points) onto the outer (0) or the inner (1) wall */
  private curve(on: number, n: number, first: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): void {
    for (let i = first; i < n; i++) {
      const t = i / (n - 1);
      const u = 1 - t;
      const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      const x = a * ax + b * bx + c * cx + d * dx;
      const y = a * ay + b * by + c * cy + d * dy;
      if (on) this.inn(x, y);
      else this.out(x, y);
    }
  }
  /** a point of the lower jaw, turned about the hinge */
  private jx(x: number, y: number): number { return HINGE[0] + (px(x) - HINGE[0]) * this.jc - (y - HINGE[1]) * this.js; }
  private jy(x: number, y: number): number { return HINGE[1] + (px(x) - HINGE[0]) * this.js + (y - HINGE[1]) * this.jc; }

  /** the outlines for the parts at A */
  private outline(A: ArrayLike<number>): void {
    this.nOut = this.nIn = 0;
    const jaw = A[JAW];
    const lar = A[LARYNX];
    const phi = -clamp(jaw, -0.2, 3) / JAW_R;
    this.jc = Math.cos(phi);
    this.js = Math.sin(phi);
    // ---- the roof: the back wall up to the soft palate, that, the hard palate, the upper lip
    const open = clamp(A[VELUM] / 1.2, 0, 1);
    const va = (194 + 46 * open) * DEG;
    const [cv, sv] = [Math.cos(va), Math.sin(va)];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const sag = Math.sin(t * Math.PI) * (0.3 * open - 0.12);
      const th = 0.48 - 0.2 * t;
      let x = PNS[0] + 2.8 * t * cv - sv * th;
      let y = PNS[1] + 2.8 * t * sv - sag + cv * th;
      const u = t / 0.35;
      if (u < 1) {
        const w = (1 - u) * (1 - u);
        x += (PALATE[0][0] - x) * w;
        y += (PALATE[0][1] - y) * w;
      }
      this.bx[i] = x;
      this.by[i] = y;
    }
    const top = this.by[10] - 0.3;
    for (let i = 0; i < WALL.length; i++) {
      if (WALL[i][1] < top) { this.out(WALL[i][0], WALL[i][1]); continue; }
      if (i > 0) {
        const u = clamp((top - WALL[i - 1][1]) / (WALL[i][1] - WALL[i - 1][1]), 0, 1);
        this.out(WALL[i - 1][0] + u * (WALL[i][0] - WALL[i - 1][0]), top);
      }
      break;
    }
    for (let i = 10; i >= 0; i--) this.out(this.bx[i], this.by[i]);
    for (let i = 1; i < PALATE.length; i++) this.out(PALATE[i][0], PALATE[i][1]);
    const prot = clamp(A[PROT], -0.2, 1.6);
    const mid = 7.85 - 0.3 * jaw;
    const ap = A[LIPS];
    const front = px(8.15 + 0.12 * (1 - A[WIDE])) + prot * 0.95;
    this.edgeU = front - 0.15;
    this.edgeL = front - 0.25;
    const uy = mid + 0.35 * ap;
    const ly = mid - 0.65 * ap;
    const ux = px(7.32);
    this.curve(0, 7, 0, ux, 8.35, ux + 0.3 + prot * 0.4, 8.4, this.edgeU - 0.35, uy + 0.12, this.edgeU, uy);
    // ---- the floor: the epiglottis, the tongue's root, its body, its blade, the teeth, the lower lip
    const bx = px(A[TBX]);
    const by = A[TBY];
    const dx = bx - px(NEUTRAL[TBX]);
    const dy = by - NEUTRAL[TBY];
    const vx = px(0.75) + 0.45 * dx + A[ROOT];
    const vy = 3.3 + 0.3 * dy + 0.55 * lar;
    const ex = 0.35 * (vx - 0.75);
    const ey = 4.5 + 0.8 * lar + 0.15 * dy;
    this.inn(0.3, 2.4 + lar);
    this.inn(ex, ey);
    const tb = 200 * DEG;
    const qx = bx + TONGUE * Math.cos(tb);
    const qy = by + TONGUE * Math.sin(tb);
    const h = Math.hypot(vx - qx, vy - qy) / 3;
    // (the root, from where it first stands over the epiglottis: the pocket between is left out)
    const n0 = this.nIn;
    this.curve(1, 9, 0, vx, vy, vx + 0.08, vy + h, qx - Math.sin(tb) * h, qy + Math.cos(tb) * h, qx, qy);
    // the tip: behind the lower teeth, carried by the jaw and drawn by the body
    const ang = -jaw / 9.84;
    const tx0 = HINGE[0] + 8.95 * Math.cos(ang) + 3.15 * Math.sin(ang) + 0.3 * (A[TBX] - NEUTRAL[TBX]);
    const ty0 = HINGE[1] + 8.95 * Math.sin(ang) - 3.15 * Math.cos(ang) + 0.35 * dy;
    let tx = px(tx0);
    let ty = ty0;
    let dt = Math.hypot(tx - bx, ty - by);
    if (dt < TONGUE * 1.05) {
      tx = bx + ((tx - bx) / dt) * TONGUE * 1.05;
      ty = by + ((ty - by) / dt) * TONGUE * 1.05;
      dt = TONGUE * 1.05;
    }
    let tf = Math.atan2(ty - by, tx - bx) + Math.acos(TONGUE / dt);
    while (tf > tb) tf -= 2 * Math.PI;
    for (let i = 1; i < ARC; i++) {
      const a = tb + ((tf - tb) * i) / (ARC - 1);
      this.inn(bx + TONGUE * Math.cos(a), by + TONGUE * Math.sin(a));
    }
    const yr = ey + 0.05;
    let from = n0;
    while (from < this.nIn - 1 && this.iy[from] <= yr) from++;
    if (from > n0) {
      const u = clamp((yr - this.iy[from - 1]) / Math.max(1e-9, this.iy[from] - this.iy[from - 1]), 0, 1);
      this.ix[from - 1] += u * (this.ix[from] - this.ix[from - 1]);
      this.iy[from - 1] += u * (this.iy[from] - this.iy[from - 1]);
      from--;
      this.ix.copyWithin(n0, from, this.nIn);
      this.iy.copyWithin(n0, from, this.nIn);
      this.nIn -= from - n0;
    }
    const fx = bx + TONGUE * Math.cos(tf);
    const fy = by + TONGUE * Math.sin(tf);
    const bl = Math.hypot(fx - tx, fy - ty) / 2;
    const kx = fx + Math.sin(tf) * bl;
    const ky = fy - Math.cos(tf) * bl + 0.18;
    this.curve(1, 7, 1, fx, fy, fx + (2 / 3) * (kx - fx), fy + (2 / 3) * (ky - fy), tx + (2 / 3) * (kx - tx), ty + (2 / 3) * (ky - ty), tx, ty);
    const [gx, gy] = [this.jx(5.7, 6.15), this.jy(5.7, 6.15)];
    const [wx, wy] = [tx - 0.3, ty - 0.6];
    this.curve(1, 6, 1, tx, ty, tx + (2 / 3) * (wx - tx), ty + (2 / 3) * (wy - ty), gx + (2 / 3) * (wx - gx), gy + (2 / 3) * (wy - gy), gx, gy);
    this.inn(this.jx(6.2, 6.25), this.jy(6.2, 6.25));
    this.inn(this.jx(6.45, 6.55), this.jy(6.45, 6.55));
    this.inn(this.jx(6.72, 7.15), this.jy(6.72, 7.15));
    this.inn(this.jx(6.95, 7.75), this.jy(6.95, 7.75));
    const [lx, lyb] = [this.jx(7.12, 7.45), this.jy(7.12, 7.45)];
    this.inn(lx, lyb);
    this.curve(1, 7, 1, lx, lyb, lx + 0.25 + prot * 0.3, lyb - 0.05, this.edgeL - 0.3, ly - 0.12, this.edgeL, ly);
  }
  private edgeU = 0;
  private edgeL = 0;

  /** one ray from (x, y) along (dx, dy): the air between the inner wall and the outer */
  private ray(x: number, y: number, dx: number, dy: number, reach: number, kind: number): void {
    let to = Infinity;
    const { ox, oy, ix, iy } = this;
    let before = dx * (oy[0] - y) - dy * (ox[0] - x);
    for (let i = 1; i < this.nOut; i++) {
      const s = dx * (oy[i] - y) - dy * (ox[i] - x);
      if (s >= 0 !== before >= 0) {
        const u = before / (before - s);
        const t = (ox[i - 1] + u * (ox[i] - ox[i - 1]) - x) * dx + (oy[i - 1] + u * (oy[i] - oy[i - 1]) - y) * dy;
        if (t >= 0 && t < to && t <= reach) to = t;
      }
      before = s;
    }
    if (to === Infinity) return;
    // (the last of the tissue before the wall: over it is air)
    let from = -2.5;
    before = dx * (iy[0] - y) - dy * (ix[0] - x);
    for (let i = 1; i < this.nIn; i++) {
      const s = dx * (iy[i] - y) - dy * (ix[i] - x);
      if (s >= 0 !== before >= 0) {
        const u = before / (before - s);
        const t = (ix[i - 1] + u * (ix[i] - ix[i - 1]) - x) * dx + (iy[i - 1] + u * (iy[i] - iy[i - 1]) - y) * dy;
        if (t > from && t < to + 1.5) from = t;
      }
      before = s;
    }
    const n = this.rays++;
    const d = Math.max(0, to - from);
    const m = to - 0.5 * d;
    this.mx[n] = x + dx * m;
    this.my[n] = y + dy * m;
    this.d[n] = d;
    this.kind[n] = kind;
  }

  /** the tube for the parts at A */
  shape(A: ArrayLike<number>): void {
    this.outline(A);
    this.rays = 0;
    const y0 = A[LARYNX] + COLLAR;
    const cy = 6.95;
    for (let i = 0; i < ROWS; i++) this.ray(4.6, y0 + 0.12 + ((cy - y0 - 0.12) * i) / ROWS, -1, 0, 9, 1);
    let split = 0;
    for (let i = 0; i <= FAN; i++) {
      const t = i / FAN;
      const a = (180 - 144 * t) * DEG;
      const w = t < 0.45 ? 0 : (t - 0.45) / 0.55;
      const e = w * w * (3 - 2 * w);
      if (!split && a <= 150.01 * DEG) split = this.rays;
      this.ray(px(2.6) + (px(5) - px(2.6)) * e, 6.95 - 0.1 * e, Math.cos(a), Math.sin(a), 8, split ? 2 : 1);
    }
    const tooth = PALATE[PALATE.length - 1][0];
    const edge = Math.min(this.edgeU, this.edgeL);
    const x1 = Math.max(tooth + 0.33, edge - 0.04);
    for (let i = 0; i < FRONT; i++) this.ray(tooth + 0.03 + ((x1 - tooth - 0.03) * i) / (FRONT - 1), 4, 0, 1, 8, 3);
    const { mx, my, d, a, s, kind } = this;
    const wide = 1.1 + 3.5 * clamp(A[WIDE], 0, 1);
    for (let i = 0; i < this.rays; i++) {
      if (kind[i] === 1) a[i] = 2 * Math.pow(d[i], 1.4);
      else if (kind[i] === 2) a[i] = 2.6 * Math.pow(d[i], 1.4);
      else {
        const back = Math.max(0, edge - mx[i]);
        if (mx[i] >= tooth) d[i] = Math.min(d[i], Math.max(0, A[LIPS] + (back * back) / 1.2));
        const u = clamp((mx[i] - tooth) / 0.45, 0, 1);
        a[i] = 2 * Math.pow(d[i], 1.4) * (1 - u) + (Math.PI / 4) * d[i] * wide * u;
      }
    }
    for (let i = 1; i < this.rays - 1; i++) a[i] = Math.min(a[i], 1.35 * Math.max(a[i - 1], a[i + 1]));
    s[0] = COLLAR;
    for (let i = 1; i < this.rays; i++) s[i] = s[i - 1] + Math.hypot(mx[i] - mx[i - 1], my[i] - my[i - 1]);
    this.length = s[this.rays - 1];
    this.lipArea = a[this.rays - 1];
    this.velumAt = s[split || ROWS];
  }

  /** the areas (cm²) of n sections dx long from the folds up, for a body `size` times a man's; `collar`: the area of
   *  the tube over the folds, and `up` how far it reaches before the throat opens (cm) */
  sections(out: Float64Array, dx: number, size: number, collar: number, up = COLLAR): void {
    const { s, a } = this;
    const k2 = size * size;
    const last = this.rays - 1;
    let g = 0;
    for (let i = 0; i < out.length; i++) {
      // (the mean of what holds the air back: a narrow place counts for all of itself)
      let inv = 0;
      for (let q = 0; q < 4; q++) {
        const x = ((i + (q + 0.5) / 4) * dx) / size;
        let v: number;
        if (x < COLLAR) v = a[0];
        else if (x >= s[last]) v = a[last];
        else {
          while (g < last - 1 && s[g + 1] < x) g++;
          v = a[g] + ((a[g + 1] - a[g]) * (x - s[g])) / Math.max(1e-9, s[g + 1] - s[g]);
        }
        if (x < up) v = collar + (v - collar) * smooth(up - 0.5, up, x);
        inv += 1 / Math.max(v, 2e-3);
      }
      out[i] = (4 * k2) / inv;
    }
  }
}

/** the tube's resonances (Hz) by a lossless chain, shut at the folds and open at the lips (their own end correction
 *  added): areas (cm²) of sections dx cm long, and what is left of the last one's length */
export function resonances(a: ArrayLike<number>, dx: number, rest: number, want: number, c = 35300): number[] {
  const found: number[] = [];
  let last = 1;
  const end = rest + 0.8 * Math.sqrt(a[a.length - 1] / Math.PI);
  for (let f = 120; f < 5000 && found.length < want; f += 10) {
    const w = (2 * Math.PI * f) / c;
    let p = 1;
    let u = 0;
    for (let i = 0; i <= a.length; i++) {
      const A = a[Math.min(i, a.length - 1)];
      const th = w * (i < a.length ? dx : end);
      const [co, si] = [Math.cos(th), Math.sin(th)];
      const q = co * p - (si / A) * u;
      u = co * u + si * A * p;
      p = q;
    }
    if (f > 120 && p * last < 0) found.push(f - (10 * p) / (p - last));
    last = p;
  }
  return found;
}
