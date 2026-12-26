// The cloud: the last seconds of whatever is sent to it, taken up again as grains (Roads, Microsound, 2001): short
// windowed snatches, each with its own place in time, pitch, direction and side. Sparse and long it is a halo of the
// tune's own past; dense and short a texture; frozen, one moment held for as long as wanted.

import { Biquad, clamp, Ring, Rng } from './dsp.ts';
import type { Cloud as CloudState } from './state.ts';

const MAXG = 72;
const SECONDS = 8;
const WIN = new Float64Array(2049);
// a raised cosine with a flat third in the middle: its swell is heard, its edges are not
for (let i = 0; i <= 2048; i++) {
  const x = i / 2048, e = Math.min(1, Math.min(x, 1 - x) / 0.36);
  WIN[i] = 0.5 - 0.5 * Math.cos(Math.PI * e);
}

export class Cloud {
  private r: Ring[];
  private rng = new Rng(20261221);
  /** each grain: how far behind the newest sample it reads, how that moves, its window's place and step, its sides */
  private on = new Uint8Array(MAXG);
  private d = new Float64Array(MAXG);
  private v = new Float64Array(MAXG);
  private w = new Float64Array(MAXG);
  private wi = new Float64Array(MAXG);
  private gl = new Float64Array(MAXG);
  private gr = new Float64Array(MAXG);
  private next = 0;
  private s!: CloudState;
  private lp: Biquad;
  private hp: Biquad;
  private inHp: Biquad;
  private A = new Float64Array(128);
  private B = new Float64Array(128);
  private fb = [new Float64Array(128), new Float64Array(128)];
  /** nothing has come in for this long: the grains are let run out */
  private quiet = 1e9;
  private write = 1;
  live = 0;
  constructor(private fs: number) {
    this.r = [new Ring(SECONDS * fs), new Ring(SECONDS * fs)];
    this.lp = new Biquad(fs);
    this.hp = new Biquad(fs).highpass(140, 0.6);
    this.inHp = new Biquad(fs).highpass(90, 0.6);
  }
  set(s: CloudState): void {
    this.s = s;
    this.lp.lowpass(1400 * Math.pow(11, clamp(s.tone, 0, 1)), 0.6);
  }
  private spawn(): void {
    const s = this.s, r = this.rng, fs = this.fs;
    let g = -1;
    for (let i = 0; i < MAXG; i++) if (!this.on[i]) { g = i; break; }
    if (g < 0) return;
    const len = clamp(s.size, 12, 1600) * 0.001 * fs * (0.7 + 0.6 * r.next());
    // the pitches: the note itself, its octaves, now and then its fifth; a hair of detune so that they float
    let semi = 0;
    if (r.next() < s.pitch) {
      const x = r.next();
      semi = x < 0.46 ? 12 : x < 0.74 ? -12 : x < 0.9 ? 7 : 19;
    }
    const rate = Math.pow(2, (semi + s.shift + 0.09 * (r.next() - 0.5)) / 12);
    const back = r.next() < s.reverse;
    const v = back ? 1 + rate : 1 - rate;
    let d = 32 + (0.03 + clamp(s.reach, 0.03, SECONDS - 0.5) * r.next()) * fs;
    // (frozen, the ring stands still and the grain alone moves; else a grain faster than now must begin far enough back)
    const travel = (s.freeze ? (back ? rate : -rate) : v) * len;
    if (travel < 0) d = Math.max(d, 32 - travel);
    d = Math.min(d, SECONDS * fs - 64 - Math.max(0, travel));
    if (d < 32) return;
    this.on[g] = 1;
    this.d[g] = d;
    this.v[g] = back ? rate : -rate;
    this.w[g] = 0;
    this.wi[g] = 2048 / len;
    const p = 0.5 + 0.5 * s.spread * (2 * r.next() - 1), amp = (0.6 + 0.4 * r.next()) * (semi === 12 || semi === 19 ? 0.7 : 1);
    this.gl[g] = amp * Math.cos((p * Math.PI) / 2);
    this.gr[g] = amp * Math.sin((p * Math.PI) / 2);
  }
  run(I: Float64Array[], O: Float64Array[], hall: Float64Array[], n: number): void {
    const s = this.s, { A, B, fs } = this;
    let e = 0;
    for (let t = 0; t < n; t++) {
      A[t] = I[0][t];
      B[t] = I[1][t];
      e = Math.max(e, Math.abs(A[t]), Math.abs(B[t]));
    }
    this.quiet = e > 1e-5 || s.freeze ? 0 : this.quiet + n;
    if (this.quiet > (SECONDS + 2) * fs && !this.live) return;
    this.inHp.run(A, B, n);
    const [ra, rb] = this.r, fa = this.fb[0], fc = this.fb[1], fbk = 0.75 * clamp(s.feedback, 0, 1);
    // as many as overlap at once share the level: a dense cloud is not a loud one
    const over = Math.max(1, s.density * 0.001 * s.size), k = s.level * 1.5 / Math.sqrt(over);
    const X = this.X, Y = this.Y;
    let live = 0;
    for (let t = 0; t < n; t++) {
      this.write += ((s.freeze ? 0 : 1) - this.write) * 0.002;
      if (!s.freeze) {
        ra.push(this.write * A[t] + fbk * fa[t]);
        rb.push(this.write * B[t] + fbk * fc[t]);
      }
      if (--this.next <= 0) {
        this.spawn();
        this.next = (fs / clamp(s.density, 0.2, 160)) * (0.35 + 1.3 * this.rng.next());
      }
      X[t] = Y[t] = 0;
    }
    const move = s.freeze ? 0 : 1;
    for (let g = 0; g < MAXG; g++) {
      if (!this.on[g]) continue;
      live++;
      // (the ring has moved on by the block: a sample at `t` stands n − 1 − t behind its end)
      let d = this.d[g], w = this.w[g];
      const wi = this.wi[g], v = this.v[g], gl = this.gl[g], gr = this.gr[g];
      for (let t = 0; t < n; t++) {
        const at = d + move * (n - 1 - t), j = w | 0, e2 = WIN[j] + (w - j) * (WIN[j + 1] - WIN[j]);
        X[t] += e2 * gl * ra.read(at);
        Y[t] += e2 * gr * rb.read(at);
        d += v + move;
        w += wi;
        if (w >= 2048) {
          this.on[g] = 0;
          break;
        }
      }
      this.d[g] = d;
      this.w[g] = w;
    }
    this.live = live;
    this.lp.run(X, Y, n);
    this.hp.run(X, Y, n);
    for (let t = 0; t < n; t++) {
      fa[t] = Math.tanh(X[t] / Math.sqrt(over));
      fc[t] = Math.tanh(Y[t] / Math.sqrt(over));
      const l = k * X[t], r = k * Y[t];
      O[0][t] += l;
      O[1][t] += r;
      hall[0][t] += s.hall * l;
      hall[1][t] += s.hall * r;
    }
  }
  private X = new Float64Array(128);
  private Y = new Float64Array(128);
}
