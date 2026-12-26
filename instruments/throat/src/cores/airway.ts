// The air: lungs, windpipe, the vocal folds, the small room over them, the false folds, the throat and mouth, the nose,
// and whatever else a body has (a sac at the side of the throat). Pressure waves run both ways through chains of short
// tubes (Kelly & Lochbaum 1962), a step each a step of time; at each pair of folds the flow is Bernoulli's through the gap,
// solved against the waves standing on both sides (Titze, JASA 123, 2008), so the tube pushes back on the folds: a
// vowel pulls the pitch, a shut mouth stops the voice, and nobody wrote that in. Centimetres, grams, seconds.

import { Folds } from './folds.ts';

export const C = 35300;
const RHO = 0.00114;
const RC = RHO * C;
/** the pressure lost in a gap against Bernoulli's */
const KT = 1.25;
const TRACHEA = 17, TRACHEA_AREA = 2.4;
/** between the vocal folds and the false ones (cm, cm²) */
const VENTRICLE = 1.1, VENTRICLE_AREA = 1.6;
/** the nose from the soft palate out (cm), its areas (cm²): narrow at the nostrils */
const NOSE = 11;
const NOSE_AREAS = [1.2, 2, 3.2, 4.2, 4.6, 4.2, 3.4, 2.4, 1.5, 0.9];
export const MOST = 160;

/** noise: the same for the same seed */
class Noise {
  constructor(private s: number) {}
  next(): number {
    this.s = (Math.imul(this.s, 1664525) + 1013904223) | 0;
    return this.s / 2147483648;
  }
}

/** a mouth or a nostril in the open: a small piston (Flanagan 1972). What is not let out comes back */
class Opening {
  private b0 = 0;
  private b1 = 0;
  private a1 = 0;
  private x = 0;
  private y = 0;
  set(area: number, rate: number): void {
    const R = 1.441, k = (2 * rate * 8 * Math.sqrt(Math.max(area, 1e-3) / Math.PI)) / (3 * Math.PI * C);
    const n = R * k + R + k;
    this.b0 = (R * k - R - k) / n;
    this.b1 = (k - R - R * k) / n;
    this.a1 = (R - k - R * k) / n;
  }
  back(p: number): number {
    const y = this.b0 * p + this.b1 * this.x - this.a1 * this.y;
    this.x = p;
    return (this.y = y);
  }
  still(): void {
    this.x = this.y = 0;
  }
}

export class Airway {
  readonly folds = new Folds();
  /** the false folds. `held`: drawn over the air at all */
  readonly false = new Folds();
  held = false;
  /** the lungs' pressure (dyn/cm²) */
  lungs = 0;
  /** a gap behind the folds that never closes (cm²), and how loud the air is in a narrow place (1 as it is) */
  chink = 0;
  hiss = 1;
  /** what the mouth's sections lose a step, against a hard dry tube's (1) */
  loss = 1;
  /** the flow through the folds (cm³/s), the pressures under and over them */
  flow = 0;
  under = 0;
  over = 0;

  private readonly dt: number;
  private readonly nt: number;
  private readonly nv: number;
  private readonly nn: number;
  // windpipe, ventricle, mouth, nose: waves up and down
  private readonly tU: Float64Array;
  private readonly tD: Float64Array;
  private readonly vU: Float64Array;
  private readonly vD: Float64Array;
  private readonly U = new Float64Array(MOST + 1);
  private readonly D = new Float64Array(MOST + 1);
  private readonly nU: Float64Array;
  private readonly nD: Float64Array;
  private readonly nk: Float64Array;
  private readonly nArea: Float64Array;
  /** the mouth: how many sections, their areas now and a step's change, the losses, the reflections */
  n = 0;
  readonly area = new Float64Array(MOST);
  private readonly slope = new Float64Array(MOST);
  private readonly g = new Float64Array(MOST);
  private readonly k = new Float64Array(MOST + 1);
  /** what of the length is left over the last section: a delay before the lips (sections) */
  private rest = 0.5;
  private late = 0;
  private late2 = 0;
  private readonly lips = new Opening();
  private readonly nostrils = new Opening();
  /** the soft palate: where, and its port (cm²) */
  private noseAt = 20;
  private port = 0;
  private noseOn = false;
  /** a sac beside the throat: where, its neck (acoustic mass, loss) and its room (compliance) */
  private sacAt = -1;
  private sacM = 1;
  private sacR = 1;
  private sacC = 1;
  private sacU = 0;
  private sacP = 0;
  private uLips = 0;
  private uNose = 0;
  private n1 = 0;
  private n2 = 0;
  private narrow = 0;
  private narrowArea = 1;
  private readonly noise: Noise;
  // the pitch as it is beaten
  private since = 0;
  // the false folds' widest opening in each period of the pitch expected, counted twice, half a period apart
  private long = 200;
  private readonly count = [0, 0];
  private readonly wide = [0, 0];
  private readonly before = [0, 0];
  private readonly sign = [1, 1];
  private readonly turns = [0, 0];
  private open = false;
  private smooth = 0.01;
  private l1 = 0;
  private l2 = 0;
  private mean = 0;
  private swing = 0;
  private last = 0;
  private pair = 0;
  private period = 0;
  private steady = 0;

  constructor(readonly rate: number, seed: number) {
    this.dt = 1 / rate;
    const dx = C / rate;
    this.nt = Math.round(TRACHEA / dx);
    this.nv = Math.max(2, Math.round(VENTRICLE / dx));
    this.nn = Math.round(NOSE / dx);
    this.tU = new Float64Array(this.nt);
    this.tD = new Float64Array(this.nt);
    this.vU = new Float64Array(this.nv);
    this.vD = new Float64Array(this.nv);
    this.nU = new Float64Array(this.nn);
    this.nD = new Float64Array(this.nn);
    this.nk = new Float64Array(this.nn);
    this.nArea = Float64Array.from({ length: this.nn }, (_, i) => {
      const x = (i / (this.nn - 1)) * (NOSE_AREAS.length - 1), j = Math.min(NOSE_AREAS.length - 2, Math.floor(x));
      return NOSE_AREAS[j] + (x - j) * (NOSE_AREAS[j + 1] - NOSE_AREAS[j]);
    });
    for (let i = 1; i < this.nn; i++) this.nk[i] = (this.nArea[i - 1] - this.nArea[i]) / (this.nArea[i - 1] + this.nArea[i]);
    this.nostrils.set(this.nArea[this.nn - 1], rate);
    this.noise = new Noise(seed * 7919 + 12345);
  }

  /** The tube to be, reached over the next `steps`: its length (cm), its areas by `fill`, the soft palate's place (cm) and
   *  port, a sac's place (cm; under 0 none), neck (cm², cm) and room (cm³) */
  shape(length: number, fill: (out: Float64Array, dx: number, n: number) => void, velumAt: number, port: number, sac: { at: number; neck: number; long: number; room: number } | null, steps: number): void {
    const dx = C / this.rate, want = length / dx;
    if (this.n === 0 || want - this.n < 0.2 || want - this.n > 1.5) this.resize(Math.min(MOST - 1, Math.max(12, Math.round(want - 0.8))));
    this.rest = Math.min(1.9, Math.max(0, want - this.n));
    const { n, area, slope } = this;
    fill(this.target, dx, n);
    for (let i = 0; i < n; i++) {
      const to = Math.max(1e-3, this.target[i]);
      if (!(area[i] > 0)) area[i] = to;
      slope[i] = (to - area[i]) / steps;
    }
    this.noseAt = Math.min(n - 2, Math.max(2, Math.round(velumAt / dx)));
    this.port = port > 1e-3 ? port : 0;
    if (this.port) this.noseOn = true;
    this.sacAt = sac ? Math.min(n - 2, Math.max(1, Math.round(sac.at / dx))) : -1;
    if (sac) {
      this.sacM = (RHO * (sac.long + 0.8 * Math.sqrt(sac.neck))) / sac.neck;
      this.sacC = sac.room / (RHO * C * C);
      this.sacR = 0.12 * Math.sqrt(this.sacM / this.sacC);
    }
  }
  private readonly target = new Float64Array(MOST);
  /** the mouth in another number of sections: its waves drawn out to them, so that nothing is heard */
  private resize(n: number): void {
    const was = this.n;
    this.n = n;
    if (!was) return;
    for (const a of [this.U, this.D, this.area]) {
      const old = a.slice(0, was);
      for (let i = 0; i < n; i++) {
        const x = (i * (was - 1)) / (n - 1), j = Math.min(was - 2, Math.floor(x));
        a[i] = old[j] + (x - j) * (old[j + 1] - old[j]);
      }
    }
    this.slope.fill(0);
  }
  /** the areas moved on by `steps`, and the scattering for them */
  tighten(steps: number): void {
    const { n, area, slope, k, g } = this;
    let least = 1e9;
    for (let i = 0; i < n; i++) {
      area[i] += slope[i] * steps;
      g[i] = 1 - (0.0045 * this.loss * 48000 * 2) / this.rate / Math.sqrt(Math.max(0.05, area[i]));
      if (i > n * 0.35 && area[i] < least) {
        least = area[i];
        this.narrow = i;
      }
    }
    this.narrowArea = least;
    for (let i = 1; i < n; i++) k[i] = (area[i - 1] - area[i]) / (area[i - 1] + area[i]);
    this.lips.set(area[n - 1], this.rate);
  }

  /** the flow from under a gap to over it: the waves that arrive there, the areas of the tubes, the gap */
  private through(a: number, b: number, As: number, Ae: number, gap: number): number {
    const d = 2 * (a - b);
    if (gap < 1e-5) return 0;
    const z = RC * (1 / As + 1 / Ae), q = (0.5 * KT * RHO) / (gap * gap);
    const u = (Math.sqrt(z * z + 4 * q * Math.abs(d)) - z) / (2 * q);
    return d < 0 ? -u : u;
  }
  /** the pressures on a pair's lower and upper mass, and the pair moved on by them */
  private beat(f: Folds, under: number, over: number): void {
    let p1: number, p2: number;
    if (f.a1 <= 0) {
      p1 = under;
      p2 = f.a2 > 0 ? over : 0;
    } else if (f.a2 <= 0) p1 = p2 = under;
    else {
      // (narrowing upward the air fills the gap; widening, it leaves the wall at the narrowest place)
      const q = Math.min(1, f.a2 / f.a1);
      p1 = under - (under - over) * q * q;
      p2 = over;
    }
    f.step(this.dt, p1, p2);
  }

  /** one step: the pressure a hand's breadth before the face */
  step(): number {
    const { tU, tD, vU, vD, U, D, nt, nv, n } = this;
    // ---- the vocal folds
    const a = tU[nt - 1], b = vD[0], f = this.folds;
    const gap = Math.min(f.a1, f.a2) + this.chink;
    let u = this.through(a, b, TRACHEA_AREA, VENTRICLE_AREA, gap);
    // turbulence past a critical flow for the gap's length (Reynolds): in the flow, and in its band
    const re = (2 * Math.abs(u)) / (f.L * 0.15);
    const w = this.noise.next();
    this.n1 += 0.35 * (w - this.n1);
    if (re > 1200) u += this.n1 * this.hiss * Math.min(0.5 * Math.abs(u), 4e-6 * (re * re - 1.44e6));
    this.flow = u;
    const ps = (this.under = 2 * a - (RC / TRACHEA_AREA) * u), pv = (this.over = 2 * b + (RC / VENTRICLE_AREA) * u);
    const down = a - (RC / TRACHEA_AREA) * u, up = b + (RC / VENTRICLE_AREA) * u;
    this.beat(f, ps, pv);
    this.listen(Math.min(f.a1, f.a2));
    // ---- the false folds, or only the way past them
    const c = vU[nv - 1], d = D[0];
    let w1: number, w2: number;
    if (this.held) {
      const h = this.false, m = this.through(c, d, VENTRICLE_AREA, this.area[0], Math.min(h.a1, h.a2) + 0.004);
      w1 = c - (RC / VENTRICLE_AREA) * m;
      w2 = d + (RC / this.area[0]) * m;
      this.beat(h, c + w1, d + w2);
      this.halves(h.a1);
    } else {
      const r = (VENTRICLE_AREA - this.area[0]) / (VENTRICLE_AREA + this.area[0]);
      w1 = r * c + (1 - r) * d;
      w2 = (1 + r) * c - r * d;
    }
    // ---- the windpipe and the lungs under it
    for (let i = nt - 1; i > 0; i--) tU[i] = 0.9985 * tU[i - 1];
    tU[0] = 0.75 * this.lungs - 0.5 * tD[0];
    for (let i = 0; i < nt - 1; i++) tD[i] = 0.9985 * tD[i + 1];
    tD[nt - 1] = down;
    for (let i = nv - 1; i > 0; i--) vU[i] = vU[i - 1];
    vU[0] = up;
    for (let i = 0; i < nv - 1; i++) vD[i] = vD[i + 1];
    vD[nv - 1] = w1;
    // ---- the mouth
    const { k, g } = this;
    const end = U[n - 1];
    const lip = this.rest <= 1 ? end + this.rest * (this.late - end) : this.late + (this.rest - 1) * (this.late2 - this.late);
    this.late2 = this.late;
    this.late = end;
    const ref = this.lips.back(lip);
    let prev = U[0];
    const j = this.noseAt, sac = this.sacAt;
    U[0] = g[0] * w2;
    let p3 = 0, side = 0;
    if (this.noseOn) {
      const A = this.area[j - 1], B = this.area[j], N = this.port;
      p3 = (2 * (A * (j === 1 ? prev : U[j - 1]) + B * D[j] + N * this.nD[0])) / (A + B + N);
    }
    if (sac > 0) side = (this.sacU * RC) / (this.area[sac - 1] + this.area[sac]);
    // turbulence at the mouth's narrowest place, let in just past it
    let puff = 0;
    if (this.narrowArea < 0.35) {
      const r = (2 * Math.abs(this.uLips)) / (Math.sqrt(this.narrowArea) * 0.15);
      this.n2 += 0.7 * (this.noise.next() - this.n2);
      if (r > 1700) puff = this.n2 * this.hiss * Math.min(3000, 6e-4 * (r * r - 2.89e6));
    }
    const q = Math.min(n - 1, this.narrow + 2);
    for (let i = 1; i < n; i++) {
      const p = prev, m = D[i];
      prev = U[i];
      let r: number, l: number;
      if (i === j && this.noseOn) {
        r = p3 - m;
        l = p3 - p;
      } else {
        const s = k[i] * (p - m);
        r = p + s;
        l = m + s;
      }
      if (i === sac) {
        r -= side;
        l -= side;
        // the neck's air is a mass between the throat and the sac's spring
        this.sacU += (this.dt * (r + m - this.sacP - this.sacR * this.sacU)) / this.sacM;
        this.sacP += (this.dt * this.sacU) / this.sacC;
      }
      if (i === q) r += puff;
      U[i] = g[i] * r;
      D[i - 1] = g[i - 1] * l;
    }
    D[n - 1] = g[n - 1] * ref;
    let out = this.leave(this.area[n - 1], lip, ref);
    // ---- the nose
    if (this.noseOn) out += this.nose(p3);
    return out;
  }
  private leave(area: number, there: number, back: number): number {
    const u = (area / RC) * (there - back), du = u - this.uLips;
    this.uLips = u;
    return (du * this.rate * RHO) / (4 * Math.PI * 30);
  }
  private nose(p3: number): number {
    const { nU, nD, nk, nn } = this;
    const end = nU[nn - 1], ref = this.nostrils.back(end);
    let prev = nU[0], most = 0;
    // (the port shut: what is in the nose rings out against a wall)
    const into = this.port ? p3 - nD[0] : nD[0];
    nU[0] = 0.994 * into;
    for (let i = 1; i < nn; i++) {
      const p = prev, m = nD[i], s = nk[i] * (p - m);
      prev = nU[i];
      nU[i] = 0.994 * (p + s);
      nD[i - 1] = 0.994 * (m + s);
      most += Math.abs(p);
    }
    nD[nn - 1] = 0.994 * ref;
    if (!this.port && most < 1e-3) {
      this.noseOn = false;
      nU.fill(0);
      nD.fill(0);
    }
    const u = (this.nArea[nn - 1] / RC) * (end - ref), du = u - this.uNose;
    this.uNose = u;
    return (du * this.rate * RHO) / (4 * Math.PI * 30);
  }

  /** the time from one opening of the folds to the next: their area smoothed at about the pitch expected, so that a
   *  double knock within a period is not counted */
  private listen(open: number): void {
    const k = this.smooth;
    this.l1 += k * (open - this.l1);
    this.l2 += k * (this.l1 - this.l2);
    this.mean += 0.15 * k * (this.l2 - this.mean);
    const y = this.l2 - this.mean, a = y < 0 ? -y : y;
    this.swing = a > this.swing ? a : this.swing * (1 - 0.1 * k);
    this.since++;
    if (!this.open && y > 0.3 * this.swing && this.swing > 1e-5) {
      // (the mean of two in turn: over beating false folds a long period and a short one take turns)
      const t = (this.since + this.last) / 2;
      this.steady = Math.abs(t - this.pair) < 0.12 * t ? this.steady + 1 : 0;
      this.period = this.steady > 2 ? this.period + 0.3 * (t - this.period) : t;
      this.pair = t;
      this.last = this.since;
      this.since = 0;
      this.open = true;
    } else if (y < -0.3 * this.swing) this.open = false;
  }
  /** the pitch to listen about (Hz) */
  expect(f: number): void {
    this.smooth = 1 - Math.exp((-2 * Math.PI * f) / this.rate);
    this.long = this.rate / f;
  }
  private halves(a: number): void {
    const { count, wide, before, sign, turns } = this;
    for (let i = 0; i < 2; i++) {
      if (a > wide[i]) wide[i] = a;
      if (++count[i] < this.long) continue;
      // (the other window begins half way through this one)
      count[i] -= this.long;
      if (!i) count[1] = count[0] + this.long / 2;
      sign[i] = -sign[i];
      turns[i] += 0.12 * ((sign[i] * (wide[i] - before[i])) / (wide[i] + before[i] + 1e-6) - turns[i]);
      before[i] = wide[i];
      wide[i] = 0;
    }
  }
  /** how unlike each beat of the false folds is to the last, in turn: near 0, all alike … over 0.02, the voice has fallen
   *  an octave */
  get fallen(): number {
    return Math.max(Math.abs(this.turns[0]), Math.abs(this.turns[1]));
  }
  /** the rate the vocal folds beat at (Hz; 0: not evenly, or not at all) */
  heard(): number {
    return this.steady > 2 && this.since < 2.5 * this.period ? this.rate / this.period : 0;
  }
  still(): void {
    for (const a of [this.tU, this.tD, this.vU, this.vD, this.U, this.D, this.nU, this.nD]) a.fill(0);
    this.folds.still();
    this.false.still();
    this.lips.still();
    this.nostrils.still();
    this.lungs = this.late = this.late2 = this.uLips = this.uNose = this.sacU = this.sacP = this.flow = this.steady = this.since = this.l1 = this.l2 = this.mean = this.swing = 0;
    this.n1 = this.n2 = 0;
    this.noseOn = false;
  }
}
