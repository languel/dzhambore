// Things that are struck: bars, heads, sheets and strings, each the sum of its standing waves
// (struckmodes.ts), every one a damped oscillator stepped exactly from sample to sample. What strikes is a
// weight on a stiffening spring (F = K·δ^α, Hertz; felt and flesh the same with their own exponent),
// solved with the waves it lands on at each step, so how long it stays, and so how bright the stroke is,
// comes of both. A second stroke on something still ringing adds to what is there.
//
// Around them: a hand that rests and damps the waves that move under it; a stretched or bent thing sounding
// sharp (or a gong flat) while it swings far; loose snares that lie against it and are thrown off; a tuned
// tube under a bar, with the vibraphone's turning fan; a shell, gourd or soundboard (bodymodes' kind of
// resonances); a room and a place to play in (post.ts, places.ts).

import { BODIES } from './fdinstruments.ts';
import type { BodyModeSpec } from './fdstring.ts';
import { Place, PLACES } from './places.ts';
import { Limiter, Room } from '@dzhambore/engine/dsp/post';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { at } from './struckmodes.ts';
import { MALLETS, STRUCK_RECIPES, fromStruckRecipe, volume, type Mallet, type PieceSpec, type StruckSpec } from './struckinstruments.ts';
import { clamp } from '@dzhambore/engine/dsp/util';

export interface Strike {
  /** s from the start of the piece */
  t: number;
  /** which object */
  p: number;
  /** where on it: 0…1 across (along a bar or string), 0…1 down */
  x: number;
  y: number;
  /** how hard, 0…1 */
  v: number;
  mallet?: Mallet;
  /** a hand resting on it: where, how heavily (0…1), for how long (s; 0: only takes its hand off) */
  damp?: { x: number; y: number; k: number; dur: number };
  /** only the hand, no stroke */
  quiet?: boolean;
}

export interface StruckView {
  /** per object: how far each of its modes has swung since the last picture */
  amps: Float32Array[];
  /** the object struck last and where */
  last: { p: number; x: number; y: number; n: number };
  /** the force of the last stroke, sampled from its first touch, N */
  force: Float32Array;
  /** how long it was on, ms */
  contact: number;
  /** how far the objects are from their pitch just now, semitones */
  bend: number;
  hz: number;
  time: number;
  playing: boolean;
}

export const FORCE_POINTS = 120;
const CTRL = 64;
const BEATERS = 12;
const SNARES = 5;
/** where the snares (or shells) lie */
const SNARE_AT: [number, number][] = [[0.5, 0.32], [0.42, 0.55], [0.58, 0.62], [0.3, 0.4], [0.68, 0.42]];

class Piece {
  readonly n: number;
  readonly q: Float64Array;
  readonly q1: Float64Array;
  private readonly a: Float64Array;
  private readonly b: Float64Array;
  /** what a force on the object does to each mode in one step, per unit of the mode's shape there */
  readonly g: Float64Array;
  /** how much of each mode is heard */
  readonly w: Float64Array;
  readonly extra: Float64Array;
  readonly peak: Float32Array;
  live = false;
  bend = 1;
  /** until when a hand is on it, in frames */
  handUntil = 0;
  // the tube under it
  tb = 0;
  ta1 = 0;
  ta2 = 0;
  t1 = 0;
  t2 = 0;
  i1 = 0;
  i2 = 0;
  /** where the snares lie, per snare and mode */
  readonly under: Float64Array[];

  constructor(readonly spec: PieceSpec, readonly k: number) {
    const n = (this.n = spec.f.length);
    this.q = new Float64Array(n);
    this.q1 = new Float64Array(n);
    this.a = new Float64Array(n);
    this.b = new Float64Array(n);
    this.g = new Float64Array(n);
    this.w = new Float64Array(n);
    this.extra = new Float64Array(n);
    this.peak = new Float32Array(n);
    const { shape } = spec;
    for (let i = 0; i < n; i++) {
      const m = spec.mode[i];
      // a sheet is heard by the air it moves as a whole, and less by what its halves cancel; short waves
      // carry further than long ones for the same swing
      const air = volume(shape, m);
      const near = at(shape, m, 0.37, 0.29);
      this.w[i] = shape.dims === 2 ? air + 0.22 * near : spec.tube ? 0.8 * near : near;
    }
    this.under = SNARE_AT.map(([x, y]) => Float64Array.from(spec.mode, (m) => at(shape, m, x, y)));
    const f = spec.f[spec.mode.indexOf(spec.principal)] ?? spec.f[0];
    const w = 2 * Math.PI * Math.min(f * 1.004, 0.4 / k) * k;
    const al = Math.sin(w) / (2 * 28);
    this.tb = al / (1 + al);
    this.ta1 = (-2 * Math.cos(w)) / (1 + al);
    this.ta2 = (1 - al) / (1 + al);
    this.tune();
  }

  /** the step's coefficients, from the pitches as they are now bent and what rests on it */
  tune(): void {
    const { spec, k } = this;
    for (let i = 0; i < this.n; i++) {
      const f = Math.min(spec.f[i] * this.bend, 0.45 / k);
      const sig = spec.sig[i] + this.extra[i];
      const R = Math.exp(-sig * k);
      const wd = 2 * Math.PI * f;
      const th = wd * k;
      this.a[i] = 2 * R * Math.cos(th);
      this.b[i] = R * R;
      // (an impulse F·k gives a mass-normalised mode the velocity φF·k/M)
      this.g[i] = (k * R * Math.sin(th)) / (wd * spec.mass);
    }
  }

  step(): void {
    const { q, q1, a, b, n } = this;
    for (let i = 0; i < n; i++) {
      const next = a[i] * q[i] - b[i] * q1[i];
      q1[i] = q[i];
      q[i] = next;
    }
  }

  clear(): void {
    this.q.fill(0);
    this.q1.fill(0);
    this.t1 = this.t2 = this.i1 = this.i2 = 0;
    this.live = false;
  }
}

class Beater {
  on = false;
  piece = 0;
  /** where it is (towards the object is up) and was, m */
  y = 0;
  y1 = 0;
  K = 0;
  alpha = 2;
  mass = 0.03;
  /** the object's shape where it lands, per mode */
  readonly phi = new Float64Array(256);
  G = 0;
  touched = false;
  age = 0;
}

export class StruckInstrument {
  readonly fs: number;
  private readonly k: number;
  spec!: StruckSpec;
  private pieces: Piece[] = [];
  private beaters = Array.from({ length: BEATERS }, () => new Beater());
  room = 0.3;
  volume = 1;
  playing = false;
  private strikes: Strike[] = [];
  private next = 0;
  private t0 = 0;
  private loop = 0;
  private frame = 0;
  private gain = 1;
  /** the swing of a full stroke, to measure bending against */
  private full = 1;
  private now = 0;
  private bend = 0;
  private last = { p: 0, x: 0.5, y: 0.5, n: 0 };
  private force = new Float32Array(FORCE_POINTS);
  private forceOf: Beater | null = null;
  private forceAt = 0;
  private contact = 0;
  private snY = new Float64Array(SNARES);
  private snV = new Float64Array(SNARES);
  private body: BodyModeSpec[] = [];
  private bc = new Float64Array(0);
  private bs = new Float64Array(0);
  private hpA = 0;
  private hpX = 0;
  private hpY = 0;
  private roomFx: Room;
  private place: Place;
  readonly limiter: Limiter;
  /** no room and no limiter: a mixing desk follows */
  dry = false;
  private roomSet = -1;
  private pump = new Pump(CTRL);

  constructor(fs: number, instrument: string | StruckSpec = 'marimba') {
    this.fs = fs;
    this.k = 1 / fs;
    this.roomFx = new Room(fs);
    this.place = new Place(fs);
    this.limiter = new Limiter(fs);
    this.setSpec(typeof instrument === 'string' ? fromStruckRecipe(STRUCK_RECIPES[instrument]) : instrument);
  }

  setSpec(spec: StruckSpec): void {
    this.spec = spec;
    this.pieces = spec.pieces.map((p) => new Piece(p, this.k));
    const body = spec.resonator === 'gourd' ? BODIES.gourd : spec.resonator === 'shell' ? BODIES['long box'] : spec.resonator === 'soundboard' ? BODIES['long soundboard'] : null;
    this.body = body?.body ?? [];
    this.bc = new Float64Array(this.body.length * 3);
    this.bs = new Float64Array(this.body.length * 2);
    this.body.forEach((m, i) => {
      const w = (2 * Math.PI * Math.min(m.f, 0.45 * this.fs)) / this.fs;
      const al = Math.sin(w) / (2 * m.q);
      this.bc[3 * i] = al / (1 + al);
      this.bc[3 * i + 1] = (-2 * Math.cos(w)) / (1 + al);
      this.bc[3 * i + 2] = (1 - al) / (1 + al);
    });
    this.hpA = Math.exp((-2 * Math.PI * 30) / this.fs);
    this.calibrate();
    this.stop();
    this.clear();
  }

  /** more objects of the same kind beside the recipe's own (its loudness stays as the recipe's were tried) */
  addPieces(more: PieceSpec[]): void {
    this.pieces.push(...more.map((p) => new Piece(p, this.k)));
  }

  /** which objects are ringing */
  ringing(): number[] {
    return this.pieces.flatMap((p, i) => (p.live ? [i] : []));
  }

  /** everything still at once */
  silence(): void {
    this.stop();
    this.clear();
  }

  private clear(): void {
    for (const p of this.pieces) {
      p.clear();
      p.extra.fill(0);
      p.bend = 1;
      p.handUntil = 0;
      p.tune();
      p.peak.fill(0);
    }
    for (const b of this.beaters) b.on = false;
    this.snY.fill(0);
    this.snV.fill(0);
    this.bs.fill(0);
    this.hpX = this.hpY = 0;
    this.force.fill(0);
    this.forceOf = null;
    this.contact = 0;
    this.bend = 0;
    this.pump.reset();
  }

  /** one stroke on each of a few objects, tried out to find how loud and how far it swings */
  private calibrate(): void {
    let loud = 1e-12;
    let full = 1e-12;
    const some = [...new Set([0, this.pieces.length >> 1, this.pieces.length - 1])];
    for (const i of some) {
      const piece = this.pieces[i];
      this.strikeNow(i, this.spec.object === 'plate' ? 0.3 : 0.37, this.spec.object === 'plate' ? 0.35 : 0.42, 0.75);
      for (let t = 0; t < 0.05 * this.fs; t++) {
        const y = this.sample();
        loud = Math.max(loud, Math.abs(y));
        if (t % CTRL === 0) full = Math.max(full, this.swing(piece));
      }
      piece.clear();
      for (const b of this.beaters) b.on = false;
    }
    this.gain = 0.3 / loud;
    this.full = full * 2;
    this.last = { p: 0, x: 0.5, y: 0.5, n: 0 };
  }

  private swing(p: Piece): number {
    let e = 0;
    for (let i = 0; i < p.n; i++) {
      const v = (p.q[i] - p.q1[i]) / this.k;
      const x = 2 * Math.PI * p.spec.f[i] * p.q[i];
      e += v * v + x * x;
    }
    return e * p.spec.mass;
  }

  setPlace(id: string): void {
    this.place.set(PLACES[id] ?? PLACES.room);
  }

  play(strikes: Strike[], loop = 0): void {
    this.stop();
    this.strikes = strikes;
    this.loop = loop;
    this.next = 0;
    this.t0 = this.frame;
    this.playing = strikes.length > 0;
  }

  /** the same loop with other strokes, from where it now is */
  replace(strikes: Strike[], loop: number): void {
    if (!this.playing || !this.loop) return this.play(strikes, loop);
    const t = ((this.frame - this.t0) / this.fs) % loop;
    this.t0 = this.frame - Math.round(t * this.fs);
    this.strikes = strikes;
    this.loop = loop;
    this.next = strikes.findIndex((s) => s.t > t);
    if (this.next < 0) this.next = strikes.length;
  }

  /** no more strokes; what rings rings on */
  stop(): void {
    this.playing = false;
  }

  /** a stroke now, from a hand */
  strike(s: Omit<Strike, 't'>): void {
    this.act({ ...s, t: 0 });
  }

  /** a hand laid on object p, or taken off (k 0) */
  damp(p: number, x: number, y: number, k: number, dur = Infinity): void {
    const piece = this.pieces[p];
    if (!piece) return;
    const { spec } = piece;
    for (let i = 0; i < piece.n; i++) {
      const phi = at(spec.shape, spec.mode[i], x, y);
      piece.extra[i] = 45 * k * phi * phi;
    }
    piece.handUntil = dur === Infinity ? Infinity : this.frame + Math.round(dur * this.fs);
    piece.tune();
  }

  private act(s: Strike): void {
    const piece = this.pieces[s.p];
    if (!piece) return;
    if (s.damp) {
      if (s.damp.dur > 0) this.damp(s.p, s.damp.x, s.damp.y, s.damp.k, s.damp.dur);
      else this.damp(s.p, s.damp.x, s.damp.y, 0, 0);
    }
    if (!s.quiet) this.strikeNow(s.p, s.x, s.y, s.v, s.mallet);
  }

  private strikeNow(p: number, x: number, y: number, v: number, mallet: Mallet = this.spec.mallet): void {
    const piece = this.pieces[p];
    let b = this.beaters[0];
    for (const o of this.beaters) {
      if (!o.on) {
        b = o;
        break;
      }
      if (o.age > b.age) b = o;
    }
    const m = MALLETS[mallet] ?? MALLETS[this.spec.mallet];
    const speed = 0.25 + 3.2 * clamp(v, 0, 1) ** 1.6;
    b.on = true;
    b.piece = p;
    b.mass = m.mass;
    b.alpha = m.alpha;
    // (the stiffness that would hold a hard floor for that long)
    b.K = m.mass / (m.contact / 3.2) ** (m.alpha + 1);
    let G = 0;
    let u = 0;
    let u1 = 0;
    for (let i = 0; i < piece.n; i++) {
      const phi = at(piece.spec.shape, piece.spec.mode[i], x, y);
      b.phi[i] = phi;
      G += phi * phi * piece.g[i];
      u += phi * piece.q[i];
      u1 += phi * piece.q1[i];
    }
    b.G = G;
    // it meets the surface where the surface now is, coming at it
    b.y = u;
    b.y1 = u1 - speed * this.k;
    b.y1 = Math.min(b.y1, u - speed * this.k);
    b.touched = false;
    b.age = 0;
    piece.live = true;
    this.last = { p, x, y, n: this.last.n + 1 };
    this.force.fill(0);
    this.forceOf = b;
    this.forceAt = 0;
    this.contact = 0;
  }

  /** one sample of what the objects, the resonators and the loose things give */
  private sample(): number {
    const { pieces, k } = this;
    let out = 0;
    for (const p of pieces) if (p.live) p.step();

    for (const b of this.beaters) {
      if (!b.on) continue;
      const p = pieces[b.piece];
      let u = 0;
      for (let i = 0; i < p.n; i++) u += b.phi[i] * p.q[i];
      const free = 2 * b.y - b.y1;
      const eta = free - u;
      let F = 0;
      if (eta > 0) {
        // F = K (η − (G_m + G_u)·F)^α, by Newton from below
        const G = b.G + (k * k) / b.mass;
        for (let it = 0; it < 8; it++) {
          const left = eta - G * F;
          const pw = b.K * left ** (b.alpha - 1);
          const next = F - (F - pw * left) / (1 + b.alpha * pw * G);
          const done = Math.abs(next - F) < 1e-6 * next;
          F = Math.min(next, eta / G);
          if (done) break;
        }
        for (let i = 0; i < p.n; i++) p.q[i] += p.g[i] * b.phi[i] * F;
        b.touched = true;
      }
      b.y1 = b.y;
      b.y = free - ((k * k) / b.mass) * F;
      b.age++;
      if (b === this.forceOf && b.touched) {
        // one point to each quarter millisecond or so
        const every = Math.max(1, Math.round(this.fs / 8000));
        const i = Math.floor(this.forceAt / every);
        if (i < FORCE_POINTS) this.force[i] = Math.max(this.force[i], F);
        this.forceAt++;
        if (F > 0) this.contact = (this.forceAt / this.fs) * 1000;
      }
      // gone once it is well clear and going away, or given up on
      if (b.age > 0.3 * this.fs || (b.touched && F === 0 && b.y < b.y1 && b.y < u - 2e-3)) b.on = false;
    }

    const buzz = this.spec.buzz;
    const fan = this.spec.motor ? 0.55 + 0.45 * Math.cos(2 * Math.PI * this.spec.motor * (this.frame / this.fs)) : 1;
    for (const p of pieces) {
      if (!p.live) continue;
      let y = 0;
      let first = 0;
      const principal = p.spec.principal;
      for (let i = 0; i < p.n; i++) {
        const v = (p.q[i] - p.q1[i]) * p.w[i];
        y += v;
        if (p.spec.mode[i] === principal) first += v;
      }
      y /= k;
      if (p.spec.tube) {
        const inp = first / k;
        const o = p.tb * (inp - p.i2) - p.ta1 * p.t1 - p.ta2 * p.t2;
        p.i2 = p.i1;
        p.i1 = inp;
        p.t2 = p.t1;
        p.t1 = Math.abs(o) < 1e-20 ? 0 : o;
        y += 3 * fan * o;
      }
      out += y;
    }

    // loose things lying on the last one struck, pressed lightly to it and thrown off when it jumps
    if (buzz > 0) {
      const p = pieces[this.last.p];
      if (p?.live) {
        for (let s = 0; s < SNARES; s++) {
          const phi = p.under[s];
          let u = 0;
          for (let i = 0; i < p.n; i++) u += phi[i] * p.q[i];
          const press = u - this.snY[s];
          // (soft enough that one step cannot throw it through: 8 kN/m on half a gram)
          const F = press > 0 ? 8e3 * buzz * press : 0;
          this.snV[s] += k * ((F - 0.012 * (1 + s * 0.2)) / 5e-4 - 40 * this.snV[s]);
          this.snY[s] += k * this.snV[s];
          if (F > 0) {
            for (let i = 0; i < p.n; i++) p.q[i] -= p.g[i] * phi[i] * F;
            out += 6e-3 * buzz * F * (s & 1 ? -1 : 1);
          }
        }
      }
    }
    return out;
  }

  /** called every 64 samples, for whoever plays it */
  tick: (() => void) | null = null;

  private control(): void {
    const t = (this.frame - this.t0) / this.fs;
    if (this.playing && this.loop && t >= this.loop) {
      this.t0 += Math.round(this.loop * this.fs);
      this.next = 0;
      return this.control();
    }
    if (this.playing) {
      while (this.next < this.strikes.length && this.strikes[this.next].t <= t) this.act(this.strikes[this.next++]);
      if (!this.loop && this.next >= this.strikes.length) this.playing = false;
    }
    if (this.roomSet !== this.room) {
      this.roomFx.configure(this.room);
      this.roomSet = this.room;
    }
    this.now = 0;
    for (let i = 0; i < this.pieces.length; i++) {
      const p = this.pieces[i];
      if (p.handUntil && this.frame >= p.handUntil) {
        p.handUntil = 0;
        p.extra.fill(0);
        p.tune();
      }
      if (!p.live) continue;
      const e = this.swing(p);
      for (let m = 0; m < p.n; m++) {
        const a = Math.abs(p.q[m]);
        if (a > p.peak[m]) p.peak[m] = a;
      }
      const semis = this.spec.glide * Math.min(1.5, e / this.full);
      const bend = 2 ** (semis / 12);
      if (Math.abs(bend - p.bend) > 2e-4 || (bend === 1 && p.bend !== 1)) {
        p.bend = bend;
        p.tune();
      }
      if (i === this.last.p) this.bend = semis;
      // still: forget it until it is struck again
      if (e < this.full * 1e-8 && !this.beaters.some((b) => b.on && b.piece === i)) p.clear();
    }
  }

  private run(L: Float64Array, len: number): void {
    const { bc, bs, body } = this;
    for (let t = 0; t < len; t++) {
      if (this.frame % CTRL === 0) {
        this.tick?.();
        this.control();
      }
      const dry = this.sample() * this.gain;
      let y = dry;
      for (let m = 0; m < body.length; m++) {
        const b = bc[3 * m];
        let v = b * dry + bs[2 * m];
        if (v < 1e-20 && v > -1e-20) v = 0;
        bs[2 * m] = -bc[3 * m + 1] * v + bs[2 * m + 1];
        bs[2 * m + 1] = -b * dry - bc[3 * m + 2] * v;
        y += 0.5 * body[m].g * v;
      }
      const hp = this.hpA * (this.hpY + y - this.hpX);
      this.hpX = y;
      this.hpY = Math.abs(hp) < 1e-20 ? 0 : hp;
      L[t] = this.hpY;
      this.frame++;
    }
  }

  private block = (l: Float64Array, r: Float64Array): number => {
    this.run(l, CTRL);
    for (let t = 0; t < CTRL; t++) r[t] = l[t] = l[t] * this.volume;
    if (!this.dry) this.roomFx.process(l, r, CTRL, 1, this.room * 0.7);
    this.place.process(l, r, CTRL);
    if (!this.dry) this.limiter.process(l, r, CTRL);
    return CTRL;
  };

  process(L: Float32Array | Float64Array, R: Float32Array | Float64Array, n: number): void {
    this.pump.pull(L, R, n, this.block);
  }

  view(): StruckView {
    const amps = this.pieces.map((p) => {
      const out = p.peak.slice();
      p.peak.fill(0);
      return out;
    });
    const p = this.pieces[this.last.p];
    return {
      amps,
      last: { ...this.last },
      force: this.force.slice(),
      contact: this.contact,
      bend: p?.live ? this.bend : 0,
      hz: p?.live ? p.spec.f[Math.max(0, p.spec.mode.indexOf(p.spec.principal))] * p.bend : 0,
      time: this.playing ? (this.frame - this.t0) / this.fs : 0,
      playing: this.playing,
    };
  }
}
