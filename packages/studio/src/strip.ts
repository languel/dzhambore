// One channel: tone, compression, tape, an exciter, then where it stands: its width, its pan, its distance (early
// reflections of its own), and how much of it goes to the hall, the cloud and the echo.

import { Biquad, clamp, Compressor, db, Ring, Rng, Saturator } from './dsp.ts';
import type { Strip } from './state.ts';

export const MAX = 128;

/** two copies a few cents up and down, 11 and 17 ms late, one to a side: each a pair of taps sliding through the delay,
 *  crossfaded as one runs out. What gives a single microphone's instrument two sides without a chorus's swirl. */
class Pair {
  private ring: Ring;
  private ph = [0.1, 0.63];
  constructor(private fs: number) {
    this.ring = new Ring(0.06 * fs);
  }
  run(M: Float64Array, L: Float64Array, R: Float64Array, n: number, g: number): void {
    const fs = this.fs, span = 0.024 * fs, up = Math.pow(2, 7 / 1200) - 1, dn = 1 - Math.pow(2, -8 / 1200);
    const base = [0.007 * fs, 0.011 * fs], inc = [up / span, dn / span], r = this.ring;
    for (let i = 0; i < n; i++) {
      r.push(M[i]);
      for (let c = 0; c < 2; c++) {
        const p = (this.ph[c] += inc[c]) >= 1 ? (this.ph[c] -= 1) : this.ph[c];
        const q = p < 0.5 ? p + 0.5 : p - 0.5;
        // (up: the taps run towards now; down: away from it)
        const d1 = c ? p : 1 - p, d2 = c ? q : 1 - q;
        const w = Math.sin(Math.PI * p), e = w * w;
        const y = e * r.read(base[c] + d1 * span) + (1 - e) * r.read(base[c] + d2 * span);
        if (c) R[i] += g * y;
        else L[i] += g * y;
      }
    }
  }
}

const TAPS = 14;

export class Channel {
  private hp: Biquad;
  private lo: Biquad;
  private bd: Biquad;
  private pr: Biquad;
  private ai: Biquad;
  private far: Biquad;
  private comp: Compressor;
  private sat = new Saturator();
  private exc = new Saturator();
  private eh: Biquad;
  private eh2: Biquad;
  private wh: Biquad;
  private pair: Pair;
  private er: Ring;
  private td = [new Int32Array(TAPS), new Int32Array(TAPS)];
  private tg = [new Float64Array(TAPS), new Float64Array(TAPS)];
  private erLp = [0, 0];
  private erHp = [0, 0];
  private M = new Float64Array(MAX);
  private Z = new Float64Array(MAX);
  private X = new Float64Array(MAX);
  private Y = new Float64Array(MAX);
  /** each gain where it is now: moved towards where it is asked over 20 ms */
  private g = new Float64Array(8);
  private s!: Strip;
  /** samples of silence it has had: a channel with nothing in it costs nothing */
  private idle = 1e9;
  peak = 0;
  get gr(): number {
    return this.comp.gr;
  }

  constructor(private fs: number, seed: number) {
    const b = () => new Biquad(fs);
    this.hp = b();
    this.lo = b();
    this.bd = b();
    this.pr = b();
    this.ai = b();
    this.far = b();
    this.eh = b().highpass(2600, 0.7);
    this.eh2 = b().highpass(5200, 0.7);
    this.wh = b().highpass(210, 0.6);
    this.comp = new Compressor(fs);
    this.pair = new Pair(fs);
    this.er = new Ring(0.1 * fs);
    // the walls this player hears: exponentially thinning, no two channels alike, no two sides alike
    const r = new Rng(977 + 131 * seed);
    for (let c = 0; c < 2; c++) {
      let e = 0;
      for (let k = 0; k < TAPS; k++) {
        const ms = 6 + 72 * Math.pow((k + 0.2 + 0.7 * r.next()) / TAPS, 1.35);
        this.td[c][k] = Math.round(0.001 * ms * fs);
        const v = (r.next() < 0.5 ? -1 : 1) * Math.exp(-ms / 34);
        this.tg[c][k] = v;
        e += v * v;
      }
      for (let k = 0; k < TAPS; k++) this.tg[c][k] /= Math.sqrt(e);
    }
  }

  set(s: Strip): void {
    this.s = s;
    this.hp.highpass(s.cut);
    this.lo.shelf(false, 130, s.low);
    this.bd.peak(380, s.body, 0.9);
    this.pr.peak(2800, s.presence, 0.7);
    this.ai.shelf(true, 8500, s.air);
    this.far.shelf(true, 5000, -7 * s.depth * s.depth);
    const p = clamp(s.press, 0, 1);
    this.comp.ratio = 1 + 3 * p;
    this.comp.thr = -14 - 14 * p;
    this.comp.makeup = 5 * p;
    this.comp.mix = 0.85;
    this.comp.times(18 - 8 * p, 160);
    this.sat.drive = 1 + 3 * s.warmth;
    this.sat.bias = 0.25;
    this.sat.mix = clamp(1.6 * s.warmth, 0, 1);
    this.exc.drive = 9;
    this.exc.bias = 0.5;
    this.exc.mix = 1;
  }

  /** the channel's input `L`, `R` (overwritten) added into the mix and the sends */
  run(L: Float64Array, R: Float64Array, n: number, silent: boolean, on: boolean, mix: Float64Array[], hall: Float64Array[], cloud: Float64Array[], echo: Float64Array[]): void {
    if (silent) {
      this.idle += n;
      if (this.idle > 0.4 * this.fs) {
        this.peak = 0;
        return;
      }
      L.fill(0, 0, n);
      R.fill(0, 0, n);
    } else this.idle = 0;
    const s = this.s, { M, Z, X, Y, g } = this;
    const level = db(s.trim);
    for (let i = 0; i < n; i++) {
      L[i] *= level;
      R[i] *= level;
    }
    this.hp.run(L, R, n);
    this.lo.run(L, R, n);
    this.bd.run(L, R, n);
    this.comp.run(L, R, n);
    this.sat.run(L, R, n);
    this.pr.run(L, R, n);
    if (s.shine > 0) {
      for (let i = 0; i < n; i++) {
        X[i] = L[i];
        Y[i] = R[i];
      }
      this.eh.run(X, Y, n);
      this.exc.run(X, Y, n);
      this.eh2.run(X, Y, n);
      const k = 1.6 * s.shine;
      for (let i = 0; i < n; i++) {
        L[i] += k * X[i];
        R[i] += k * Y[i];
      }
    }
    this.ai.run(L, R, n);

    const k = 1 - Math.exp(-n / (0.02 * this.fs));
    const live = on ? db(s.gain) : 0;
    const a = ((clamp(s.pan, -1, 1) + 1) * Math.PI) / 4;
    const want = [live, Math.SQRT2 * Math.cos(a), Math.SQRT2 * Math.sin(a), s.hall * s.hall, s.cloud, s.echo, s.width, s.depth];
    if (!this.started) g.set(want), (this.started = true);
    const g0 = this.old;
    g0.set(g);
    for (let j = 0; j < 8; j++) g[j] += (want[j] - g[j]) * k;

    for (let i = 0; i < n; i++) M[i] = Z[i] = 0.5 * (L[i] + R[i]);
    if (g[6] > 0.002) {
      this.wh.run(M, Z, n);
      this.pair.run(M, L, R, n, 0.62 * g[6]);
      for (let i = 0; i < n; i++) M[i] = 0.5 * (L[i] + R[i]);
    }
    // the distance: this player's own walls, darker than the player
    const dep = g[7], er = this.er, close = 1 - 0.35 * dep, wet = 0.75 * dep;
    const lpK = 1 - Math.exp((-2 * Math.PI * 5200) / this.fs), hpK = 1 - Math.exp((-2 * Math.PI * 170) / this.fs);
    this.far.run(L, R, n);
    const [dl, dr] = this.td, [gl, gr] = this.tg;
    let pk = this.peak;
    for (let i = 0; i < n; i++) {
      er.push(M[i]);
      let x = 0, y = 0;
      for (let j = 0; j < TAPS; j++) {
        x += gl[j] * er.tap(dl[j]);
        y += gr[j] * er.tap(dr[j]);
      }
      this.erLp[0] += lpK * (x - this.erLp[0]);
      this.erLp[1] += lpK * (y - this.erLp[1]);
      this.erHp[0] += hpK * (this.erLp[0] - this.erHp[0]);
      this.erHp[1] += hpK * (this.erLp[1] - this.erHp[1]);
      const u = i / n, at = (j: number) => g0[j] + (g[j] - g0[j]) * u;
      const v = at(0);
      const l = v * at(1) * (close * L[i] + wet * (this.erLp[0] - this.erHp[0]));
      const r = v * at(2) * (close * R[i] + wet * (this.erLp[1] - this.erHp[1]));
      mix[0][i] += l;
      mix[1][i] += r;
      const h = at(3), c = at(4), e = at(5);
      hall[0][i] += h * l;
      hall[1][i] += h * r;
      cloud[0][i] += c * l;
      cloud[1][i] += c * r;
      echo[0][i] += e * l;
      echo[1][i] += e * r;
      const p = Math.max(Math.abs(l), Math.abs(r));
      if (p > pk) pk = p;
    }
    for (const q of [this.erLp, this.erHp]) for (let c = 0; c < 2; c++) if (Math.abs(q[c]) < 1e-20) q[c] = 0;
    this.peak = pk;
  }
  private started = false;
  private old = new Float64Array(8);
  /** the meters read and let go */
  read(): { peak: number; gr: number } {
    const o = { peak: this.peak, gr: this.comp.gr };
    this.peak = 0;
    this.comp.gr = 0;
    return o;
  }
}
