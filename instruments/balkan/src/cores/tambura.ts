// The tambura (тамбура): the long-necked lute of Pirin and the Rhodope, metal strings in double courses, frets and a
// plectrum, a small carved body with a wooden face.
//
// Each string is a waveguide (Smith 1992; Karplus & Strong 1983): one round trip in a delay line, its losses a one-pole
// filter in the loop, its stiffness three all-passes that make the high partials run ahead (Jaffe & Smith 1983). A note
// sounds the two strings of its course, a cent or two apart, the plectrum crossing the second a millisecond or two
// after the first: their slow beating is the course's shimmer. On the low courses the second string is an octave up.
// The decays are measured ones (docs/TIMBRE-GAP.md: a bouzouki's open and stopped courses, a bağlama's): 20 dB in 0.3
// to 1.1 s, bright at the pluck and gone dull within a second.
//
// The plectrum is a force let go: a short pulse, shorter and harder the louder, taken out where it stands on the string
// (a comb: no partial with a node there). The face and the air inside are eight damped modes beside the direct sound.

import { CC_DYNAMICS, type InstrumentCore, type InstrumentEvent, type KeySummary } from '@dzhambore/engine/contract';
import { biquadHighpass } from '@dzhambore/engine/dsp/filters';
import { BiquadChain, Limiter, Room, type Seat } from '@dzhambore/engine/dsp/post';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { clamp, Human } from '@dzhambore/engine/dsp/util';

export const TAMBURA_LO = 43;
export const TAMBURA_HI = 88;

export interface TamburaParams {
  /** where the plectrum crosses the string, from the bridge, of its length */
  pluck: number;
  /** the plectrum: soft horn … hard, thin (×) */
  pick: number;
  /** how long the strings ring (×) */
  ring: number;
  /** cents between a course's two strings */
  course: number;
  /** a held note picked over and over: 0 single strokes … 1 a fast tremolo */
  tremolo: number;
  human: number;
  room: number;
  volume: number;
  seat?: Seat | null;
}
export const TAMBURA_DEFAULTS: TamburaParams = { pluck: 0.13, pick: 1, ring: 1, course: 2.4, tremolo: 0, human: 1, room: 0.25, volume: 1 };

/** a note's frequency: a thin string moves the bridge as hard as a thick one, and is heard louder: evened */
const fs0 = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

const VOICES = 10;
const N = 64;
/** Hz, Q, gain: the air, then the face's modes, as a small lute's (Fletcher & Rossing §9.12's scaled to its size) */
const BODY: readonly [number, number, number][] = [[148, 11, 0.5], [262, 15, 0.75], [391, 17, 0.7], [545, 19, 0.55], [812, 20, 0.5], [1240, 20, 0.42], [1930, 16, 0.4], [3150, 11, 0.34]];
const GAIN = 1.9;

class Str {
  buf: Float64Array;
  i = 0;
  len = 100;
  to = 100;
  lp = 0;
  a = 0;
  g = 0;
  c = 0;
  z = new Float64Array(3);
  tz = 0;
  tx = 0;
  /** the plectrum's pulse still going in: samples left of its delay, its place, its length, its force */
  wait = -1;
  at = 0;
  n = 0;
  f = 0;
  comb = 0;
  noise = 0;
  pan = 0;
  constructor(m: number) {
    this.buf = new Float64Array(m);
  }
}
class Voice {
  midi = -1;
  on = false;
  live = false;
  vel = 0;
  born = 0;
  level = 0;
  damp = 1;
  next = 0;
  down = true;
  /** the last stroke, for a drawing: when, and where along the string (0 the bridge) */
  struck = -1;
  spot = 0.2;
  s: [Str, Str];
  constructor(m: number) {
    this.s = [new Str(m), new Str(m)];
  }
}

export class TamburaCore implements InstrumentCore {
  readonly id = 'tambura' as const;
  readonly fs: number;
  frame = 0;
  sustain = 0;
  soft = 0;
  maxVoices = VOICES;
  sympatheticAllowed = true;
  params: TamburaParams;
  readonly modeFrequencies = Float64Array.from(BODY, (b) => b[0]);
  private v: Voice[] = [];
  queue: { frame: number; ev: InstrumentEvent }[] = [];
  private pump = new Pump(N);
  private hum: Human;
  private dry: boolean;
  private bend = 0;
  private expr = 1;
  private dyn = 0;
  private eq = new BiquadChain();
  private room: Room;
  readonly limiter: Limiter;
  private bc: Float64Array;
  private bs = new Float64Array(BODY.length * 2);
  private last = 0;

  constructor(o: { sampleRate: number; params?: Partial<TamburaParams>; dry?: boolean; player?: number }) {
    this.fs = o.sampleRate;
    this.dry = !!o.dry;
    this.params = { ...TAMBURA_DEFAULTS, ...o.params };
    this.hum = new Human(8111, o.player);
    const m = Math.ceil(this.fs / 60) + 16;
    for (let i = 0; i < VOICES; i++) this.v.push(new Voice(m));
    this.room = new Room(this.fs);
    this.limiter = new Limiter(this.fs);
    this.eq.set([biquadHighpass(70, 0.7, this.fs)]);
    this.bc = new Float64Array(BODY.length * 3);
    BODY.forEach(([f, q, g], k) => {
      const w = (2 * Math.PI * f) / this.fs, r = Math.exp(-w / (2 * q));
      this.bc[k * 3] = 2 * r * Math.cos(w);
      this.bc[k * 3 + 1] = -r * r;
      this.bc[k * 3 + 2] = g * (1 - r * r) * Math.sin(w) * 1.6;
    });
    this.room.configure(this.params.room, this.params.seat);
  }
  setParams(p: Record<string, unknown>): void {
    this.params = { ...this.params, ...(p as Partial<TamburaParams>) };
    this.room.configure(this.params.room, this.params.seat);
    for (const v of this.v) if (v.live) this.tune(v);
  }
  schedule(ev: unknown, frame?: number): void {
    if ((ev as { type: string }).type === 'foresee') return;
    const f = frame === undefined ? this.frame : Math.max(this.frame, Math.floor(frame));
    let i = this.queue.length;
    while (i > 0 && this.queue[i - 1].frame > f) i--;
    this.queue.splice(i, 0, { frame: f, ev: ev as InstrumentEvent });
  }
  /** how a voice's strings are cut and damped for its pitch */
  private tune(v: Voice): void {
    const fs = this.fs, P = this.params;
    v.s.forEach((s, k) => {
      const octave = k === 1 && v.midi < 55 ? 12 : 0;
      const f = 440 * Math.pow(2, (v.midi + octave - 69 + this.bend + ((k ? 0.5 : -0.5) * P.course) / 100) / 12);
      const per = fs / f, w = (2 * Math.PI * f) / fs;
      // the fundamental's ring and the 5 kHz partials', seconds to −60 dB
      const T = 6.6 * P.ring * Math.pow(220 / f, 0.42), Th = 0.8 * P.ring * Math.pow(220 / f, 0.15);
      const g = Math.pow(10, (-3 * per) / fs / T), h = Math.pow(10, (-3 * per) / fs / Th);
      // the one-pole (1−a)/(1−a z⁻¹) whose loss at 5 kHz, over the fundamental's, is the string's
      const wh = (2 * Math.PI * Math.min(5000, 0.35 * fs)) / fs, r2 = clamp((h / g) ** 2, 0.02, 0.9999), cw = Math.cos(wh);
      const b = (1 - r2 * cw) / (1 - r2);
      s.a = clamp(b - Math.sqrt(Math.max(0, b * b - 1)), 0, 0.95);
      s.g = g * v.damp;
      s.c = -0.32 * clamp(1.25 - f / 1400, 0.1, 1);
      // what the loop's filters hold the fundamental back by, taken off the delay
      const lag = Math.atan2(s.a * Math.sin(w), 1 - s.a * Math.cos(w)) / w;
      const ap = -Math.atan2(-(1 - s.c * s.c) * Math.sin(w), 2 * s.c + (1 + s.c * s.c) * Math.cos(w)) / w;
      s.to = Math.max(3, per - lag - 3 * ap);
    });
  }
  private strike(v: Voice, vel: number, first: boolean): void {
    const P = this.params, H = P.human, u = this.hum;
    const x = clamp(vel + this.dyn, 1, 127) / 127;
    v.down = first ? true : !v.down;
    const hard = P.pick * (0.55 + 0.9 * x) * (1 + 0.12 * H * u.near());
    const spot = clamp(P.pluck * (1 + 0.14 * H * u.near()), 0.04, 0.5);
    const force = Math.pow(x, 1.35) * (1 + 0.07 * H * u.near()) * (v.down ? 1 : 0.86);
    const cross = (0.0011 + 0.0011 * (1 - x)) * (1 + 0.4 * H * u.near());
    v.s.forEach((s, k) => {
      const second = v.down ? k === 1 : k === 0;
      s.wait = second ? Math.max(1, Math.round(cross * this.fs)) : 0;
      s.n = Math.max(3, Math.round((0.00036 / clamp(hard, 0.25, 3)) * this.fs));
      s.at = 0;
      s.f = force * Math.pow(220 / (fs0(v.midi)), 0.62) * (second ? 0.84 : 1) * (k && v.midi < 55 ? 0.6 : 1);
      s.comb = Math.max(2, Math.round(spot * s.to));
      s.noise = 0.1 + 0.16 * x;
      s.pan = k ? 0.42 : -0.42;
    });
    v.level = 1;
    v.struck = this.frame;
    v.spot = spot;
  }
  private apply(e: InstrumentEvent): void {
    switch (e.type) {
      case 'noteOn': {
        if (e.velocity <= 0) return this.off(e.midi);
        const m = clamp(Math.round(e.midi), TAMBURA_LO, TAMBURA_HI);
        let v = this.v.find((q) => q.live && q.midi === m) ?? this.v.find((q) => !q.live);
        v ??= this.v.reduce((a, b) => (Number(a.on) - Number(b.on) || a.level - b.level) <= 0 ? a : b);
        const again = v.live && v.midi === m;
        if (!again) for (const s of v.s) {
          s.buf.fill(0);
          s.z.fill(0);
          s.lp = s.tz = s.tx = 0;
        }
        v.midi = m;
        v.on = v.live = true;
        v.damp = 1;
        v.vel = e.velocity;
        v.born = this.frame;
        this.tune(v);
        for (const s of v.s) if (!again) s.len = s.to;
        this.strike(v, e.velocity, true);
        v.next = this.frame + Math.round(0.19 * this.fs);
        break;
      }
      case 'noteOff':
        this.off(e.midi);
        break;
      case 'bend':
        this.bend = clamp(e.value, -12, 12);
        for (const v of this.v) if (v.live) this.tune(v);
        break;
      case 'sustain':
        this.sustain = e.value;
        if (e.value < 0.5) for (const v of this.v) if (v.live && !v.on) this.stop(v);
        break;
      case 'control':
        if (e.cc === 11 || e.cc === 2) this.expr = e.value < 0 ? 1 : 0.3 + 0.95 * clamp(e.value, 0, 1);
        else if (e.cc === CC_DYNAMICS) this.dyn = clamp(e.value, -64, 64);
        break;
      case 'allNotesOff':
        for (const v of this.v) if (v.live) this.stop(v);
        break;
    }
  }
  private off(m: number): void {
    const k = clamp(Math.round(m), TAMBURA_LO, TAMBURA_HI);
    for (const v of this.v) if (v.live && v.on && v.midi === k) {
      v.on = false;
      if (this.sustain < 0.5) this.stop(v);
    }
  }
  /** the finger lifted from the fret, resting on the course: gone in a third of a second */
  private stop(v: Voice): void {
    v.on = false;
    const f = 440 * Math.pow(2, (v.midi - 69) / 12);
    v.damp = Math.pow(10, -3 / f / 0.42);
    this.tune(v);
  }
  process(L: Float32Array | Float64Array, R: Float32Array | Float64Array, n: number): void {
    this.pump.pull(L, R, n, (l, r) => this.block(l, r));
  }
  private block(L: Float64Array, R: Float64Array): number {
    while (this.queue.length && this.queue[0].frame <= this.frame) this.apply(this.queue.shift()!.ev);
    let n = N;
    if (this.queue.length) n = Math.max(1, Math.min(n, this.queue[0].frame - this.frame));
    for (let t = 0; t < n; t++) L[t] = R[t] = 0;
    const P = this.params, fs = this.fs, gain = GAIN * P.volume * this.expr;
    for (const v of this.v) {
      if (!v.live) continue;
      if (P.tremolo > 0.02 && v.on && this.frame >= v.next) {
        const rate = 7 + 6.5 * P.tremolo;
        this.strike(v, v.vel * (0.72 + 0.1 * P.tremolo), false);
        v.next = this.frame + Math.round((fs / rate) * (1 + 0.05 * P.human * this.hum.near()));
      }
      let pk = 0;
      for (const s of v.s) {
        const { buf, a, g, c, z } = s, M = buf.length, gl = 0.5 * (1 - s.pan), gr = 0.5 * (1 + s.pan);
        const kl = 1 - Math.exp(-1 / (0.004 * fs));
        for (let t = 0; t < n; t++) {
          s.len += (s.to - s.len) * kl;
          // read the string a round trip back (the fraction by a first-order all-pass: no loss)
          let d = Math.floor(s.len - 0.4);
          const fr = s.len - d, al = (1 - fr) / (1 + fr);
          d = s.i - d;
          if (d < 0) d += M;
          const x = buf[d];
          const y = al * (x - s.tz) + s.tx;
          s.tx = x;
          s.tz = y;
          let q = y;
          for (let k = 0; k < 3; k++) {
            const w = c * q + z[k];
            z[k] = q - c * w;
            q = w;
          }
          s.lp += (1 - a) * (q - s.lp);
          // the plectrum: a raised cosine of force with its scrape, and the same again, turned, from its other side
          let e = 0;
          if (s.wait > 0) s.wait--;
          else if (s.wait === 0) {
            const total = s.n + s.comb;
            if (s.at < s.n) e += s.f * (1 - Math.cos((2 * Math.PI * (s.at + 0.5)) / s.n)) * (1 + s.noise * this.hum.even()) * (7 / s.n);
            if (s.at >= s.comb) e -= s.f * (1 - Math.cos((2 * Math.PI * (s.at - s.comb + 0.5)) / s.n)) * (7 / s.n);
            if (++s.at >= total) s.wait = -1;
          }
          const o = s.g * s.lp + e;
          buf[s.i] = Math.abs(o) < 1e-18 ? 0 : o;
          s.i = s.i + 1 === M ? 0 : s.i + 1;
          L[t] += gl * o;
          R[t] += gr * o;
          const p = Math.abs(o);
          if (p > pk) pk = p;
          void g;
        }
      }
      v.level = Math.max(pk, v.level * Math.exp(-n / (0.05 * fs)));
      if (v.level < 2e-5) {
        v.live = v.on = false;
        v.midi = -1;
      }
    }
    // the bridge hears both strings; the body answers, the same to both ears but for its size
    const { bc, bs } = this, K = BODY.length;
    for (let t = 0; t < n; t++) {
      const x = L[t] + R[t], dx = x - 0.96 * this.last;
      this.last = x;
      let a = 0, b = 0;
      for (let k = 0; k < K; k++) {
        const y = bc[k * 3] * bs[k * 2] + bc[k * 3 + 1] * bs[k * 2 + 1] + bc[k * 3 + 2] * dx;
        bs[k * 2 + 1] = bs[k * 2];
        bs[k * 2] = Math.abs(y) < 1e-20 ? 0 : y;
        if (k & 1) a += y;
        else b += y;
      }
      const l = L[t], r = R[t];
      L[t] = gain * (0.55 * l + 0.2 * dx + 3 * (a + 0.55 * b));
      R[t] = gain * (0.55 * r + 0.2 * dx + 3 * (b + 0.55 * a));
    }
    this.eq.process(L, R, n);
    if (!this.dry) {
      this.room.process(L, R, n, 1, P.room * 0.7);
      this.limiter.process(L, R, n);
    }
    this.frame += n;
    return n;
  }
  allSoundOff(): void {
    this.queue.length = 0;
    for (const v of this.v) {
      v.live = v.on = false;
      v.midi = -1;
      v.level = 0;
      for (const s of v.s) s.buf.fill(0), (s.wait = -1);
    }
    this.bs.fill(0);
    this.last = 0;
    this.room.reset();
    this.eq.reset();
    this.limiter.reset();
  }
  sounding(): number[] {
    return this.v.filter((v) => v.live && (v.on || v.level > 1e-3)).map((v) => v.midi);
  }
  get activeVoiceCount(): number {
    return this.v.reduce((a, v) => a + Number(v.live), 0);
  }
  get activeSympatheticCount(): number {
    return 0;
  }
  keySummary(): KeySummary[] {
    return Array.from({ length: TAMBURA_HI - TAMBURA_LO + 1 }, (_, i) => ({ midi: TAMBURA_LO + i, f1: 440 * Math.pow(2, (TAMBURA_LO + i - 69) / 12), B: 0, nStrings: 2, lengthM: 0, hasDamper: true, preparation: null }));
  }
  getVisual(): object {
    return { frame: this.frame, voices: this.activeVoiceCount, sympathetic: 0, focus: null, strike: null, modes: this.modeFrequencies,
      tambura: { courses: this.v.filter((v) => v.live).map((v) => ({ midi: v.midi, on: v.on, level: v.level, down: v.down, ago: (this.frame - v.struck) / this.fs, spot: v.spot, vel: v.vel })) },
      sustain: this.sustain, soft: 0, gainReduction: this.dry ? 1 : this.limiter.reduction };
  }
}
