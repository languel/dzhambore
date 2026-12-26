// The hall every channel shares: sixteen delay lines fed back through an orthogonal (Hadamard) matrix (Jot & Chaigne
// 1991), each with a modulated all-pass in its loop so the echo density builds the way a real tail's does, true
// stereo in and out, three-band decay, and a tail that can climb by octaves (shimmer).
//
// The old engine had a room in every instrument, fed the sum of its two sides: a dozen small mono rooms added up.

import { Biquad, clamp, Ring, Rng } from './dsp.ts';
import type { Hall as HallState } from './state.ts';

const N = 16;
const LINE_MS = [29.7, 33.1, 37.3, 41.9, 43.7, 47.9, 53.3, 58.1, 61.3, 67.9, 71.3, 76.1, 83.9, 89.3, 97.1, 103.7];
const AP_MS = [3.1, 4.3, 5.9, 7.1, 8.3, 9.7, 11.3, 12.7, 3.7, 4.9, 6.1, 7.7, 8.9, 10.3, 11.9, 13.3];

/** pitch moved by two taps sliding through a delay, crossfaded: a tail has no transients for the splices to show in */
class Octave {
  private r: Ring;
  private ph = 0;
  constructor(private fs: number, off: number) {
    this.r = new Ring(0.2 * fs);
    this.ph = off;
  }
  tick(x: number): number {
    const span = 0.13 * this.fs, r = this.r;
    r.push(x);
    this.ph += 1 / span;
    if (this.ph >= 1) this.ph -= 1;
    const p = this.ph, q = p < 0.5 ? p + 0.5 : p - 0.5, w = Math.sin(Math.PI * p), e = w * w;
    return e * r.read(2 + (1 - p) * span) + (1 - e) * r.read(2 + (1 - q) * span);
  }
}

export class Hall {
  private lines: Ring[] = [];
  private aps: Ring[] = [];
  private len = new Float64Array(N);
  private lenTo = new Float64Array(N);
  private apLen = new Float64Array(N);
  private gm = new Float64Array(N);
  private lowK = new Float64Array(N);
  private hiP = new Float64Array(N);
  private zl = new Float64Array(N);
  private zh = new Float64Array(N);
  private o = new Float64Array(N);
  private ph = new Float64Array(N);
  private rate = new Float64Array(N);
  private dm = new Float64Array(N);
  private dm1 = new Float64Array(N);
  private pre: Ring[];
  private preLen = 1;
  private dif: { r: Ring; d: number; g: number }[][] = [];
  private oct: Octave[];
  private shimLp = [0, 0];
  private shimHp = [0, 0];
  private back = [0, 0];
  private lowA: number;
  private s!: HallState;
  private inHp: Biquad;
  private inLp: Biquad;
  private A = new Float64Array(128);
  private B = new Float64Array(128);
  constructor(private fs: number) {
    const r = new Rng(41);
    for (let i = 0; i < N; i++) {
      this.lines.push(new Ring((LINE_MS[i] * 1.5 * fs) / 1000 + 64));
      this.aps.push(new Ring((AP_MS[i] * fs) / 1000 + 64));
      this.apLen[i] = (AP_MS[i] * fs) / 1000;
      this.ph[i] = 2 * Math.PI * r.next();
      this.rate[i] = (2 * Math.PI * (0.11 + 0.5 * r.next())) / fs;
    }
    for (const set of [[2.3, 3.7, 6.1, 9.1], [2.6, 4.1, 5.6, 9.8]]) this.dif.push(set.map((ms, k) => ({ r: new Ring((ms * fs) / 1000 + 8), d: Math.round((ms * fs) / 1000), g: [0.72, 0.7, 0.64, 0.6][k] })));
    this.pre = [new Ring(0.25 * fs), new Ring(0.25 * fs)];
    this.oct = [new Octave(fs, 0), new Octave(fs, 0.37)];
    this.lowA = 1 - Math.exp((-2 * Math.PI * 240) / fs);
    this.inHp = new Biquad(fs).highpass(70, 0.6);
    this.inLp = new Biquad(fs).lowpass(14000, 0.6);
  }
  set(s: HallState): void {
    const fs = this.fs;
    this.s = s;
    const size = 0.45 + 0.95 * clamp(s.size, 0, 1), T = clamp(s.decay, 0.2, 30);
    // the top's own decay: at the band's edge a fifth of the middle's (dark) to nearly the half of it (bright)
    const top = 0.12 + 0.5 * clamp(s.bright, 0, 1);
    for (let i = 0; i < N; i++) {
      this.lenTo[i] = (LINE_MS[i] * size * fs) / 1000;
      if (!this.len[i]) this.len[i] = this.lenTo[i];
      const sec = (this.lenTo[i] + this.apLen[i]) / fs;
      const m = Math.pow(10, (-3 * sec) / T), l = Math.pow(10, (-3 * sec) / (T * clamp(s.bass, 0.3, 2.5))), h = Math.pow(10, (-3 * sec) / (T * top));
      this.gm[i] = m;
      this.lowK[i] = l / m - 1;
      this.hiP[i] = (1 - h / m) / (1 + h / m);
    }
  }
  /** what is sent to it, `I`, heard back into `O` */
  run(I: Float64Array[], O: Float64Array[], n: number): void {
    const s = this.s, fs = this.fs, { o, lines, aps, len, gm, lowK, hiP, zl, zh, dm, dm1, apLen, lowA, A, B } = this;
    for (let t = 0; t < n; t++) {
      A[t] = I[0][t];
      B[t] = I[1][t];
    }
    this.inHp.run(A, B, n);
    this.inLp.run(A, B, n);
    const k = 1 - Math.exp(-n / (0.25 * fs)), deep = 0.00042 * fs * clamp(s.motion, 0, 1);
    for (let i = 0; i < N; i++) {
      dm[i] = len[i] + deep * Math.sin(this.ph[i]);
      this.ph[i] += this.rate[i] * n;
      if (this.ph[i] > 6.283185307) this.ph[i] -= 6.283185307;
      len[i] += (this.lenTo[i] - len[i]) * k;
      dm1[i] = (len[i] + deep * Math.sin(this.ph[i]) - dm[i]) / n;
      if (Math.abs(zl[i]) < 1e-20) zl[i] = 0;
      if (Math.abs(zh[i]) < 1e-20) zh[i] = 0;
    }
    this.preLen += (Math.max(1, 0.001 * clamp(s.predelay, 0, 240) * fs) - this.preLen) * k;
    const lv = 2 * s.level, sh = 0.62 * clamp(s.shimmer, 0, 1);
    const sLp = 1 - Math.exp((-2 * Math.PI * 5200) / fs), sHp = 1 - Math.exp((-2 * Math.PI * 320) / fs);
    for (let t = 0; t < n; t++) {
      let a = 0, b = 0;
      for (let c = 0; c < 2; c++) {
        this.pre[c].push((c ? B[t] : A[t]) + sh * this.back[c]);
        let x = this.pre[c].read(this.preLen);
        for (const d of this.dif[c]) {
          const z = d.r.tap(d.d - 1), v = x + d.g * z;
          d.r.push(v);
          x = z - d.g * v;
        }
        if (c) b = x;
        else a = x;
      }
      for (let i = 0; i < N; i++) {
        let v = lines[i].read(dm[i] + dm1[i] * t) * gm[i];
        zl[i] += lowA * (v - zl[i]);
        v += lowK[i] * zl[i];
        zh[i] = v + hiP[i] * (zh[i] - v);
        o[i] = zh[i];
      }
      const l = (o[0] - o[2] + o[4] - o[6] + o[8] - o[10] + o[12] - o[14] + 0.5 * (o[1] - o[7] + o[9] - o[15])) * 0.36;
      const r = (o[1] - o[3] + o[5] - o[7] + o[9] - o[11] + o[13] - o[15] + 0.5 * (o[2] - o[4] + o[10] - o[12])) * 0.36;
      for (let h = 1; h < 16; h <<= 1) for (let i = 0; i < 16; i += h << 1) for (let j = i; j < i + h; j++) {
        const p = o[j], q = o[j + h];
        o[j] = p + q;
        o[j + h] = p - q;
      }
      for (let i = 0; i < N; i++) {
        const x = 0.25 * o[i] + (i & 1 ? b : a) * (i & 2 ? -0.42 : 0.42);
        // the all-pass inside the loop
        const ap = aps[i], z = ap.read(apLen[i]), v = x + 0.5 * z;
        ap.push(v);
        lines[i].push(z - 0.5 * v);
      }
      if (sh > 0) {
        const y = [l, r];
        for (let c = 0; c < 2; c++) {
          const u = this.oct[c].tick(y[c]);
          this.shimLp[c] += sLp * (u - this.shimLp[c]);
          this.shimHp[c] += sHp * (this.shimLp[c] - this.shimHp[c]);
          this.back[c] = this.shimLp[c] - this.shimHp[c];
        }
      }
      O[0][t] += lv * l;
      O[1][t] += lv * r;
    }
  }
}
