// Two more of the band's drums, each its own model: the tapan and the daire (the tarabuka is tarabuka.ts).
//
// Both are membranes struck, built as the tarabuka is: a head's modes (m, n) stand at the zeros of the Bessel
// functions, j_mn over j_01 times its first (Fletcher & Rossing, *The Physics of Musical Instruments*, 2nd ed.,
// §3.5), drawn a little together by the air the head moves (one exponent on the ratios, `stretch`; Rossing,
// *Science of Percussion Instruments*, 2000, ch. 2–3 measures it on the kettledrum, the bass drum and the frame
// drum). A stroke sets each mode going by its shape where the stroke lands (J_m(j_mn r)) and by the contact's
// spectrum (a half-sine τ long: flat under 1/τ, falling past it): a felt beater a few milliseconds on the head moves
// its low modes, a stick or a switch a fraction of one moves them all. Each mode decays at its own rate, faster the
// higher it is.
//
// The tapan (тъпан, davul): a deep cylinder 50–70 cm across with a head each side, slung from the shoulder. The
// right hand's kukuda, a heavy padded beater, strikes the thick head; the left hand's prachka, a thin switch,
// strikes the thin one near its rim: the boom and the crack of every Bulgarian and Macedonian dance. Between the
// heads is a closed body of air: the two heads' first modes are coupled through it into a pair, one with the heads
// moving together (the air pressed: higher) and one apart (lower), as in the two-headed bass drum (Rossing 2000,
// ch. 3: 44 and 104 Hz on a 32″ drum with its heads at one tension). The head struck moves its own modes and, a
// little, the other's. The rim is struck too: the shell's own wooden modes.
//
// The daire (даире, def): a frame 40–50 cm across with one thin goatskin head and, in the frame, pairs of small
// brass jingles. The open frame radiates the head's low modes weakly (the back of the head is open: a dipole), so
// its doum is soft against its ring. Each stroke shakes the frame, and its jingles knock together again and again
// for a tenth or two of a second, each knock ringing their own inharmonic modes (a small cymbal's: Rossing 2000,
// ch. 7; here the four modes of each pair a little apart), fewer and fainter as the shake dies; a hand shaking the
// frame without striking it plays the jingles alone.
//
// The player: `human` 1 moves where each stroke lands and how hard, by a little, and the jingles' knocks fall where
// they will; 0 is the voicing itself.

import type { ExciteTrace, InstrumentCore, InstrumentEvent, KeySummary } from '@dzhambore/engine/contract';
import { BiquadChain, Limiter, Room, type Seat } from '@dzhambore/engine/dsp/post';
import { biquadHighpass } from '@dzhambore/engine/dsp/filters';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { clamp, Human } from '@dzhambore/engine/dsp/util';

/** the membrane's modes: (m, n, j_mn) (Abramowitz & Stegun, Table 9.5) */
const MODES: readonly [number, number, number][] = [
  [0, 1, 2.4048], [1, 1, 3.8317], [2, 1, 5.1356], [0, 2, 5.5201], [3, 1, 6.3802], [1, 2, 7.0156], [4, 1, 7.5883],
  [2, 2, 8.4172], [0, 3, 8.6537], [5, 1, 8.7715], [3, 2, 9.761], [6, 1, 9.9361], [1, 3, 10.1735], [4, 2, 11.0647],
  [7, 1, 11.0864], [2, 3, 11.6198], [0, 4, 11.7915], [8, 1, 12.2251], [5, 2, 12.3386], [3, 3, 13.0152],
];
const NM = MODES.length;
const QUIET = 1e-7;
const TRACE = 4096;

/** J_m(x) by Bessel's integral, 48 points */
function besselJ(m: number, x: number): number {
  const N = 48;
  let s = 0;
  for (let k = 0; k <= N; k++) {
    const t = (Math.PI * k) / N;
    s += (k === 0 || k === N ? 0.5 : 1) * Math.cos(m * t - x * Math.sin(t));
  }
  return s / N;
}

/** one way the drum is struck */
export interface DrumStroke {
  id: string;
  key: number;
  name: string;
  /** which head (0 the first, 1 the second), or −1: the rim/shell; −2: the jingles alone */
  head: number;
  /** where: 0 the centre … 1 the rim */
  r: number;
  /** the contact (ms) at velocity 100 */
  tau: number;
  /** the level (dB) */
  db: number;
  /** a hand or the beater left on the head: what it takes from the modes (dB/s) */
  damp: number;
  /** the beater's or the hand's own sound: a band of noise (level dB, centre Hz, Q, ms) */
  noise: number;
  noiseF: number;
  noiseQ: number;
  noiseT: number;
  /** the jingles shaken (0 none … 1 a strong shake) */
  jingle: number;
}

interface HeadVoice {
  /** the first mode (Hz), the ratios' exponent, its decay (dB/s) and how the others' go (∝ (f/f01)^slope) */
  f01: number;
  stretch: number;
  decay: number;
  slope: number;
  /** what the head radiates of its modes with nodal diameters (dB per diameter) and of its (0,1) (dB) */
  rad: number;
  rad01: number;
}

interface DrumVoice {
  heads: HeadVoice[];
  /** the heads' first modes coupled through the air between them: the pair's frequencies against the first
   *  head's (0,1), each's decay; none: [] */
  pair: { ratio: number; decay: number; db: number }[];
  /** the shell's own modes (Hz, decay dB/s, level dB): the rim stroke's */
  shell: { f: number; decay: number; db: number }[];
  /** a softer and a harder stroke: the contact's shortening per dB of velocity */
  tauVel: number;
  gainDb: number;
  hp: number;
  strokes: DrumStroke[];
  /** the jingles: none, or their pairs' modes (Hz), decay (dB/s), and the knocks a shake makes */
  jingles?: { modes: number[]; decay: number; pairs: number; knocks: number; shakeMs: number; db: number };
}

export type DrumId = 'tapan' | 'daire';

export const DRUM_VOICES: Record<DrumId, DrumVoice> = {
  tapan: {
    heads: [
      // the kukuda's head: thick, a 60 cm drum's
      { f01: 82, stretch: 0.86, decay: 32, slope: 1.1, rad: -2.5, rad01: 0 },
      // the prachka's: thinner and tighter
      { f01: 128, stretch: 0.9, decay: 40, slope: 1.2, rad: -1.5, rad01: -2 },
    ],
    pair: [
      { ratio: 0.74, decay: 26, db: 4 },
      { ratio: 1.42, decay: 40, db: -1 },
    ],
    shell: [
      { f: 610, decay: 120, db: -2 },
      { f: 1130, decay: 160, db: -5 },
      { f: 1790, decay: 220, db: -8 },
      { f: 2650, decay: 300, db: -10 },
    ],
    tauVel: 0.5,
    gainDb: -14,
    hp: 30,
    strokes: [
      { id: 'kukuda', key: 60, name: 'kukuda (beater)', head: 0, r: 0.3, tau: 4.5, db: 0, damp: 0, noise: -26, noiseF: 300, noiseQ: 0.8, noiseT: 12, jingle: 0 },
      { id: 'kukuda-muted', key: 62, name: 'kukuda, muted', head: 0, r: 0.3, tau: 4.5, db: -1, damp: 38, noise: -24, noiseF: 300, noiseQ: 0.8, noiseT: 12, jingle: 0 },
      { id: 'prachka', key: 72, name: 'prachka (switch)', head: 1, r: 0.8, tau: 0.5, db: -3, damp: 6, noise: 5, noiseF: 4200, noiseQ: 1.8, noiseT: 16, jingle: 0 },
      { id: 'prachka-rim', key: 73, name: 'prachka on the rim', head: -1, r: 1, tau: 0.25, db: 4, damp: 0, noise: 8, noiseF: 2800, noiseQ: 1.4, noiseT: 9, jingle: 0 },
    ],
  },
  daire: {
    heads: [{ f01: 96, stretch: 0.9, decay: 48, slope: 1.15, rad: -1.2, rad01: -8 }],
    pair: [],
    shell: [
      { f: 820, decay: 180, db: -14 },
      { f: 1460, decay: 240, db: -16 },
    ],
    tauVel: 0.4,
    gainDb: -10,
    hp: 50,
    strokes: [
      { id: 'doum', key: 60, name: 'doum (centre)', head: 0, r: 0.12, tau: 3.2, db: 0, damp: 0, noise: -30, noiseF: 500, noiseQ: 0.7, noiseT: 10, jingle: 0.35 },
      { id: 'tek', key: 72, name: 'tek (edge)', head: 0, r: 0.88, tau: 0.6, db: 2, damp: 10, noise: -4, noiseF: 2600, noiseQ: 1, noiseT: 6, jingle: 0.75 },
      { id: 'jingles', key: 73, name: 'jingles (shaken)', head: -2, r: 0, tau: 1, db: -90, damp: 0, noise: -90, noiseF: 1000, noiseQ: 1, noiseT: 1, jingle: 1 },
      { id: 'slap', key: 74, name: 'slap', head: 0, r: 0.55, tau: 0.9, db: -2, damp: 70, noise: -14, noiseF: 1800, noiseQ: 0.8, noiseT: 14, jingle: 0.6 },
      { id: 'tek-muted', key: 62, name: 'tek, the jingles held', head: 0, r: 0.88, tau: 0.6, db: -3, damp: 30, noise: -20, noiseF: 2600, noiseQ: 1, noiseT: 6, jingle: 0 },
    ],
    // brass jingles 5 cm across: a small cymbal's lowest modes stand some kilohertz up
    jingles: { modes: [3150, 4830, 6920, 9310], decay: 55, pairs: 5, knocks: 9, shakeMs: 150, db: -13 },
  },
};

export interface DrumParams {
  /** semitones, every head together (the heads tightened or slackened) */
  tune: number;
  human: number;
  room: number;
  volume: number;
  seat?: Seat | null;
}

const JM = 4;

export class DrumCore implements InstrumentCore {
  readonly id: DrumId;
  readonly fs: number;
  frame = 0;
  sustain = 0;
  soft = 0;
  maxVoices = 1;
  sympatheticAllowed = false;
  params: DrumParams;
  private dry: boolean;
  private V: DrumVoice;
  queue: { frame: number; ev: InstrumentEvent }[] = [];
  private hum: Human;
  /** the resonators: each head's NM modes, then the pair, the shell, the jingles' pairs × JM, the noise band */
  private nR: number;
  private iPair: number;
  private iShell: number;
  private iJing: number;
  private iNoise: number;
  private f: Float64Array;
  private rate: Float64Array;
  private y1: Float64Array;
  private y2: Float64Array;
  private c1: Float64Array;
  private c2: Float64Array;
  private damp = 0;
  private nLeft = 0;
  private nAmp = 0;
  private nFall = 1;
  private nGain = 1;
  /** the jingles' shake: knocks still to come, the samples to the next, its strength */
  private knocks = 0;
  private toKnock = 0;
  private shake = 0;
  private last: DrumStroke;
  private struckAt = -1;
  private vel = 0;
  private level = 0;
  private eq = new BiquadChain();
  private room: Room;
  readonly limiter: Limiter;
  private pump = new Pump(64);
  private oL = new Float64Array(64);
  private oR = new Float64Array(64);
  private gain = 1;
  private tr = new Float32Array(TRACE);
  private trN = 0;
  private modeFreqs = new Float64Array(16);

  constructor(id: DrumId, opts: { sampleRate: number; params?: Partial<DrumParams>; dry?: boolean; player?: number }) {
    this.id = id;
    this.fs = opts.sampleRate;
    this.dry = !!opts.dry;
    this.V = DRUM_VOICES[id];
    this.params = { tune: 0, human: 1, room: 0.25, volume: 1, ...opts.params };
    this.hum = new Human(id === 'tapan' ? 5113 : 6007, opts.player);
    this.room = new Room(this.fs);
    this.limiter = new Limiter(this.fs);
    const V = this.V;
    this.iPair = V.heads.length * NM;
    this.iShell = this.iPair + V.pair.length;
    this.iJing = this.iShell + V.shell.length;
    this.iNoise = this.iJing + (V.jingles ? V.jingles.pairs * JM : 0);
    this.nR = this.iNoise + 1;
    this.f = new Float64Array(this.nR);
    this.rate = new Float64Array(this.nR);
    this.y1 = new Float64Array(this.nR);
    this.y2 = new Float64Array(this.nR);
    this.c1 = new Float64Array(this.nR);
    this.c2 = new Float64Array(this.nR);
    this.last = V.strokes[0];
    this.voiced();
  }

  private get human(): number {
    return clamp(Number(this.params.human) || 0, 0, 1);
  }

  private voiced(): void {
    const V = this.V;
    this.eq.set([biquadHighpass(V.hp, 0.7, this.fs)]);
    this.room.configure(this.params.room, this.params.seat);
    this.gain = Math.pow(10, V.gainDb / 20) * this.params.volume;
    const t = Math.pow(2, (Number(this.params.tune) || 0) / 12);
    const top = Math.min(0.45 * this.fs, 18000);
    V.heads.forEach((h, i) => {
      for (let k = 0; k < NM; k++) {
        const f = h.f01 * t * Math.pow(MODES[k][2] / MODES[0][2], h.stretch);
        // (a head's (0,1) is the pair's, where there is one)
        const j = i * NM + k;
        this.f[j] = f < top && !(k === 0 && V.pair.length) ? f : 0;
        this.rate[j] = h.decay * Math.pow(f / h.f01 / t, h.slope);
      }
    });
    V.pair.forEach((p, i) => {
      this.f[this.iPair + i] = V.heads[0].f01 * t * p.ratio;
      this.rate[this.iPair + i] = p.decay;
    });
    V.shell.forEach((s, i) => {
      this.f[this.iShell + i] = Math.min(top, s.f);
      this.rate[this.iShell + i] = s.decay;
    });
    if (V.jingles) {
      // (each pair a little unlike the next: a few per cent, fixed)
      for (let p = 0; p < V.jingles.pairs; p++)
        for (let m = 0; m < JM; m++) {
          const f = V.jingles.modes[m] * (1 + 0.035 * Math.sin(1.7 * p + 2.3 * m) + 0.012 * p);
          this.f[this.iJing + p * JM + m] = f < top ? f : 0;
          this.rate[this.iJing + p * JM + m] = V.jingles.decay * (1 + 0.25 * m);
        }
    }
    for (let k = 0; k < 16; k++) this.modeFreqs[k] = this.f[k] || this.f[this.iPair] || 0;
    this.coeffs();
  }

  private coeffs(): void {
    const fs = this.fs;
    for (let k = 0; k < this.iNoise; k++) {
      const f = this.f[k];
      if (!f) {
        this.c1[k] = this.c2[k] = 0;
        continue;
      }
      // (a hand on the head damps the head's modes and the pair, not the shell or the jingles)
      const r = Math.pow(10, -(this.rate[k] + (k < this.iShell ? this.damp : 0)) / (20 * fs));
      this.c1[k] = 2 * r * Math.cos((2 * Math.PI * f) / fs);
      this.c2[k] = r * r;
    }
  }

  /** a resonator set going from nothing (a sine from now) on top of what it was doing */
  private kick(k: number, a: number): void {
    if (this.c2[k] === 0 || a === 0) return;
    const w = (2 * Math.PI * this.f[k]) / this.fs;
    const rr = Math.sqrt(this.c2[k]) || 1;
    this.y1[k] -= (a * Math.sin(w)) / rr;
    this.y2[k] -= (a * Math.sin(2 * w)) / (rr * rr);
  }

  private noiseBand(f: number, q: number): void {
    const fs = this.fs;
    const b = this.iNoise;
    const fc = Math.min(0.42 * fs, Math.max(60, f));
    const r = Math.exp((-Math.PI * fc) / (Math.max(0.3, q) * fs));
    this.c1[b] = 2 * r * Math.cos((2 * Math.PI * fc) / fs);
    this.c2[b] = r * r;
    const B = fc / Math.max(0.3, q);
    this.nGain = (1 - r) * Math.sqrt(1 + r * r - 2 * r * Math.cos((4 * Math.PI * fc) / fs)) * Math.sqrt((1.5 * fs) / (Math.PI * B));
  }

  private strike(S: DrumStroke, velocity: number): void {
    const V = this.V;
    const fs = this.fs;
    const H = this.human;
    const hum = this.hum;
    this.damp = Math.max(0, S.damp);
    this.coeffs();
    const vdb = 20 * Math.log10(clamp(velocity, 1, 127) / 100);
    const hard = vdb + H * hum.near();
    const r = clamp(S.r + 0.04 * H * hum.near(), 0, 0.98);
    const tau = 0.001 * S.tau * Math.pow(10, (-V.tauVel * vdb) / 20) * (1 + 0.1 * H * hum.near());
    const contact = (f: number) => {
      const x = f * tau;
      return 1 / Math.sqrt(1 + x * x * x * x);
    };
    if (S.head >= 0) {
      // the head struck, and the other a little through the air between them
      V.heads.forEach((h, i) => {
        const own = i === S.head ? 0 : -18;
        for (let k = 0; k < NM; k++) {
          const j = i * NM + k;
          if (!this.f[j]) continue;
          const [m, , jz] = MODES[k];
          const shape = besselJ(m, jz * (i === S.head ? r : 0.3));
          const rad = k === 0 ? h.rad01 : h.rad * m;
          this.kick(j, Math.pow(10, (S.db + hard + own + rad) / 20) * shape * contact(this.f[j]));
        }
      });
      // the coupled pair: both heads' (0,1), shared; the centre moves it most
      const shape01 = besselJ(0, MODES[0][2] * r);
      V.pair.forEach((p, i) => this.kick(this.iPair + i, Math.pow(10, (S.db + hard + p.db) / 20) * shape01 * contact(this.f[this.iPair + i])));
      V.shell.forEach((s, i) => this.kick(this.iShell + i, Math.pow(10, (S.db + hard + s.db - 14) / 20) * contact(this.f[this.iShell + i])));
    } else if (S.head === -1) {
      // the rim: the shell's wood, and the heads only a little
      V.shell.forEach((s, i) => this.kick(this.iShell + i, Math.pow(10, (S.db + hard + s.db) / 20) * contact(this.f[this.iShell + i])));
      V.pair.forEach((p, i) => this.kick(this.iPair + i, Math.pow(10, (S.db + hard + p.db - 16) / 20)));
    }
    if (S.noise > -80) {
      this.noiseBand(S.noiseF, S.noiseQ);
      this.nLeft = Math.max(1, Math.round(0.001 * S.noiseT * fs));
      this.nAmp = Math.pow(10, (S.noise + hard) / 20) * this.nGain;
      this.nFall = Math.pow(10, -60 / (20 * Math.max(1, 0.001 * S.noiseT * fs)));
    }
    if (V.jingles && S.jingle > 0) {
      // the frame shaken: so many knocks, closest first, fewer and fainter as the shake dies
      this.shake = S.jingle * Math.pow(10, hard / 20);
      this.knocks = Math.round(V.jingles.knocks * (0.5 + 0.5 * S.jingle) * clamp(Math.pow(10, hard / 40), 0.5, 1.4));
      this.toKnock = Math.round(0.002 * fs * (1 + H * 0.5 * hum.even()));
    }
    this.last = S;
    this.struckAt = this.frame;
    this.vel = velocity;
    this.trN = 0;
  }

  /** one knock of the jingles: a pair, struck hard or glancing */
  private knock(): void {
    const J = this.V.jingles!;
    const H = this.human;
    const hum = this.hum;
    const p = Math.min(J.pairs - 1, Math.floor((0.5 + 0.5 * (H > 0 ? hum.even() : Math.sin(this.knocks * 2.1))) * J.pairs));
    const a = Math.pow(10, J.db / 20) * this.shake * (0.6 + 0.4 * (H > 0 ? Math.abs(hum.even()) : 0.7));
    for (let m = 0; m < JM; m++) this.kick(this.iJing + p * JM + m, a * (m === 0 ? 1 : 0.8 / m) * (m % 2 ? 1 : -1));
  }

  schedule(ev: unknown, frame?: number): void {
    const f = frame === undefined ? this.frame : Math.max(this.frame, Math.floor(frame));
    if ((ev as { type?: string }).type === 'foresee') return;
    const q = this.queue;
    let i = q.length;
    while (i > 0 && q[i - 1].frame > f) i--;
    q.splice(i, 0, { frame: f, ev: ev as InstrumentEvent });
  }

  /** the stroke a key asks for (any other key: under 66 the first, else the second) */
  strokeOf(midi: number): DrumStroke {
    const st = this.V.strokes;
    return st.find((s) => s.key === Math.round(midi)) ?? (midi < 66 ? st[0] : st.find((s) => s.key >= 66) ?? st[0]);
  }

  private apply(ev: InstrumentEvent): void {
    switch (ev.type) {
      case 'noteOn':
        if (ev.velocity > 0) this.strike(this.strokeOf(ev.midi), ev.velocity);
        break;
      case 'allNotesOff':
        this.damp = 400;
        this.knocks = 0;
        this.coeffs();
        break;
      default:
        break;
    }
  }

  setParams(p: Record<string, unknown>): void {
    this.params = { ...this.params, ...(p as Partial<DrumParams>) };
    this.voiced();
  }

  sounding(): number[] {
    return this.struckAt >= 0 && this.level > 2e-4 ? [this.last.key] : [];
  }

  allSoundOff(): void {
    this.queue.length = 0;
    this.y1.fill(0);
    this.y2.fill(0);
    this.nLeft = 0;
    this.knocks = 0;
    this.damp = 0;
    this.coeffs();
    this.struckAt = -1;
    this.level = 0;
    this.room.reset();
    this.eq.reset();
    this.limiter.reset();
  }

  get activeVoiceCount(): number {
    return this.struckAt >= 0 ? 1 : 0;
  }
  get activeSympatheticCount(): number {
    return 0;
  }
  get modeFrequencies(): Float64Array {
    return this.modeFreqs;
  }

  process(outL: Float32Array | Float64Array, outR: Float32Array | Float64Array, frames: number): void {
    this.pump.pull(outL, outR, frames, (L, R) => {
      const q = this.queue;
      while (q.length && q[0].frame <= this.frame) this.apply(q.shift()!.ev);
      let n = 64;
      if (q.length) n = Math.max(1, Math.min(n, q[0].frame - this.frame));
      // (a knock of the jingles lands on its sample: the block ends there)
      if (this.knocks > 0) n = Math.max(1, Math.min(n, this.toKnock));
      this.render(n);
      for (let t = 0; t < n; t++) {
        L[t] = this.oL[t];
        R[t] = this.oR[t];
      }
      return n;
    });
  }

  private render(n: number): void {
    const oL = this.oL;
    const oR = this.oR;
    for (let t = 0; t < n; t++) oL[t] = 0;
    if (this.knocks > 0) {
      this.toKnock -= n;
      if (this.toKnock <= 0) {
        this.knock();
        this.knocks--;
        this.shake *= 0.78;
        const J = this.V.jingles!;
        // (the knocks come quicker at first and spread as the shake dies: the next in 6–30 ms)
        const gap = (J.shakeMs / Math.max(1, J.knocks)) * (0.5 + 0.8 * (1 - this.knocks / J.knocks)) * (1 + 0.6 * this.human * this.hum.even());
        this.toKnock = Math.max(1, Math.round(0.001 * gap * this.fs));
      }
    }
    let alive = this.knocks > 0 ? 1 : 0;
    for (let k = 0; k < this.iNoise; k++) {
      let u1 = this.y1[k];
      let u2 = this.y2[k];
      if (u1 === 0 && u2 === 0) continue;
      const a1 = this.c1[k];
      const a2 = this.c2[k];
      for (let t = 0; t < n; t++) {
        const u = a1 * u1 - a2 * u2;
        u2 = u1;
        u1 = u;
        oL[t] += u;
      }
      if (Math.abs(u1) + Math.abs(u2) < QUIET) u1 = u2 = 0;
      else alive = 1;
      this.y1[k] = u1;
      this.y2[k] = u2;
    }
    const b = this.iNoise;
    if (this.nLeft > 0 || this.y1[b] !== 0 || this.y2[b] !== 0) {
      let u1 = this.y1[b];
      let u2 = this.y2[b];
      const a1 = this.c1[b];
      const a2 = this.c2[b];
      for (let t = 0; t < n; t++) {
        let x = 0;
        if (this.nLeft > 0) {
          x = this.nAmp * this.hum.even();
          this.nAmp *= this.nFall;
          this.nLeft--;
        }
        const u = a1 * u1 - a2 * u2 + x;
        u2 = u1;
        u1 = u;
        oL[t] += u;
      }
      if (this.nLeft <= 0 && Math.abs(u1) + Math.abs(u2) < QUIET) u1 = u2 = 0;
      else alive = 1;
      this.y1[b] = u1;
      this.y2[b] = u2;
    }
    let pk = 0;
    const g = this.gain;
    for (let t = 0; t < n; t++) {
      const s = oL[t] * g;
      oL[t] = oR[t] = s;
      const a = s < 0 ? -s : s;
      if (a > pk) pk = a;
    }
    if (this.trN < TRACE) for (let t = 0; t < n && this.trN < TRACE; t++) this.tr[this.trN++] = oL[t];
    this.level = Math.max(pk, this.level * Math.exp(-n / this.fs / 0.05));
    if (!alive && this.struckAt >= 0) {
      this.struckAt = -1;
      this.level = 0;
    }
    this.eq.process(oL, oR, n);
    if (!this.dry) {
      this.room.process(oL, oR, n, 1, this.params.room * 0.7);
      this.limiter.process(oL, oR, n);
    }
    this.frame += n;
  }

  keySummary(): KeySummary[] {
    return this.V.strokes.map((s) => ({ midi: s.key, f1: this.f[this.iPair] || this.f[0], B: 0, nStrings: 1, lengthM: 0, hasDamper: false, preparation: s.name }) as KeySummary);
  }

  getVisual(): object {
    const excite: ExciteTrace = {
      title: 'Head',
      unit: '',
      rate: this.fs,
      trace: this.tr.slice(0, Math.max(16, Math.min(this.trN, TRACE))),
      caption: 'The drum’s sound since it was last struck.',
      meta: `${this.last.name}`,
    };
    return {
      frame: this.frame,
      voices: this.activeVoiceCount,
      sympathetic: 0,
      focus: null,
      strike: null,
      excite,
      modes: this.modeFreqs,
      drum: { last: this.last.id, ago: this.struckAt < 0 ? -1 : (this.frame - this.struckAt) / this.fs, vel: this.vel, level: this.level },
      sustain: 0,
      soft: 0,
      gainReduction: this.dry ? 1 : this.limiter.reduction,
    };
  }
}
