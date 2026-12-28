// A generic bowed, plucked string instrument computed on a grid (finite differences), apart from the
// orchestra's waveguide strings (bowed.ts): any number of strings, any length and tuning, and what is
// drawn is the string itself, point by point.
//
// Each string is the stiff, lossy string  u_tt = c²u_xx − κ²u_xxxx − 2σ0 u_t + 2σ1 u_txx  stepped
// explicitly (Bilbao, Numerical Sound Synthesis, 2009, ch. 7), bridge at x = 0, nut at x = L. On it:
//  * a finger, a spring and damper at a point, solved implicitly (stiff: it stops the string; loose and
//    lossy: it only touches, and the string answers with a harmonic);
//  * a bow: across the string, friction whose coefficient falls as the rosin under the hair warms in the
//    slip and recovers as it cools (Smith & Woodhouse 2000, J. Mech. Phys. Solids 48); towards the
//    string, a mass on a sprung contact, so it can press, be thrown and bounce (Desvages & Bilbao 2016,
//    Appl. Sci. 6, 135, treat both on a grid);
//  * a pluck.
// The bridge force drives a body of resonant modes, then a room (post.ts).
//
// A string may also sound along its length (the earth harp's, stroked with rosined gloves): the same wave
// equation with no stiffness, its speed the metal's own and not the tension's, so that only length tunes
// it. Strings may be sympathetic (rung by the bridge, one way), may slap a curved bridge (buzz), and
// several players may be at them at once. Instruments are data: fdinstruments.ts.

import { Place, PLACES } from './places.ts';
import { Limiter, Room } from '@dzhambore/engine/dsp/post';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { clamp, mulberry32 } from '@dzhambore/engine/dsp/util';
import { STRING_INSTRUMENTS } from './fdinstruments.ts';

export { STRING_INSTRUMENTS };

export interface StringSpec {
  /** open note, MIDI */
  open: number;
  /** tension, N */
  T: number;
  /** inharmonicity coefficient B */
  B: number;
  /** its own length, m (absent: the instrument's) */
  L?: number;
  /** mass per metre, given when the string sounds along its length (T is then mass × speed²) */
  mass?: number;
  /** rung by the bridge only: never bowed or stopped */
  sym?: boolean;
}

export interface BodyModeSpec {
  f: number;
  q: number;
  /** how much of it is heard */
  g: number;
  /** how far the bridge drives it (for the pictures; absent: as far as it is heard) */
  d?: number;
}

export interface StringInstrumentSpec {
  name: string;
  /** vibrating length, m */
  L: number;
  /** low to high */
  strings: StringSpec[];
  body: BodyModeSpec[];
  /** body high-pass, Hz: below it a small box radiates little */
  hp: number;
  gain: number;
  /** the strings sound along their length */
  along?: boolean;
  play?: 'bow' | 'pluck' | 'glove';
  buzz?: number;
  /** losses, s⁻¹ and m²/s (absent: a violin's) */
  sig0?: number;
  sig1?: number;
}

export type Stroke = 'arco' | 'spiccato' | 'ricochet' | 'pizz';

export interface StringNote {
  /** s from the start of the piece */
  t: number;
  dur: number;
  /** string index, low to high */
  s: number;
  /** stopped this many semitones above the open string (0: open) */
  n: number;
  /** a finger laid lightly this many semitones above the stop: a harmonic (12: octave; 24: two) */
  touch?: number;
  /** a second string under the same bow */
  also?: { s: number; n: number };
  stroke?: Stroke;
  /** bow speed, m/s */
  v?: number;
  /** bow force, a fraction of the most this stroke can take before it crunches (Schelleng) */
  force?: number;
  /** bow–bridge distance, a fraction of the sounding length */
  beta?: number;
  /** vibrato depth, cents */
  vib?: number;
  /** joined to the last: the bow does not turn */
  slur?: boolean;
  /** 1 or −1: the bow's way (absent: the other from the last) */
  dir?: number;
  /** a bite at the start (martelé), or a swell to the middle and back */
  shape?: 'accent' | 'swell';
  /** which player (0…): each has a bow of their own */
  who?: number;
}

/** the bow and finger in somebody's hand */
export interface Hand {
  s: number;
  /** semitones above the open string (not quantised) */
  n: number;
  /** signed bow speed, m/s (0: the bow rests) */
  v: number;
  force: number;
  beta: number;
  /** bow on the string */
  on: boolean;
}

/** points along a string, and pictures of one period, in a picture of the motion */
export const VIEW_POINTS = 64;
export const VIEW_FRAMES = 24;

export interface StringsView {
  /** per string: VIEW_FRAMES × VIEW_POINTS displacements (m), one period, bridge first */
  frames: Float32Array[];
  strings: { f0: number; finger: number; touch: number; bowed: boolean; heat: number; amp: number; sym: boolean; length: number; at: number }[];
  /** speed (signed, m/s), height over the string (m, below 0 pressing), contact point from the bridge */
  bow: { v: number; z: number; beta: number; on: boolean };
  /** the sounding frequency of the bowed or last-played string, Hz (0: silent) */
  hz: number;
  time: number;
  playing: boolean;
  /** per body mode: how far it is swinging (as the bridge drives it) */
  modes: Float32Array;
}

const MU_S = 1.0;
const MU_D = 0.3;
/** rosin: heat (J) that halves the fall from MU_S to MU_D, and the contact's cooling time (s) */
const HEAT_G = 1e-4;
const COOL_T = 2e-4;
/** contact patch crossed by fresh rosin, m */
const PATCH = 1e-3;
/** the stick's effective mass (kg) and the sprung contact with the string (N/m, N s/m) */
const BOW_M = 0.02;
const BOW_K = 1600;
const BOW_R = 2.2;
/** the hand holding the stick (N/m, N s/m) */
const HAND_K = 900;
const HAND_R = 6;
/** how the free lengths behind the bow lose energy, s⁻¹ and m²/s */
const SIG0 = 2.6;
const SIG1 = 7e-4;
const CTRL = 64;
/** sympathetic strings: the share of the bridge's force that reaches them */
const SYMPATHY = 0.014;
export const MAX_PLAYERS = 6;

const hzOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

class GridString {
  readonly N: number;
  readonly h: number;
  readonly c: number;
  readonly Z: number;
  readonly rho: number;
  readonly f0: number;
  u: Float64Array;
  p: Float64Array;
  q: Float64Array;
  private readonly l2: number;
  private readonly m2: number;
  private readonly s1: number;
  private readonly a0: number;
  private readonly b0: number;
  /** k² / (ρ h (1 + σ0k)): a point force's share of one step */
  readonly g: number;
  // finger (0: none) and touch, as positions from the bridge (m)
  stop = 0;
  stopOn = false;
  light = 0;
  lightOn = false;
  bowed = false;
  heat = 0;
  noise = 0;
  stick = true;
  level = 0;
  /** semitones above open that are wanted */
  n = 0;
  /** how heavy the hands at it must be, of a violinist's */
  readonly hw: number;
  /** the curved bridge under the first points (buzz), m */
  private floor: Float64Array | null = null;

  constructor(readonly spec: StringSpec, readonly L: number, readonly k: number, sig0 = SIG0, sig1 = SIG1, buzz = 0) {
    this.f0 = hzOf(spec.open);
    // (tuned under the bow, which draws the pitch a few cents flat: the friction's hysteresis)
    this.c = 2 * L * this.f0 * 2 ** (7 / 1200);
    this.rho = spec.T / (this.c * this.c);
    this.Z = spec.T / this.c;
    const kap = (this.c * Math.sqrt(spec.B) * L) / Math.PI;
    const a = this.c * this.c * k * k + 4 * sig1 * k;
    const hMin = Math.sqrt((a + Math.sqrt(a * a + 16 * kap * kap * k * k)) / 2);
    this.N = Math.floor(L / hMin);
    this.h = L / this.N;
    // two ghost points at each end (index 1 is x = 0)
    this.u = new Float64Array(this.N + 3);
    this.p = new Float64Array(this.N + 3);
    this.q = new Float64Array(this.N + 3);
    this.l2 = (this.c * k / this.h) ** 2;
    this.m2 = (kap * k / (this.h * this.h)) ** 2;
    this.s1 = (2 * sig1 * k) / (this.h * this.h);
    this.a0 = 1 / (1 + sig0 * k);
    this.b0 = 1 - sig0 * k;
    this.g = (k * k * this.a0) / (this.rho * this.h);
    this.hw = this.Z > 2 ? this.Z / 0.2 : 1;
    if (buzz > 0) {
      // the string grazes it at the bridge and it falls away: the flatter, the more buzz
      const w = Math.max(3, Math.floor((0.035 * L) / this.h));
      const drop = 2.4e-4 * (1.08 - buzz);
      this.floor = Float64Array.from({ length: w }, (_, i) => -drop * ((i + 1) / w) ** 2);
    }
  }

  /** the free step into q */
  step(): void {
    const { u, p, q, N, l2, m2, s1, a0, b0 } = this;
    // simply supported: u = 0 at the ends, odd ghosts beyond
    u[0] = -u[2];
    u[N + 2] = -u[N];
    if (!m2 && !s1) {
      for (let i = 2; i <= N; i++) q[i] = (2 * u[i] - b0 * p[i] + l2 * (u[i + 1] - 2 * u[i] + u[i - 1])) * a0;
      return;
    }
    for (let i = 2; i <= N; i++) {
      const d2 = u[i + 1] - 2 * u[i] + u[i - 1];
      const d2p = p[i + 1] - 2 * p[i] + p[i - 1];
      const d4 = u[i + 2] - 4 * u[i + 1] + 6 * u[i] - 4 * u[i - 1] + u[i - 2];
      q[i] = (2 * u[i] - b0 * p[i] + l2 * d2 - m2 * d4 + s1 * (d2 - d2p)) * a0;
    }
  }

  swap(): void {
    const floor = this.floor;
    if (floor) for (let i = 0; i < floor.length; i++) if (this.q[i + 2] < floor[i]) this.q[i + 2] = floor[i] + 0.9 * (floor[i] - this.q[i + 2]);
    const t = this.p;
    this.p = this.u;
    this.u = this.q;
    this.q = t;
  }

  /** a spring K and damper R holding the point x (m from the bridge) */
  hold(x: number, K: number, R: number): void {
    const at = clamp(x / this.h, 1, this.N - 1.001);
    const i = Math.floor(at);
    const w1 = at - i;
    const w0 = 1 - w1;
    const j = i + 1; // past the ghost
    const G = this.g * (w0 * w0 + w1 * w1);
    const now = w0 * this.q[j] + w1 * this.q[j + 1];
    const was = w0 * this.p[j] + w1 * this.p[j + 1];
    const r = R / (2 * this.k);
    const F = (-(K / 2) * (now + was) - r * (now - was)) / (1 + G * (K / 2 + r));
    this.q[j] += this.g * w0 * F;
    this.q[j + 1] += this.g * w1 * F;
  }

  /** bow friction at x with the force N against the string, the hair at speed vb; returns the friction */
  rub(x: number, Fn: number, vb: number): number {
    const at = clamp(x / this.h, 1, this.N - 1.001);
    const i = Math.floor(at);
    const w1 = at - i;
    const w0 = 1 - w1;
    const j = i + 1;
    const { q, p, k } = this;
    const d = (w0 * (q[j] - p[j]) + w1 * (q[j + 1] - p[j + 1])) / (2 * k) - vb;
    const b = (this.g * (w0 * w0 + w1 * w1)) / (2 * k);
    const x2 = this.heat / (HEAT_G * this.hw);
    const mu = (MU_D + (MU_S - MU_D) / (1 + x2 * x2)) * (1 + 0.05 * this.noise);
    let F = -d / b;
    this.stick = Math.abs(F) <= mu * Fn;
    if (!this.stick) F = -Math.sign(d) * mu * Fn;
    // the slip's work warms the rosin; standing still it cools, and the bow brings fresh rosin
    const slip = d + b * F;
    this.heat += k * (Math.abs(F * slip) - this.heat * (1 / COOL_T + Math.abs(vb) / PATCH));
    q[j] += this.g * w0 * F;
    q[j + 1] += this.g * w1 * F;
    return F;
  }

  /** the force on the bridge */
  bridge(): number {
    return (this.spec.T * this.u[2]) / this.h;
  }

  /** draw the string aside at x into a corner and let go */
  pluck(x: number, height: number): void {
    for (let i = 2; i <= this.N; i++) {
      const at = (i - 1) * this.h;
      const y = height * (at < x ? at / x : (this.L - at) / (this.L - x));
      this.u[i] += y;
      this.p[i] += y;
    }
  }

  energy(): number {
    let m = 0;
    for (let i = 2; i <= this.N; i += 7) m = Math.max(m, Math.abs(this.u[i]), Math.abs(this.p[i]));
    return m;
  }

  clear(): void {
    this.u.fill(0);
    this.p.fill(0);
    this.q.fill(0);
    this.heat = 0;
  }
}

/** windowed-sinc half-band low-pass, for bringing twice the rate down */
const HALF = (() => {
  const n = 63;
  const h = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const m = i - (n - 1) / 2;
    const s = m === 0 ? 0.5 : Math.sin((Math.PI * m) / 2) / (Math.PI * m);
    h[i] = s * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (n - 1)));
    sum += h[i];
  }
  return h.map((v) => v / sum);
})();

/** one player's hands: the bow (or glove), its speed and where it is heading, its height over the string
 *  (m, under 0 pressing) and speed, the strings under it and the note it is on */
class Bow {
  vb = 0;
  vbTo = 0;
  dir = -1;
  z = 0.008;
  zv = 0;
  zTo = 0.008;
  free = false;
  on: number[] = [];
  beta = 0.1;
  baseF = 0;
  baseV = 0;
  hw = 1;
  cur: StringNote | null = null;
  Fn = 0;

  lift(): void {
    this.zTo = 0.008;
    this.vbTo = 0;
    this.free = false;
    this.cur = null;
  }
}

export class StringInstrument {
  readonly fs: number;
  over = 1;
  private k = 0;
  spec!: StringInstrumentSpec;
  strings: GridString[] = [];
  /** room 0…1, and a gain */
  room = 0.3;
  volume = 1;
  private notes: StringNote[] = [];
  private next = 0;
  private t0 = 0;
  playing = false;
  private hand: Hand | null = null;
  private bows = Array.from({ length: MAX_PLAYERS }, () => new Bow());
  /** the bridge's force from the strings that are played, last step */
  private push = 0;
  private frame = 0;
  private rand = mulberry32(2024);
  // body: biquad band-passes and a high-pass
  private bm = 0;
  private bc!: Float64Array;
  private bs!: Float64Array;
  private bg!: Float64Array;
  private bd!: Float64Array;
  private peaks!: Float32Array;
  private kick: Float32Array | null = null;
  /** the piece's length when it goes round (0: once through) */
  private loop = 0;
  private hpA = 0;
  private hpX = 0;
  private hpY = 0;
  private dec = new Float64Array(HALF.length);
  private di = 0;
  private roomFx: Room;
  private place: Place;
  readonly limiter: Limiter;
  /** no room and no limiter: a mixing desk follows */
  dry = false;
  private roomSet = -1;
  private pump = new Pump(64);
  // pictures
  private rings: Float32Array[] = [];
  private ringI: number[] = [];
  private ringNext: number[] = [];
  private last = 0;

  constructor(fs: number, instrument = 'violin') {
    this.fs = fs;
    this.roomFx = new Room(fs);
    this.place = new Place(fs);
    this.limiter = new Limiter(fs);
    this.setInstrument(instrument);
  }

  setInstrument(id: string): void {
    const spec = STRING_INSTRUMENTS[id];
    if (!spec) throw new RangeError(`no string instrument "${id}": ${Object.keys(STRING_INSTRUMENTS).join(', ')}`);
    this.setSpec(spec);
  }

  /** other strings: one of STRING_INSTRUMENTS, or built (fromRecipe) */
  setSpec(spec: StringInstrumentSpec): void {
    this.spec = spec;
    // (strings along their length are not stiff: at the audio rate their grid is already all but exact)
    this.over = this.fs <= 50000 && !spec.along ? 2 : 1;
    this.k = 1 / (this.fs * this.over);
    this.strings = spec.strings.map((s) => new GridString(s, s.L ?? spec.L, this.k, (spec.sig0 ?? SIG0) * (s.sym ? 0.3 : 1), spec.sig1, s.sym ? 0 : (spec.buzz ?? 0)));
    this.rings = this.strings.map(() => new Float32Array(VIEW_FRAMES * VIEW_POINTS));
    this.ringI = this.strings.map(() => 0);
    this.ringNext = this.strings.map(() => 0);
    this.setBody(spec.body, spec.hp);
    this.stop();
    for (const b of this.bows) Object.assign(b, new Bow());
    this.push = 0;
    this.last = 0;
    this.pump.reset();
  }

  /** somewhere else to play (places.ts) */
  setPlace(id: string): void {
    this.place.set(PLACES[id] ?? PLACES.room);
  }

  /** another body under the same strings */
  setBody(body: BodyModeSpec[], hp: number): void {
    this.bm = body.length;
    this.bc = new Float64Array(this.bm * 3);
    this.bs = new Float64Array(this.bm * 2);
    this.bg = new Float64Array(this.bm);
    this.bd = new Float64Array(this.bm);
    this.peaks = new Float32Array(this.bm);
    body.forEach((m, i) => {
      const w = (2 * Math.PI * Math.min(m.f, 0.45 * this.fs)) / this.fs;
      const al = Math.sin(w) / (2 * m.q);
      this.bc[3 * i] = al / (1 + al);
      this.bc[3 * i + 1] = (-2 * Math.cos(w)) / (1 + al);
      this.bc[3 * i + 2] = (1 - al) / (1 + al);
      this.bg[i] = m.g;
      this.bd[i] = m.d ?? m.g;
    });
    this.hpA = Math.exp((-2 * Math.PI * hp) / this.fs);
    this.kick = null;
  }

  /** a knock on the body: each mode by as much as it moves where it is struck */
  tap(weights: Float32Array): void {
    this.kick = weights;
  }

  /** the same loop with other notes, from where it now is */
  replace(notes: StringNote[], loop: number): void {
    if (!this.playing || !this.loop) return this.play(notes, loop);
    const t = ((this.frame - this.t0) / this.fs) % loop;
    this.t0 = this.frame - Math.round(t * this.fs);
    this.notes = notes;
    this.loop = loop;
    this.next = notes.findIndex((n) => n.t > t);
    if (this.next < 0) this.next = notes.length;
  }

  /** notes in order of t; `loop` s: round again after that long */
  play(notes: StringNote[], loop = 0): void {
    this.stop();
    this.loop = loop;
    this.notes = notes;
    this.next = 0;
    this.t0 = this.frame;
    for (const b of this.bows) b.dir = -1;
    this.playing = notes.length > 0;
  }

  stop(): void {
    this.playing = false;
    this.lift();
  }

  setHand(hand: Hand | null): void {
    if (hand && this.playing) this.stop();
    const was = this.hand;
    this.hand = hand;
    if (!hand) {
      if (was) this.lift();
      return;
    }
    const i = clamp(hand.s | 0, 0, this.strings.length - 1);
    const s = this.strings[i];
    const b = this.bows[0];
    this.finger(s, hand.n, 0);
    b.on = [i];
    this.last = i;
    b.hw = s.hw;
    b.beta = hand.beta;
    b.free = false;
    b.vbTo = hand.on ? hand.v : 0;
    b.zTo = hand.on ? -this.force(s, b.beta, Math.max(0.05, Math.abs(hand.v)), hand.force) / (BOW_K * b.hw) : 0.006;
  }

  private pluckString(i: number, share = 1, at = 0.22): void {
    const s = this.strings[i];
    const len = s.stopOn ? s.stop : s.L;
    // (along its length a string moves far less than across)
    s.pluck(len * at, share * (this.spec.along ? 6e-5 : 0.0016));
  }

  /** `share` of the whole pluck's width, `at` this fraction of the length from the bridge */
  pluck(si: number, n = 0, share = 1, at = 0.22): void {
    const s = this.strings[si];
    if (!s) return;
    this.finger(s, n, 0);
    this.pluckString(si, share, at);
    this.last = si;
  }

  // ---- notes from a keyboard: begun now, held until they are let go

  /** seconds since the piece (or the instrument) began */
  get now(): number {
    return (this.frame - this.t0) / this.fs;
  }

  /** begin a note now, held until `release` */
  hold(note: Omit<StringNote, 't' | 'dur'> & { dur?: number }): void {
    this.begin({ dur: Infinity, ...note, t: this.now });
  }

  /** player `who` takes the bow off */
  release(who: number): void {
    this.bows[who].lift();
  }

  /** the held note's bow drawn faster and pressed harder than it was begun (×), and where it now crosses */
  draw(who: number, speed: number, force: number, beta: number): void {
    const b = this.bows[who];
    if (!b.cur) return;
    b.beta = beta;
    b.vbTo = b.baseV * speed;
    b.zTo = (-b.baseF * force) / (BOW_K * b.hw);
  }

  /** the finger on string si moved to n semitones over the open string */
  bend(si: number, n: number): void {
    const s = this.strings[si];
    if (s) this.finger(s, Math.max(0, n), 0);
  }

  /** the held note's vibrato, cents */
  wave(who: number, cents: number): void {
    const b = this.bows[who];
    if (b.cur) b.cur.vib = cents;
  }

  /** how far string si is swinging (m) */
  swing(si: number): number {
    return this.strings[si]?.energy() ?? 0;
  }

  /** everything still at once */
  silence(): void {
    this.stop();
    for (const b of this.bows) Object.assign(b, new Bow());
    for (const s of this.strings) {
      s.clear();
      s.level = 0;
    }
    this.push = 0;
    this.bs.fill(0);
    this.dec.fill(0);
    this.hpX = this.hpY = 0;
    this.pump.reset();
  }

  private lift(): void {
    this.hand = null;
    for (const b of this.bows) b.lift();
  }

  /** the bow force for `share` of Schelleng's largest at this speed and contact point */
  private force(s: GridString, beta: number, v: number, share: number): number {
    return (share * 2 * s.Z * v) / ((MU_S - MU_D) * beta);
  }

  private finger(s: GridString, n: number, touch: number): void {
    s.n = n;
    s.stopOn = n > 0.01;
    s.stop = s.L * 2 ** (-n / 12);
    s.lightOn = touch > 0;
    // the node a touch of `touch` semitones asks for: 12 → half, 19 → a third, 24 → a quarter
    if (touch > 0) {
      const h = Math.max(2, Math.round(2 ** (touch / 12)));
      s.light = (s.stopOn ? s.stop : s.L) * (1 - 1 / h);
    }
  }

  private begin(note: StringNote): void {
    const s = this.strings[note.s];
    if (!s) return;
    const b = this.bows[clamp(note.who ?? 0, 0, MAX_PLAYERS - 1)];
    this.last = note.s;
    // (a bowed harmonic sounds some cents flat: the player stops it a quarter tone's half higher)
    this.finger(s, note.n + (note.touch && note.stroke !== 'pizz' ? 0.28 : 0), note.touch ?? 0);
    const on = [note.s];
    if (note.also && this.strings[note.also.s]) {
      this.finger(this.strings[note.also.s], note.also.n, 0);
      on.push(note.also.s);
    }
    const stroke = note.stroke ?? 'arco';
    if (stroke === 'pizz') {
      b.lift();
      for (const i of on) this.pluckString(i);
      return;
    }
    b.cur = note;
    b.on = on;
    b.hw = s.hw;
    const v = note.v ?? 0.2;
    b.beta = note.beta ?? 0.1;
    if (note.dir) b.dir = note.dir;
    else if (!note.slur) b.dir = -b.dir;
    b.vbTo = b.dir * v;
    b.baseF = this.force(s, b.beta, v, note.force ?? 0.3);
    b.baseV = b.dir * v;
    b.free = false;
    b.zTo = -b.baseF / (BOW_K * b.hw);
    if (stroke !== 'arco') {
      // thrown from just over the string: a spiccato is struck in and taken off again by the hand; a
      // ricochet is let fall under its own weight and a little more, and bounces until the note ends
      b.z = stroke === 'spiccato' ? 0.001 : 0.004;
      b.zv = stroke === 'spiccato' ? -0.11 : -0.05;
      b.free = stroke === 'ricochet';
      b.vb = b.vbTo * 0.8;
    }
  }

  private play1(b: Bow, t: number): void {
    const c = b.cur;
    if (!c) return;
    const into = t - c.t;
    // the hand lets a spiccato go after its stroke
    if (c.stroke === 'spiccato' && into > c.dur * 0.4) b.zTo = 0.004;
    if (into > c.dur) return b.lift();
    if (c.shape) {
      // an accent: pressed and drawn hard, then let out; a swell: up to the middle and back
      const x = into / c.dur;
      const vk = c.shape === 'accent' ? 1 + 1.4 * Math.exp(-into / 0.035) : 0.35 + 0.9 * Math.sin(Math.PI * x);
      const fk = c.shape === 'accent' ? 1 + 1.8 * Math.exp(-into / 0.035) : vk;
      b.vbTo = b.baseV * vk;
      b.zTo = (-b.baseF * fk) / (BOW_K * b.hw);
    }
    const depth = c.vib ?? 0;
    if (depth && !c.touch) {
      const cents = depth * clamp((into - 0.12) / 0.25, 0, 1) * Math.sin(2 * Math.PI * 5.6 * into);
      for (const i of b.on) {
        const s = this.strings[i];
        if (s.stopOn) s.stop = s.L * 2 ** (-(s.n + cents / 100) / 12);
      }
    }
  }

  /** called every 64 samples, for whoever plays it */
  tick: (() => void) | null = null;

  private control(): void {
    const t = (this.frame - this.t0) / this.fs;
    if (this.playing && this.loop && t >= this.loop) {
      this.t0 += Math.round(this.loop * this.fs);
      this.next = 0;
      for (const b of this.bows) b.cur = null;
      return this.control();
    }
    if (this.playing) {
      while (this.next < this.notes.length && this.notes[this.next].t <= t) this.begin(this.notes[this.next++]);
    }
    for (const b of this.bows) this.play1(b, t);
    if (this.playing && !this.loop && this.next >= this.notes.length && !this.bows.some((b) => b.cur)) this.playing = false;
    if (this.roomSet !== this.room) {
      this.roomFx.configure(this.room);
      this.roomSet = this.room;
    }
    for (const s of this.strings) {
      s.noise += 0.25 * (this.rand() * 2 - 1 - s.noise);
      s.bowed = false;
      s.level = s.energy();
    }
    for (const b of this.bows) if (b.z < 0) for (const i of b.on) if (this.strings[i]) this.strings[i].bowed = true;
  }

  private run(L: Float64Array, len: number): void {
    const { strings, over, k, bm, bc, bs, dec } = this;
    for (let t = 0; t < len; t++) {
      if (this.frame % CTRL === 0) {
        this.tick?.();
        this.control();
      }
      let out = 0;
      for (let o = 0; o < over; o++) {
        const bows = this.bows;
        for (let j = 0; j < MAX_PLAYERS; j++) {
          const b = bows[j];
          b.Fn = 0;
          // (a bow at rest over the strings has nothing to work out)
          if (b.zTo > 0 && b.z > 0.0078 && b.zv > -0.01 && b.zv < 0.01) continue;
          const K = BOW_K * b.hw;
          b.vb += (b.vbTo - b.vb) * (k / 0.012);
          // the stick: in the hand it is held to the wanted height; thrown, only its weight and the
          // arm's push bring it back
          const arm = Math.max(0, -b.zTo) * K;
          // (a thrown bow is held loosely: little of its bounce is soaked up)
          const Fn = b.z < 0 ? Math.max(0, -K * b.z - (b.free ? 0.3 : 1) * BOW_R * b.hw * b.zv) : 0;
          const lifting = b.zTo > 0;
          const hand = b.free && !lifting ? -(0.08 * arm + 0.07 * b.hw) - 0.05 * b.hw * b.zv : b.hw * (HAND_K * ((lifting ? b.zTo : b.zTo * (1 + BOW_K / HAND_K)) - b.z) - HAND_R * b.zv);
          b.zv += (k * (Fn + hand)) / (BOW_M * b.hw);
          b.z += k * b.zv;
          b.Fn = Fn;
        }

        let br = 0;
        let played = 0;
        const rung = this.push * SYMPATHY;
        for (let i = 0; i < strings.length; i++) {
          const s = strings[i];
          let under: Bow | null = null;
          for (let j = 0; j < MAX_PLAYERS; j++) if (bows[j].Fn > 0 && bows[j].on.includes(i)) under = bows[j];
          const sym = !!s.spec.sym;
          if (!under) {
            s.heat -= s.heat * (k / COOL_T);
            if (s.level < 2e-8 && !(sym && Math.abs(rung) > 1e-4 * s.hw)) {
              if (s.level > 0) s.clear();
              s.level = 0;
              continue;
            }
          }
          s.step();
          if (sym) {
            s.q[4] += s.g * rung;
            if (s.level === 0) s.level = 1e-6;
          }
          const len0 = s.stopOn ? s.stop : s.L;
          if (s.stopOn) s.hold(s.stop, 2e6 * s.hw, 1.5 * s.hw);
          if (s.lightOn) s.hold(s.light, 0, 3 * s.Z);
          if (under) {
            s.rub(under.beta * len0, under.Fn, under.vb);
            if (s.level === 0) s.level = 1e-6;
          }
          s.swap();
          const f = s.bridge();
          br += f;
          if (!sym) played += f;
        }
        this.push = played;
        dec[this.di] = br;
        this.di = (this.di + 1) % dec.length;
      }
      if (over === 2) {
        let j = this.di;
        for (let q = 0; q < HALF.length; q++) {
          out += HALF[q] * dec[j];
          j = j + 1 === dec.length ? 0 : j + 1;
        }
      } else out = dec[(this.di + dec.length - 1) % dec.length];
      // body
      let y = 0.06 * out;
      const kick = this.kick;
      for (let m = 0; m < bm; m++) {
        const b = bc[3 * m];
        const inp = kick ? out + 40 * (kick[m] ?? 0) : out;
        let v = b * inp + bs[2 * m];
        if (v < 1e-20 && v > -1e-20) v = 0;
        bs[2 * m] = -bc[3 * m + 1] * v + bs[2 * m + 1];
        bs[2 * m + 1] = -b * inp - bc[3 * m + 2] * v;
        y += this.bg[m] * v;
        const a = Math.abs(v);
        if (a > this.peaks[m]) this.peaks[m] = a;
      }
      this.kick = null;
      const hp = this.hpA * (this.hpY + y - this.hpX);
      this.hpX = y;
      this.hpY = Math.abs(hp) < 1e-20 ? 0 : hp;
      L[t] = this.hpY;
      this.frame++;
      this.picture();
    }
  }

  private picture(): void {
    for (let i = 0; i < this.strings.length; i++) {
      if (this.frame < this.ringNext[i]) continue;
      const s = this.strings[i];
      const f = s.f0 * 2 ** (s.n / 12);
      this.ringNext[i] = this.frame + Math.max(1, Math.round(this.fs / f / VIEW_FRAMES));
      const ring = this.rings[i];
      const at = this.ringI[i] * VIEW_POINTS;
      for (let p = 0; p < VIEW_POINTS; p++) {
        const x = (p / (VIEW_POINTS - 1)) * s.N;
        const j = Math.min(s.N - 1, Math.floor(x));
        ring[at + p] = s.u[j + 1] + (x - j) * (s.u[j + 2] - s.u[j + 1]);
      }
      this.ringI[i] = (this.ringI[i] + 1) % VIEW_FRAMES;
    }
  }

  /** blocks of our own, of one length: the host's block size does not change the sound */
  private block = (l: Float64Array, r: Float64Array): number => {
    const len = 64;
    const gain = 0.22 * this.spec.gain * this.volume;
    this.run(l, len);
    for (let t = 0; t < len; t++) r[t] = l[t] = l[t] * gain;
    if (!this.dry) this.roomFx.process(l, r, len, 1, this.room * 0.7);
    this.place.process(l, r, len);
    if (!this.dry) this.limiter.process(l, r, len);
    return len;
  };

  process(L: Float32Array | Float64Array, R: Float32Array | Float64Array, n: number): void {
    this.pump.pull(L, R, n, this.block);
  }

  view(): StringsView {
    const frames = this.rings.map((ring, i) => {
      const cut = this.ringI[i] * VIEW_POINTS;
      const out = new Float32Array(ring.length);
      out.set(ring.subarray(cut));
      out.set(ring.subarray(0, cut), ring.length - cut);
      return out;
    });
    const strings = this.strings.map((s, i) => ({
      f0: s.f0,
      finger: s.stopOn ? s.stop / s.L : 0,
      touch: s.lightOn ? s.light / s.L : 0,
      bowed: s.bowed,
      heat: s.heat / (HEAT_G * s.hw),
      amp: s.level,
      sym: !!s.spec.sym,
      length: s.L,
      at: this.bows.find((b) => b.z < 0 && b.on.includes(i))?.beta ?? 0,
    }));
    const modes = this.peaks.map((p, i) => p * this.bd[i]);
    this.peaks.fill(0);
    const s = this.strings[this.last] ?? this.strings[0];
    const sounding = s.level > 2e-6;
    const hz = sounding ? s.f0 * 2 ** (s.n / 12) * (s.lightOn ? Math.round(s.L * 2 ** (-s.n / 12) / (s.L * 2 ** (-s.n / 12) - s.light)) : 1) : 0;
    const b = this.bows.find((x) => x.z < 0) ?? this.bows[0];
    return { frames, strings, bow: { v: b.vb, z: b.z, beta: b.beta, on: b.z < 0 }, hz, time: this.playing ? (this.frame - this.t0) / this.fs : 0, playing: this.playing, modes };
  }
}
