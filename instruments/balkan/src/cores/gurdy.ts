// The hurdy-gurdy (лайерна, vielle à roue): strings rubbed by the rosined rim of a wheel that a crank turns. What makes
// it not a fiddle:
//
// * The bow never ends. Every string on the wheel is driven by one rim at one speed, so the drones and the tune swell
//   together with the crank, and a new note is a key, not a stroke. The wheel is about 17 cm across and its strings about
//   35 cm long (makers' and museum figures: NMM 13179, 35.0 cm; builders' forums, 14–18 cm wheels, 33–39 cm strings).
//   No wheel is quite round: the pressure breathes once a turn (`round`).
// * Keys push wooden tangents against the strings: hard stops that shorten the string between the wheel and themselves. The
//   wheel stays where it is, so the higher the note the further along the string, by proportion, it is rubbed.
// * The tune is on two strings in unison, a few cents apart; a third, an octave under, has the notes below G4 and can
//   double the others (`octave`).
// * Four drones: the trompette, the mouche a fourth under it, the petit bourdon an octave under the trompette, the gros
//   bourdon an octave under the mouche (en.wikipedia "Hurdy-gurdy", Terminology). They are tuned to the tune's tonic
//   (`tonic`, CC_DRONE), as players retune and choose theirs.
// * The trompette stands on the chien, a loose bridge with one foot free. While the wheel turns evenly the string holds that
//   foot down on the soundboard; a jerk of the wrist speeds the wheel, the string's saw-tooth force overcomes what holds
//   the foot, and it leaves the board and comes back on it once a period: the buzz. A one-sided contact, as Padilla & Gibiat
//   (Forum Acusticum 2005) describe and measure it on the marine trumpet, the other instrument with such a bridge: a mass
//   on a spring stopped by the table one way, knocking in the string's slip, its free play some 20 µm. Here: the foot's mass,
//   what presses it down (`tirant`, the peg that sets it), and the board's stiffness under it.
//
// The strings are bowed.ts's: a delay line each, the same friction curve over the contact's width, one passive junction
// at the bridge with a modal body. The dimensions above are cited; tensions, the body's modes, the foot's mass and the
// board's stiffness are estimates. No recording was fitted.
//
// A liberty: with no key down the open strings of a real one go on sounding; here they are lifted off the wheel, as
// players do with a string they want silent, so that a rest in the tune is one. The drones run on while the wheel turns.
import { CC_DRONE, CC_DYNAMICS, DYN_TAU, type ExciteTrace, type InstrumentCore, type InstrumentEvent, type KeySummary } from '@dzhambore/engine/contract';
import { contactTaps, MU_D, MU_S, V0 } from '@dzhambore/symphonic/cores/bowed';
import { BiquadChain, Limiter, Room, type Seat } from '@dzhambore/engine/dsp/post';
import { biquadHighpass, biquadHighShelf, biquadPeaking, designLossFilter, onePolePhaseDelay } from '@dzhambore/engine/dsp/filters';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { clamp, Human, LN1000, mulberry32, playerCents, playerSeed } from '@dzhambore/engine/dsp/util';

export const GURDY_LO = 55;
export const GURDY_HI = 91;

export interface GurdyParams {
  /** the crank's speed, × (1: 1.55 turns a second at velocity 80) */
  crank: number;
  /** how hard the strings lie on the wheel (their cotton), of Schelleng's maximum */
  cotton: number;
  /** the drones beside the tune: 0 lifted off … 1 … 1.5 */
  drones: number;
  /** the mouche and the gros bourdon, a fifth in the drone: 0 the tonic alone … 1 */
  fifth: number;
  /** the wrist's jerk at each note, by its velocity: 0 an even wheel … 2 */
  coup: number;
  /** the peg: how much more than the even wheel it takes to lift the chien (0 buzzing always … 1 hardly ever) */
  tirant: number;
  /** the low string an octave under the tune: 0 off … 1 */
  octave: number;
  /** the two chanterelles apart, cents */
  course: number;
  vibrato: number;
  /** the wheel's eccentricity: 0 true … 2 */
  round: number;
  /** the tonic the drones are tuned to (a MIDI note of any octave) */
  tonic: number;
  human: number;
  room: number;
  volume: number;
  seat?: Seat | null;
}
export const GURDY_DEFAULTS: GurdyParams = { crank: 1, cotton: 0.32, drones: 1, fifth: 0.6, coup: 1, tirant: 0.12, octave: 0.25, course: 3, vibrato: 5, round: 1, tonic: 60, human: 1, room: 0.35, volume: 1 };

const N = 64;
const BUF = 1 << 13;
const TRACE = 2048;
/** the strings' length (m), the wheel's radius and where it stands from the bridge (m) */
const LEN = 0.35, RADIUS = 0.085, AT = 0.024;
/** the rim's width along the string (m) */
const RIM = 0.005;
/** the chien: the free foot's mass (kg), its frequency on the board (Hz), what a knock loses, how much of a knock the
 *  board takes beside a string's own force */
const FOOT = { m: 0.0012, f: 2300, loss: 0.5, to: 6 };
/** the wheel: how fast the crank takes it up and lets it run down (s), how long it runs on after a key by hand and how far
 *  it looks for the next note (s) */
const WHEEL = { up: 0.07, down: 0.16, run: 0.7, look: 2.5, lead: 0.14 };

const HI1 = 0, HI2 = 1, LOW = 2, TROMP = 3, MOUCHE = 4, PETIT = 5, GROS = 6, SYM = 7, NS = 11;
/** tension (N) and coupling to the bridge of each string; the four sympathetic ones last */
const TENSION = [46, 46, 40, 44, 42, 46, 52, 30, 30, 30, 30];
const COUPLE = [0.62, 0.62, 0.62, 0.5, 0.42, 0.45, 0.42, 0.22, 0.22, 0.22, 0.22];
/** each string’s share of the cotton’s force. The mouche wants a little more than the tune to slip once a period; the two
 *  bourdons would want twice as much, but pressed so they sound up to 60 cents flat (five tonics, three dynamics), so they
 *  are left light, in tune, and slip several times a period: brighter than one clean slip would be */
export const GRIP = [1, 1, 1, 1, 1.2, 1, 1];
const NAME = ['chanterelle', 'chanterelle', 'low chanterelle', 'trompette', 'mouche', 'petit bourdon', 'gros bourdon', 'sympathetic', 'sympathetic', 'sympathetic', 'sympathetic'];

/** a shallow lute-backed body: the air, the first plate modes [Hz, loss factor, mass kg, radiation]; more above them */
const BODY: [number, number, number, number][] = [[170, 0.2, 0.5, 0.5], [285, 0.16, 0.45, 0.7], [420, 0.14, 0.38, 0.9], [590, 0.13, 0.34, 1], [770, 0.12, 0.35, 0.9]];
const HILL = { lo: 900, hi: 6000, spacing: 70, mass: 0.32, eta: 0.11 };
const EQ: [number, number, number][] = [[240, -2, 0.8], [1100, 3, 0.9], [2400, 4, 1.1]];
const BRIDGE_Y = 0.02;
const GAIN = 6.5;

const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

class GStr {
  buf = new Float64Array(BUF);
  midi = 60;
  Z = 0.3;
  D = 100;
  to = 100;
  a = 0;
  b = 0.9;
  ly = 0;
  /** on the wheel: how much of its force (0 lifted … 1), glided */
  on = 0;
  want = 0;
  tau = 0.012;
  force = 0;
  stick = true;
  side = 1;
  noise = 0;
  level = 0;
  peak = 0;
  W = 1.5;
  kI = new Int32Array(64);
  kH = new Float64Array(64);
}

export class GurdyCore implements InstrumentCore {
  readonly id = 'hurdy-gurdy' as const;
  readonly fs: number;
  frame = 0;
  sustain = 0;
  soft = 0;
  maxVoices = 2;
  sympatheticAllowed = true;
  params: GurdyParams;
  readonly modeFrequencies: Float64Array;
  readonly str: GStr[] = [];
  /** the wheel: its angle (turns), the rim's speed (m/s), the wrist's jerk (0…) */
  readonly wheel = { turn: 0, v: 0, jerk: 0, base: 0.8 };
  /** the chien's foot: its height over the board (m, − pressed in), its speed, knocks since it was last read, the buzz's level */
  readonly dog = { y: 0, v: 0, force: 0, hold: 1, buzz: 0, off: 0 };
  queue: { frame: number; ev: InstrumentEvent }[] = [];
  private ahead: { on: number; off: number }[] = [];
  private keys: { midi: number; vel: number }[] = [];
  private note = -1;
  private vel = 80;
  private lastOff = -1e12;
  private startedAt = 0;
  private bend = 0;
  private tune: number;
  private expr = 1;
  private dyn = 0;
  private dynTo = 0;
  private drone: number | null = null;
  private clack = 0;
  private loose = 0;
  private vibPhase = 0;
  private drift = new Float64Array(2);
  private dry: boolean;
  private rng: () => number;
  private hum: Human;
  private pump = new Pump(N);
  private eq = new BiquadChain();
  private room: Room;
  readonly limiter: Limiter;
  private K: number;
  private mb0: Float64Array;
  private mb2: Float64Array;
  private ma1: Float64Array;
  private ma2: Float64Array;
  private s1: Float64Array;
  private s2: Float64Array;
  private rl: Float64Array;
  private rr: Float64Array;
  private Y0 = 0;
  private H = 0;
  private vin = new Float64Array(NS);
  private cz = new Float64Array(NS);
  private last = 0;
  private trF = new Float32Array(TRACE);
  private trV = new Float32Array(TRACE);
  private trI = 0;
  private sub: number;

  constructor(o: { sampleRate: number; params?: Partial<GurdyParams>; dry?: boolean; player?: number }) {
    this.fs = o.sampleRate;
    this.dry = !!o.dry;
    this.params = { ...GURDY_DEFAULTS, ...o.params };
    this.rng = mulberry32(playerSeed(5077, o.player));
    this.hum = new Human(5081, o.player);
    this.tune = playerCents(o.player) / 100;
    // the foot's spring is integrated at 88 kHz or more whatever the rate
    this.sub = Math.max(1, Math.ceil(88000 / this.fs));
    const rand = mulberry32(5087), modes = BODY.map((m) => [...m]);
    for (let f = HILL.lo; f < HILL.hi; f += HILL.spacing * Math.sqrt(f / 1000) * (0.5 + rand())) modes.push([f, HILL.eta * (0.7 + 0.6 * rand()), HILL.mass * (0.7 + 0.6 * rand()) * Math.sqrt(f / 1000), (rand() < 0.5 ? -1 : 1) * (0.5 + 0.5 * rand()) * Math.sqrt(f / 900)]);
    const K = (this.K = modes.length), arr = () => new Float64Array(K);
    this.modeFrequencies = Float64Array.from(modes, (m) => m[0]);
    [this.mb0, this.mb2, this.ma1, this.ma2, this.s1, this.s2, this.rl, this.rr] = [arr(), arr(), arr(), arr(), arr(), arr(), arr(), arr()];
    modes.forEach(([f, eta, m, rad], k) => {
      const w = 2 * Math.PI * f, z = 0.5 * eta, c = w / Math.tan(w / this.fs / 2), a0 = c * c + 2 * z * w * c + w * w;
      if (f > 0.45 * this.fs) return;
      this.mb0[k] = c / m / a0;
      this.mb2[k] = -c / m / a0;
      this.ma1[k] = (2 * (w * w - c * c)) / a0;
      this.ma2[k] = (c * c - 2 * z * w * c + w * w) / a0;
      this.Y0 += this.mb0[k];
      const p = rand();
      this.rl[k] = rad * (0.6 + 0.4 * p);
      this.rr[k] = rad * (0.6 + 0.4 * (1 - p));
    });
    for (let i = 0; i < NS; i++) this.str.push(new GStr());
    this.room = new Room(this.fs);
    this.limiter = new Limiter(this.fs);
    this.eq.set([biquadHighpass(60, 0.7, this.fs), ...EQ.map(([f, g, q]) => biquadPeaking(f, q, g, this.fs)), biquadHighShelf(Math.min(7000, 0.4 * this.fs), -5, this.fs)]);
    this.room.configure(this.params.room, this.params.seat);
    this.pitch(HI1, 67, true);
    this.pitch(HI2, 67, true);
    this.pitch(LOW, 55, true);
    this.drones(true);
  }

  // ------------------------------------------------------------ strings

  private mobility(w: number): [number, number] {
    let re = BRIDGE_Y, im = 0;
    const c1 = Math.cos(w), s1 = -Math.sin(w), c2 = Math.cos(2 * w), s2 = -Math.sin(2 * w);
    for (let k = 0; k < this.K; k++) {
      const nr = this.mb0[k] + this.mb2[k] * c2, ni = this.mb2[k] * s2, dr = 1 + this.ma1[k] * c1 + this.ma2[k] * c2, di = this.ma1[k] * s1 + this.ma2[k] * s2, d = dr * dr + di * di || 1;
      re += (nr * dr + ni * di) / d;
      im += (ni * dr - nr * di) / d;
    }
    return [re, im];
  }

  /** a string at a pitch (its keys' tangent, or its peg): its length, its losses */
  private pitch(i: number, midi: number, jump = false): void {
    const s = this.str[i], fs = this.fs;
    s.midi = midi;
    const f = hz(midi + this.tune + (i === HI1 ? -0.005 : i === HI2 ? 0.005 : 0) * this.params.course), stopped = i <= LOW;
    // the melody strings' impedance is the string's, whatever its stop; a drone's is what its peg makes it
    s.Z = TENSION[i] / (2 * LEN * hz(i === LOW ? 55 : stopped ? 67 : midi));
    this.cz[i] = COUPLE[i] * s.Z;
    // gut: 2.5 s at the fundamental, a quarter of a second at 3 kHz; the sympathetic strings are steel
    const lo = i >= SYM ? 7 : 2.4 * Math.pow(220 / f, 0.3), hi = i >= SYM ? 1.4 : 0.3;
    const fr: number[] = [], t: number[] = [], loop: number[] = [];
    for (let k = 1; k <= 24 && k * f < Math.min(0.45 * fs, Math.max(3000, 2.5 * f)); k++) {
      fr.push(k * f);
      t.push(LN1000 / (LN1000 / lo + Math.max(0, (LN1000 / hi - LN1000 / lo) * ((k * k * f * f - f * f) / (9e6 - f * f)))));
      loop.push(fs / f);
    }
    const ld = designLossFilter(fr, t, loop, fs);
    s.a = ld.a;
    s.b = ld.g * (1 + ld.a);
    // the pitch is the harmonics' consensus of their round trips: the loss filter's and the bridge's share, weighted 1/k
    let num = 0, sum = 0;
    for (let k = 1; k <= 8 && k * f < 0.45 * fs; k++) {
      const w = (2 * Math.PI * f * k) / fs, [yr, yi] = this.mobility(w), z = s.Z * COUPLE[i] ** 2;
      num += (((Math.atan2(-yi * z, 1 - yr * z) - Math.atan2(yi * z, 1 + yr * z)) / (2 * Math.PI * k)) * (fs / f) - onePolePhaseDelay(s.a, w)) / k;
      sum += 1 / k;
    }
    s.to = Math.max(8, fs / f + num / sum);
    if (jump) s.D = s.to;
    s.W = clamp((RIM * fs) / (2 * LEN * hz(i === LOW ? 55 : stopped ? 67 : midi)), 1.5, 12);
  }

  /** the drones tuned to the tonic, and which of them lie on the wheel */
  private drones(jump = false): void {
    const t = this.drone ?? this.params.tonic, off = t < 0;
    // the trompette within a fourth of C4 (G3…F♯4), the others under it
    const T = 55 + ((((Math.round(off ? this.params.tonic : t) - 55) % 12) + 12) % 12), P = this.params;
    const tune = [T, T - 5, T - 12, T - 17], on = off ? 0 : clamp(P.drones, 0, 1.5);
    for (let k = 0; k < 4; k++) {
      const i = TROMP + k;
      if (jump || this.str[i].midi !== tune[k]) this.pitch(i, tune[k], jump || this.str[i].on < 1e-3);
      this.str[i].want = on * (k === 1 || k === 3 ? clamp(P.fifth, 0, 1) : 1);
      this.str[i].tau = 0.05;
    }
    [T, T + 7, T + 12, T + 19].forEach((m, k) => {
      if (jump || this.str[SYM + k].midi !== m) this.pitch(SYM + k, m, true);
    });
  }

  /** the key now under the hand (−1: none): the strings that have it come onto the wheel */
  private key(m: number, vel: number): void {
    const P = this.params, high = m >= 67, was = this.note;
    this.note = m;
    if (m < 0) {
      for (const i of [HI1, HI2, LOW]) this.str[i].want = 0;
      this.lastOff = this.frame;
      return;
    }
    const fresh = this.str[HI1].on < 0.02 && this.str[LOW].on < 0.02;
    if (high) {
      this.pitch(HI1, m, fresh);
      this.pitch(HI2, m, fresh);
    }
    this.pitch(LOW, high ? m - 12 : m, fresh);
    this.str[HI1].want = this.str[HI2].want = high ? 1 : 0;
    this.str[LOW].want = high ? clamp(P.octave, 0, 1) : 1;
    this.vel = vel;
    this.startedAt = this.frame;
    if (was !== m) this.clack = 1;
    // the wrist: nothing under a plain velocity, a jerk growing over it; no two alike
    const x = clamp((vel - 52) / 60, 0, 1.25), human = clamp(P.human, 0, 1);
    this.wheel.jerk = Math.max(this.wheel.jerk, P.coup * x ** 1.4 * (1 + 0.16 * human * this.hum.near()));
  }

  // ------------------------------------------------------------ events

  setParams(p: Record<string, unknown>): void {
    const old = this.params;
    this.params = { ...old, ...(p as Partial<GurdyParams>) };
    const P = this.params;
    this.room.configure(P.room, P.seat);
    if (P.tonic !== old.tonic) this.drone = null;
    if (P.tonic !== old.tonic || P.drones !== old.drones || P.fifth !== old.fifth) this.drones();
    if (P.course !== old.course) for (const i of [HI1, HI2]) this.pitch(i, this.str[i].midi);
    if (P.octave !== old.octave && this.note >= 67) this.str[LOW].want = clamp(P.octave, 0, 1);
  }
  schedule(ev: unknown, frame?: number): void {
    const f = frame === undefined ? this.frame : Math.max(this.frame, Math.floor(frame));
    const e = ev as { type: string; dur: number };
    if (e.type === 'foresee') {
      let i = this.ahead.length;
      while (i > 0 && this.ahead[i - 1].on > f) i--;
      this.ahead.splice(i, 0, { on: f, off: f + e.dur * this.fs });
      return;
    }
    let i = this.queue.length;
    while (i > 0 && this.queue[i - 1].frame > f) i--;
    this.queue.splice(i, 0, { frame: f, ev: ev as InstrumentEvent });
  }
  private apply(e: InstrumentEvent | { type: 'control'; cc: number; value: number }): void {
    switch (e.type) {
      case 'noteOn': {
        if (e.velocity <= 0) return this.apply({ type: 'noteOff', midi: e.midi });
        const m = clamp(Math.round(e.midi), GURDY_LO, GURDY_HI);
        this.keys = this.keys.filter((k) => k.midi !== m);
        this.keys.push({ midi: m, vel: e.velocity });
        this.key(m, e.velocity);
        break;
      }
      case 'noteOff': {
        const m = clamp(Math.round(e.midi), GURDY_LO, GURDY_HI);
        this.keys = this.keys.filter((k) => k.midi !== m);
        if (this.note !== m || this.sustain >= 0.5) break;
        const k = this.keys[this.keys.length - 1];
        // a key still down takes the string back, with no jerk of its own
        this.key(k ? k.midi : -1, Math.min(52, k?.vel ?? 0));
        break;
      }
      case 'sustain':
        this.sustain = clamp(e.value, 0, 1);
        if (this.sustain < 0.5 && !this.keys.length && this.note >= 0) this.key(-1, 0);
        break;
      case 'bend':
        this.bend = clamp(e.value, -12, 12);
        break;
      case 'control':
        if (e.cc === 11 || e.cc === 2 || e.cc === 1) this.expr = e.value < 0 ? 1 : 0.55 + 0.55 * clamp(e.value, 0, 1);
        else if (e.cc === CC_DYNAMICS) this.dynTo = clamp(e.value, -64, 64);
        else if (e.cc === CC_DRONE) {
          this.drone = e.value < 0 ? -1 : e.value;
          this.drones();
        }
        break;
      case 'allNotesOff':
        this.keys = [];
        this.ahead = [];
        this.lastOff = -1e12;
        if (this.note >= 0) {
          this.key(-1, 0);
          this.lastOff = -1e12;
        }
        break;
    }
  }

  // ------------------------------------------------------------ audio

  process(L: Float32Array | Float64Array, R: Float32Array | Float64Array, n: number): void {
    this.pump.pull(L, R, n, (l, r) => this.block(l, r));
  }

  /** the crank: does it turn, and how fast */
  private crank(dt: number): void {
    const fs = this.fs, w = this.wheel, P = this.params, a = this.ahead;
    while (a.length && a[0].on < this.frame) a.shift();
    const next = a.length ? (a[0].on - this.frame) / fs : Infinity, since = (this.frame - this.lastOff) / fs;
    const turning = this.note >= 0 || since < WHEEL.run || next < WHEEL.lead || (this.lastOff > 0 && since + next < WHEEL.look);
    if (this.dyn !== this.dynTo) this.dyn += (this.dynTo - this.dyn) * (1 - Math.exp(-dt / DYN_TAU));
    // the even wheel: 1.55 turns a second at velocity 80, a third slower soft, a third faster loud
    const v = 2 * Math.PI * RADIUS * 1.55 * clamp(P.crank, 0.3, 2) * this.expr * Math.pow(1.9, clamp((this.vel + this.dyn - 80) / 80, -1, 1));
    w.base += (v - w.base) * (1 - Math.exp(-dt / 0.15));
    // the arm's own unevenness, over half a second and over a tenth
    const h = clamp(P.human, 0, 1);
    for (let k = 0; k < 2; k++) {
      const q = Math.exp(-dt / (k ? 0.1 : 0.5));
      this.drift[k] = q * this.drift[k] + Math.sqrt(1 - q * q) * this.hum.near();
    }
    const to = turning ? w.base * (1 + 0.95 * w.jerk + h * (0.03 * this.drift[0] + 0.012 * this.drift[1])) : 0;
    w.v += (to - w.v) * (1 - Math.exp(-dt / (!turning ? WHEEL.down : w.v < 0.5 * w.base ? WHEEL.up : 0.014)));
    if (w.v < 1e-5 && !turning) w.v = 0;
    // a jerk is over in about a tenth of a second
    w.jerk *= Math.exp(-dt / 0.07);
    if (w.jerk < 1e-4) w.jerk = 0;
    w.turn += (w.v * dt) / (2 * Math.PI * RADIUS);
    w.turn -= Math.floor(w.turn);
  }

  private block(L: Float64Array, R: Float64Array): number {
    while (this.queue.length && this.queue[0].frame <= this.frame) this.apply(this.queue.shift()!.ev);
    const fs = this.fs, P = this.params, w = this.wheel;
    let n = N;
    if (this.queue.length) n = Math.max(1, Math.min(n, this.queue[0].frame - this.frame));
    const dt = n / fs;
    this.crank(dt);
    const ecc = 1 + 0.07 * P.round * Math.sin(2 * Math.PI * w.turn) + 0.025 * P.round * Math.sin(4 * Math.PI * w.turn + 1);
    const vw = w.v, base = Math.max(0.05, w.base);
    // vibrato: the key pressed and eased, after a quarter of a second
    const age = (this.frame - this.startedAt) / fs;
    this.vibPhase += 2 * Math.PI * 5.4 * dt;
    const c = P.vibrato * clamp((age - 0.25) / 0.35, 0, 1) * Math.sin(this.vibPhase) + 100 * this.bend, shift = Math.pow(2, -c / 1200);
    for (let i = 0; i < SYM; i++) {
      const s = this.str[i];
      s.on += (s.want - s.on) * (1 - Math.exp(-dt / s.tau));
      if (s.on < 1e-4 && !s.want) s.on = 0;
      const beta = clamp((AT / LEN) * (hz(s.midi) / hz(i <= HI2 ? 67 : i === LOW ? 55 : s.midi)), 0.05, 0.27);
      // the cotton's force, a share of the most the even wheel can carry; it goes with the speed, so that a slow wheel is
      // not pressed and a jerk has the grip to carry the string
      s.force = clamp(P.cotton, 0.05, 1) * Math.min(1, s.on * 1.5) * ((2 * s.Z * base) / (beta * (MU_S - MU_D))) * GRIP[i] * Math.min(1.6, vw / base) * (i === HI2 ? 2 - ecc : ecc);
      // (where the wheel is on the string: its distance from the bridge, in samples of its loop)
      s.peak = 0.5 * beta * s.to;
    }
    // what holds the chien down: the even wheel's force on it and the peg's margin over that. The string's saw-tooth
    // reaches Z·v/β at the bridge: measured there, about 1.0–1.15 of that with the wheel even, up to 1.7 in a jerk
    const T = this.str[TROMP], sawtooth = (T.Z * base) / (AT / LEN), hold = (this.dog.hold = sawtooth * (1.0 + 0.7 * clamp(P.tirant, 0, 4)) * clamp(T.on, 0.3, 1.5));
    const sub = this.sub, h = 1 / (fs * sub), km = (2 * Math.PI * FOOT.f) ** 2 * FOOT.m, cm = 2 * FOOT.loss * Math.sqrt(km * FOOT.m), dog = this.dog;
    // (at rest the foot stands on the board, pressed in by what holds it)
    if (!dog.y && !dog.v) dog.y = -hold / km;
    const { vin, cz, K, mb0, mb2, ma1, ma2, s1, s2, rl, rr } = this, Yt = this.Y0 + BRIDGE_Y;
    let ZS = 0;
    for (let i = 0; i < NS; i++) ZS += COUPLE[i] * cz[i];
    const kD = 1 - Math.exp(-1 / (0.0012 * fs)), kN = 1 - Math.exp((-2 * Math.PI * 585) / fs), gN = Math.sqrt((2 - kN) / kN) * 0.2, gain = GAIN * P.volume;
    const focus = this.note >= 0 && this.note < 67 ? LOW : HI1;
    const kL = Math.exp(-1 / (0.012 * fs)), kc = 1 - Math.exp(-1 / (0.0009 * fs));
    let lifted = 0, knocks = 0;
    for (let t = 0; t < n; t++) {
      const at = this.frame + t, M = BUF - 1;
      let S = 0;
      for (let i = 0; i < NS; i++) {
        const s = this.str[i], { buf } = s;
        if (i >= SYM && !this.sympatheticAllowed) {
          vin[i] = 0;
          continue;
        }
        s.D += (s.to * (i <= LOW ? shift : 1) - s.D) * kD;
        if (s.force > 1e-7 && vw > 1e-5) {
          const xb = Math.max(s.W + 1, s.peak), { kI, kH } = s, wc = Math.cos(Math.PI / s.W), ws = Math.sin(Math.PI / s.W);
          const nL = contactTaps(xb, s.W, wc, ws, kI, kH, 0), nR = contactTaps(s.D - xb, s.W, wc, ws, kI, kH, 32);
          let v = 0, q2 = 0;
          for (let q = 0; q < nL; q++) (v += kH[q] * buf[(at - kI[q]) & M]), (q2 += kH[q] * kH[q]);
          for (let q = 32; q < 32 + nR; q++) (v -= kH[q] * buf[(at - kI[q]) & M]), (q2 += kH[q] * kH[q]);
          s.noise += kN * (2 * this.rng() - 1 - s.noise);
          const twoZ = 2 * s.Z, two = twoZ / (0.5 * q2), fb = s.force * (1 + gN * s.noise), dh = vw - v, fS = two * dh;
          let f: number;
          if (s.stick && Math.abs(fS) <= MU_S * fb) f = fS;
          else {
            const sg = s.stick ? (dh >= 0 ? 1 : -1) : s.side, a = fb / two, x = sg * dh, b1 = V0 + a * MU_D - x, c0 = V0 * (a * MU_S - x), disc = b1 * b1 - 4 * c0, root = disc >= 0 ? (-b1 + Math.sqrt(disc)) / 2 : -1;
            if (root > 0) {
              f = sg * fb * (MU_D + ((MU_S - MU_D) * V0) / (V0 + root));
              s.stick = false;
              s.side = sg;
            } else if (Math.abs(fS) <= MU_S * fb) {
              f = fS;
              s.stick = true;
            } else {
              f = sg * fb * MU_D;
              s.stick = false;
            }
          }
          const df = f / twoZ;
          for (let q = 0; q < nL; q++) buf[(at - kI[q]) & M] += df * kH[q];
          for (let q = 32; q < 32 + nR; q++) buf[(at - kI[q]) & M] -= df * kH[q];
          if (i === focus) {
            this.trF[this.trI] = f;
            this.trV[this.trI] = v + 0.5 * df * q2;
          }
        } else if (i === focus) this.trF[this.trI] = this.trV[this.trI] = 0;
        // the string's far end and back to the bridge: a cubic read, turned over, its loss
        const d = Math.floor(s.D), mu = s.D - d + 1, x0 = buf[(at - d + 1) & M], x1 = buf[(at - d) & M], x2 = buf[(at - d - 1) & M], x3 = buf[(at - d - 2) & M];
        const u = -((-(mu - 1) * (mu - 2) * (mu - 3) * x0) / 6 + (mu * (mu - 2) * (mu - 3) * x1) / 2 - (mu * (mu - 1) * (mu - 3) * x2) / 2 + (mu * (mu - 1) * (mu - 2) * x3) / 6);
        s.ly = s.b * u - s.a * s.ly;
        vin[i] = s.ly;
        S += cz[i] * s.ly;
        const p = Math.abs(s.ly);
        if (p > s.level) s.level = p;
      }
      this.trI = (this.trI + 1) & (TRACE - 1);
      // the chien: the trompette's force lifts the foot, what holds it brings it back, the board stops it
      const pull = 2 * T.Z * vin[TROMP];
      let knock = 0;
      for (let q = 0; q < sub; q++) {
        const contact = dog.y < 0 ? Math.max(0, -km * dog.y - cm * dog.v) : 0;
        knock += contact;
        dog.v += ((pull - hold + contact) / FOOT.m) * h;
        dog.y += dog.v * h;
      }
      if (dog.y > 1.5e-4) (dog.y = 1.5e-4), (dog.v = 0);
      // what the board gets beyond a foot that stands still (which passes the string's force on as the bridge does): the
      // foot's own inertia, its flight and its landing. Only while it is loose, for 12 ms after it last left the board: held
      // down it is a part of the bridge, and a force of its own there would feed the string back to itself (it did: with the
      // wheel stopped the trompette rang on, and grew)
      knock = knock / sub - hold + pull;
      if (dog.y > 0) this.loose = 1;
      else this.loose *= kL;
      knock *= this.loose;
      if (dog.y > 2e-6) lifted++;
      if (Math.abs(knock) > knocks) knocks = Math.abs(knock);
      // (it lifts no further than its peg’s string lets it: 0.15 mm)
      // the key's tangent meeting the string: a small wooden click
      this.clack -= this.clack * kc;
      const extra = FOOT.to * knock * clamp(T.on, 0, 1) * 0.5 + 0.5 * this.clack * (this.rng() - 0.5);
      const vb = (Yt * (2 * S + extra) + this.H) / (1 + Yt * ZS), F = 2 * S + extra - ZS * vb;
      let hist = 0, l = 0, r = 0;
      for (let k = 0; k < K; k++) {
        const y = mb0[k] * F + s1[k], ns = s2[k] - ma1[k] * y;
        s2[k] = mb2[k] * F - ma2[k] * y;
        s1[k] = ns;
        hist += ns;
        l += rl[k] * y;
        r += rr[k] * y;
      }
      this.H = hist;
      const edge = 0.0035 * (F - this.last);
      this.last = F;
      L[t] = gain * (l + edge);
      R[t] = gain * (r + edge);
      for (let i = 0; i < NS; i++) this.str[i].buf[at & M] = COUPLE[i] * vb - vin[i];
    }
    for (const s of this.str) {
      s.level *= 0.9;
      if (Math.abs(s.ly) < 1e-25) s.ly = 0;
    }
    dog.off = lifted / n;
    dog.force = knocks;
    dog.buzz += (Math.min(1, 1.6 * dog.off) - dog.buzz) * (1 - Math.exp(-dt / 0.02));
    if (Math.abs(this.last) < 1e-25) this.last = 0;
    for (let k = 0; k < K; k++) {
      if (Math.abs(s1[k]) < 1e-25) s1[k] = 0;
      if (Math.abs(s2[k]) < 1e-25) s2[k] = 0;
    }
    // (silent and still: nothing left in the strings)
    if (!vw && this.str.every((s) => s.level < 1e-9 && s.level >= 0)) for (const s of this.str) if (s.level) s.buf.fill(0), (s.level = s.ly = 0);
    this.eq.process(L, R, n);
    if (!this.dry) {
      this.room.process(L, R, n, 1, P.room * 0.7);
      this.limiter.process(L, R, n);
    }
    this.frame += n;
    return n;
  }

  allSoundOff(): void {
    this.queue = [];
    this.ahead = [];
    this.keys = [];
    this.note = -1;
    this.lastOff = -1e12;
    this.dyn = this.dynTo = 0;
    this.wheel.v = this.wheel.jerk = 0;
    this.dog.y = this.dog.v = this.dog.buzz = 0;
    for (const s of this.str) {
      s.buf.fill(0);
      s.ly = s.level = 0;
      s.stick = true;
    }
    for (const i of [HI1, HI2, LOW]) this.str[i].on = this.str[i].want = 0;
    this.s1.fill(0);
    this.s2.fill(0);
    this.H = this.last = this.clack = this.loose = 0;
    this.pump.reset();
    this.room.reset();
    this.eq.reset();
    this.limiter.reset();
  }
  sounding(): number[] {
    return this.note >= 0 ? [this.note] : [];
  }
  get activeVoiceCount(): number {
    return this.str.reduce((a, s, i) => a + Number(i < SYM && s.level > 1e-4), 0);
  }
  get activeSympatheticCount(): number {
    return this.str.reduce((a, s, i) => a + Number(i >= SYM && s.level > 1e-5), 0);
  }
  keySummary(): KeySummary[] {
    return Array.from({ length: GURDY_HI - GURDY_LO + 1 }, (_, i) => {
      const m = GURDY_LO + i, open = m >= 67 ? 67 : 55;
      return { midi: m, f1: hz(m), B: 0, nStrings: m >= 67 ? 2 : 1, lengthM: (LEN * hz(open)) / hz(m), hasDamper: false, preparation: m >= 67 ? 'chanterelles' : 'low chanterelle' };
    });
  }
  getVisual(points = 160): object {
    const i = this.note >= 0 && this.note < 67 ? LOW : HI1, s = this.str[i], open = i === LOW ? 55 : 67, shape = new Float32Array(points), half = Math.max(2, Math.floor(s.D / 2)), raw = new Float32Array(half + 1);
    let y = 0;
    for (let d = 0; d < half; d++) {
      const a = this.frame - 1;
      y += s.buf[(a - d) & (BUF - 1)] - s.buf[(a - Math.round(s.D - d)) & (BUF - 1)];
      raw[d + 1] = y / this.fs;
    }
    for (let p = 0; p < points; p++) {
      const x = (1 - p / (points - 1)) * half, j = Math.min(half - 1, Math.floor(x));
      shape[p] = raw[j] + (raw[j + 1] - raw[j]) * (x - j) - raw[half] * (x / half);
    }
    const len = Math.min(TRACE, Math.max(64, Math.round(4 * s.D))), tf = new Float32Array(len), tv = new Float32Array(len);
    for (let k = 0; k < len; k++) {
      const j = (this.trI - len + k + TRACE) & (TRACE - 1);
      tf[k] = this.trF[j];
      tv[k] = this.trV[j];
    }
    const excite: ExciteTrace = { title: 'Wheel', unit: 'N', rate: this.fs, trace: tf, trace2: tv, trace2Label: 'string velocity under the wheel', caption: 'Friction of the wheel’s rim on the string over the last few periods: it sticks to the rim, then slips back once a period.', meta: `wheel ${(this.wheel.v / (2 * Math.PI * RADIUS)).toFixed(2)} turns/s` };
    const f1 = hz(this.note >= 0 ? this.note : open);
    return {
      frame: this.frame, voices: this.activeVoiceCount, sympathetic: this.activeSympatheticCount,
      focus: { midi: this.note, nStrings: 1, shapes: [shape], hammerAt: 1 - clamp(((AT / LEN) * f1) / hz(open), 0.05, 0.27), prepAt: -1, lengthM: (LEN * hz(open)) / f1, f1, B: 0, damper: 0 },
      strike: null, excite,
      strings: this.str.map((x, k) => ({ open: k <= HI2 ? 67 : k === LOW ? 55 : x.midi, stop: k <= LOW ? hz(k === LOW ? 55 : 67) / hz(x.midi) : 1, level: x.level, bowing: k < SYM && x.on > 0.02 && this.wheel.v > 0.01 })),
      gurdy: { turn: this.wheel.turn, speed: this.wheel.v / (2 * Math.PI * RADIUS), jerk: this.wheel.jerk, buzz: this.dog.buzz, foot: this.dog.y, note: this.note, names: NAME },
      modes: this.modeFrequencies, sustain: this.sustain, soft: 0, gainReduction: this.dry ? 1 : this.limiter.reduction,
    };
  }
}
