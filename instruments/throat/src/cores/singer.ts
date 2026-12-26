// A singer in a body: a note goes in, muscles and breath come out. The folds have no pitch to set. The singer knows her own
// body (what rate folds of this length and this tension would swing at: folds.ts, atRest), sets the muscles by that, hears
// what came, and mends it. So the body can be changed under a held note, and she keeps the note; with the ear shut the
// pitch goes where the body takes it.

import { Airway } from './airway.ts';
import { between, tuned, Tube, type Body, VOWELS, way } from './body.ts';
import { Articulators, JAW, LARYNX, LIPS, PROT, TBX, TBY, VELUM, WIDE } from '@dzhambore/voice/cores/anatomy';
import { atRest, type FoldAnatomy, Folds } from './folds.ts';

export const DEFAULTS = {
  vowel: 2, overtone: 0, jaw: 0, lips: 0, tongueX: 0, tongueY: 0, larynx: 0, nose: 0, twang: 0.3,
  register: 0.4, press: 0.5, breath: 0.1, growl: 0, whisper: 0, ear: 1,
  size: 1, neck: 1, folds: 1, weight: 1, rough: 0, sac: 0,
  vibrato: 0, rate: 5.4, scoop: 60, glide: 0.03, pace: 0.6, human: 0.5, legato: 0, width: 0.4, volume: 1,
};
export type Params = typeof DEFAULTS;

/** samples between decisions, and decisions between two looks at the mouth */
export const STEP = 64;
const MOUTH = 4;
/** the ear: how fast it mends the pitch (1/s), how far (octaves), and how far off a pitch may be and still be hers */
const EAR = 14, EAR_TIED = 5, EAR_MOST = 0.6, EAR_NEAR = 0.45;
/** what air and the sides' knocking add to the folds' own rate (octaves): slack … stretched */
const LIFT = [0.29, 0.5];
/** the most the stretching muscle does; past it less and less of the fold's length beats, down to this share */
const CT = 0.72, STOP = 0.45;
/** the false folds' own rate against the note's: under it, so that the vocal folds drive them and lead */
/** how long the false folds are shut to start them (s; a little longer each time), how long they are then given, how often */
const CATCH = 0.03, WAIT = 0.3, TRIES = 6;
const FALSE_RATE = [0.78, 0.9];
/** the vowels' first resonance in a man (Hz), and an open /a/'s */
const FIRST = [300, 450, 680, 480, 500, 280], OPEN = 760;
/** cmH₂O in dyn/cm² */
const CM = 980.7;

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const mix = (a: number, b: number, t: number): number => a + t * (b - a);
/** a smooth wander, −1 … 1, from three slow sines that never meet */
const wander = (t: number, s: number): number => (Math.sin(t * 2.1 + s) + Math.sin(t * 5.3 + 2.3 * s) + Math.sin(t * 11.9 + 4.1 * s)) / 3;

export class Singer {
  /** the key sung (−1: none yet), and whether it is held */
  midi = -1;
  on = false;
  asleep = true;
  velocity = 80;
  /** the note's own vowel (NaN: the knob's), its share of the stereo field */
  sung = NaN;
  /** log2 Hz meant now */
  pitch = 0;
  level = 0;
  private air: Airway;
  private readonly tube = new Tube();
  private readonly parts = new Articulators();
  private readonly mind = new Folds();
  private readonly fold: FoldAnatomy;
  private readonly shaped: Body;
  private readonly way: Float64Array;
  /** log2 of this body's size against the one `way` was drawn for, and what this one singer differs by */
  private readonly own: number;
  private readonly seed: number;
  private caught = 1;
  private tries = 0;
  private tied = false;
  private ear = 0;
  private u = 0.3;
  private lungs = 0;
  private gate = 0;
  private gain: number;
  private loud = 0;
  private since = 0;
  private clock = 0;
  private phase = 0;
  private left = 0;
  private look = 0;
  private still = 0;
  private n = 0;
  private dcX = 0;
  private dcY = 0;
  private half = 0;
  private readonly open: number;
  private readonly close: number;
  private readonly over: number;

  constructor(readonly fs: number, readonly body: Body, readonly gain0: number, index: number) {
    // (the air is stepped at 88 kHz or more: a shorter step is a finer tube)
    this.over = Math.max(1, Math.ceil(88000 / fs));
    this.air = new Airway(fs * this.over, index + 1);
    this.fold = { ...body.folds };
    this.shaped = { ...body, sac: { ...body.sac } };
    this.way = way(body);
    // several singers of one body are sisters, not copies
    this.seed = index * 1.7 + 0.4;
    this.own = index ? 0.025 * Math.sin(index * 2.4) : 0;
    this.gain = 0.5 * gain0;
    this.open = 1 - Math.exp(-1 / (0.006 * fs));
    this.close = 1 - Math.exp(-1 / (0.045 * fs));
  }

  start(midi: number, velocity: number, vowel: number, goal: number, p: Params): void {
    this.midi = midi;
    this.velocity = velocity;
    this.sung = vowel;
    this.tries = 0;
    this.caught = 0;
    if (!this.on && this.gate < 0.3) {
      this.pitch = goal - p.scoop / 1200;
      this.since = this.phase = 0;
      if (this.asleep) {
        this.air.still();
        this.lungs = 0;
        this.want(p);
        this.parts.snap();
        this.n = this.look = this.still = this.left = 0;
      }
    }
    this.on = true;
    this.asleep = false;
  }
  hush(): void {
    this.on = false;
    this.asleep = true;
    this.gate = this.level = 0;
  }

  /** where the mouth's parts are to go */
  private want(p: Params): void {
    const to = this.parts.to;
    if (p.overtone >= 1) {
      // the mouth set where one harmonic of the note rings
      const f = this.pitch + Math.log2(p.overtone) + Math.log2(p.size);
      tuned(this.way, f, to);
    } else between(VOWELS, Number.isNaN(this.sung) ? p.vowel : this.sung, to);
    // (past the mouth's first resonance the folds lose their hold, so on a high note a singer opens any vowel toward /a/,
    // the resonance kept over the note: Joliveau, Smith & Wolfe 2004)
    if (p.overtone < 1) {
      const v = clamp(Number.isNaN(this.sung) ? p.vowel : this.sung, 0, 5), i = Math.min(4, Math.floor(v)), first = mix(FIRST[i], FIRST[i + 1], v - i);
      const open = clamp((1.25 * 2 ** this.pitch * this.span - first) / Math.max(60, OPEN - first), 0, 1);
      for (let j = 0; j < to.length; j++) to[j] += open * (VOWELS[2][j] - to[j]);
      to[JAW] += 0.3 * open;
      to[LIPS] += 0.4 * open * open;
    }
    to[JAW] += 1.2 * p.jaw;
    to[LIPS] = Math.max(p.jaw < -0.9 ? 0 : 0.1, to[LIPS] * (1 - 0.7 * Math.max(0, p.lips)) + 0.6 * p.jaw * (p.jaw > 0 ? 1 : 0.5));
    to[PROT] += p.lips * (p.lips > 0 ? 1 : 0.2);
    to[WIDE] += -0.5 * p.lips;
    to[TBX] += 1.3 * p.tongueX;
    to[TBY] += 0.9 * p.tongueY;
    to[LARYNX] += 1.3 * p.larynx;
    to[VELUM] = -0.15 + 1.2 * clamp(p.nose + this.body.nose, 0, 1);
  }

  /** the muscles for a place on the way up, 0 … 1 */
  private muscles(f: Folds, u: number, p: Params): void {
    const ct = CT * Math.min(1, u / 0.8), stop = Math.max(0, (u - 0.8) / 0.2);
    const ta = (0.04 + 0.6 * p.register) * (1 - 0.6 * u);
    this.fold.length = this.long * (1 - (1 - STOP) * stop);
    f.muscles(this.fold, ct, ta, this.shut);
  }
  /** the tube's length now against a man's */
  private span = 1;
  private long = 1;
  private shut = 0.5;

  /** STEP samples' worth of muscle; `goal`: the note meant (log2 Hz), `breath`: 0 … 1.5, `push` the key's */
  private decide(p: Params, goal: number, breath: number, push: number): void {
    const { body, air, fold } = this, dt = STEP / this.fs;
    const near = (tau: number) => 1 - Math.exp(-dt / tau);
    this.since += dt;
    this.clock += dt;
    const t = this.clock, h = p.human;

    // ---- the body as it is now
    const own = 1 + this.own;
    this.long = body.folds.length * p.folds * own;
    fold.thick = body.folds.thick * Math.sqrt(p.folds);
    fold.mucosa = body.folds.mucosa * p.weight;
    fold.uneven = body.folds.uneven + 0.15 * p.rough;
    const w = p.whisper;
    this.shut = mix(0.455, 0.515, p.press) - 0.02 * p.breath - 0.12 * w;

    // ---- the pitch: the way to it, the vibrato, the ear
    this.pitch += (goal - this.pitch) * near(this.since < 0.25 ? 0.045 : Math.max(0.004, p.glide));
    this.phase += dt * p.rate * (1 + 0.06 * h * wander(t, this.seed + 3));
    const swing = (p.vibrato / 1200) * clamp((this.since - 0.25) / 0.5, 0, 1) * Math.sin(2 * Math.PI * this.phase);
    const call = this.pitch + swing + (h * 9 * wander(0.8 * t, this.seed)) / 1200 + (h * this.own * 4) / 12;
    air.expect(2 ** call);
    const heard = air.heard();
    if (this.on && this.since > 0.05 && heard > 0) {
      const off = call - Math.log2(heard);
      if (Math.abs(off) < EAR_NEAR) this.ear = clamp(this.ear + (this.tied ? EAR_TIED : EAR) * dt * off, -EAR_MOST, EAR_MOST);
    }
    this.ear *= p.ear;
    const { mind } = this;
    let lo = 0, hi = 1;
    for (let i = 0; i < 12; i++) {
      const u = (lo + hi) / 2;
      this.muscles(mind, u, p);
      if (Math.log2(atRest(mind)) + mix(LIFT[0], LIFT[1], u) - 2 * Math.max(0, u - 0.85) - 0.1 * (0.6 - push) < call + this.ear) lo = u;
      else hi = u;
    }
    this.u = (lo + hi) / 2;
    this.muscles(air.folds, this.u, p);

    // ---- the breath: more for a harder key, for pressed folds and for small stiff ones
    const need = (5.2 + 7 * push) * (1 + 0.7 * Math.max(0, p.press - 0.5) + 0.35 * this.u) * breath * (1 + 0.05 * h * wander(1.7 * t, this.seed + 1));
    const to = this.on ? CM * clamp(need * (1 - 0.35 * w), 0, 24) : 0;
    this.lungs += (to - this.lungs) * near(this.on ? 0.022 : 0.05);
    air.lungs = this.lungs;
    air.chink = body.chink + 0.05 * p.breath * p.breath + 0.03 * w;
    air.hiss = 0.12 + 0.9 * p.breath + 1.5 * w;

    // ---- the false folds, drawn in over the vocal folds: driven by them, they beat once for every two
    const grip = clamp(p.growl, 0, 1);
    air.held = grip > 0.02;
    this.tied = false;
    // (drawn in on a voice already going they only tremble; a singer starts them with a catch in the throat, and again
    // if they did not take)
    this.caught += dt;
    if (grip < 0.65 || !this.on) this.tries = 0;
    else if (this.tries < TRIES && this.caught > WAIT && air.fallen < 0.02) {
      this.caught = 0;
      this.tries++;
    }
    if (air.held) {
      // two masses on hard ground, tuned to a share of the note; the share, the weight and the gap at which the pairs lock
      // one to two were searched for in a man, under F#2 and over it (heavier false folds: higher), and go with the length of the folds
      const v = air.false, high = +(this.pitch > 6.5 + Math.log2(body.false)), scale = this.long / 1.6;
      // (the upper way of locking goes with the ear, both pairs mended together and slower)
      this.tied = high > 0;
      const f = mix(FALSE_RATE[0], FALSE_RATE[1], high) * 2 ** (call + high * this.ear), om = 2 * Math.PI * f, heavy = (body.false * mix(65, 90, high)) / f;
      v.L = 1.4 * scale;
      v.T = 0.45 * scale;
      v.z = 0.3 * scale;
      v.m1 = 0.105 * heavy;
      v.m2 = 0.04 * heavy;
      v.k1 = v.m1 * om * om;
      v.k2 = v.m2 * om * om;
      v.kc = 0.6 * v.k1;
      v.kb = 1e12;
      v.mb = 1e6;
      v.z1 = v.z2 = v.zb = 0.09;
      v.g1 = v.g2 = scale * (0.26 * (1 - grip) ** 1.5 + mix(0.03, 0.005, high));
      if (this.tries && this.caught < CATCH * (1 + 0.5 * (this.tries - 1))) v.g1 = v.g2 = -0.02 * scale;
    }

    // ---- the mouth
    if (--this.look <= 0) {
      this.look = MOUTH;
      this.span = (0.53 * body.neck * p.neck + 0.47 * body.mouth) * p.size;
      this.want(p);
      this.parts.step(MOUTH * dt, p.pace);
      const b = this.shaped, s = p.size * own;
      b.neck = body.neck * p.neck * s;
      b.mouth = body.mouth * s;
      b.girth = body.girth * (0.4 + 0.6 * s);
      this.tube.shape(this.parts.x);
      this.tube.measure(b);
      const collar = body.collar * mix(1.7, 0.45, clamp(p.twang, 0, 1)) * (1 - 0.5 * grip * grip);
      const room = body.sac.room + 60 * p.sac * s * s * s;
      if (room > 0.5) {
        b.sac.room = room;
        b.sac.neck = body.sac.neck;
        b.sac.long = body.sac.long;
      }
      const v = this.tube.velumAt;
      air.loss = p.overtone >= 1 ? 0.55 : 1;
      air.shape(this.tube.length, (out, dx, n) => this.tube.fill(out, dx, n, b, collar), v, 1.1 * Math.max(0, this.parts.x[VELUM]), room > 0.5 ? { at: 0.3 * v, neck: b.sac.neck, long: b.sac.long, room } : null, this.n ? MOUTH * STEP * this.over : 1);
      this.still = 0;
    }
    if (this.still < MOUTH) {
      // (a note from silence begins with the mouth in its place: there in one step, and then still)
      air.tighten(this.n ? STEP * this.over : 1);
      this.still = this.n ? this.still + 1 : MOUTH;
    }
    this.n++;

    // ---- how loud: half of what bodies and vowels differ by is ridden out, as a singer near a microphone does
    if (this.on && this.since > 0.06 && this.loud > 1e-4) {
      const even = this.gain0 * clamp((0.22 * (0.55 + 0.45 * push * breath)) / (this.gain0 * this.loud), 0.12, 6) ** 0.7;
      this.gain += (even - this.gain) * near(this.since < 0.3 ? 0.05 : 0.25);
    }
    if (!this.on && this.gate < 1e-4) this.hush();
  }

  /** `n` samples added to L and R at `at` */
  sing(L: Float32Array | Float64Array, R: Float32Array | Float64Array, at: number, n: number, p: Params, goal: number, breath: number, push: number, pan: number): void {
    const l = Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2 * p.volume, r = Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2 * p.volume;
    const { air, over } = this, slow = 1 - Math.exp(-1 / (0.03 * this.fs));
    for (let i = 0; i < n && !this.asleep; i++) {
      if (this.left-- <= 0) {
        this.decide(p, goal, breath, push);
        this.left = STEP - 1;
        if (this.asleep) return;
      }
      let y = 0;
      // (two steps a sample, their mean smoothed by the one before: what little is over half the rate stays out)
      for (let j = 0; j < over; j++) {
        const s = air.step();
        y += 0.5 * (s + this.half);
        this.half = s;
      }
      y /= over;
      this.dcY = y - this.dcX + 0.9975 * this.dcY;
      this.dcX = y;
      this.gate += (+this.on - this.gate) * (this.on ? this.open : this.close);
      const x = this.dcY;
      this.loud += (Math.abs(x) - this.loud) * slow;
      y = x * this.gain * this.gate;
      const a = Math.abs(y);
      this.level = a > this.level ? a : this.level * 0.9995;
      if (a > 0.5) y = Math.sign(y) * (0.5 + 0.25 * Math.tanh((a - 0.5) / 0.25));
      L[at + i] += l * y;
      R[at + i] += r * y;
    }
  }
  /** the rate her folds beat at now (Hz; 0: not evenly) */
  heard = (): number => this.air.heard();
}
