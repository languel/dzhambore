// The studio's small parts: filters, delays, an oversampled saturator, a compressor. Everything is allocated when it is
// made; nothing allocates while it runs.

export const db = (x: number): number => Math.pow(10, x / 20);
export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

/** a small deterministic noise source (xorshift32), 0 … 1: the same settings render the same samples */
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = (seed * 2654435761) >>> 0 || 1;
  }
  next(): number {
    let s = this.s;
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    this.s = s >>> 0;
    return this.s / 4294967296;
  }
}

/** a second-order section over a stereo pair, transposed direct form II; the RBJ cookbook's designs */
export class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private l1 = 0;
  private l2 = 0;
  private r1 = 0;
  private r2 = 0;
  /** false while the section is flat: skipped */
  on = false;
  constructor(private fs: number) {}
  private norm(b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): void {
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
    this.on = true;
  }
  highpass(f: number, q = 0.7071): this {
    if (f <= 5) return this.flat();
    const w = (2 * Math.PI * Math.min(f, 0.45 * this.fs)) / this.fs, c = Math.cos(w), a = Math.sin(w) / (2 * q);
    this.norm((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + a, -2 * c, 1 - a);
    return this;
  }
  lowpass(f: number, q = 0.7071): this {
    if (f >= 0.45 * this.fs) return this.flat();
    const w = (2 * Math.PI * f) / this.fs, c = Math.cos(w), a = Math.sin(w) / (2 * q);
    this.norm((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + a, -2 * c, 1 - a);
    return this;
  }
  peak(f: number, g: number, q: number): this {
    if (Math.abs(g) < 0.05) return this.flat();
    const A = Math.pow(10, g / 40), w = (2 * Math.PI * Math.min(f, 0.45 * this.fs)) / this.fs, c = Math.cos(w), a = Math.sin(w) / (2 * q);
    this.norm(1 + a * A, -2 * c, 1 - a * A, 1 + a / A, -2 * c, 1 - a / A);
    return this;
  }
  shelf(high: boolean, f: number, g: number, s = 0.7): this {
    if (Math.abs(g) < 0.05) return this.flat();
    const A = Math.pow(10, g / 40), w = (2 * Math.PI * Math.min(f, 0.45 * this.fs)) / this.fs, c = Math.cos(w);
    const al = (Math.sin(w) / 2) * Math.sqrt((A + 1 / A) * (1 / s - 1) + 2), k = 2 * Math.sqrt(A) * al, d = high ? -1 : 1;
    this.norm(A * (A + 1 - d * (A - 1) * c + k), 2 * d * A * (A - 1 - d * (A + 1) * c), A * (A + 1 - d * (A - 1) * c - k), A + 1 + d * (A - 1) * c + k, -2 * d * (A - 1 + d * (A + 1) * c), A + 1 + d * (A - 1) * c - k);
    return this;
  }
  flat(): this {
    this.on = false;
    return this;
  }
  run(L: Float64Array, R: Float64Array, n: number): void {
    if (!this.on) return;
    const { b0, b1, b2, a1, a2 } = this;
    let { l1, l2, r1, r2 } = this;
    for (let i = 0; i < n; i++) {
      const x = L[i], y = b0 * x + l1;
      l1 = b1 * x - a1 * y + l2;
      l2 = b2 * x - a2 * y;
      L[i] = y;
      const u = R[i], v = b0 * u + r1;
      r1 = b1 * u - a1 * v + r2;
      r2 = b2 * u - a2 * v;
      R[i] = v;
    }
    this.l1 = Math.abs(l1) < 1e-20 ? 0 : l1;
    this.l2 = Math.abs(l2) < 1e-20 ? 0 : l2;
    this.r1 = Math.abs(r1) < 1e-20 ? 0 : r1;
    this.r2 = Math.abs(r2) < 1e-20 ? 0 : r2;
  }
  reset(): void {
    this.l1 = this.l2 = this.r1 = this.r2 = 0;
  }
}

/** a ring buffer read between samples by a cubic (Catmull–Rom): a moving tap keeps its top octave, where the linear
 *  read the old rooms used takes 3 dB off 11 kHz on every pass */
export class Ring {
  readonly buf: Float64Array;
  readonly mask: number;
  w = 0;
  constructor(min: number) {
    let n = 16;
    while (n < min + 8) n <<= 1;
    this.buf = new Float64Array(n);
    this.mask = n - 1;
  }
  push(x: number): void {
    this.w = (this.w + 1) & this.mask;
    this.buf[this.w] = x;
  }
  /** the sample `d` (≥ 1) before the last one pushed */
  read(d: number): number {
    const b = this.buf, m = this.mask, i = Math.floor(d), f = d - i, p = this.w - i;
    const y0 = b[(p + 1) & m], y1 = b[p & m], y2 = b[(p - 1) & m], y3 = b[(p - 2) & m];
    const c1 = 0.5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3, c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * f + c2) * f + c1) * f + y1;
  }
  tap(i: number): number {
    return this.buf[(this.w - i) & this.mask];
  }
  reset(): void {
    this.buf.fill(0);
  }
}

// ---------------------------------------------------------------- saturation

/** a 31-tap half-band low-pass (Kaiser, β 5): every other tap is nothing but the centre */
const HALF = (() => {
  const M = 15, out: number[] = [];
  const i0 = (x: number) => { let s = 1, t = 1; for (let k = 1; k < 24; k++) { t *= (x / (2 * k)) ** 2; s += t; } return s; };
  for (let k = 1; k <= M; k += 2) out.push((Math.sin((Math.PI * k) / 2) / (Math.PI * k)) * (i0(5 * Math.sqrt(1 - (k / (M + 1)) ** 2)) / i0(5)));
  const s = 0.5 + 2 * out.reduce((a, b) => a + b, 0);
  return out.map((x) => x / s);
})();
const HN = HALF.length;

/** tape or a transformer, at twice the rate so that what it adds over the band is not folded back: `drive` pushes
 *  into the curve, `bias` makes it lopsided (even harmonics, a valve's warmth), and `mix` is how much of it is heard.
 *  The dry path goes through the same filters, so the two never comb. */
export class Saturator {
  private up = [new Float64Array(64), new Float64Array(64)];
  private dn = [new Float64Array(64), new Float64Array(64)];
  private iu = 0;
  private id = 0;
  private hp = new Float64Array(2);
  private hx = new Float64Array(2);
  drive = 1;
  bias = 0;
  mix = 0;
  /** how loud the added harmonics are against the input at unity (the curve's gain given back) */
  private shape(x: number): number {
    const d = this.drive, b = this.bias, t = Math.tanh(b);
    return (Math.tanh(d * x + b) - t) / (d * (1 - t * t));
  }
  run(L: Float64Array, R: Float64Array, n: number): void {
    if (this.mix <= 0) return;
    const m = this.mix;
    for (let i = 0; i < n; i++) {
      this.iu = (this.iu + 1) & 31;
      for (let c = 0; c < 2; c++) {
        const X = c ? R : L, u = this.up[c], d = this.dn[c];
        u[this.iu] = u[this.iu + 32] = X[i];
        // the two samples at twice the rate: the input itself (delayed) and the one between
        const p = this.iu + 32;
        let mid = 0;
        for (let k = 0; k < HN; k++) mid += HALF[k] * (u[p - (HN - 1 - k)] + u[p - (HN + k)]);
        const a = u[p - HN], b = 2 * mid;
        // (`b` stands half a sample after u[p − HN], before u[p − HN + 1])
        const ya = a + m * (this.shape(a) - a), yb = b + m * (this.shape(b) - b);
        const q = (this.id + 1) & 63;
        // down again: even phase is the centre tap, odd the half-band's arms
        d[q & 31] = d[(q & 31) + 32] = yb;
        const s = (q & 31) + 32;
        let o = 0;
        for (let k = 0; k < HN; k++) o += HALF[k] * (d[s - (HN - 1 - k)] + d[s - (HN + k)]);
        const e = this.even(c, ya);
        const y = 0.5 * e + o;
        // the lopsided curve's standing offset taken out (5 Hz)
        const h = y - this.hx[c] + 0.9993 * this.hp[c];
        this.hx[c] = y;
        this.hp[c] = Math.abs(h) < 1e-20 ? 0 : h;
        X[i] = h;
      }
      this.id = (this.id + 1) & 63;
    }
  }
  private ev = [new Float64Array(HN), new Float64Array(HN)];
  private ie = [0, 0];
  private even(c: number, x: number): number {
    const b = this.ev[c], i = this.ie[c];
    // the centre tap: HN − 1 samples back, so it lies between the arms either side of it
    const y = b[(i + 1) % HN];
    b[i] = x;
    this.ie[c] = (i + 1) % HN;
    return y;
  }
}

// ---------------------------------------------------------------- dynamics

/** a stereo-linked compressor in decibels: soft knee, a sidechain that does not hear the low end, a wet share for
 *  pressing in parallel */
export class Compressor {
  thr = -20;
  ratio = 2;
  knee = 8;
  makeup = 0;
  mix = 1;
  private at = 0;
  private rt = 0;
  private g = 0;
  private lp = [0, 0];
  private hpK: number;
  /** the most it has taken off since read (dB) */
  gr = 0;
  constructor(private fs: number, sideHz = 90) {
    this.hpK = 1 - Math.exp((-2 * Math.PI * sideHz) / fs);
    this.times(10, 120);
  }
  times(attackMs: number, releaseMs: number): void {
    this.at = 1 - Math.exp(-1 / (0.001 * attackMs * this.fs));
    this.rt = 1 - Math.exp(-1 / (0.001 * releaseMs * this.fs));
  }
  run(L: Float64Array, R: Float64Array, n: number): void {
    if (this.ratio <= 1 || this.mix <= 0) return;
    const { thr, knee, at, rt, hpK, mix } = this, s = 1 - 1 / this.ratio, mk = db(this.makeup);
    let g = this.g, a = this.lp[0], b = this.lp[1], most = 0;
    for (let i = 0; i < n; i++) {
      a += hpK * (L[i] - a);
      b += hpK * (R[i] - b);
      const p = Math.max(Math.abs(L[i] - a), Math.abs(R[i] - b));
      const x = p > 1e-6 ? 8.685889638 * Math.log(p) : -120;
      const o = x - thr;
      const want = o <= -knee / 2 ? 0 : o >= knee / 2 ? s * o : (s * (o + knee / 2) * (o + knee / 2)) / (2 * knee);
      g += (want - g) * (want > g ? at : rt);
      if (g > most) most = g;
      const k = 1 - mix + mix * Math.exp(-0.1151292546 * g) * mk;
      L[i] *= k;
      R[i] *= k;
    }
    this.g = g < 1e-9 ? 0 : g;
    this.lp[0] = Math.abs(a) < 1e-20 ? 0 : a;
    this.lp[1] = Math.abs(b) < 1e-20 ? 0 : b;
    if (most > this.gr) this.gr = most;
  }
}
