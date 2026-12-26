// The mastering chain: tone, glue, tape, an exciter, width (the bass kept in the middle), a slow hand on the loudness,
// and a limiter that looks ahead and reads the peaks between the samples.

import { Biquad, clamp, Compressor, db, Saturator } from './dsp.ts';
import type { Master as MasterState } from './state.ts';

/** a true-peak limiter: the gain each peak needs is known 3 ms before it, held, and smoothed over those 3 ms, so it
 *  is there when the peak is and never steps. Peaks between samples are read at four times the rate (BS.1770-4). */
export class Limiter {
  private A: number;
  private dl: Float64Array;
  private dr: Float64Array;
  private need: Float64Array;
  private i = 0;
  private g = 1;
  private sum: number;
  private box: Float64Array;
  private rel: number;
  private hl = new Float64Array(32);
  private hr = new Float64Array(32);
  private h = 0;
  /** monotone queue for the running minimum over the look-ahead */
  private qv: Float64Array;
  private qi: Float64Array;
  private q0 = 0;
  private q1 = 0;
  private t = 0;
  gr = 0;
  ceiling = db(-1);
  static KER: Float64Array[] = [0.25, 0.5, 0.75].map((f) => {
    const k = Float64Array.from({ length: 16 }, (_, j) => {
      const x = j - 7 - f, w = Math.cos((Math.PI * x) / 17) ** 2;
      return (w * Math.sin(Math.PI * x)) / (Math.PI * x);
    });
    const s = k.reduce((a, b) => a + b, 0);
    return k.map((x) => x / s);
  });
  constructor(fs: number) {
    const A = (this.A = Math.round(0.003 * fs));
    this.dl = new Float64Array(A + 9);
    this.dr = new Float64Array(A + 9);
    this.need = new Float64Array(A);
    this.box = new Float64Array(A).fill(1);
    this.sum = A;
    this.rel = 1 - Math.exp(-1 / (0.09 * fs));
    this.qv = new Float64Array(A + 2);
    this.qi = new Float64Array(A + 2);
  }
  private tp(h: Float64Array, p: number): number {
    let m = Math.abs(h[p + 7]);
    if (m < 0.35 * this.ceiling) return m;
    for (const k of Limiter.KER) {
      let s = 0;
      for (let j = 0; j < 16; j++) s += k[j] * h[p + j];
      s = Math.abs(s);
      if (s > m) m = s;
    }
    return m;
  }
  run(L: Float64Array, R: Float64Array, n: number): void {
    const A = this.A, D = this.dl.length, Q = this.qv.length;
    let low = 1;
    for (let i = 0; i < n; i++) {
      const x = Number.isFinite(L[i]) ? L[i] : 0, y = Number.isFinite(R[i]) ? R[i] : 0;
      // the last sixteen samples, oldest first, straddling the one eight back
      this.hl[this.h] = this.hl[this.h + 16] = x;
      this.hr[this.h] = this.hr[this.h + 16] = y;
      this.h = (this.h + 1) & 15;
      const pk = Math.max(this.tp(this.hl, this.h), this.tp(this.hr, this.h));
      const want = pk > this.ceiling ? this.ceiling / pk : 1;
      // the least of the last A: held until the peak has gone by
      while (this.q1 !== this.q0 && this.qv[(this.q1 + Q - 1) % Q] >= want) this.q1 = (this.q1 + Q - 1) % Q;
      this.qv[this.q1] = want;
      this.qi[this.q1] = this.t;
      this.q1 = (this.q1 + 1) % Q;
      if (this.qi[this.q0] <= this.t - A) this.q0 = (this.q0 + 1) % Q;
      this.t++;
      const least = this.qv[this.q0];
      this.g = least < this.g ? least : this.g + (least - this.g) * this.rel;
      const b = this.i % A;
      this.sum += this.g - this.box[b];
      this.box[b] = this.g;
      const w = this.i % D;
      this.dl[w] = x;
      this.dr[w] = y;
      // (the look-ahead and the eight samples the peak reader stands behind)
      const o = (this.i + 1) % D, g = Math.min(1, this.sum / A);
      L[i] = this.dl[o] * g;
      R[i] = this.dr[o] * g;
      this.i++;
      if (g < low) low = g;
    }
    if (this.i > 1e9) this.i %= A * D;
    const d = -8.685889638 * Math.log(low);
    if (d > this.gr) this.gr = d;
  }
}

/** K-weighted loudness, momentary (0.4 s) and over a few seconds */
class Loudness {
  private a: Biquad;
  private b: Biquad;
  private X = new Float64Array(128);
  private Y = new Float64Array(128);
  private m = 0;
  private s = 0;
  constructor(private fs: number) {
    this.a = new Biquad(fs).shelf(true, 1682, 4, 1);
    this.b = new Biquad(fs).highpass(38, 0.5);
  }
  add(L: Float64Array, R: Float64Array, n: number): void {
    const { X, Y } = this;
    let e = 0;
    for (let i = 0; i < n; i++) {
      X[i] = L[i];
      Y[i] = R[i];
    }
    this.a.run(X, Y, n);
    this.b.run(X, Y, n);
    for (let i = 0; i < n; i++) e += X[i] * X[i] + Y[i] * Y[i];
    e /= n;
    this.m += (e - this.m) * (1 - Math.exp(-n / (0.2 * this.fs)));
    this.s += (e - this.s) * (1 - Math.exp(-n / (2.5 * this.fs)));
  }
  get now(): number {
    return -0.691 + 10 * Math.log10(this.m + 1e-12);
  }
  get slow(): number {
    return -0.691 + 10 * Math.log10(this.s + 1e-12);
  }
}

export class Master {
  private lo: Biquad;
  private md: Biquad;
  private ai: Biquad;
  private sub: Biquad;
  private side: Biquad;
  private sideHi: Biquad;
  private glue: Compressor;
  private tape = new Saturator();
  private exc = new Saturator();
  private eh: Biquad;
  private eh2: Biquad;
  private lim: Limiter;
  private pre: Loudness;
  private post: Loudness;
  private X = new Float64Array(128);
  private Y = new Float64Array(128);
  /** the slow hand, dB */
  private ride = 0;
  private heard = 0;
  private s!: MasterState;
  private g = 1;
  private cr = [0, 0, 0];
  peak = 0;
  constructor(private fs: number) {
    const b = () => new Biquad(fs);
    this.lo = b();
    this.md = b();
    this.ai = b();
    this.sub = b().highpass(24, 0.7);
    this.side = b().highpass(130, 0.7);
    this.sideHi = b();
    this.eh = b().highpass(3000, 0.7);
    this.eh2 = b().highpass(6500, 0.7);
    this.glue = new Compressor(fs, 110);
    this.lim = new Limiter(fs);
    this.pre = new Loudness(fs);
    this.post = new Loudness(fs);
  }
  set(s: MasterState): void {
    this.s = s;
    this.lo.shelf(false, 95, s.low);
    this.md.peak(320, s.mud, 0.8);
    this.ai.shelf(true, 9000, s.air);
    this.sideHi.shelf(true, 2500, 3 * clamp(2 * s.width - 1, -1, 1));
    const g = clamp(s.glue, 0, 1);
    this.glue.ratio = 1 + 1.4 * g;
    this.glue.thr = -20;
    this.glue.knee = 12;
    this.glue.makeup = 1.6 * g;
    this.glue.times(30, 220);
    this.tape.drive = 1 + 1.8 * s.tape;
    this.tape.bias = 0.12;
    this.tape.mix = clamp(1.5 * s.tape, 0, 1);
    this.exc.drive = 7;
    this.exc.bias = 0.35;
    this.exc.mix = 1;
    this.lim.ceiling = db(s.ceiling);
  }
  run(L: Float64Array, R: Float64Array, n: number): void {
    const s = this.s, { X, Y } = this;
    // the hand on the fader before the chain: slow (seconds), never past `ride`, still while nothing plays
    this.pre.add(L, R, n);
    const now = this.pre.slow, dt = n / this.fs;
    if (this.pre.now > -52) {
      this.heard += dt;
      const want = clamp(s.target - 0.8 - s.drive - now, -s.ride, s.ride);
      // (quick to settle in a tune's first seconds, slow after)
      if (this.heard > 0.4) this.ride += (want - this.ride) * (1 - Math.exp(-dt / (this.heard < 3 ? 0.9 : 9)));
    }
    const to = db(s.drive + this.ride), step = (to - this.g) / n;
    for (let i = 0; i < n; i++) {
      this.g += step;
      L[i] *= this.g;
      R[i] *= this.g;
    }
    this.sub.run(L, R, n);
    this.lo.run(L, R, n);
    this.md.run(L, R, n);
    this.glue.run(L, R, n);
    this.tape.run(L, R, n);
    if (s.shine > 0) {
      for (let i = 0; i < n; i++) {
        X[i] = L[i];
        Y[i] = R[i];
      }
      this.eh.run(X, Y, n);
      this.exc.run(X, Y, n);
      this.eh2.run(X, Y, n);
      for (let i = 0; i < n; i++) {
        L[i] += s.shine * X[i];
        R[i] += s.shine * Y[i];
      }
    }
    this.ai.run(L, R, n);
    const w = s.width <= 0.5 ? 2 * s.width : 1 + 1.1 * (s.width - 0.5);
    for (let i = 0; i < n; i++) {
      X[i] = 0.5 * (L[i] - R[i]) * w;
      Y[i] = 0;
      L[i] = R[i] = 0.5 * (L[i] + R[i]);
    }
    this.side.run(X, Y, n);
    this.sideHi.run(X, Y, n);
    for (let i = 0; i < n; i++) {
      L[i] += X[i];
      R[i] -= X[i];
    }
    this.lim.run(L, R, n);
    this.post.add(L, R, n);
    let pk = this.peak;
    const k = 1 - Math.exp(-dt / 0.4);
    let ll = 0, rr = 0, lr = 0;
    for (let i = 0; i < n; i++) {
      pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
      ll += L[i] * L[i];
      rr += R[i] * R[i];
      lr += L[i] * R[i];
    }
    this.cr[0] += (ll - this.cr[0]) * k;
    this.cr[1] += (rr - this.cr[1]) * k;
    this.cr[2] += (lr - this.cr[2]) * k;
    this.peak = pk;
  }
  read(): { lufs: number; short: number; peak: number; glue: number; limit: number; ride: number; corr: number } {
    const o = { lufs: this.post.now, short: this.post.slow, peak: this.peak, glue: this.glue.gr, limit: this.lim.gr, ride: this.ride, corr: this.cr[2] / Math.sqrt(this.cr[0] * this.cr[1] + 1e-20) };
    this.peak = this.glue.gr = this.lim.gr = 0;
    return o;
  }
}
