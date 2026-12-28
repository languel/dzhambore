// A wind instrument computed along its bore (finite differences), apart from the orchestra's woodwinds and
// brass: the bore is any run of radii, with holes anywhere along it, and everything about it may be changed
// while it sounds.
//
// The air is the horn equation on a staggered grid (pressure at the nodes, volume flow between them;
// Bilbao, Numerical Sound Synthesis, 2009, ch. 9). Each hole is a short chimney of moving air at its place,
// as open as the finger leaves it, solved with the nodes beside it. The open end radiates as a resistance
// beside an inertance (the low-frequency form of Levine & Schwinger 1948). The walls take a little.
//
// Four ways of setting it going, at the mouth end:
//  * single and double reeds: a sprung mass pressed shut by the breath, Bernoulli flow through what is left
//    open, beating on its lay (Kergomard's units for the embouchure);
//  * lips: the same, but the breath pushes them open, and their own pitch is the player's to set;
//  * a jet: thrown across an open hole, swung in and out of it by the air already moving there, a moment
//    after (the delayed, saturating jet of Fletcher & Rossing §16; Verge).
// Behind a reed or lips the player's mouth may answer too, with the resonances of a vowel.

import { Place, PLACES } from './places.ts';
import { Limiter, Room } from '@dzhambore/engine/dsp/post';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { clamp, mulberry32 } from '@dzhambore/engine/dsp/util';

export const SOUND = 346;
export const AIR = 1.16;

export type Exciter = 'jet' | 'single' | 'double' | 'lips';

export interface Hole {
  /** m from the mouth end */
  x: number;
  /** m */
  r: number;
}

export interface Fingering {
  /** what it is meant to sound, MIDI (may be between the keys) */
  midi: number;
  /** each hole, 0 shut … 1 open */
  holes: number[];
  /** the register hole */
  reg?: boolean;
  /** lips: the pitch they are set to, Hz */
  lip?: number;
  /** breath, against the instrument's own */
  push?: number;
  /** jet: its crossing time, periods of this note */
  jet?: number;
  /** tube let out, m (a slide, a valve) */
  slide?: number;
}

export interface PipeSpec {
  exciter: Exciter;
  /** m */
  length: number;
  /** radius at equal steps from the mouth end to the far end, m */
  radii: number[];
  holes: Hole[];
  register?: Hole;
  /** the far end stopped (a pan pipe) */
  stopped?: boolean;
  /** how much the walls take: 1 bored wood */
  wall: number;
  /** air behind the reed or in the cup, m³ */
  volume: number;
  reed: { pM: number; zeta: number; hz: number; q: number };
  /** lips: how sharply they ring */
  lips: { q: number; pM: number };
  jet: { ratio: number; /** the mouth hole, m */ r: number; pressure: number };
  notes: Fingering[];
  /** sounds whenever the instrument is blown, on its first fingering */
  drone?: boolean;
}

export interface WindSpec {
  name: string;
  pipes: PipeSpec[];
  /** loudness, found when it is built */
  gain: number;
}

export interface Controls {
  /** times the note's own */
  breath: number;
  /** lips tighter, reed bitten, jet shortened: 1 as set */
  embouchure: number;
  noise: number;
  /** breath's depth of wavering, and how fast, Hz */
  vibrato: number;
  rate: number;
  /** singing into it, 0 … 1, and at what note */
  voice: number;
  sing: number;
  /** the mouth's vowel ('' none) */
  vowel: string;
  flutter: number;
}

export const CONTROLS: Controls = { breath: 1, embouchure: 1, noise: 1, vibrato: 0, rate: 5.4, voice: 0, sing: 48, vowel: '', flutter: 0 };

/** a mouth's two lowest resonances, Hz (Peterson & Barney 1952, men) */
export const VOWELS: Record<string, [number, number]> = { a: [730, 1090], e: [530, 1840], i: [270, 2290], o: [570, 840], u: [300, 870] };

export interface WindNote {
  /** s from the start */
  t: number;
  dur: number;
  pipe: number;
  /** which fingering */
  n: number;
  /** 0 … 1.3 */
  breath?: number;
  attack?: 'tongue' | 'slur' | 'breath';
  /** holes laid over the fingering (a trill, a half-hole), null where the fingering stands */
  holes?: (number | null)[];
  /** the tongue rolled through it */
  flutter?: boolean;
}

export interface WindHand {
  pipe: number;
  n: number;
  breath: number;
  on: boolean;
  /** holes laid over the fingering */
  holes?: (number | null)[];
}

export const VIEW_POINTS = 64;
export const VIEW_FRAMES = 24;
export const TRACE = 160;

export interface WindView {
  /** per pipe: VIEW_FRAMES × VIEW_POINTS pressures (Pa), about one period, mouth end first */
  frames: Float32Array[];
  /** per pipe */
  pipes: { holes: number[]; reg: number; breath: number; level: number; n: number; length: number; hz: number }[];
  /** the reed's or lips' opening (m), or the jet's swing (−1…1), over a few periods */
  trace: Float32Array;
  /** which pipe the trace is of */
  lead: number;
  time: number;
  playing: boolean;
}

const HOLE_WALL = 0.006;
const MAX_CELLS = 1400;
const DELAY = 4096;

export const radiusAt = (spec: PipeSpec, x: number): number => {
  const f = clamp(x / spec.length, 0, 1) * (spec.radii.length - 1);
  const i = Math.min(spec.radii.length - 2, Math.floor(f));
  return spec.radii[i] + (f - i) * (spec.radii[i + 1] - spec.radii[i]);
};

/** how much the walls damp a wave at f in a tube of radius a, 1/s (Fletcher & Rossing: α ≈ 3·10⁻⁵√f/a) */
export const wallLoss = (f: number, a: number, wall: number) => (wall * 3e-5 * Math.sqrt(f) * SOUND) / a;

const spare = new Float64Array(MAX_CELLS + 1);

/** `from` samples of `x` made `to`, in place */
function stretch(x: Float64Array, from: number, to: number): void {
  spare.set(x.subarray(0, from));
  x.fill(0);
  for (let j = 0; j < to; j++) {
    const at = (j / Math.max(1, to - 1)) * (from - 1);
    const i = Math.min(from - 2, Math.floor(at));
    x[j] = spare[i] + (at - i) * (spare[i + 1] - spare[i]);
  }
}

class Vent {
  i = 0;
  w = 0;
  q = 0;
  open = 0;
  to = 0;
  area = 0;
  /** chimney and end corrections, m */
  len = 0;
  r = 0;
}

export class Pipe {
  spec!: PipeSpec;
  N = 0;
  h = 0;
  readonly p = new Float64Array(MAX_CELLS + 1);
  readonly u = new Float64Array(MAX_CELLS);
  private readonly cp = new Float64Array(MAX_CELLS + 1);
  private readonly cu = new Float64Array(MAX_CELLS);
  private readonly lp = new Float64Array(MAX_CELLS + 1);
  private readonly lu = new Float64Array(MAX_CELLS);
  private vents: Vent[] = [];
  private regVent: Vent | null = null;
  private embVent: Vent | null = null;
  private invC0 = 0;
  // the far end
  private radR = 1;
  private radL = 1;
  private radQ = 0;
  private endQ = 0;
  private endC = 1;
  // the exciter
  y = 0;
  private vy = 0;
  private flow = 0;
  private readonly delay = new Float64Array(DELAY);
  private di = 0;
  private jetLp = 0;
  // the mouth's two resonances
  private m1 = [0, 0];
  private m2 = [0, 0];
  private u1 = 0;
  private u2 = 0;
  private was = 0;
  private noiseLp = 0;
  private rand = mulberry32(77);
  // what the player is doing
  breath = 0;
  breathTo = 0;
  attack = 0.03;
  fingering = 0;
  slide = 0;
  private slideTo = 0;
  level = 0;
  lip = 100;
  private lipTo = 100;
  private vib = 0;
  private sung = 0;
  private flut = 0;
  rolled = 0;
  private over: (number | null)[] | undefined;
  reg = 0;
  private regTo = 0;

  constructor(spec: PipeSpec, readonly k: number, seed: number) {
    this.rand = mulberry32(seed);
    this.set(spec);
  }

  /** the tube (again): the air in it is kept if its length in cells is */
  set(spec: PipeSpec): void {
    const { k } = this;
    this.spec = spec;
    const base = Math.min(MAX_CELLS - 4, Math.max(8, Math.floor(spec.length / (SOUND * k * 1.04))));
    this.h = spec.length / base;
    const N = Math.min(MAX_CELLS - 1, base + Math.round(this.slide / this.h));
    // (a tube lengthened or shortened keeps the wave in it, stretched to fit)
    if (N !== this.N && this.N) {
      stretch(this.p, this.N + 1, N + 1);
      stretch(this.u, this.N, N);
    }
    this.N = N;
    this.shape();
    const vent = (hole: Hole, old: Vent | undefined | null): Vent => {
      const v = old ?? new Vent();
      const f = clamp(hole.x / this.h, 0, this.N - 1.001);
      v.i = Math.floor(f);
      v.w = f - v.i;
      v.r = hole.r;
      v.area = Math.PI * hole.r * hole.r;
      v.len = HOLE_WALL + 1.5 * hole.r;
      return v;
    };
    this.vents = spec.holes.map((hole, i) => vent(hole, this.vents[i]));
    this.regVent = spec.register ? vent(spec.register, this.regVent) : null;
    this.embVent = spec.exciter === 'jet' ? vent({ x: 0, r: spec.jet.r }, this.embVent) : null;
    if (this.embVent) {
      this.embVent.open = this.embVent.to = 1;
      this.embVent.len = 0.008 + 1.4 * spec.jet.r;
    }
    this.finger(this.fingering, this.over, true);
  }

  /** areas, compliances, inertances and losses along the tube */
  private shape(): void {
    const { spec, N, h, k } = this;
    const C = AIR * SOUND * SOUND;
    const length = N * h;
    const fRef = Math.max(60, SOUND / (2 * length)) * 2;
    let before = 0;
    for (let j = 0; j <= N; j++) {
      const a = j < N ? radiusAt(spec, ((j + 0.5) * spec.length) / N) : 0;
      const Sm = Math.PI * a * a;
      if (j < N) {
        this.cu[j] = (k * Sm) / (AIR * h);
        this.lu[j] = 1 - k * wallLoss(fRef, a, spec.wall);
      }
      // (a node's area is the mean of what joins it: the scheme stays stable however the bore varies)
      const S = j === 0 ? Sm : j === N ? before : 0.5 * (before + Sm);
      const vol = S * h * (j === 0 || j === N ? 0.5 : 1) + (j === 0 ? spec.volume : 0);
      this.cp[j] = (k * C) / vol;
      this.lp[j] = 1 - k * wallLoss(fRef, Math.sqrt(S / Math.PI), spec.wall);
      before = Sm;
    }
    this.invC0 = this.cp[0];
    const end = spec.radii[spec.radii.length - 1];
    const Se = Math.PI * end * end;
    this.radR = (AIR * SOUND) / Se;
    this.radL = (0.6133 * AIR * end) / Se;
    this.endC = this.cp[N];
  }

  /** take a fingering: the holes move there, not at once */
  finger(n: number, over?: (number | null)[], now = false): void {
    const f = this.spec.notes[clamp(n, 0, this.spec.notes.length - 1)];
    this.fingering = n;
    this.over = over;
    this.vents.forEach((v, i) => {
      v.to = over?.[i] ?? f.holes[i] ?? 0;
      if (now) v.open = v.to;
    });
    this.regTo = f.reg ? 1 : 0;
    this.lipTo = f.lip ?? 100;
    this.slideTo = f.slide ?? 0;
    if (now) {
      this.reg = this.regTo;
      this.lip = this.lipTo;
    }
  }

  /** every 64 samples: fingers, lips and slide on their way */
  control(): void {
    for (const v of this.vents) v.open += (v.to - v.open) * 0.22;
    this.reg += (this.regTo - this.reg) * 0.3;
    this.lip += (this.lipTo - this.lip) * 0.15;
    if (this.regVent) this.regVent.open = this.reg;
    if (Math.abs(this.slide - this.slideTo) > this.h * 0.5) {
      // tube let in or out two thirds of the way along, a cell at a time
      const at = Math.floor(this.N * 0.66);
      const step = this.slideTo > this.slide ? 1 : -1;
      const base = Math.round(this.spec.length / this.h);
      const N = clamp(base + Math.round((this.slide + step * this.h) / this.h), 8, MAX_CELLS - 1);
      if (step > 0) {
        this.p.copyWithin(at + 1, at, this.N + 1);
        this.u.copyWithin(at + 1, at, this.N);
      } else {
        this.p.copyWithin(at, at + 1, this.N + 1);
        this.u.copyWithin(at, at + 1, this.N);
      }
      this.slide += step * this.h;
      this.N = N;
      this.shape();
      // (holes stay where they were from the mouth)
    }
  }

  private hold(v: Vent, p0: number, p1: number): void {
    if (v.open < 0.004) {
      v.q = 0;
      return;
    }
    const { p, cp, k } = this;
    const { i, w } = v;
    const area = v.area * v.open;
    const M = (AIR * v.len) / area;
    // (a little radiation and friction, and the eddies shed where much air rushes through)
    const R = (0.015 * AIR * SOUND) / area + 250 * M + (0.5 * AIR * Math.abs(v.q)) / (area * area);
    const invC = (1 - w) * (1 - w) * cp[i] + w * w * cp[i + 1];
    const was = (1 - w) * p0 + w * p1;
    const free = (1 - w) * p[i] + w * p[i + 1];
    const a = k / M;
    const Q = (2 * v.q + (a * (was + free)) / 2) / (1 + (a * invC) / 4 + (a * R) / 2);
    v.q = Q - v.q;
    const mean = Q / 2;
    p[i] -= cp[i] * (1 - w) * mean;
    p[i + 1] -= cp[i + 1] * w * mean;
  }

  /** one step of the air and the exciter; returns the flow leaving all its openings */
  step(c: Controls, sr: number): number {
    const { p, u, cp, cu, lp, lu, N, k, spec } = this;
    this.breath += (this.breathTo - this.breath) * (k / this.attack);
    for (let j = 0; j < N; j++) u[j] = u[j] * lu[j] - cu[j] * (p[j + 1] - p[j]);
    // (the air's own friction takes the finest waves fastest: a little smoothing of the flow just made)
    const fine = (0.02 * k) / (this.h * this.h);
    let left = u[0];
    for (let j = 1; j < N - 1; j++) {
      const was = u[j];
      u[j] = was + fine * (left - 2 * was + u[j + 1]);
      left = was;
    }

    // what the holes' nodes held before this step
    const held = this.before;
    let n = 0;
    for (const v of this.vents) {
      held[n++] = p[v.i];
      held[n++] = p[v.i + 1];
    }
    if (this.regVent) {
      held[n++] = p[this.regVent.i];
      held[n++] = p[this.regVent.i + 1];
    }
    const e0 = p[0];
    const e1 = p[1];
    const pN = p[N];

    p[0] = p[0] * lp[0] - cp[0] * u[0];
    for (let j = 1; j < N; j++) p[j] = p[j] * lp[j] - cp[j] * (u[j] - u[j - 1]);
    p[N] = p[N] * lp[N] + cp[N] * u[N - 1];

    n = 0;
    for (const v of this.vents) {
      this.hold(v, held[n], held[n + 1]);
      n += 2;
    }
    if (this.regVent) this.hold(this.regVent, held[n], held[n + 1]);

    // the far end: R beside L to the open air
    if (!spec.stopped) {
      const g = 1 / (2 * this.radR) + k / (4 * this.radL);
      const next = (p[N] - this.endC * (g * pN + this.radQ)) / (1 + this.endC * g);
      const mean = 0.5 * (next + pN);
      this.endQ = mean / this.radR + this.radQ + (k / (2 * this.radL)) * mean;
      this.radQ += (k / this.radL) * mean;
      p[N] = next;
    } else this.endQ = 0;

    // the breath
    const note = spec.notes[this.fingering] ?? spec.notes[0];
    this.noiseLp += 0.3 * (this.rand() * 2 - 1 - this.noiseLp);
    this.vib += 2 * Math.PI * c.rate * k;
    this.flut += 2 * Math.PI * 24 * k;
    const push = this.breath * c.breath * (note.push ?? 1);
    let pm = push * (1 + c.vibrato * Math.sin(this.vib) + Math.max(c.flutter, this.rolled) * 0.7 * Math.sin(this.flut));

    if (spec.exciter === 'jet') {
      const v = this.embVent!;
      this.hold(v, e0, e1);
      const P = Math.max(0, pm) * spec.jet.pressure;
      const Uj = Math.sqrt((2 * P) / AIR);
      // the air moving in at the mouth hole swings the jet as it leaves the lips…
      this.delay[this.di] = -v.q / v.area;
      const f = note.lip ?? sr;
      // (the harder blown, the faster the jet and the sooner it arrives: this is how a flute is overblown)
      const tau = clamp(((note.jet ?? spec.jet.ratio) / f / c.embouchure) * Math.sqrt(0.8 / clamp(c.breath * this.breath, 0.25, 2.5)) * sr, 1, DELAY - 2);
      const whole = Math.floor(tau);
      const frac = tau - whole;
      const a = this.delay[(this.di - whole + DELAY) % DELAY];
      const b = this.delay[(this.di - whole - 1 + DELAY) % DELAY];
      this.di = (this.di + 1) % DELAY;
      // …and reaches the edge a while later, the finer swings smoothed away
      this.jetLp += Math.min(1, 2 * Math.PI * Math.min(9000, 4 * f) * k) * (a + frac * (b - a) - this.jetLp);
      const swing = Math.tanh((4 * this.jetLp) / (Uj + 0.5) + 0.12 + 0.09 * c.noise * this.noiseLp);
      // the jet's in and out of the tube as it swings across the edge
      const Q = -1.5e-5 * Uj * swing;
      p[0] += this.invC0 * Q;
      this.y = swing;
      this.flow = Q;
    } else {
      pm *= spec.exciter === 'lips' ? spec.lips.pM : spec.reed.pM;
      if (c.voice > 0) {
        this.sung += (440 * 2 ** ((c.sing - 69) / 12)) * k;
        this.sung -= Math.floor(this.sung);
        pm *= 1 + c.voice * 0.8 * (this.sung < 0.6 ? Math.sin((Math.PI * this.sung) / 0.6) - 0.38 : -0.38);
      }
      pm += pm * 0.012 * c.noise * this.noiseLp;
      // the mouth: the vowel's resonances push back on the flow through the reed
      let free = 0;
      let inst = 0;
      const vowel = VOWELS[c.vowel];
      let b1 = 0;
      let b2 = 0;
      let r1 = 0;
      let r2 = 0;
      if (vowel) {
        const Z = (AIR * SOUND) / (Math.PI * spec.radii[0] ** 2);
        const R = 0.9 * Z;
        for (let q = 0; q < 2; q++) {
          const w = 2 * Math.PI * vowel[q] * k;
          const al = Math.sin(w) / (2 * 7);
          const b0 = (al / (1 + al)) * R;
          const m = q ? this.m2 : this.m1;
          const prior = -b0 * this.u2 - ((-2 * Math.cos(w)) / (1 + al)) * m[0] - ((1 - al) / (1 + al)) * m[1];
          free += prior;
          inst += b0;
          if (q) {
            b2 = b0;
            r2 = prior;
          } else {
            b1 = b0;
            r1 = prior;
          }
        }
      }
      const lips = spec.exciter === 'lips';
      const Z0 = (AIR * SOUND) / (Math.PI * spec.radii[0] ** 2);
      const pM = lips ? spec.lips.pM : spec.reed.pM;
      const zeta = (lips ? 0.3 : spec.reed.zeta) * (lips ? 1 : 1 / Math.sqrt(c.embouchure));
      // (width × rest opening, from Kergomard's ζ = Z·w·H·√(2/(ρ pM)))
      const wH0 = zeta / (Z0 * Math.sqrt(2 / (AIR * pM)));
      const width = 0.012;
      const H0 = wH0 / width;
      const dp = pm - (this.flow * inst + free) - p[0];
      const hz = lips ? this.lip * c.embouchure : spec.reed.hz * c.embouchure;
      const wr = 2 * Math.PI * hz;
      const q = lips ? spec.lips.q : spec.reed.q;
      // (lips open with the pressure and a reed shuts with it: y is how far from rest, towards open)
      const mu = lips ? 1 : pM / (wr * wr * H0);
      const drive = (lips ? dp : -dp) / mu;
      const shut = -H0 - this.y;
      this.vy += k * (drive - (wr / q) * this.vy - wr * wr * this.y + (shut > 0 ? 9 * wr * wr * shut - 3 * wr * this.vy : 0));
      this.y += k * this.vy;
      const open = width * Math.max(0, H0 + this.y);
      const free0 = p[0];
      const D = pm - free - free0;
      const b = this.invC0 + inst;
      const A = open * Math.sqrt(2 / AIR);
      const x = (-b * A + Math.sqrt(b * b * A * A + 4 * Math.abs(D))) / 2;
      const U = Math.sign(D) * A * x;
      p[0] = free0 + this.invC0 * U;
      if (vowel) {
        const n1 = b1 * U + r1;
        const n2 = b2 * U + r2;
        this.m1[1] = this.m1[0];
        this.m1[0] = Math.abs(n1) < 1e-20 ? 0 : n1;
        this.m2[1] = this.m2[0];
        this.m2[0] = Math.abs(n2) < 1e-20 ? 0 : n2;
      }
      this.u2 = this.u1;
      this.u1 = U;
      this.flow = U;
    }

    let out = this.endQ;
    for (const v of this.vents) out += v.q;
    if (this.regVent) out += this.regVent.q;
    if (this.embVent) out += this.embVent.q;
    const d = (out - this.was) / k;
    this.was = out;
    return d;
  }

  private before = new Float64Array(64);

  energy(): number {
    let m = 0;
    for (let j = 0; j <= this.N; j += 5) m = Math.max(m, Math.abs(this.p[j]));
    return m;
  }

  get openness(): number[] {
    return this.vents.map((v) => v.open);
  }

  clear(): void {
    this.p.fill(0);
    this.u.fill(0);
    for (const v of this.vents) v.q = 0;
    if (this.regVent) this.regVent.q = 0;
    if (this.embVent) this.embVent.q = 0;
    this.radQ = this.endQ = this.was = this.y = this.vy = this.flow = this.jetLp = this.u1 = this.u2 = 0;
    this.delay.fill(0);
    this.m1.fill(0);
    this.m2.fill(0);
    this.breath = 0;
  }
}

const CTRL = 64;
/** how fast the breath comes, s */
const ATTACK = { tongue: 0.008, slur: 0.02, key: 0.03, breath: 0.07 };

export class WindInstrument {
  readonly fs: number;
  readonly over: number;
  private readonly k: number;
  spec!: WindSpec;
  pipes: Pipe[] = [];
  controls: Controls = { ...CONTROLS };
  room = 0.3;
  volume = 1;
  playing = false;
  private notes: WindNote[] = [];
  private until: number[] = [];
  private next = 0;
  private t0 = 0;
  private loop = 0;
  private frame = 0;
  private hand: WindHand | null = null;
  private lead = 0;
  private hpX = 0;
  private hpY = 0;
  private lpA = 0;
  private lpB = 0;
  private rings: Float32Array[] = [];
  private ringI: number[] = [];
  private ringNext: number[] = [];
  private trace = new Float32Array(TRACE);
  private traceI = 0;
  private roomFx: Room;
  private place: Place;
  readonly limiter: Limiter;
  /** no room and no limiter: a mixing desk follows */
  dry = false;
  /** the player's loudness beside the breath's own, reached in some 10 ms */
  loud = 1;
  private loudNow = 1;
  /** the drones stop at this frame */
  private dronesOff = Infinity;
  private roomSet = -1;
  private pump = new Pump(CTRL);

  constructor(fs: number, spec: WindSpec) {
    this.fs = fs;
    this.over = fs <= 50000 ? 2 : 1;
    this.k = 1 / (fs * this.over);
    this.roomFx = new Room(fs);
    this.place = new Place(fs);
    this.limiter = new Limiter(fs);
    this.setSpec(spec);
  }

  setSpec(spec: WindSpec): void {
    this.spec = spec;
    this.pipes = spec.pipes.map((p, i) => new Pipe(p, this.k, 100 + i));
    this.rings = this.pipes.map(() => new Float32Array(VIEW_FRAMES * VIEW_POINTS));
    this.ringI = this.pipes.map(() => 0);
    this.ringNext = this.pipes.map(() => 0);
    this.until = this.pipes.map(() => 0);
    this.playing = false;
    this.hand = null;
    this.lead = 0;
    this.pump.reset();
  }

  /** the same instrument with a tube changed under the player's breath */
  reshape(i: number, spec: PipeSpec): void {
    this.spec.pipes[i] = spec;
    this.pipes[i]?.set(spec);
  }

  setPlace(id: string): void {
    this.place.set(PLACES[id] ?? PLACES.room);
  }

  play(notes: WindNote[], loop = 0): void {
    this.stop();
    this.loop = loop;
    this.notes = notes;
    this.next = 0;
    this.t0 = this.frame;
    this.playing = notes.length > 0;
    if (this.playing) this.drones(true);
  }

  replace(notes: WindNote[], loop: number): void {
    if (!this.playing || !this.loop) return this.play(notes, loop);
    const t = ((this.frame - this.t0) / this.fs) % loop;
    this.t0 = this.frame - Math.round(t * this.fs);
    this.notes = notes;
    this.loop = loop;
    this.next = notes.findIndex((n) => n.t > t);
    if (this.next < 0) this.next = notes.length;
  }

  stop(): void {
    this.playing = false;
    this.hand = null;
    for (const p of this.pipes) {
      p.breathTo = 0;
      p.attack = 0.025;
    }
    this.until.fill(0);
  }

  private drones(on: boolean): void {
    for (const p of this.pipes) {
      if (!p.spec.drone) continue;
      p.finger(0);
      p.attack = 0.15;
      p.breathTo = on ? 1 : 0;
    }
  }

  setHand(hand: WindHand | null): void {
    if (hand && this.playing) this.stop();
    const was = this.hand;
    this.hand = hand;
    if (!hand) {
      if (was) this.stop();
      return;
    }
    const p = this.pipes[hand.pipe];
    if (!p) return;
    this.lead = hand.pipe;
    p.finger(hand.n, hand.holes);
    p.rolled = 0;
    p.attack = was ? 0.02 : 0.03;
    p.breathTo = hand.on ? hand.breath : 0;
    if (!was) this.drones(true);
  }

  // ---- notes from a keyboard: begun now, held until they are let go

  /** begin fingering n of a pipe now, held until `release` */
  hold(pipe: number, n: number, breath: number, attack: keyof typeof ATTACK = 'key'): void {
    const p = this.pipes[pipe];
    if (!p) return;
    this.lead = pipe;
    p.finger(n);
    p.rolled = 0;
    if (attack === 'tongue' || attack === 'key') p.breath *= 0.25;
    p.attack = ATTACK[attack];
    p.breathTo = breath;
  }

  /** the breath of a held note */
  blow(pipe: number, breath: number): void {
    const p = this.pipes[pipe];
    if (p?.breathTo) p.breathTo = breath;
  }

  release(pipe: number): void {
    const p = this.pipes[pipe];
    if (!p) return;
    p.attack = 0.02;
    p.breathTo = 0;
  }

  /** the drones begun, or left to sound so many seconds more */
  drone(on: boolean, after = 0): void {
    if (on) {
      if (this.dronesOff === Infinity && this.pipes.some((p) => p.spec.drone && p.breathTo)) return;
      this.dronesOff = Infinity;
      this.drones(true);
    } else this.dronesOff = this.frame + Math.round(after * this.fs);
  }

  /** everything still at once */
  silence(): void {
    this.stop();
    for (const p of this.pipes) p.clear();
    this.dronesOff = Infinity;
    this.lpA = this.lpB = this.hpX = this.hpY = 0;
    this.pump.reset();
  }

  /** called every 64 samples, for whoever plays it */
  tick: (() => void) | null = null;

  private control(): void {
    if (this.frame >= this.dronesOff) {
      this.dronesOff = Infinity;
      this.drones(false);
    }
    const t = (this.frame - this.t0) / this.fs;
    if (this.playing && this.loop && t >= this.loop) {
      this.t0 += Math.round(this.loop * this.fs);
      this.next = 0;
      return this.control();
    }
    if (this.playing) {
      while (this.next < this.notes.length && this.notes[this.next].t <= t) {
        const n = this.notes[this.next++];
        const p = this.pipes[n.pipe];
        if (!p) continue;
        this.lead = n.pipe;
        p.finger(n.n, n.holes);
        p.rolled = n.flutter ? 0.8 : 0;
        const attack = n.attack ?? 'tongue';
        // (the tongue stops the air for an instant and lets it go)
        if (attack === 'tongue') p.breath *= 0.25;
        p.attack = ATTACK[attack];
        p.breathTo = n.breath ?? 0.8;
        this.until[n.pipe] = n.t + n.dur;
      }
      for (let i = 0; i < this.pipes.length; i++) {
        const p = this.pipes[i];
        if (!p.spec.drone && this.until[i] && t >= this.until[i]) {
          this.until[i] = 0;
          p.attack = 0.02;
          p.breathTo = 0;
        }
      }
      if (!this.loop && this.next >= this.notes.length && this.until.every((u) => !u)) {
        this.playing = false;
        this.drones(false);
      }
    }
    if (this.roomSet !== this.room) {
      this.roomFx.configure(this.room);
      this.roomSet = this.room;
    }
    for (const p of this.pipes) {
      p.control();
      p.level = p.energy();
      if (!p.breathTo && p.breath < 1e-3 && p.level < 0.02) p.clear();
    }
  }

  private run(L: Float64Array, len: number): void {
    const { pipes, over, controls } = this;
    const sr = this.fs * over;
    for (let t = 0; t < len; t++) {
      if (this.frame % CTRL === 0) {
        this.tick?.();
        this.control();
      }
      let out = 0;
      for (let o = 0; o < over; o++) {
        let sum = 0;
        for (const p of pipes) if (p.breathTo > 0 || p.breath > 1e-3 || p.level >= 0.02) sum += p.step(controls, sr);
        // (two low-passes before halving the rate)
        this.lpA += 0.55 * (sum - this.lpA);
        this.lpB += 0.55 * (this.lpA - this.lpB);
        out = this.lpB;
      }
      const v = out * 0.09 * this.spec.gain;
      const y = 0.995 * (this.hpY + v - this.hpX);
      this.hpX = v;
      this.hpY = Math.abs(y) < 1e-20 ? 0 : y;
      L[t] = this.hpY;
      this.frame++;
      this.picture();
    }
  }

  private picture(): void {
    for (let i = 0; i < this.pipes.length; i++) {
      if (this.frame < this.ringNext[i]) continue;
      const p = this.pipes[i];
      const note = p.spec.notes[p.fingering] ?? p.spec.notes[0];
      const f = 440 * 2 ** ((note.midi - 69) / 12);
      this.ringNext[i] = this.frame + Math.max(1, Math.round(this.fs / f / VIEW_FRAMES));
      const ring = this.rings[i];
      const at = this.ringI[i] * VIEW_POINTS;
      for (let q = 0; q < VIEW_POINTS; q++) ring[at + q] = p.p[Math.round((q / (VIEW_POINTS - 1)) * p.N)];
      this.ringI[i] = (this.ringI[i] + 1) % VIEW_FRAMES;
    }
    const lead = this.pipes[this.lead];
    if (lead) {
      const note = lead.spec.notes[lead.fingering] ?? lead.spec.notes[0];
      const f = 440 * 2 ** ((note.midi - 69) / 12);
      // about three periods to the trace
      if (this.frame % Math.max(1, Math.round((3 * this.fs) / f / TRACE)) === 0) {
        this.trace[this.traceI] = lead.y;
        this.traceI = (this.traceI + 1) % TRACE;
      }
    }
  }

  private block = (l: Float64Array, r: Float64Array): number => {
    this.run(l, CTRL);
    const from = this.loudNow;
    const step = (0.12 * (this.loud - from)) / CTRL;
    this.loudNow = from + CTRL * step;
    for (let t = 0; t < CTRL; t++) r[t] = l[t] = l[t] * this.volume * (from + t * step);
    if (!this.dry) this.roomFx.process(l, r, CTRL, 1, this.room * 0.7);
    this.place.process(l, r, CTRL);
    if (!this.dry) this.limiter.process(l, r, CTRL);
    return CTRL;
  };

  process(L: Float32Array | Float64Array, R: Float32Array | Float64Array, n: number): void {
    this.pump.pull(L, R, n, this.block);
  }

  view(): WindView {
    const unroll = (ring: Float32Array, cut: number) => {
      const out = new Float32Array(ring.length);
      out.set(ring.subarray(cut));
      out.set(ring.subarray(0, cut), ring.length - cut);
      return out;
    };
    return {
      frames: this.rings.map((ring, i) => unroll(ring, this.ringI[i] * VIEW_POINTS)),
      pipes: this.pipes.map((p) => ({ holes: p.openness, reg: p.reg, breath: p.breath, level: p.level, n: p.fingering, length: p.N * p.h, hz: 0 })),
      trace: unroll(this.trace, this.traceI),
      lead: this.lead,
      time: this.playing ? (this.frame - this.t0) / this.fs : 0,
      playing: this.playing,
    };
  }
}
