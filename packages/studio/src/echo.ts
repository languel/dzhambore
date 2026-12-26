// A tape echo that crosses sides: each repeat darker, a little saturated, drifting with the tape.
import { clamp, Ring } from './dsp.ts';
import type { Echo as EchoState } from './state.ts';

export class Echo {
  private r: Ring[];
  private lp = [0, 0];
  private hp = [0, 0];
  private t = 0;
  private a = 0;
  private b = 1.3;
  private s!: EchoState;
  private idle = 1e9;
  constructor(private fs: number) {
    this.r = [new Ring(2.2 * fs), new Ring(2.2 * fs)];
  }
  set(s: EchoState): void {
    this.s = s;
  }
  run(I: Float64Array[], O: Float64Array[], hall: Float64Array[], n: number): void {
    const s = this.s, fs = this.fs;
    let e = 0;
    for (let i = 0; i < n; i++) e = Math.max(e, Math.abs(I[0][i]), Math.abs(I[1][i]));
    this.idle = e > 1e-6 ? 0 : this.idle + n;
    if (this.idle > 24 * fs) return;
    const want = 0.001 * clamp(s.time, 20, 2000) * fs, f = clamp(s.feedback, 0, 0.92);
    if (!this.t) this.t = want;
    const k = 1 - Math.exp((-2 * Math.PI * 900 * Math.pow(10, s.tone)) / fs), kh = 1 - Math.exp((-2 * Math.PI * 160) / fs);
    const kt = 1 - Math.exp(-1 / (0.18 * fs)), deep = 0.0016 * s.wow * fs;
    for (let i = 0; i < n; i++) {
      this.t += (want - this.t) * kt;
      this.a += (2 * Math.PI * 0.63) / fs;
      this.b += (2 * Math.PI * 4.1) / fs;
      const m = deep * (Math.sin(this.a) + 0.12 * Math.sin(this.b));
      const y = [this.r[0].read(this.t + m + deep * 1.2 + 2), this.r[1].read(this.t - m + deep * 1.2 + 2)];
      for (let c = 0; c < 2; c++) {
        this.lp[c] += k * (y[c] - this.lp[c]);
        this.hp[c] += kh * (this.lp[c] - this.hp[c]);
        y[c] = this.lp[c] - this.hp[c];
      }
      // (in on the left, over to the right, back)
      this.r[0].push(Math.tanh(0.7 * (I[0][i] + I[1][i]) + f * y[1]));
      this.r[1].push(Math.tanh(f * y[0] + 0.18 * I[1][i]));
      const l = s.level * y[0], r = s.level * y[1];
      O[0][i] += l;
      O[1][i] += r;
      hall[0][i] += s.hall * l;
      hall[1][i] += s.hall * r;
    }
    if (this.a > 6.283185307) this.a -= 6.283185307;
    if (this.b > 6.283185307) this.b -= 6.283185307;
    for (const z of [this.lp, this.hp]) for (let c = 0; c < 2; c++) if (Math.abs(z[c]) < 1e-20) z[c] = 0;
  }
}
