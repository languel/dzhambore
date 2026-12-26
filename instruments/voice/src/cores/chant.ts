// The chant: the deep voice of the Tibetan tantric colleges (Gyuto, Gyume), a voice with no words in it.
//
// Nothing here plays a waveform. The choir's folds (choir.ts) are a pulse of a set shape on a clock, shaken at random:
// however it is shaken, nothing in it answers to anything, and it is heard as a program of a voice. Here the lungs push
// air at tissue, and the sound is what the tissue does:
//
//   lungs → windpipe → the vocal folds → the ventricle → the ventricular ("false") folds → the throat and mouth
//
// The vocal folds are two masses a side, the left and the right each their own (Steinecke & Herzel, "Bifurcations in an
// asymmetric vocal-fold model", JASA 97, 1995: their masses, springs and damping): the flow opens them, Bernoulli and
// the springs shut them, and a side a little slacker than the other gives the irregularity a real larynx has. The
// ventricular folds over them are two masses more, soft and heavily damped (a resonance near 70 Hz and a Q of about 3:
// Bailly, Bernardoni, Müller, Rohlfs & Hess, "Ventricular-fold dynamics in human phonation", JSLHR 57, 2014, after
// Švec et al. 2000). Drawn together they are set swinging by the puffs from below, shut once for every two of them, and
// the pressure they hold back in the ventricle weakens every other beat of the vocal folds (Lindestad et al., J Voice
// 15, 2001, saw both with a high-speed camera). The sound falls an octave: that is the chant's note. It is not written
// in anywhere: it is the 2:1 locking of the two pairs, and it can slip, as a singer's does.
//
// The flow is Bernoulli's through the two gaps in turn, solved each step against the waves standing in the windpipe and
// in the throat, so the tube pushes back on the folds. Where it is fast enough it is turbulent: the breath is the flow's
// own noise, in its own time. The tube is a Kelly–Lochbaum chain (tract.ts says how), its lips' end a small piston's:
// the smaller the mouth, the less it lets out and the longer it rings.
//
// The mouth is a body, not a filter (anatomy.ts, after the Chimera vocal synth): jaw, tongue, lips, soft palate and larynx
// each move as masses do, in their own time, and the tube is measured from where they are. `mouth` is a path through
// their postures that carries the second resonance from 690 to 1680 Hz. A chanter sets it on a harmonic, so that one
// overtone is heard as a note of its own over the drone (Smith, Stevens & Tomlinson, JASA 41, 1967); `overtone` is how
// exactly it is set there.
//
// The singer knows the note before it sounds. The two pairs of folds hold together only while the tension is right, and
// one who waited to hear the pitch and then put it right lost the hold for a quarter of a second or more at every change.
// So the tension is known for each note (KNOWN, learnt by this same singer: scripts/studio/chant-learn.ts) and read all
// along the glide; pitch, breath, the folds' closing and the ventricular folds' grip each move as a mass on a spring;
// and the ear is left only the last few cents. A note opens out of a hum and closes back into one (`shaping`).
// Under it all the breath's pressure wanders and carries the heartbeat, and the mouth strays from overtone to overtone.
// `human` 0 leaves the tissue and the air alone.
//
// Written pitch is sounding pitch, the ventricular folds' (A1–A2 at home); the vocal folds beat an octave over it.

import { Articulators, JAW, LARYNX, LIPS, NEUTRAL, PROT, resonances, ROOT, TBX, TBY, Throat, VELUM, WIDE } from './anatomy.ts';
import { CC_DYNAMICS, CC_SLIDE, DYN_TAU, type ExciteTrace, type InstrumentCore, type InstrumentEvent, type KeySummary } from '@dzhambore/engine/contract';
import { BiquadChain, Limiter, Room, type Seat } from '@dzhambore/engine/dsp/post';
import { biquadHighpass, biquadLowpass } from '@dzhambore/engine/dsp/filters';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { clamp, Human } from '@dzhambore/engine/dsp/util';

export const CHANT_LO = 26;
export const CHANT_HI = 60;
/** the highest note chanted: over it (and with `grind` down) the ventricular folds stay apart and it is sung plainly,
 *  the vocal folds on the note itself */
export const DEEP_HI = 43;
const VOICES = 4;
const MAX_SINGERS = 4;
const TRACE = 2048;
const N = 64;

export interface ChantParams {
  /** the mouth's shape along its path: drawn back and dark (0) … forward and open (1) */
  mouth: number;
  /** the lips against where the mouth's path has them: as it goes (0) … shut, a hum if the nose is open (1) */
  lips: number;
  /** the soft palate: shut (0) … the nose open beside the mouth (1) */
  nose: number;
  /** how much each note is shaped: opened out of a hum, closed back into one, the breath and the larynx moving with it:
   *  the parts straight to their places (0) … as a singer does (1) … (2) */
  shaping: number;
  /** how exactly the mouth is set on a harmonic, and how long it rings: a plain vowel (0) … one overtone singing (1) */
  overtone: number;
  /** the ventricular folds drawn together: apart, an ordinary bass voice (0) … the chant (1) */
  grind: number;
  /** the breath's pressure and the folds' grip */
  effort: number;
  /** air: the flow's own turbulence, none (0) … 1 as it is … 2 */
  breath: number;
  /** how far the mouth strays over a held note, from overtone to overtone */
  drift: number;
  /** the chest's own low sound under the mouth's */
  chest: number;
  /** monks to a note (1 … 4), and how unlike they are */
  singers: number;
  spread: number;
  width: number;
  /** the body: the throat's length against a man's with his larynx let down (18.5 cm) */
  size: number;
  human: number;
  room: number;
  volume: number;
  seat?: Seat | null;
}
export const CHANT_DEFAULTS: ChantParams = { mouth: 0.15, lips: 0, nose: 0, shaping: 1, overtone: 0.75, grind: 1, effort: 0.5, breath: 1, drift: 0.5, chest: 0.5, singers: 1, spread: 0.5, width: 0.6, size: 1, human: 1, room: 0.35, volume: 1 };

/** warm wet air (SI): density, the speed of sound (Bailly et al. 2014, Table 4) */
const RHO = 1.13;
const C = 353;
/** the vocal folds (Steinecke & Herzel 1995, Table I, in SI): masses, springs, the spring between, damping, length,
 *  thicknesses, the gap at rest. Their own pitch there; a note scales mass down and stiffness up together */
const F = { m1: 1.25e-4, m2: 2.5e-5, k1: 80, k2: 8, kc: 25, r: 0.02, l: 0.014, d1: 2.5e-3, d2: 5e-4, x0: 1.8e-4 };
/** the pitch (Hz) that set gives, by measurement */
const F_REF = 118;
/** the ventricular folds, as chanted: their masses, damping (Q), the half-gap they are held at (m) and their own pitch
 *  against the note: under it, so that it is the vocal folds that drive them and lead them wherever the note goes.
 *  Chosen for how the two pairs hold together through starts, glides and stops (scripts/studio/chant-sweep.ts: nothing
 *  lost over a step, across a broad plateau). Bailly et al. measured a Q near 3 and about 0.05 g a mass at rest */
export const VENT = { m1: 1.05e-4, m2: 4e-5, kc: 0.6, q: 4, l: 0.014, d1: 3e-3, d2: 1.5e-3, y0: 2e-4, tune: 0.76 };
/** sung plainly: the folds a little further apart, the push less */
export const PLAIN = { gap: 0.55, push: 0.5, gain: 1.9 };
/** the windpipe: its area (m²), length (m), and what comes back from the lungs */
const AT = 2.5e-4;
const LT = 0.17;
const LUNG = -0.5;
/** the mouth's and throat's sections up to the lips drawn back (cm); what the lips and the larynx add to that is a delay
 *  at the lips */
const LEN = 16.6;
/** the nose: from the soft palate out (cm), its areas (Chimera's, after Dang & Honda) */
const NOSE = 11.4;

/** the tube just over the folds, narrowed (cm²; up to so many cm): against the wide throat above it rings by
 *  itself near 3 kHz, as a singer's formant does (Sundberg 1974) */
export const THROAT = { epi: 0.38, up: 3.4, gap: 0.45, zip: 4e-13 };

/** the mouth's path: each part along a cubic of its own, so none ever jumps: the second resonance climbs from 690 to
 *  1680 Hz, the first stays near 390 (found by scripts/studio/chant-mouth.ts) */
const PATHS: [number, readonly [number, number, number, number]][] = [
  [JAW, [0.1, 0.1, 0.1, 0.1]], [TBX, [1.15, 1.3, 1.22, 2.38]], [TBY, [5.45, 5.3, 5.66, 5.3]],
  [ROOT, [0.7, 0.66, 0.7, 0.22]], [LIPS, [0.37, 0.45, 0.38, 0.68]],
  [PROT, [1.2, 1.2, 1.2, 1.2]], [WIDE, [0, 0, 0, 0.11]],
];
/** the larynx let down for the chant (cm) */
const LOW = -0.5;
/** the parts for the mouth at m (0 … 1) */
function posture(m: number, to: Float64Array): void {
  const u = 1 - m;
  for (let i = 0; i < PATHS.length; i++) {
    const p = PATHS[i][1];
    to[PATHS[i][0]] = u * u * u * p[0] + 3 * u * u * m * p[1] + 3 * u * m * m * p[2] + m * m * m * p[3];
  }
  to[VELUM] = NEUTRAL[VELUM];
  to[LARYNX] = LOW;
}

/** the first two resonances (Hz) along the mouth's path, for a man's throat */
const PATH = 25;
let path: { f1: Float64Array; f2: Float64Array } | null = null;
export function mouthPath(): { f1: Float64Array; f2: Float64Array } {
  if (path) return path;
  const f1 = new Float64Array(PATH);
  const f2 = new Float64Array(PATH);
  const a = new Float64Array(44);
  const t = new Throat();
  const to = Float64Array.from(NEUTRAL);
  const dx = (100 * C) / 92000;
  for (let j = 0; j < PATH; j++) {
    posture(j / (PATH - 1), to);
    t.shape(to);
    t.sections(a, dx, 1, THROAT.epi, THROAT.up);
    const f = resonances(a, dx, Math.max(0, t.length - a.length * dx), 2, 100 * C);
    f1[j] = f[0];
    f2[j] = f[1];
  }
  return (path = { f1, f2 });
}
const at = (T: Float64Array, m: number): number => {
  const x = clamp(m, 0, 1) * (PATH - 1);
  const i = Math.min(PATH - 2, Math.floor(x));
  return T[i] + (x - i) * (T[i + 1] - T[i]);
};
/** where on the path the second resonance is at f (Hz) */
function mouthFor(f: number): number {
  const T = mouthPath().f2;
  if (f <= T[0]) return 0;
  for (let i = 1; i < PATH; i++) if (T[i] >= f) return (i - 1 + (f - T[i - 1]) / (T[i] - T[i - 1])) / (PATH - 1);
  return 1;
}

/** what the folds are set to for each note, so that it sounds there at once: the vocal folds' tension over what their
 *  mass and spring alone give (octaves), chanted and sung plainly. A singer knows
 *  this before the note (scripts/studio/chant-learn.ts finds it: each note held till his ear has put it right). Between
 *  notes it is read along the glide, so both pairs of folds move together and stay locked */
export const KNOWN = {
  lo: 26,
  /** D1 (26) to G2, a semitone each */
  deep: [-0.092, -0.092, -0.096, -0.095, -0.079, -0.062, -0.058, -0.058, -0.057, -0.076, -0.097, -0.091, -0.054, -0.017, -0.022, -0.058, -0.071, -0.049],
  plain: [-0.328, -0.326, -0.325, -0.326, -0.326, -0.325, -0.323, -0.321, -0.319, -0.320, -0.321, -0.318, -0.315, -0.315, -0.315, -0.312, -0.310, -0.304, -0.298, -0.294, -0.289, -0.277, -0.264, -0.257, -0.250, -0.253, -0.256, -0.243, -0.231, -0.226, -0.222, -0.189, -0.156, -0.152, -0.147],
};
const known = (T: number[], m: number): number => {
  if (!T.length) return 0;
  const x = clamp(m - KNOWN.lo, 0, T.length - 1);
  const i = Math.min(T.length - 2, Math.floor(x));
  return T[i] + (x - i) * (T[i + 1] - T[i]);
};
/** how a singer moves: the glide's speed (rad/s) and its damping (a little past the note and back: Saitou et al. 2005
 *  on sung pitch), the breath's and the larynx's, the parts of the mouth against speech */
export const MOVE = { glide: 26, damp: 0.82, breath: 22, close: 40, vent: 40, pace: 0.55, ear: 0.3, dip: 0.12 };

/** a value drawn to its target like a mass on a spring: x and its speed, `z` 1 critically damped */
class Pull {
  x = 0;
  v = 0;
  to(goal: number, w: number, z: number, dt: number): number {
    // (in steps short against its own period)
    const n = Math.max(1, Math.ceil(w * dt * 4));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += h * (w * w * (goal - this.x) - 2 * z * w * this.v);
      this.x += h * this.v;
    }
    return this.x;
  }
  put(x: number): void { this.x = x; this.v = 0; }
}

/** one monk: a chest, a larynx, a throat */
class Monk {
  // the vocal folds: left 1, left 2, right 1, right 2 (displacement m, velocity)
  x = new Float64Array(4);
  v = new Float64Array(4);
  // the ventricular folds
  y1 = 0;
  y2 = 0;
  w1 = 0;
  w2 = 0;
  // the waves of flow: the windpipe up and down, the throat right and left
  tU: Float64Array;
  tD: Float64Array;
  R: Float64Array;
  L: Float64Array;
  area: Float64Array;
  k: Float64Array;
  /** the ends' losses */
  lipLp = 0;
  topLp = 0;
  outPrev = 0;
  chestLp = 0;
  chestLp2 = 0;
  n1 = 0;
  n2 = 0;
  n3 = 0;
  flow = 0;
  // who this is, for life
  tone = 0;
  asym = 0;
  long = 1;
  pan = 0;
  late = 0;
  heart = 1.1;
  // how this one is just now
  lungs = 0;
  breath = new Pull();
  /** the vocal folds brought together (1) or apart to breathe (0), and the ventricular folds over them */
  shut = new Pull();
  grip = new Pull();
  /** the note (semitones, MIDI) and where the vocal folds are set against it (octaves over: 1 chanted, 0 plain) */
  tension = 0;
  note = new Pull();
  over = new Pull();
  /** how far this note has opened out of its hum (0 … 1) */
  bloom = 0;
  astray = 0;
  loose = 0;
  /** what his ear has put right, over what he knew */
  ear = 0;
  f = 60;
  mouth = 0.3;
  parts = new Articulators();
  drawn = new Float64Array(NEUTRAL.length);
  // the nose, and the lips' delay
  nR: Float64Array;
  nL: Float64Array;
  nLp = 0;
  lipD = new Float64Array(64);
  lipI = 0;
  rest = 0;
  split = 20;
  h = 0;
  wP = 0;
  wF = 0;
  wF2 = 0;
  wM = 0;
  wA = 0;
  beat = 0;
  air = 8;
  gasp = 0;
  wait = 0;
  // hearing the pitch: samples since the folds last opened, the mean of late
  since = 0;
  wasOpen = false;
  heard = 0;
  /** the ventricular folds' own beat */
  sinceV = 0;
  wasOpenV = false;
  heardV = 0;
  /** the plain voice brought up to the chant's level */
  even = 1;
  gL = 1;
  gR = 1;
  constructor(n: number, nt: number, nn: number) {
    this.nR = new Float64Array(nn);
    this.nL = new Float64Array(nn);
    this.tU = new Float64Array(nt);
    this.tD = new Float64Array(nt);
    this.R = new Float64Array(n);
    this.L = new Float64Array(n);
    this.area = new Float64Array(n);
    this.k = new Float64Array(n);
  }
  still(): void {
    for (const a of [this.x, this.v, this.tU, this.tD, this.R, this.L, this.nR, this.nL, this.lipD]) a.fill(0);
    this.y1 = this.y2 = this.w1 = this.w2 = this.lipLp = this.topLp = this.outPrev = this.chestLp = this.chestLp2 = this.n1 = this.n2 = this.n3 = this.flow = this.nLp = 0;
    this.lungs = this.since = this.heard = this.sinceV = this.heardV = this.gasp = this.wait = this.astray = this.loose = this.ear = this.bloom = 0;
    for (const p of [this.breath, this.shut, this.grip]) p.put(0);
    this.wasOpen = this.wasOpenV = false;
  }
}

class Voice {
  midi = -1;
  vel = 80;
  on = false;
  held = false;
  idle = true;
  started = 0;
  fresh = true;
  ended = -1e9;
  level = 0;
  quiet = 0;
  pan = 0;
  monks: Monk[] = [];
}

export class ChantCore implements InstrumentCore {
  readonly id = 'chant' as const;
  readonly fs: number;
  frame = 0;
  sustain = 0;
  soft = 0;
  maxVoices = VOICES;
  sympatheticAllowed = false;
  params: ChantParams;
  private dry: boolean;
  private hum: Human;
  queue: { frame: number; ev: InstrumentEvent }[] = [];
  private voices: Voice[] = [];
  private steps: number;
  private bend = 0;
  private slide = 0;
  private slideTo = 0;
  private expr = 1;
  private exprTo = 1;
  private dyn = 0;
  private dynTo = 0;
  private mod = 0;
  private eq = new BiquadChain();
  private room: Room;
  readonly limiter: Limiter;
  private pump = new Pump(N);
  private oL = new Float64Array(N);
  private oR = new Float64Array(N);
  private jR: Float64Array;
  private jL: Float64Array;
  private tmp: Float64Array;
  private tr = new Float32Array(TRACE);
  private trN = 0;
  /** the last 43 ms of both pairs of folds and the throat, for a drawing (a ring each): how far apart the vocal and the
   *  ventricular folds stand (mm), the flow (l/s), the pressure over them (Pa) */
  private folds = Array.from({ length: 4 }, () => new Float32Array(TRACE));
  private foldI = 0;
  private trVoice: Voice | null = null;
  private modes = new Float64Array(0);
  private throat = new Throat();
  private noseK: Float64Array;
  private noseA: Float64Array;
  private nj: Float64Array;
  private dx: number;

  constructor(o: { sampleRate: number; params?: Partial<ChantParams>; dry?: boolean; player?: number }) {
    this.fs = o.sampleRate;
    this.dry = !!o.dry;
    this.params = { ...CHANT_DEFAULTS, ...o.params };
    this.hum = new Human(7411, o.player);
    this.room = new Room(this.fs);
    this.limiter = new Limiter(this.fs);
    // (the tissue and the tubes run at 88–96 kHz whatever the host's rate)
    this.steps = Math.max(1, Math.round(92000 / this.fs));
    const rate = this.fs * this.steps;
    const n = Math.max(12, Math.round(((LEN / 100) * clamp(this.params.size, 0.7, 1.4) * rate) / C));
    const nt = Math.max(8, Math.round((LT * rate) / C));
    const nn = Math.max(8, Math.round((((NOSE / 100) * clamp(this.params.size, 0.7, 1.4)) * rate) / C));
    this.dx = (100 * C) / rate;
    this.noseA = Float64Array.from({ length: nn }, (_, i) => { const u = (i + 0.5) / nn; return u < 0.18 ? 2.6 : u < 0.75 ? 2 - 0.6 * (u - 0.18) : u < 0.9 ? 1.4 : 1; });
    this.noseK = new Float64Array(nn);
    this.nj = new Float64Array(2 * nn + 2);
    this.jR = new Float64Array(n + 1);
    this.jL = new Float64Array(n + 1);
    this.tmp = new Float64Array(n);
    mouthPath();
    for (let i = 0; i < VOICES; i++) {
      const v = new Voice();
      v.pan = [0, -0.6, 0.6, -0.25][i];
      for (let k = 0; k < MAX_SINGERS; k++) {
        const m = new Monk(n, nt, nn);
        const H = this.hum;
        m.tone = H.near();
        m.asym = 0.5 + 0.5 * Math.abs(H.even());
        // (throats differ by a few per cent: here in how the mouth is set, the grid being one)
        m.long = 1 + 0.045 * (k === 0 ? 0 : H.even());
        m.heart = 1.0 + 0.2 * H.even();
        m.beat = Math.abs(H.even());
        m.late = k === 0 ? 0 : 0.05 + 0.22 * Math.abs(H.even());
        m.pan = [0, 0.8, -0.8, 0.35][k];
        m.air = 7 + 6 * Math.abs(H.even());
        v.monks.push(m);
      }
      this.voices.push(v);
    }
    this.voiced();
  }
  private get human(): number { return clamp(Number(this.params.human) || 0, 0, 1); }
  private get singers(): number { return clamp(Math.round(Number(this.params.singers) || 1), 1, MAX_SINGERS); }
  private voiced(): void {
    this.eq.set([biquadHighpass(24, 0.7, this.fs), biquadLowpass(Math.min(7500, 0.45 * this.fs), 0.55, this.fs)]);
    this.room.configure(this.params.room, this.params.seat);
    const w = clamp(this.params.width, 0, 1);
    for (const v of this.voices) for (const m of v.monks) {
      const a = ((clamp(v.pan * w * 0.6 + m.pan * w, -1, 1) + 1) * Math.PI) / 4;
      m.gL = Math.cos(a) * Math.SQRT2;
      m.gR = Math.sin(a) * Math.SQRT2;
    }
  }
  setParams(p: Record<string, unknown>): void {
    const { size, ...rest } = p as Partial<ChantParams>;
    void size; // (the tubes are built once)
    this.params = { ...this.params, ...rest };
    this.voiced();
  }

  schedule(ev: unknown, frame?: number): void {
    if ((ev as { type?: string }).type === 'foresee') return;
    const f = frame === undefined ? this.frame : Math.max(this.frame, Math.floor(frame));
    const q = this.queue;
    let i = q.length;
    while (i > 0 && q[i - 1].frame > f) i--;
    q.splice(i, 0, { frame: f, ev: ev as InstrumentEvent });
  }

  private get shaping(): number { return clamp(Number(this.params.shaping) || 0, 0, 2); }
  /** is this note chanted, or sung plainly */
  private deep(midi: number): boolean { return this.params.grind > 0.3 && midi + this.bend <= DEEP_HI + 0.5; }

  /** where a monk means his mouth to be: on the overtone, opened out of a hum as the note begins and closed as it ends */
  private mean(m: Monk, v: Voice, sounding: boolean): void {
    const P = this.params;
    const T = mouthPath().f2;
    const open = clamp(P.mouth + this.human * 0.16 * P.drift * m.wM, 0, 1);
    const f2 = at(T, open) / m.long;
    const h0 = f2 / m.f;
    if (!m.h || Math.abs(h0 - m.h) > 0.68) m.h = Math.max(1, Math.round(h0));
    const aim = f2 * Math.pow((m.h * m.f) / f2, clamp(P.overtone, 0, 1));
    const to = m.parts.to;
    m.mouth = mouthFor(aim * m.long);
    posture(m.mouth, to);
    // (a hard note is thrown open; a soft one grows out of a hum)
    const from = this.shaping * (sounding ? 1 - 0.65 * (clamp(v.vel, 1, 127) / 127) : 0.8);
    const hum = clamp((1 - m.bloom) * from, 0, 1);
    const shut = clamp(hum + clamp(P.lips, 0, 1) * (1 - hum), 0, 1);
    to[LIPS] += (-0.05 - to[LIPS]) * shut;
    to[JAW] = Math.max(0, to[JAW] + 0.25 * (1 - shut) * (v.vel / 127) * this.shaping);
    to[TBY] += 0.9 * hum;
    to[VELUM] += (0.75 - to[VELUM]) * clamp(1.3 * hum + clamp(P.nose, 0, 1), 0, 1);
    // the larynx rides up a little with the pitch, and settles as the throat is drawn together
    to[LARYNX] = LOW + clamp(0.03 * (m.note.x - 36), -0.25, 0.5) - 0.25 * m.grip.x + 0.04 * this.human * m.wA;
  }

  private noteOn(midi: number, velocity: number): void {
    const m = clamp(midi, 20, 72);
    // the voice let go a moment ago goes on to this note on the same breath; else one at rest; else the oldest
    let v = this.voices.find((x) => !x.idle && x.midi === m) ?? null;
    if (!v) for (const x of this.voices) if (!x.idle && !x.on && this.frame - x.ended < 0.12 * this.fs && (!v || x.ended > v.ended)) v = x;
    v ??= this.voices.find((x) => x.idle) ?? this.voices.reduce((a, b) => (b.started < a.started ? b : a));
    const fresh = v.idle;
    const moved = v.midi !== m;
    const from = v.midi;
    const was = v.on || this.frame - v.ended < 0.03 * this.fs;
    v.midi = m;
    v.vel = clamp(velocity, 1, 127);
    v.on = true;
    v.held = false;
    v.idle = false;
    v.started = this.frame;
    v.quiet = 0;
    // (the same note again, or one after a breath, is begun anew: the mouth opens again; one joined to the last is not)
    v.fresh = fresh || !moved || !was;
    if (fresh) for (const k of v.monks) {
      k.still();
      // (a chant is lifted onto its note from under it)
      const under = 1.3 * this.human * this.shaping * (1 + 0.3 * this.hum.near());
      k.note.put(m - under);
      k.over.put(this.deep(m) ? 1 : 0);
      k.wait = k.late * this.human;
      k.h = 0;
      this.mean(k, v, true);
      k.parts.snap();
      k.drawn.fill(NaN);
    } else for (const k of v.monks) {
      // begun anew, the mouth has nearly shut and opens again; joined, it is rounded a moment on the way, more for a
      // wider step, never twice the same
      const shut = v.fresh ? 0.7 : clamp(0.22 + 0.03 * Math.abs(m - from), 0, 0.45) * (1 + 0.35 * this.human * this.hum.near());
      k.bloom = clamp(k.bloom - shut * this.shaping, 0, 1);
    }
    this.trVoice = v;
    this.trN = 0;
  }
  private release(v: Voice): void {
    v.on = v.held = false;
    v.ended = this.frame;
  }
  private noteOff(midi: number): void {
    for (const v of this.voices) if (v.on && v.midi === midi) {
      if (this.sustain >= 0.5) v.held = true;
      else this.release(v);
    }
  }
  private apply(ev: InstrumentEvent): void {
    switch (ev.type) {
      case 'noteOn':
        if (ev.velocity > 0) this.noteOn(ev.midi, ev.velocity);
        else this.noteOff(ev.midi);
        break;
      case 'noteOff': this.noteOff(ev.midi); break;
      case 'sustain':
        this.sustain = clamp(ev.value, 0, 1);
        if (this.sustain < 0.5) for (const v of this.voices) if (v.held) this.release(v);
        break;
      case 'bend': this.bend = clamp(ev.value, -24, 24); break;
      case 'control':
        if (ev.cc === 1) this.mod = ev.value < 0 ? 0 : clamp(ev.value, 0, 1);
        else if (ev.cc === 2 || ev.cc === 11) this.exprTo = ev.value < 0 ? 1 : 0.3 + 1.2 * clamp(ev.value, 0, 1);
        else if (ev.cc === CC_DYNAMICS) this.dynTo = clamp(ev.value, -64, 64);
        else if (ev.cc === CC_SLIDE) this.slideTo = clamp(ev.value, -2400, 2400);
        break;
      case 'allNotesOff': for (const v of this.voices) if (v.on) this.release(v); break;
      default: break;
    }
  }
  sounding(): number[] { return this.voices.filter((v) => !v.idle && (v.on || v.level > 0.003)).map((v) => v.midi); }
  allSoundOff(): void {
    this.queue.length = 0;
    this.slide = this.slideTo = 0;
    for (const v of this.voices) {
      v.on = v.held = false;
      v.idle = true;
      v.midi = -1;
      v.level = 0;
      for (const m of v.monks) m.still();
    }
    this.room.reset();
    this.eq.reset();
    this.limiter.reset();
  }
  get activeVoiceCount(): number { return this.voices.filter((v) => !v.idle).length; }
  get activeSympatheticCount(): number { return 0; }
  get modeFrequencies(): Float64Array { return this.modes; }

  process(outL: Float32Array | Float64Array, outR: Float32Array | Float64Array, frames: number): void {
    this.pump.pull(outL, outR, frames, (L, R) => {
      const q = this.queue;
      while (q.length && q[0].frame <= this.frame) this.apply(q.shift()!.ev);
      const n = q.length ? Math.max(1, Math.min(N, q[0].frame - this.frame)) : N;
      const { oL, oR } = this;
      for (let t = 0; t < n; t++) oL[t] = oR[t] = 0;
      const g = 1 - Math.exp(-n / (this.fs * DYN_TAU));
      this.expr += (this.exprTo - this.expr) * g;
      this.dyn += (this.dynTo - this.dyn) * g;
      this.slide += (this.slideTo - this.slide) * (1 - Math.exp(-n / (this.fs * 0.06)));
      for (const v of this.voices) if (!v.idle) this.chant(v, n);
      this.frame += n;
      this.eq.process(oL, oR, n);
      if (!this.dry) {
        this.room.process(oL, oR, n, 1, this.params.room * 0.8);
        this.limiter.process(oL, oR, n);
      }
      for (let t = 0; t < n; t++) {
        L[t] = oL[t];
        R[t] = oR[t];
      }
      return n;
    });
  }

  private chant(v: Voice, n: number): void {
    const S = this.singers;
    let pk = 0;
    for (let k = 0; k < S; k++) pk = Math.max(pk, this.sing(v, v.monks[k], k, S, n));
    v.level = Math.max(pk, v.level * Math.exp(-n / this.fs / 0.08));
    if (!v.on && !v.held) {
      v.quiet = v.level < 2e-5 ? v.quiet + n : 0;
      if (v.quiet > 0.1 * this.fs || this.frame - v.ended > 3 * this.fs) {
        v.idle = true;
        v.midi = -1;
        v.level = 0;
      }
    }
  }

  /** n samples of one monk, added to the output; returns the peak */
  private sing(v: Voice, m: Monk, k: number, S: number, n: number): number {
    const P = this.params;
    const fs = this.fs;
    const H = this.hum;
    const hu = this.human;
    const dt = n / fs;
    const on = v.on || v.held;
    // ---- the singer, once a block ----
    const stray = (x: number, tau: number) => x * Math.exp(-dt / tau) + Math.sqrt(1 - Math.exp((-2 * dt) / tau)) * H.near();
    m.wP = stray(m.wP, 0.35);
    m.wF = stray(m.wF, 0.18);
    m.wF2 = stray(m.wF2, 1.6);
    m.wM = stray(m.wM, 2.6);
    m.wA = stray(m.wA, 0.7);
    m.beat += dt * m.heart;
    if (m.beat >= 1) m.beat -= 1;
    // (a monk of several breathes when he must, and the others hold the note)
    if (m.wait > 0) m.wait -= dt;
    if (on && S > 1 && hu > 0) {
      m.air -= dt;
      if (m.air < 0) {
        m.gasp = 0.55 + 0.3 * Math.abs(H.even());
        m.air = 8 + 6 * Math.abs(H.even());
      }
    }
    if (m.gasp > 0) m.gasp -= dt;
    const sounding = on && m.wait <= 0 && m.gasp <= 0;
    const eff = clamp(P.effort, 0, 1);
    const vel = clamp(v.vel + this.dyn, 1, 127) / 127;
    const shaping = this.shaping;
    const since = (this.frame - v.started) / fs;
    // the note, glided to as a mass is drawn: it sets off gently, passes the note by a little and settles on it. As the
    // breath ends it sinks
    const own = S > 1 ? 14 * clamp(P.spread, 0, 2) * m.tone * (k ? 1 : 0.4) : 0;
    const sink = sounding ? 0 : 1.2 * hu * shaping;
    const was = m.note.x;
    m.note.to(v.midi - sink, MOVE.glide / (1 + 0.03 * Math.abs(v.midi - was)), MOVE.damp, dt);
    const cents = own + hu * (5 * m.wF + 9 * m.wF2) + this.slide + 35 * this.mod * Math.sin(2 * Math.PI * 5.2 * (this.frame / fs));
    const midi = m.note.x + this.bend + cents / 100;
    m.f = 440 * Math.pow(2, (midi - 69) / 12);
    const deep = this.deep(v.midi);
    const beats = deep ? 2 : 1;
    m.over.to(deep ? 1 : 0, MOVE.glide, 1, dt);
    // the breath: the folds are brought together as it is raised, eased a moment as the note changes, and last to go
    const pulse = Math.exp(-m.beat / 0.12) * (1 - Math.exp(-m.beat / 0.03));
    const ease = 1 - MOVE.dip * shaping * (v.fresh ? 0 : 1) * Math.exp(-((since - 0.05) * (since - 0.05)) / 0.0016);
    const push = (650 + 1500 * eff * vel + 700 * vel) * Math.pow(this.expr, 1.2) * (1 + hu * (0.035 * m.wP + 0.03 * pulse)) * ease * (1 - (1 - PLAIN.push) * (1 - m.over.x));
    m.lungs = Math.max(0, m.breath.to(sounding ? push : 0, sounding ? MOVE.breath * (0.7 + 0.8 * vel) : 14, 1, dt));
    const held = sounding || m.lungs > 0.45 * push;
    m.shut.to(held ? 1 : 0, held ? MOVE.close : 16, 1, dt);
    // (coming down from the plain voice the vocal folds arrive first, and the ventricular ones close on them. Where the
    // two pairs have fallen into another pattern, three to two, he lets go a moment and catches it again)
    const ratio = m.heard / m.f;
    m.astray = deep && sounding && since > 0.2 && m.grip.x > 0.5 && ratio > 1.15 && ratio < 1.75 ? m.astray + dt : 0;
    if (m.astray > 0.07) m.loose = 0.09;
    m.loose = Math.max(0, m.loose - dt);
    const gripTo = held && deep && m.over.x > 0.85 && m.loose <= 0 ? clamp(0.5 + 0.5 * P.grind, 0, 1) : 0;
    m.grip.to(gripTo, gripTo > m.grip.x ? MOVE.vent : m.loose > 0 ? 45 : 14, 1, dt);
    // what he knows the note to need, and what his ear puts right once he is on it (slowly, and not far)
    const settled = sounding && since > 0.25 && Math.abs(m.note.v) < 1.5;
    if (settled) {
      const heard = m.grip.x > 0.5 && m.heardV > 0 && Math.abs(Math.log2(m.heardV / m.f)) < 0.35 ? m.heardV : m.heard / beats;
      if (heard > 0) {
        let err = Math.log2(m.f / heard);
        if (err < -0.8) err += 1;
        m.ear = clamp(m.ear + clamp(err, -0.3, 0.3) * (1 - Math.exp(-dt / MOVE.ear)), -EAR.most, EAR.most);
      }
    } else m.ear *= Math.exp(-dt / 0.4);
    const o = clamp(m.over.x, 0, 1);
    m.tension = o * known(KNOWN.deep, midi) + (1 - o) * known(KNOWN.plain, midi) + m.ear;
    // the parts of the mouth and the throat
    // (once the folds speak, not before: the opening is heard, slow for a soft note and quick for a hard one)
    const speaks = m.lungs > 0.55 * push;
    if (!sounding || speaks) m.bloom += ((sounding ? 1 : 0) - m.bloom) * (1 - Math.exp(-dt / (sounding ? 0.3 - 0.24 * vel : 0.07)));
    this.mean(m, v, sounding);
    m.parts.step(dt, MOVE.pace * (0.8 + 0.4 * vel));
    const A = m.area;
    const nS = A.length;
    const K = m.k;
    let moved = false;
    for (let i = 0; i < m.drawn.length; i++) if (!(Math.abs(m.parts.x[i] - m.drawn[i]) < 4e-4)) moved = true;
    if (moved) {
      m.drawn.set(m.parts.x);
      const size = clamp(P.size, 0.7, 1.4) * m.long;
      this.throat.shape(m.parts.x);
      this.throat.sections(A, this.dx, size, THROAT.epi * size * size, THROAT.up);
      m.rest = clamp((this.throat.length * size) / this.dx - nS, 0, 28);
      m.split = clamp(Math.round((this.throat.velumAt * size) / this.dx), 4, nS - 4);
      for (let i = 1; i < nS; i++) K[i] = (A[i - 1] - A[i]) / (A[i - 1] + A[i]);
    }
    const ot = clamp(P.overtone, 0, 1);

    // the nose, its way in as wide as the soft palate leaves it
    const port = Math.max(0, m.parts.x[VELUM]);
    const { nR, nL } = m;
    const nN = nR.length;
    const nosy = port > 1e-3 || m.nLp > 1e-9 || m.nLp < -1e-9;
    const nK = this.noseK;
    const nA = this.noseA;
    const nA0 = Math.max(1e-3, Math.min(port, nA[0]));
    if (nosy) for (let i = 1; i < nN; i++) { const a = i === 1 ? nA0 : nA[i - 1]; nK[i] = (a - nA[i]) / (a + nA[i]); }
    const sp = m.split;
    const sum3 = A[sp - 1] + A[sp] + nA0;
    const [n1, n2, n3] = [(2 * A[sp - 1]) / sum3, (2 * A[sp]) / sum3, (2 * nA0) / sum3];

    // ---- the tissue and the air ----
    const steps = this.steps;
    const rate = fs * steps;
    const h = 1 / rate;
    const Q = (m.f / F_REF) * Math.pow(2, o + m.tension);
    const slack = 1 - hu * (0.035 * m.asym + 0.012 * m.wA);
    const [mL1, mL2, kL1, kL2, kLc] = [F.m1 / Q, F.m2 / Q, F.k1 * Q, F.k2 * Q, F.kc * Q];
    const [mR1, mR2, kR1, kR2, kRc] = [mL1 / slack, mL2 / slack, kL1 * slack, kL2 * slack, kLc * slack];
    const r = F.r;
    const l = F.l;
    // (at rest between notes the folds stand apart, to breathe)
    const x0 = F.x0 * (THROAT.gap + PLAIN.gap * (1 - o) - 0.5 * eff) + 1.1e-3 * Math.pow(1 - clamp(m.shut.x, 0, 1), 1.5);
    const fV = m.f * VENT.tune;
    const om = 2 * Math.PI * fV;
    // (a tighter fold is a thinner one: mass down as stiffness goes up, as the vocal folds' do)
    const thin = 65 / fV;
    const mV1 = VENT.m1 * thin;
    const mV2 = VENT.m2 * thin;
    const kV1 = mV1 * om * om;
    const kV2 = mV2 * om * om;
    const rV1 = (mV1 * om) / VENT.q;
    const rV2 = (mV2 * om) / VENT.q;
    const y0 = 2.6e-3 * Math.pow(1 - clamp(m.grip.x, 0, 1), 1.5) + VENT.y0;
    const Zt = (RHO * C) / AT;
    const Z1 = (RHO * C) / (A[0] * 1e-4);
    const fade = Math.exp((-Math.PI * (62 - 42 * ot)) / rate);
    const nFade = Math.exp((-Math.PI * 190) / rate);
    const { lipD } = m;
    const back = 2 * m.rest;
    const backI = Math.floor(back);
    const backU = back - backI;
    const { nj } = this;
    const nLipK = 1 - Math.exp((-2 * Math.PI * Math.min((1.1 * C) / (2 * Math.PI * Math.sqrt(1e-4 / Math.PI)), 0.4 * rate)) / rate);
    const tFade = Math.exp((-Math.PI * 90) / rate);
    // the lips: a piston in the air, most of a low wave sent back, less of a high one
    const lipA = A[nS - 1] * 1e-4;
    const lipHz = (1.1 * C) / (2 * Math.PI * Math.sqrt(lipA / Math.PI));
    const lipK = 1 - Math.exp((-2 * Math.PI * Math.min(lipHz, 0.4 * rate)) / rate);
    const chestK = 1 - Math.exp((-2 * Math.PI * 170) / rate);
    const nHp = 1 - Math.exp((-2 * Math.PI * 500) / rate);
    const nLp = 1 - Math.exp((-2 * Math.PI * 1500) / rate);
    const air = 0.5 * clamp(P.breath, 0, 3);
    const { x: X, v: W, R, L, tU, tD } = m;
    const { jR, jL } = this;
    const nT = tU.length;
    const lungs = m.lungs / Zt;
    m.even = 1 + (PLAIN.gain - 1) * (1 - o);
    const gain = (GAIN * P.volume * m.even) / Math.sqrt(S);
    const chest = CHEST * clamp(P.chest, 0, 1);
    const gl = m.gL * gain;
    const gr = m.gR * gain;
    const trace = this.trVoice === v && k === 0;
    let pk = 0;
    let [wide, wideV, over] = [0, 0, 0];
    for (let t = 0; t < n; t++) {
      let y = 0;
      for (let s = 0; s < steps; s++) {
        // the gaps (m²): each closing along its length, not all at once
        const a1 = l * (2 * x0 + X[0] + X[2]);
        const a2 = l * (2 * x0 + X[1] + X[3]);
        const b1 = 2 * VENT.l * (y0 + m.y1);
        const b2 = 2 * VENT.l * (y0 + m.y2);
        const ga = Math.min(a1, a2);
        const gb = Math.min(b1, b2);
        const Ag = 0.5 * (ga + Math.sqrt(ga * ga + THROAT.zip)) + 2e-8;
        const Av = 0.5 * (gb + Math.sqrt(gb * gb + 6e-12)) + 4e-8;
        // the flow through both, against the waves above and below
        const up = tU[nT - 1];
        const down = L[0];
        const ig = 1 / (Ag * Ag);
        const iv = 1 / (Av * Av);
        const dp = 2 * (Zt * up - Z1 * down);
        const qa = 0.5 * RHO * (ig + iv);
        const qb = Zt + Z1;
        const mag = dp < 0 ? -dp : dp;
        let U = (2 * mag) / (qb + Math.sqrt(qb * qb + 4 * qa * mag));
        if (dp < 0) U = -U;
        const pSub = Zt * (2 * up - U);
        const pSup = Z1 * (2 * down + U);
        // the ventricle between them: what the upper folds hold back
        const pV = pSup + ((pSub - pSup) * iv) / (ig + iv);
        // the vocal folds
        const br = Ag / Math.max(Ag, a1);
        const p1 = a1 > 0 ? pV + (pSub - pV) * (1 - br * br) : 0.5 * pSub;
        const f1 = l * F.d1 * p1;
        const f2w = l * F.d2 * (a2 > 0 ? pV : 0.5 * pV);
        const c1 = a1 < 0 ? (-3 * a1) / (2 * l) : 0;
        const c2 = a2 < 0 ? (-3 * a2) / (2 * l) : 0;
        W[0] += (h / mL1) * (f1 - r * W[0] - kL1 * X[0] + kL1 * c1 - kLc * (X[0] - X[1]));
        W[1] += (h / mL2) * (f2w - r * W[1] - kL2 * X[1] + kL2 * c2 - kLc * (X[1] - X[0]));
        W[2] += (h / mR1) * (f1 - r * W[2] - kR1 * X[2] + kR1 * c1 - kRc * (X[2] - X[3]));
        W[3] += (h / mR2) * (f2w - r * W[3] - kR2 * X[3] + kR2 * c2 - kRc * (X[3] - X[2]));
        X[0] += h * W[0];
        X[1] += h * W[1];
        X[2] += h * W[2];
        X[3] += h * W[3];
        // the ventricular folds, on the ventricle's pressure
        const bq = Av / Math.max(Av, b1);
        const q1 = b1 > 0 ? pSup + (pV - pSup) * (1 - bq * bq) : 0.5 * pV;
        const e1 = b1 < 0 ? (-3 * b1) / (2 * VENT.l) : 0;
        const e2 = b2 < 0 ? (-3 * b2) / (2 * VENT.l) : 0;
        const kc = VENT.kc * kV1;
        m.w1 += (h / mV1) * (VENT.l * VENT.d1 * q1 - rV1 * m.w1 - kV1 * m.y1 + kV1 * e1 - kc * (m.y1 - m.y2));
        m.w2 += (h / mV2) * (VENT.l * VENT.d2 * pSup - rV2 * m.w2 - kV2 * m.y2 + kV2 * e2 - kc * (m.y2 - m.y1));
        m.y1 += h * m.w1;
        m.y2 += h * m.w2;
        // turbulence, where the jets are fast (the Reynolds number over its threshold): noise in the flow
        const re = (U * U) / (Ag < Av ? Ag : Av);
        let nz = 0;
        if (re > 2e-3 && air > 0) {
          const e = H.even();
          m.n1 += nLp * (e - m.n1);
          m.n3 += nLp * (m.n1 - m.n3);
          m.n2 += nHp * (m.n3 - m.n2);
          nz = air * (re - 2e-3 > 0.03 ? 0.03 : re - 2e-3) * 1.1e-2 * (m.n3 - m.n2);
        }
        // the windpipe
        const lung = tD[0] * tFade;
        const g0 = up - U;
        for (let i = 0; i < nT - 1; i++) tD[i] = tD[i + 1] * tFade;
        for (let i = nT - 1; i > 0; i--) tU[i] = tU[i - 1] * tFade + (1 - tFade) * 0.5 * lungs;
        tD[nT - 1] = g0;
        tU[0] = 0.5 * (1 - LUNG) * lungs + LUNG * lung;
        // the throat and the mouth
        jR[0] = down + U + nz;
        const end = R[nS - 1];
        m.lipLp += lipK * (end - m.lipLp);
        // (the lips pushed out and the larynx let down are a longer way there and back)
        const li = (m.lipI = (m.lipI + 1) & 63);
        lipD[li] = -0.995 * m.lipLp;
        jL[nS] = lipD[(li - backI) & 63] * (1 - backU) + lipD[(li - backI - 1) & 63] * backU;
        for (let i = 1; i < nS; i++) {
          const w = K[i] * (R[i - 1] + L[i]);
          jR[i] = R[i - 1] - w;
          jL[i] = L[i] + w;
        }
        let nose = 0;
        if (nosy) {
          // where the soft palate parts them: the throat, the mouth and the nose at one pressure
          const all = R[sp - 1] + L[sp] + nL[0];
          jL[sp] = n1 * all - R[sp - 1];
          jR[sp] = n2 * all - L[sp];
          const nEnd = nR[nN - 1];
          m.nLp += nLipK * (nEnd - m.nLp);
          nj[0] = n3 * all - nL[0];
          for (let i = 1; i < nN; i++) {
            const w = nK[i] * (nR[i - 1] + nL[i]);
            nj[i] = nR[i - 1] - w;
            nj[nN + i] = nL[i] + w;
          }
          nj[2 * nN] = -0.99 * m.nLp;
          for (let i = 0; i < nN; i++) {
            nR[i] = nj[i] * nFade;
            nL[i] = nj[nN + 1 + i] * nFade;
          }
          nose = nEnd + 0.99 * m.nLp;
        }
        for (let i = 0; i < nS; i++) {
          R[i] = jR[i] * fade;
          L[i] = jL[i + 1] * fade;
        }
        // what is heard: the change of the flow at the lips, and the throat's and the chest's walls moved by the
        // pressure behind them
        const lip = end + 0.995 * m.lipLp + nose;
        y += (lip - m.outPrev) * rate;
        m.outPrev = lip;
        m.chestLp += chestK * (pSup + 0.35 * pSub - m.chestLp);
        m.chestLp2 += 0.12 * chestK * (m.chestLp - m.chestLp2);
        y += chest * (m.chestLp - m.chestLp2);
        // when the folds open: the pitch as heard
        m.since++;
        const isOpen = ga > (m.wasOpen ? 0 : 1e-6);
        if (isOpen && !m.wasOpen) {
          const f = rate / m.since;
          if (f < 900) {
            // (the mean of the periods, short and long in turn)
            if (f > 30) m.heard = m.heard ? 1 / (1 / m.heard + 0.15 * (1 / f - 1 / m.heard)) : f;
            m.since = 0;
          }
        }
        m.sinceV++;
        const openV = gb > (m.wasOpenV ? 0 : 1.5e-6);
        if (openV && !m.wasOpenV) {
          const f = rate / m.sinceV;
          if (f < 500) {
            if (f > 15) m.heardV = m.heardV ? 1 / (1 / m.heardV + 0.2 * (1 / f - 1 / m.heardV)) : f;
            m.sinceV = 0;
          }
        }
        m.wasOpenV = openV;
        m.wasOpen = isOpen;
        m.flow = U;
        wide = ga;
        wideV = gb;
        over = pSup;
      }
      y /= steps;
      if (!(y > -1e6 && y < 1e6)) {
        m.still();
        y = 0;
      }
      this.oL[t] += y * gl;
      this.oR[t] += y * gr;
      const a = Math.abs(y) * gain;
      if (a > pk) pk = a;
      if (trace) {
        if (this.trN < TRACE) this.tr[this.trN++] = m.flow * 1000;
        const i = this.foldI;
        this.foldI = (i + 1) & (TRACE - 1);
        this.folds[0][i] = Math.max(0, wide / F.l) * 1000;
        this.folds[1][i] = Math.max(0, wideV / VENT.l) * 1000;
        this.folds[2][i] = m.flow * 1000;
        this.folds[3][i] = over;
      }
    }
    return pk;
  }

  /** for the bench: the first monk of the last voice */
  probe(): { gapF: number; gapV: number; heard: number; tension: number; h: number; mouth: number; lungs: number; f: number; ear: number; parts: Float64Array } | null {
    const m = this.trVoice?.monks[0];
    return m ? { gapF: m.x[0] + m.x[2], gapV: m.y1, heard: m.heard, tension: m.tension, h: m.h, mouth: m.mouth, lungs: m.lungs, f: m.f, ear: m.ear, parts: m.parts.x } : null;
  }

  keySummary(): KeySummary[] {
    const out: KeySummary[] = [];
    for (let m = CHANT_LO; m <= CHANT_HI; m++) out.push({ midi: m, f1: 440 * Math.pow(2, (m - 69) / 12), B: 0, nStrings: 1, lengthM: 0.18, hasDamper: false, preparation: null });
    return out;
  }
  getVisual(): object {
    const v = this.trVoice && !this.trVoice.idle ? this.trVoice : (this.voices.find((x) => !x.idle) ?? null);
    const m = v?.monks[0];
    const excite: ExciteTrace = {
      title: 'Glottal flow', unit: 'l/s', rate: this.fs, trace: this.tr.slice(0, Math.max(16, Math.min(this.trN, TRACE))),
      caption: 'The air both pairs of folds let through since the last note began: every other puff is held back.',
      meta: m ? `overtone ${m.h} · mouth ${m.mouth.toFixed(2)} · ${this.singers} to a note` : '',
    };
    return {
      frame: this.frame, voices: this.activeVoiceCount, sympathetic: 0, focus: null, strike: null, excite, modes: this.modes,
      choir: { area: m ? Float32Array.from(m.area) : new Float32Array(0), singers: this.voices.filter((x) => !x.idle).map((x) => ({ midi: x.midi, level: x.level, on: x.on })) },
      voice: m && v ? {
        midi: v.midi, on: v.on, level: v.level, f: m.f, heard: m.heard, size: this.params.size, lungs: m.lungs, shut: m.shut.x, grip: m.grip.x, over: m.over.x, overtone: m.h,
        parts: Float32Array.from(m.parts.x), rate: this.fs, ...this.ring(),
      } : null,
      sustain: this.sustain, soft: 0, gainReduction: this.dry ? 1 : this.limiter.reduction,
    };
  }
  /** the folds' ring laid out oldest first, about three periods of it */
  private ring(): { gap: Float32Array; gapV: Float32Array; flow: Float32Array; pressure: Float32Array } {
    const n = Math.min(TRACE, Math.round((3.2 * this.fs) / Math.max(40, this.trVoice?.monks[0].f ?? 60)));
    const take = (a: Float32Array) => Float32Array.from({ length: n }, (_, i) => a[(this.foldI - n + i + TRACE) & (TRACE - 1)]);
    return { gap: take(this.folds[0]), gapV: take(this.folds[1]), flow: take(this.folds[2]), pressure: take(this.folds[3]) };
  }
}

/** how far a singer's ear may put a note right against what he knew (octaves) */
export const EAR = { most: 0.12 };
/** the output against the lips' change of flow, and the chest's share: set by measurement (scripts/studio/chant.ts) */
const GAIN = 0.037;
const CHEST = 0.004;
