// The kaval (кавал): the shepherds' long end-blown flute, an open cylinder whose player blows across the bare rim.
//
// The tone is the flute's own mechanism (flute.ts: a jet, an edge, an open bore) with what the rim changes. There is no
// lip plate to gather the jet, so much more of the breath goes by as turbulence: two recorded Macedonian players'
// harmonics stand 16–19 dB over the noise between them, where the flute's stand 36 (docs/TIMBRE-GAP.md). Most of that
// noise is not hiss on top of the note. It is blown into the same tube and rings in it, so it is heard as air at the
// note's own harmonics, a halo round each. So here: the jet's turbulence, stronger as the jet swings, feeds a second
// bore (a delay the length of the tube, open at both ends, its losses growing with frequency), and only a share goes
// straight to the ear. The recorded pitch wanders some 14 ¢ inside a note with no regular vibrato: the player's.

import { FluteCore, type FluteParams } from '@dzhambore/symphonic/cores/flute';
import type { InstrumentCore, InstrumentEvent, KeySummary } from '@dzhambore/engine/contract';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { clamp, Human } from '@dzhambore/engine/dsp/util';

export interface KavalParams extends FluteParams {
  /** breath over the rim: 0 a flute's … 1 the recorded players' … 2 mostly air (the soft low register's sound) */
  air: number;
  /** how far the pitch strays inside a note (1: the recorded players') */
  wander: number;
}
const DEFAULTS = { air: 1, wander: 1, vibrato: 0.012 };
const N = 64;

export class KavalCore implements InstrumentCore {
  readonly id = 'kaval' as const;
  readonly fs: number;
  frame = 0;
  private f: FluteCore;
  private own: { air: number; wander: number };
  private pump = new Pump(N);
  private L = new Float64Array(N);
  private R = new Float64Array(N);
  private q: { frame: number; ev: InstrumentEvent }[] = [];
  private bore: Float64Array;
  private bi = 0;
  private period = 100;
  private midi = 69;
  private bend = 0;
  private env = 0;
  private burst = 0;
  private lp = 0;
  private lp2 = 0;
  private n1 = 0;
  private n2 = 0;
  private a1 = 0;
  private a2 = 0;
  private slow = 0;
  private fast = 0;
  private hum: Human;
  private age = 0;

  constructor(o: { sampleRate: number; params?: Partial<KavalParams>; dry?: boolean; player?: number }) {
    this.fs = o.sampleRate;
    this.own = { air: o.params?.air ?? DEFAULTS.air, wander: o.params?.wander ?? DEFAULTS.wander };
    this.f = new FluteCore({ ...o, params: { vibrato: DEFAULTS.vibrato, ...o.params } });
    this.hum = new Human(6007, o.player);
    this.bore = new Float64Array(Math.ceil(this.fs / 90) + 8);
  }
  get params(): KavalParams {
    return { ...this.f.params, ...this.own };
  }
  // (what the host reads and sets is the flute's)
  get sustain(): number { return this.f.sustain; }
  set sustain(v: number) { this.f.sustain = v; }
  get soft(): number { return this.f.soft; }
  set soft(v: number) { this.f.soft = v; }
  get maxVoices(): number { return this.f.maxVoices; }
  set maxVoices(v: number) { this.f.maxVoices = v; }
  get sympatheticAllowed(): boolean { return this.f.sympatheticAllowed; }
  set sympatheticAllowed(v: boolean) { this.f.sympatheticAllowed = v; }
  get activeVoiceCount(): number { return this.f.activeVoiceCount; }
  get activeSympatheticCount(): number { return this.f.activeSympatheticCount; }
  get modeFrequencies(): Float64Array { return this.f.modeFrequencies; }
  get limiter(): { bus: number } { return this.f.limiter; }
  sounding(): number[] { return this.f.sounding(); }
  keySummary(): KeySummary[] { return this.f.keySummary(); }
  getVisual(points?: number): unknown { return this.f.getVisual(points); }
  setParams(p: Record<string, unknown>): void {
    const { air, wander, ...rest } = p as Partial<KavalParams>;
    if (typeof air === 'number') this.own.air = clamp(air, 0, 3);
    if (typeof wander === 'number') this.own.wander = clamp(wander, 0, 3);
    if (Object.keys(rest).length) this.f.setParams(rest);
  }
  forget(): void {
    this.f.forget();
  }
  get queue(): { frame: number; ev: InstrumentEvent }[] {
    return this.q;
  }
  schedule(ev: unknown, frame?: number): void {
    const e = ev as InstrumentEvent & { type: string };
    if (e.type === 'foresee') return this.f.schedule(e as never, frame);
    const f = frame === undefined ? this.frame : Math.max(this.frame, Math.floor(frame));
    let i = this.q.length;
    while (i > 0 && this.q[i - 1].frame > f) i--;
    this.q.splice(i, 0, { frame: f, ev: e });
  }
  allSoundOff(): void {
    this.q.length = 0;
    this.f.allSoundOff();
    this.bore.fill(0);
    this.env = this.burst = this.lp = this.lp2 = 0;
  }
  process(L: Float32Array | Float64Array, R: Float32Array | Float64Array, n: number): void {
    this.pump.pull(L, R, n, (l, r) => this.block(l, r));
  }

  private block(L: Float64Array, R: Float64Array): number {
    let n = N;
    const human = clamp(Number((this.f.params as { human?: number }).human ?? 1), 0, 1), H = this.hum;
    while (this.q.length && this.q[0].frame <= this.frame) {
      const { ev } = this.q.shift()!;
      if (ev.type === 'bend') {
        this.bend = clamp(ev.value, -12, 12);
        continue; // (sent on with the wander, below)
      }
      if (ev.type === 'noteOn' && ev.velocity > 0) {
        this.midi = ev.midi;
        if (this.env < 0.004) this.age = 0;
        // the tongue's or the breath's start: air before the tube answers
        this.burst = Math.max(this.burst, (this.env < 0.004 ? 1 : 0.35) * (0.3 + (0.7 * ev.velocity) / 127));
      }
      this.f.schedule(ev, this.f.frame);
    }
    if (this.q.length) n = Math.max(1, Math.min(n, this.q[0].frame - this.frame));
    const dt = n / this.fs;
    this.age += dt;
    // the pitch's two wanders, one over a third of a second and one over two (cents), and the lean up into a first note
    const step = (x: number, sd: number, tau: number) => x * Math.exp(-dt / tau) + sd * Math.sqrt(1 - Math.exp((-2 * dt) / tau)) * H.near();
    this.fast = step(this.fast, 6, 0.12);
    this.slow = step(this.slow, 11, 0.9);
    const cents = human * this.own.wander * (this.fast + this.slow - 28 * Math.exp(-this.age / 0.05));
    this.f.schedule({ type: 'bend', value: this.bend + cents / 100 }, this.f.frame);
    this.f.process(this.L, this.R, n);

    const fs = this.fs, B = this.bore, M = B.length, air = this.own.air;
    const f0 = 440 * Math.pow(2, (this.midi - 69 + this.bend + cents / 100) / 12);
    // (the loop's low-pass and the reader stand 1.5 samples in the way)
    const to = clamp(fs / f0 - 1.35, 4, M - 4), kp = 1 - Math.exp(-1 / (0.006 * fs));
    const up = 1 - Math.exp(-1 / (0.008 * fs)), dn = 1 - Math.exp(-1 / (0.05 * fs)), kb = Math.exp(-1 / (0.022 * fs));
    const kl = 1 - Math.exp((-2 * Math.PI * 2600) / fs), kn = 1 - Math.exp((-2 * Math.PI * 1300) / fs), kh = 1 - Math.exp((-2 * Math.PI * 700) / fs);
    const g = 0.93;
    for (let i = 0; i < n; i++) {
      const x = 0.5 * (this.L[i] + this.R[i]), a = Math.abs(x);
      this.env += (a - this.env) * (a > this.env ? up : dn);
      this.burst *= kb;
      this.period += (to - this.period) * kp;
      // turbulence: coloured noise, louder while the jet is blown out of the tube
      this.n1 += kn * (H.even() - this.n1);
      this.n2 += kh * (this.n1 - this.n2);
      const gust = 3.5 * air * (this.env * (0.72 + 0.9 * clamp(x / (this.env + 1e-9), -0.6, 1)) + 0.055 * this.burst);
      this.a2 += kn * (this.n1 - this.n2 - this.a2);
      const w = this.a2 * gust;
      let p = this.bi - this.period;
      if (p < 0) p += M;
      const j = p | 0, fr = p - j, y0 = B[j], y1 = B[j + 1 < M ? j + 1 : 0];
      this.lp += kl * (y0 + fr * (y1 - y0) - this.lp);
      const v = 0.55 * w + g * this.lp;
      B[this.bi] = Math.abs(v) < 1e-22 ? 0 : v;
      this.bi = this.bi + 1 === M ? 0 : this.bi + 1;
      const tube = v - this.lp2;
      this.lp2 = v;
      // two microphones hear the air a little differently
      const hiss = 0.08 * w;
      this.a1 += 0.11 * (hiss - this.a1);
      const s = 0.95 * tube + 0.5 * v;
      L[i] = this.L[i] + s + hiss;
      R[i] = this.R[i] + s + hiss - 0.7 * this.a1;
    }
    this.frame += n;
    return n;
  }
}
