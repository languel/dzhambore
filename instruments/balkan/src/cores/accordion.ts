// The accordion (harmonika, акордеон): the Balkan wedding and dance band's keyboard, free reeds sounded by a
// bellows.
//
// A free reed is a brass tongue riveted over a slot in a plate, which it swings through. Blown closed (the bellows
// press it into its slot), it speaks with no pipe to set its pitch: its own frequency is the note's, and the air
// that passes it is what is heard (Cottingham, "Acoustics of free-reed instruments", Physics Today 64, 2011). Ricot,
// Caussé & Misdariis (JASA 117, 2005) measured how: the flow through the slot pushes the tongue in step with its
// motion, an energy gain that grows with the pressure across it and outruns the tongue's own small losses past a
// threshold pressure; the tongue's swing then grows until what it gains each cycle no longer does (Millot &
// Baumann's minimal model of the free reed, Acta Acustica 93, 2007, shows the same with the slot's geometry). So
// each reed here is a mass on a spring with that gain as a damping of the wrong sign, `g`, which falls off as the
// swing grows (a van der Pol oscillator: Fletcher & Rossing §5.3 on self-excited oscillators), and the step of
// pressure as a key's pallet opens pushes it into its slot and starts it.
//
// The sound is the air let through: the tongue resting a little above its slot (`GAP`) opens the slot as it rises,
// closes it as it passes through the plate's thickness (`PLATE`), and opens it again as it swings out below, so the
// flow comes in two pulses a cycle, unequal, every harmonic in them; what radiates is its derivative (a monopole,
// Ricot 2005). The pitch falls a few cents as the bellows press harder (Cottingham 2011: the effective stiffness
// falls with the swing): `DROP`.
//
// A key opens a pallet under its reeds: each of the registers' reeds for that note (16′ an octave down, 8′, two 8′
// reeds a few cents either side of it for the musette's beating, 4′ an octave up) speaks from the same air. The
// bellows are one for every note; here each note's pressure also follows the key's velocity (an accent pushed
// into the bellows), and CC 2 / CC 11 (the bellows) move them all together, CC 1 shakes them (a bellows shake).
// A cassotto (the tone chamber that folds the reeds' sound back on itself) darkens the sound.
//
// The player: `human` 1 sets each reed's pitch a little off the tuner's (a few cents, fixed, as an old accordion's)
// and each pallet's opening a little early or late; 0 is the model alone, the same notes the same samples.

import { CC_DYNAMICS, DYN_TAU, type ExciteTrace, type InstrumentCore, type InstrumentEvent, type KeySummary } from '@dzhambore/engine/contract';
import { BiquadChain, Limiter, Room, type Seat } from '@dzhambore/engine/dsp/post';
import { biquadHighpass, biquadLowpass, biquadPeaking } from '@dzhambore/engine/dsp/filters';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { clamp, Human } from '@dzhambore/engine/dsp/util';

export const ACCORDION_LO = 41;
export const ACCORDION_HI = 96;
const MAX_NOTES = 12;
const MAX_REEDS = 4;
const OS = 2;
const TRACE = 2048;

/** the reed banks: an octave from the 8′ (16′ −1, 4′ +1) and which side of the musette's beating */
type Bank = readonly [octave: number, side: number];
/** the registers, as an accordion's switches name them */
export const ACCORDION_REGISTERS: readonly { id: string; name: string; reeds: readonly Bank[] }[] = [
  { id: 'clarinet', name: 'clarinet (8′)', reeds: [[0, 0]] },
  { id: 'violin', name: 'violin (8′ 8′+)', reeds: [[0, 0], [0, 1]] },
  { id: 'musette', name: 'musette (8′− 8′ 8′+)', reeds: [[0, -1], [0, 0], [0, 1]] },
  { id: 'bandoneon', name: 'bandoneon (16′ 8′)', reeds: [[-1, 0], [0, 0]] },
  { id: 'oboe', name: 'oboe (8′ 4′)', reeds: [[0, 0], [1, 0]] },
  { id: 'master', name: 'master (16′ 8′ 8′+ 4′)', reeds: [[-1, 0], [0, 0], [0, 1], [1, 0]] },
  { id: 'bassoon', name: 'bassoon (16′)', reeds: [[-1, 0]] },
  { id: 'piccolo', name: 'piccolo (4′)', reeds: [[1, 0]] },
];

export interface AccordionParams {
  /** the register (ACCORDION_REGISTERS' index) */
  register: number;
  /** the musette reeds' cents from the 8′ (a dry tuning 0, a Balkan light musette 10–20, a French one 30–40) */
  musette: number;
  /** the bellows' pressure the player keeps (0 … 1): a velocity of 100 asks this */
  bellows: number;
  /** the tone chamber: open (0) … closed in (1) */
  cassotto: number;
  /** the bellows shaken, its depth (0 … 1) and rate (Hz) */
  shake: number;
  shakeRate: number;
  /** the notes across the stereo field (0 all in the middle … 1 wide) */
  width: number;
  /** the player: 0 the model alone … 1 an old accordion's reeds and a hand */
  human: number;
  room: number;
  volume: number;
  seat?: Seat | null;
}

export const ACCORDION_DEFAULTS: AccordionParams = { register: 1, musette: 14, bellows: 0.6, cassotto: 0.25, shake: 0, shakeRate: 6, width: 0.4, human: 1, room: 0.25, volume: 1 };

/** the tongue's quality factor without air: brass reeds ring a few hundred cycles (Cottingham 2011) */
const Q_REED = 150;
/** the pressure (of 1) under which no reed speaks */
const P_TH = 0.12;
/** the gain over the threshold at full pressure, at A4; a low reed's grows faster for its frequency (its swing is
 *  longer against its stiffness: the bass reeds' tips are weighted), as (f/440)^−0.4 */
const GAIN_FULL = 0.16;
/** where the tongue rests above its slot and the plate's thickness, in its swing's units (≈ 0.6 mm) */
const GAP = 0.3;
const PLATE = 0.5;
/** the slot's side clearance as an opening that never closes, against a swing of 1 */
const LEAK = 0.05;
/** the push of full pressure into the slot (a static deflection) */
const PUSH = 0.35;
/** the pitch's fall at full pressure (cents) */
const DROP = 6;
/** the pallet's opening and closing (s) */
const PALLET = 0.006;
/** the level the reeds are brought to (dB): an A4 at velocity 96 on the violin register near the choir's and the
 *  gadulka's (−21 LUFS through the room) */
const GAIN_DB = 7;

class Note {
  midi = -1;
  vel = 0;
  on = false;
  idle = true;
  started = 0;
  /** the pallet's pressure now and asked */
  p = 0;
  pTo = 0;
  /** samples before the pallet opens (a hand's lateness) */
  wait = 0;
  x = new Float64Array(MAX_REEDS);
  v = new Float64Array(MAX_REEDS);
  /** each reed's own tuning against the tuner's (cents, fixed) */
  own = new Float64Array(MAX_REEDS);
  u = 0;
  pan = 0;
  gL = 1;
  gR = 1;
  level = 0;
}

export class AccordionCore implements InstrumentCore {
  readonly id = 'accordion' as const;
  readonly fs: number;
  frame = 0;
  sustain = 0;
  soft = 0;
  maxVoices = MAX_NOTES;
  sympatheticAllowed = false;
  params: AccordionParams;
  private dry: boolean;
  private hum: Human;
  queue: { frame: number; ev: InstrumentEvent }[] = [];
  private notes: Note[] = [];
  private bend = 0;
  private expr = 1;
  private exprTo = 1;
  private dyn = 0;
  private dynTo = 0;
  private mod = 0;
  private shakePh = 0;
  private body = new BiquadChain();
  private eq = new BiquadChain();
  private room: Room;
  readonly limiter: Limiter;
  private pump = new Pump(64);
  private oL = new Float64Array(64);
  private oR = new Float64Array(64);
  private gain = 1;
  private tr = new Float32Array(TRACE);
  private trN = 0;
  private trNote: Note | null = null;
  private modeFreqs = new Float64Array(16);

  constructor(opts: { sampleRate: number; params?: Partial<AccordionParams>; dry?: boolean; player?: number }) {
    this.fs = opts.sampleRate;
    this.dry = !!opts.dry;
    this.params = { ...ACCORDION_DEFAULTS, ...opts.params };
    this.hum = new Human(3119, opts.player);
    this.room = new Room(this.fs);
    this.limiter = new Limiter(this.fs);
    for (let i = 0; i < MAX_NOTES; i++) this.notes.push(new Note());
    this.voiced();
  }

  private get human(): number {
    return clamp(Number(this.params.human) || 0, 0, 1);
  }

  private get reeds(): readonly Bank[] {
    return ACCORDION_REGISTERS[clamp(Math.round(Number(this.params.register) || 0), 0, ACCORDION_REGISTERS.length - 1)].reeds;
  }

  private voiced(): void {
    const fs = this.fs;
    const c = clamp(this.params.cassotto, 0, 1);
    // the box: the grille's and the reed blocks' presence near 2.5 kHz, what the walls take off the top, and the
    // cassotto's turn of the sound through its chamber (3 kHz and up 4–8 dB under: Bauer & Kahl's measurements of
    // a cassotto accordion, summarised by Millot 2007)
    this.body.set([biquadPeaking(2400, 0.9, 4 - 2 * c, fs), biquadLowpass(Math.min(0.45 * fs, 9000 - 5500 * c), 0.6, fs)]);
    this.eq.set([biquadHighpass(45, 0.7, fs)]);
    this.room.configure(this.params.room, this.params.seat);
    this.gain = Math.pow(10, GAIN_DB / 20) * this.params.volume;
    const w = clamp(this.params.width, 0, 1);
    for (const n of this.notes) {
      const a = ((n.pan * w + 1) * Math.PI) / 4;
      n.gL = Math.cos(a) * Math.SQRT2;
      n.gR = Math.sin(a) * Math.SQRT2;
    }
  }

  schedule(ev: unknown, frame?: number): void {
    const f = frame === undefined ? this.frame : Math.max(this.frame, Math.floor(frame));
    if ((ev as { type?: string }).type === 'foresee') return;
    const q = this.queue;
    let i = q.length;
    while (i > 0 && q[i - 1].frame > f) i--;
    q.splice(i, 0, { frame: f, ev: ev as InstrumentEvent });
  }

  private noteOn(midi: number, velocity: number): void {
    const m = clamp(Math.round(midi), 24, 108);
    let n = this.notes.find((x) => x.midi === m && !x.idle) ?? this.notes.find((x) => x.idle) ?? null;
    if (!n) {
      let best: Note | null = null;
      for (const x of this.notes) if (!x.on && (!best || x.level < best.level)) best = x;
      n = best ?? this.notes.reduce((a, b) => (b.started < a.started ? b : a));
    }
    const fresh = n.idle || n.midi !== m;
    n.midi = m;
    n.vel = clamp(velocity, 1, 127);
    n.on = true;
    n.idle = false;
    n.started = this.frame;
    const H = this.human;
    const hum = this.hum;
    n.wait = Math.round(Math.max(0, 0.004 * H * (1 + 0.5 * hum.near())) * this.fs);
    // (the treble to the right as the player sits, and the next note across)
    n.pan = clamp((m - 66) / 30, -1, 1);
    const w = clamp(this.params.width, 0, 1);
    const a = ((n.pan * w + 1) * Math.PI) / 4;
    n.gL = Math.cos(a) * Math.SQRT2;
    n.gR = Math.sin(a) * Math.SQRT2;
    if (fresh) {
      for (let k = 0; k < MAX_REEDS; k++) {
        // a reed set going by the pallet's step (and a breath of turbulence already in the slot)
        n.x[k] = 0.002 * hum.even();
        n.v[k] = 0;
        n.own[k] = 2.5 * H * hum.near();
      }
      n.p = 0;
      n.u = 0;
    }
    this.trNote = n;
    this.trN = 0;
  }

  private noteOff(midi: number): void {
    for (const n of this.notes) if (n.on && n.midi === Math.round(midi)) n.on = false;
  }

  private apply(ev: InstrumentEvent): void {
    switch (ev.type) {
      case 'noteOn':
        if (ev.velocity > 0) this.noteOn(ev.midi, ev.velocity);
        else this.noteOff(ev.midi);
        break;
      case 'noteOff':
        this.noteOff(ev.midi);
        break;
      case 'bend':
        this.bend = clamp(ev.value, -24, 24);
        break;
      case 'control':
        if (ev.cc === 1) this.mod = ev.value < 0 ? 0 : clamp(ev.value, 0, 1);
        else if (ev.cc === 2 || ev.cc === 11) this.exprTo = ev.value < 0 ? 1 : 0.25 + 1.25 * clamp(ev.value, 0, 1);
        else if (ev.cc === CC_DYNAMICS) this.dynTo = clamp(ev.value, -64, 64);
        break;
      case 'allNotesOff':
        for (const n of this.notes) n.on = false;
        break;
      default:
        break;
    }
  }

  setParams(p: Record<string, unknown>): void {
    this.params = { ...this.params, ...(p as Partial<AccordionParams>) };
    this.voiced();
  }

  process(outL: Float32Array | Float64Array, outR: Float32Array | Float64Array, frames: number): void {
    this.pump.pull(outL, outR, frames, (L, R) => {
      const q = this.queue;
      while (q.length && q[0].frame <= this.frame) this.apply(q.shift()!.ev);
      let n = 64;
      if (q.length) n = Math.max(1, Math.min(n, q[0].frame - this.frame));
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
    for (let t = 0; t < n; t++) oL[t] = oR[t] = 0;
    const fs = this.fs;
    const gl = 1 - Math.exp(-n / (fs * DYN_TAU));
    this.expr += (this.exprTo - this.expr) * gl;
    this.dyn += (this.dynTo - this.dyn) * gl;
    // the bellows shaken: the pressure swung either side (the mod wheel's depth over the knob's)
    const shake = clamp(Math.max(this.params.shake, this.mod), 0, 1);
    const sw = (2 * Math.PI * Math.max(0.5, this.params.shakeRate)) / fs;
    for (const note of this.notes) if (!note.idle) this.play(note, n, shake, sw);
    this.shakePh = (this.shakePh + sw * n) % (2 * Math.PI);
    this.body.process(oL, oR, n);
    this.frame += n;
    this.eq.process(oL, oR, n);
    if (!this.dry) {
      this.room.process(oL, oR, n, 1, this.params.room * 0.8);
      this.limiter.process(oL, oR, n);
    }
  }

  /** one key's reeds for n samples, added into the output */
  private play(note: Note, n: number, shake: number, sw: number): void {
    const fs = this.fs;
    const dt = 1 / (fs * OS);
    const P = this.params;
    const reeds = this.reeds;
    const R = reeds.length;
    const vel = clamp(note.vel + this.dyn, 1, 127);
    // the pressure this key asks (of 1): the bellows the player keeps, the key's accent, the bellows' controller
    // (from just over the threshold for the softest key to 1.3 × the kept pressure for the hardest: a reed speaks
    // however softly it is asked)
    note.pTo = note.on ? clamp((P_TH + 0.02 + (1.3 * P.bellows - P_TH) * Math.pow(vel / 127, 1.8)) * this.expr, 0, 1.4) : 0;
    const pA = 1 - Math.exp(-1 / (fs * PALLET));
    const base = 440 * Math.pow(2, (note.midi - 69 + this.bend) / 12);
    const zeta = 1 / (2 * Q_REED);
    // each reed's spring, for the pitch it is asked (the discrete oscillator's: 2 sin(Ωdt/2) = ω dt) at the
    // pressure the block starts at
    const pNow = note.p;
    const w2 = this.w2;
    const growth = this.gr;
    for (let k = 0; k < R; k++) {
      const [oct, side] = reeds[k];
      const cents = side * P.musette + note.own[k] - DROP * Math.min(1, pNow);
      const f = Math.min(0.2 * fs * OS, base * Math.pow(2, oct + cents / 1200));
      const w = (2 / dt) * Math.sin(Math.PI * f * dt);
      w2[k] = w * w;
      this.wk[k] = w;
      growth[k] = GAIN_FULL * Math.pow(f / 440, -0.4);
    }
    const trace = this.trNote === note;
    const oL = this.oL;
    const oR = this.oR;
    // (the flow's change grows with the frequency: taken back to 1 dB an octave, a treble a little over its bass as
    // an accordion's is)
    const gainN = this.gain / Math.sqrt(R) / Math.max(0.15, Math.pow(base / 440, 0.83));
    let pk = 0;
    let u = note.u;
    for (let t = 0; t < n; t++) {
      if (note.wait > 0) note.wait--;
      else note.p += (note.pTo - note.p) * pA;
      const sh = shake > 0 ? 1 + 0.35 * shake * Math.sin(this.shakePh + sw * t) : 1;
      const p = Math.max(0, note.p * sh);
      const over = p > P_TH ? (p - P_TH) / (1 - P_TH) : 0;
      // (the swing's bound grows with the pressure: a harder push swings the tongue further through its slot)
      const xs = 0.2 + 0.8 * Math.min(1.3, p);
      const inv = 1 / (xs * xs);
      const sq = Math.sqrt(p);
      let flow = 0;
      for (let s = 0; s < OS; s++) {
        let f = 0;
        for (let k = 0; k < R; k++) {
          const w = this.wk[k];
          const g = growth[k] * over;
          let x = note.x[k];
          let v = note.v[k];
          // the tongue: a spring, its losses, the flow's push in step with it (falling off as the swing
          // nears its bound), the pressure's push into the slot (semi-implicit Euler)
          v += dt * (-w2[k] * (x + PUSH * p) - w * (2 * zeta - g * (1 - x * x * inv)) * v);
          x += dt * v;
          note.x[k] = x;
          note.v[k] = v;
          // the slot's opening: above the plate, the clearance through it, below it (hinges rounded over ±0.02)
          const z = GAP + x;
          f += hinge(z) + hinge(-z - PLATE) + LEAK;
        }
        flow += f;
      }
      flow *= sq / OS;
      // what radiates: the flow's change
      const y = (flow - u) * gainN;
      u = flow;
      oL[t] += y * note.gL;
      oR[t] += y * note.gR;
      const a = y < 0 ? -y : y;
      if (a > pk) pk = a;
      if (trace && this.trN < TRACE) this.tr[this.trN++] = note.x[0];
    }
    note.u = u;
    note.level = Math.max(pk, note.level * Math.exp(-n / fs / 0.05));
    if (!note.on && note.p < 1e-4) {
      let e = 0;
      for (let k = 0; k < R; k++) e += note.x[k] * note.x[k];
      if (e < 1e-6 || note.p < 1e-6) {
        note.idle = true;
        note.midi = -1;
        note.level = 0;
        note.u = 0;
        note.p = 0;
      }
    }
  }
  private w2 = new Float64Array(MAX_REEDS);
  private wk = new Float64Array(MAX_REEDS);
  private gr = new Float64Array(MAX_REEDS);

  sounding(): number[] {
    const out: number[] = [];
    for (const n of this.notes) if (!n.idle && (n.on || n.level > 1e-3)) out.push(n.midi);
    return out;
  }

  allSoundOff(): void {
    this.queue.length = 0;
    for (const n of this.notes) {
      n.on = false;
      n.idle = true;
      n.midi = -1;
      n.p = n.pTo = n.u = n.level = 0;
      n.x.fill(0);
      n.v.fill(0);
    }
    this.body.reset();
    this.room.reset();
    this.eq.reset();
    this.limiter.reset();
  }

  get activeVoiceCount(): number {
    let k = 0;
    for (const n of this.notes) if (!n.idle) k++;
    return k;
  }
  get activeSympatheticCount(): number {
    return 0;
  }
  get modeFrequencies(): Float64Array {
    return this.modeFreqs;
  }

  keySummary(): KeySummary[] {
    const out: KeySummary[] = [];
    for (let m = ACCORDION_LO; m <= ACCORDION_HI; m++) out.push({ midi: m, f1: 440 * Math.pow(2, (m - 69) / 12), B: 0, nStrings: this.reeds.length, lengthM: 0, hasDamper: false, preparation: null });
    return out;
  }

  getVisual(): object {
    const excite: ExciteTrace = {
      title: 'Reed',
      unit: '',
      rate: this.fs,
      trace: this.tr.slice(0, Math.max(16, Math.min(this.trN, TRACE))),
      caption: 'The tongue of the last key’s first reed, swinging through its slot since the pallet opened.',
      meta: `${ACCORDION_REGISTERS[clamp(Math.round(this.params.register), 0, ACCORDION_REGISTERS.length - 1)].name} · musette ${this.params.musette.toFixed(0)} ¢ · bellows ${(this.params.bellows * this.expr).toFixed(2)}`,
    };
    return {
      frame: this.frame,
      voices: this.activeVoiceCount,
      sympathetic: 0,
      focus: null,
      strike: null,
      excite,
      modes: this.modeFreqs,
      accordion: { notes: this.notes.filter((x) => !x.idle).map((x) => ({ midi: x.midi, level: x.level, on: x.on, pressure: x.p })) },
      sustain: this.sustain,
      soft: 0,
      gainReduction: this.dry ? 1 : this.limiter.reduction,
    };
  }
}

/** max(0, z), its corner rounded over ±0.02 (a corner's harmonics fall too slowly for the rate) */
function hinge(z: number): number {
  const s = 0.02;
  if (z >= s) return z;
  if (z <= -s) return 0;
  return ((z + s) * (z + s)) / (4 * s);
}
