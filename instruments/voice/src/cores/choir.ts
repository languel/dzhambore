// The choir: women's voices as the Bulgarian village and state choirs sing (Le Mystère des Voix Bulgares, the
// Philip Koutev ensemble, the Trio Bulgarka): a straight, open, forward tone, full of the bright formant cluster
// a narrowed epilarynx gives ("twang"; Titze 1994; Sundberg 1987 ch. 6, the singer's formant), close intervals held
// against a drone so that their beating is heard, a slide up into a note and the yelp (izvik) that ends a phrase
// with the voice flipping up and cut off by the glottis.
//
// Each note is a singer: folds and a tube of her own. The folds give a pulse of air each cycle, shaped as the
// Chimera vocal synth's glottis shapes its area pulse (jamesondh/chimera-vocal-synth, MIT, sources/glottis.rs: a
// raised cosine opening over `skew` of the open phase and a closing between a soft cosine and a hard edge by
// `closure_sharpness`; a pressed voice closes sooner and harder: Chimera's open quotient falls 0.18 per unit of
// effort), with a cycle-to-cycle jitter and shimmer of a healthy voice (0.4 % and 3 %, Chimera's defaults) and a
// slow wander. The pulse is the flow put into the tube (tract.ts: Kelly–Lochbaum, a female tract 14.5 cm long, its
// vowels fitted to measured formants); the folds' reflection opens with them (the tube sees an open glottis while
// the pulse is up: source–tract interaction at its simplest). The lips radiate the derivative of what leaves them.
// Breath is noise in the flow, stronger while the folds are apart (an aspirated pulse, Klatt & Klatt 1990), in the
// band where the glottis's turbulence lies: above some 600 Hz and falling past 2–3 kHz (Stevens 1998 §2.4; Klatt's
// aspiration source is low-passed the same way). Once the lips have taken its derivative it peaks there and falls
// above: white, it rose with the lips' 6 dB an octave to the top of the spectrum and was heard as hiss over the voices
// (three singers on a chord: the band 6–24 kHz 2–3 dB over the voices' own harmonics, the centroid at 6.3 kHz).
// `tone` is the whole choir's last filter, a low-pass from dark to open.
//
// `singers` sings each note by a section of up to four: each singer her own folds a few cents from the next, her own
// tube (a throat a few per cent unlike the others': `OWN`) and her own place across the field, so the line beats
// and shimmers as a choir's does (one tube for the section beat as pure tones do, every harmonic together: a
// flutter). The choir is expressive rather than a copy of a singer: no consonants, no words,
// a vowel that can be moved continuously (`vowel`, CC 79) while it sounds.
//
// Words: a note may begin on consonants and end on them (phones.ts: a sung syllable's onset and coda, carried by
// CC 87 and 88, its vowel by CC 89), each a gesture of the tube as the Chimera vocal synth makes its consonants: a
// narrowing or a closure at its place, made and undone as fast as a tongue or the lips move; turbulence put in at
// the narrowing, which the mouth in front of it colours (an /s/ high, an /ʃ/ lower, an /x/ low); a burst as a
// closure opens; the folds stopped for a voiceless one and started again after its release; the velum let down for
// a nasal, so that the voice leaves by the nose (tract.ts). With none, a note is as it was, sample for sample.
//
// The player: `human` 1 moves each singer's pitch by a slow wander (a few cents), her jitter and shimmer, the
// depth of her scoop; 0 is the model alone, the same notes the same samples.

import { CC_DYNAMICS, CC_SLIDE, DYN_TAU, type ExciteTrace, type InstrumentCore, type InstrumentEvent, type KeySummary } from '@dzhambore/engine/contract';
import { BiquadChain, Limiter, Room, type Seat } from '@dzhambore/engine/dsp/post';
import { biquadHighpass, biquadLowpass } from '@dzhambore/engine/dsp/filters';
import { Pump } from '@dzhambore/engine/dsp/pump';
import { clamp, Human } from '@dzhambore/engine/dsp/util';
import { areaFunction, shapeAt, Tract, tractGrid, type TractShape, type Vowel } from './tract.ts';
import TUNING from './choir-tuning.json';
import { CC_CODA, CC_ONSET, CC_VOWEL, PHONES } from './phones.ts';

export const CHOIR_SHAPES = (TUNING as { shapes: Record<Vowel, TractShape> }).shapes;
export const CHOIR_LO = 45;
export const CHOIR_HI = 86;
const MAX_FOLDS = 4;
const TRACE = 2048;

export interface ChoirParams {
  /** the vowel, continuously along /u/ /o/ /a/ /ɤ/ /e/ /i/ (0 … 5) */
  vowel: number;
  /** the epilarynx narrowed: a plain tone (0) … the bright, ringing twang of a Bulgarian choir (1) */
  twang: number;
  /** the folds pressed together: breathy and soft (0) … pressed, a sharp closure, every harmonic (1) */
  effort: number;
  /** breath in the tone: none (0) … whispered (1) */
  breath: number;
  /** the choir's tone, a low-pass over everything: dark (0, 2 kHz) … open (1, 16 kHz); 0.5 is 5.7 kHz */
  tone: number;
  /** vibrato (cents; Bulgarian singing has almost none) and its rate (Hz) */
  vibrato: number;
  vibRate: number;
  /** pairs of folds in each tube, a section in unison (1 … 4), and how far apart they are (cents) */
  singers: number;
  spread: number;
  /** the slide up into a note (cents from below) */
  scoop: number;
  /** the yelp at a note's end (izvik): none (0) … a fifth up, flipped and cut (1) */
  yelp: number;
  /** the tube's length against a woman's 14.5 cm: a child (0.8) … a man (1.2) (not live: the tubes are rebuilt) */
  size: number;
  /** the voices spread across the stereo field (0 all in the middle … 1 wide) */
  width: number;
  /** the consonants: soft and sung through, the voice humming under its stops and a darker hiss (0) … crisp, as
   *  spoken (1: the gestures as measured, below) */
  diction: number;
  /** the singers: 0 the model alone … 1 a person's wander */
  human: number;
  room: number;
  volume: number;
  seat?: Seat | null;
}

export const CHOIR_DEFAULTS: ChoirParams = { vowel: 2, twang: 0.7, effort: 0.65, breath: 0.12, tone: 0.5, vibrato: 0, vibRate: 5.5, singers: 1, spread: 9, scoop: 70, yelp: 0, size: 1, width: 0.6, diction: 0.3, human: 1, room: 0.35, volume: 1 };

/** the level the tube's output is brought to (dB), measured through the room and limiter: one singer's held A4 /a/
 *  at velocity 96 at −21 LUFS, the gadulka's at the same note (the zurna's −12). A pressed voice's peaks stand
 *  about 10 dB over its loudness: 3 dB more and three voices at forte stood at −1.7 dBFS, their yelps through the
 *  limiter by 2–4 dB */
const GAIN_DB = 3.5;
/** the articulators' time constant (s): a tongue and a jaw move over 20–40 ms (Chimera after VocalTractLab) */
const ARTIC_TAU = 0.03;
/** the singer's ear: the level she means a note to have, as the dry tube's mean square before the gain (dB re 1,
 *  for the level its velocity asks of 1; at A3, and 3 dB louder an octave up), how much of the way to it she goes (of the difference in dB) and how quickly
 *  (s). A tube's level depends on its vowel (a rounded /u/ radiates 10 dB under an open /a/ here, against about 5
 *  in sung vowels: Sundberg 1987) and on a harmonic landing on a formant (A5 on /a/'s F1 stood 8 dB over its
 *  neighbours); a singer hears it and sings into it. Each pitch's correction is kept, so the next note on it
 *  starts where the last one ended. */
const EAR_REF_DB = -26;
const EAR_SHARE = 0.85;
const EAR_TAU = 0.12;
/** how far one singer's throat stands from her section's, at human 1: ±8 % of each area, which moves her formants
 *  some 2–4 % (singers of one voice part differ by about 5–10 % in F1 and F2: Rossing, Sundberg & Ternström 1986) */
const OWN = 0.08;
/** a section's singers across the field: at width 1, the outermost this far from the note's place */
const SECTION_SPREAD = 0.45;
/** the breath's band (Hz): one pole high-passing it, two low-passing it */
const BREATH_HP = 600;
const BREATH_LP = 2400;
/** the band's level: the breath 3–4 dB under the white noise's in 1–4 kHz (less noise, as asked) */
const BREATH_GAIN = 1.2;
/** a consonant's articulators: their time constant while one is made, against the vowels' ARTIC_TAU (a tongue's
 *  or the lips' closing and opening take 10–20 ms: Löfqvist 1990, Speech Production and Speech Modelling) */
const CONS_TAU = 0.008;
/** the folds stopped and started (a voiceless consonant's abduction, a few ms) */
const VOICE_TAU = 0.005;
/** a fricative's turbulence against the voice's flow, a burst's, and the breath of /h/ and a voice-onset at the
 *  glottis: set by measurement (scripts/sound-report.ts on a held /s/, /ʃ/, /h/ and the vowel beside it), an /s/
 *  some 10 dB under its vowel as sung (Jongman, Wayland & Wong 2000 measure spoken sibilants 5–15 dB under theirs) */
const FRIC_GAIN = 0.3;
const BURST_GAIN = 0.7;
const BURST_TAU = 0.005;
const ASP_GAIN = 0.22;
/** the diction (ChoirParams.diction) at 0: the articulators' and the folds' time constants (a slurred, sung tongue),
 *  the burst's fall, the turbulence and the burst's share of 1's, its band's top (Hz; 1 has none), the voice that
 *  goes on under a voiceless consonant, and the leak left in a closure. Not measured: a choice for music, where a
 *  consonant is a gesture of the line and not a break in it (each moves linearly to 1's value) */
const SOFT = { consTau: 0.024, voiceTau: 0.016, burstTau: 0.016, fric: 0.6, burst: 0.3, turbHz: 3800, voice: 0.4, leak: 0.06 };

/** the tube narrowed at `place` (0 glottis … 1 lips) to `area` (cm²; 0 closed): at the lips their sections, else a
 *  raised cosine of the tongue's width about it */
function constrict(a: Float64Array, place: number, area: number): void {
  const n = a.length;
  const ar = Math.max(area, 5e-4);
  if (place >= 0.95) {
    for (let i = 0; i < n; i++) if ((i + 0.5) / n > 0.94) a[i] = Math.min(a[i], ar);
    return;
  }
  const w = 0.045;
  for (let i = 0; i < n; i++) {
    const d = Math.abs((i + 0.5) / n - place);
    if (d < w) {
      const b = 0.5 + 0.5 * Math.cos((Math.PI * d) / w);
      a[i] += (Math.min(a[i], ar) - a[i]) * b;
    }
  }
}

/** `tone`'s low-pass: 2 kHz × 8^tone */
const toneHz = (t: number) => 2000 * Math.pow(8, clamp(t, 0, 1));

class Singer {
  tract: Tract;
  /** a section: each singer her own tube (the first is `tract`), her own throat a little unlike the others',
   *  her own place in the field. Summed in one tube, singers a few cents apart beat as pure tones do, every
   *  harmonic at once and the h-th h times as fast: a flutter (A4, three singers: 2.2 dB rms above 3 Hz) */
  tracts: Tract[];
  /** each singer's throat against the section's: a factor on each section's area */
  own: Float64Array[];
  ownArea: Float64Array;
  gPrevK = new Float64Array(MAX_FOLDS);
  oPrevK = new Float64Array(MAX_FOLDS);
  lpK = new Float64Array(MAX_FOLDS);
  hpK = new Float64Array(MAX_FOLDS);
  hpInK = new Float64Array(MAX_FOLDS);
  nl1K = new Float64Array(MAX_FOLDS);
  nl2K = new Float64Array(MAX_FOLDS);
  gLK = new Float64Array(MAX_FOLDS);
  gRK = new Float64Array(MAX_FOLDS);
  area: Float64Array;
  target: Float64Array;
  shape: TractShape = { tongue: 0, constrict: 1, jaw: 3, lips: 2, round: 0 };
  midi = -1;
  vel = 0;
  on = false;
  held = false;
  idle = true;
  started = 0;
  env = 0;
  envTau = 0.03;
  envTarget = 0;
  scoop = 0;
  /** seconds since the yelp began (−1 none) */
  yelpT = -1;
  yelpDepth = 0;
  pan = 0;
  gL = 1;
  gR = 1;
  phase = new Float64Array(MAX_FOLDS);
  period = new Float64Array(MAX_FOLDS).fill(1);
  amp = new Float64Array(MAX_FOLDS).fill(1);
  /** each pair's pulse shape for the cycle it is in (its open quotient, its closing), latched as the cycle begins:
   *  changed within a cycle, the pulse would jump */
  oq = new Float64Array(MAX_FOLDS).fill(0.6);
  sharp = new Float64Array(MAX_FOLDS).fill(0.7);
  detune = new Float64Array(MAX_FOLDS);
  drift = new Float64Array(MAX_FOLDS);
  driftTo = new Float64Array(MAX_FOLDS);
  vibPhase = 0;
  gPrev = 0;
  oPrev = 0;
  lp = 0;
  hp = 0;
  hpIn = 0;
  nl1 = 0;
  nl2 = 0;
  level = 0;
  /** the ear: the tube's mean square (smoothed, NaN before the first block) and the correction now (dB) */
  ms = NaN;
  earDb = 0;
  /** words: the onset's consonants (indices into PHONES), the last held to the note's end (a hum); the coda's */
  onset = new Int8Array(4);
  onsetN = 0;
  hold = false;
  coda = new Int8Array(4);
  codaN = 0;
  /** 0 the vowel, 1 the onset, 2 the coda, 3 the coda done (fading closed) */
  mode = 0;
  cur = 0;
  pt = 0;
  /** the note's own vowel (NaN: the choir's) */
  vowel = NaN;
  /** the folds sounding (0 … 1), the turbulence at the narrowing, a burst, the breath at the glottis: each and its
   *  target */
  voice = 1;
  voiceTo = 1;
  fric = 0;
  fricTo = 0;
  burst = 0;
  asp = 0;
  aspTo = 0;
  /** voiceless after a release (s left) */
  votT = 0;
  /** the narrowing: where, how far (≥ 50: none), the junction its turbulence enters at, and a burst's */
  place = 0;
  cArea = 99;
  turbAt = -1;
  burstAt = -1;
  velum = 0;
  velumTo = 0;
  /** the articulators kept quick this long yet (s): a consonant's release into its vowel */
  fast = 0;
  /** the turbulence's own noise (a high-pass's state, each singer of a section her own) */
  tbIn = new Float64Array(MAX_FOLDS);
  tb = new Float64Array(MAX_FOLDS);
  /** the turbulence low-passed (soft diction) */
  tl = new Float64Array(MAX_FOLDS);
  constructor(n: number, rate: number, seed: number) {
    this.tracts = [];
    this.own = [];
    for (let k = 0; k < MAX_FOLDS; k++) {
      this.tracts.push(new Tract(n, rate));
      // (a throat a few per cent wider or narrower along its length, smoothly: two slow waves, fixed for the singer;
      // the first singer is the section's own)
      const o = new Float64Array(n);
      let x = (seed * 9301 + k * 49297 + 233280) % 233280;
      const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280) * 2 - 1;
      const a1 = rnd(), a2 = rnd(), p1 = Math.PI * rnd(), p2 = Math.PI * rnd();
      for (let i = 0; i < n; i++) o[i] = k === 0 ? 0 : 0.6 * a1 * Math.cos((Math.PI * i) / n + p1) + 0.4 * a2 * Math.cos((3 * Math.PI * i) / n + p2);
      this.own.push(o);
    }
    this.tract = this.tracts[0];
    this.ownArea = new Float64Array(n);
    this.area = new Float64Array(n);
    this.target = new Float64Array(n);
  }
  /** every tube quiet */
  energy(): number {
    let e = 0;
    for (const t of this.tracts) e += t.energy();
    return e;
  }
}

export class ChoirCore implements InstrumentCore {
  readonly id = 'choir' as const;
  readonly fs: number;
  frame = 0;
  sustain = 0;
  soft = 0;
  maxVoices = 8;
  sympatheticAllowed = false;
  params: ChoirParams;
  private dry: boolean;
  private hum: Human;
  queue: { frame: number; ev: InstrumentEvent }[] = [];
  private voices: Singer[] = [];
  private steps = 2;
  private n = 40;
  private bend = 0;
  private mod = 0;
  private expr = 1;
  private exprTo = 1;
  private dyn = 0;
  private dynTo = 0;
  /** the voices slid off their notes (cents): where to, where now, and where at the block's start */
  private slideTo = 0;
  private slide = 0;
  private slide0 = 0;
  private eq = new BiquadChain();
  private room: Room;
  readonly limiter: Limiter;
  private pump = new Pump(64);
  private oL = new Float64Array(64);
  private oR = new Float64Array(64);
  private gain = 1;
  private tr = new Float32Array(TRACE);
  private trN = 0;
  /** the last 43 ms of the flow through the folds, for a drawing */
  private flowRing = new Float32Array(TRACE);
  private flowI = 0;
  private trVoice: Singer | null = null;
  private modeFreqs = new Float64Array(16);
  private shapeTmp: TractShape = { tongue: 0, constrict: 1, jaw: 3, lips: 2, round: 0 };
  private visArea = new Float32Array(64);
  /** the ear's correction last heard on each pitch (dB) */
  private learned = new Float64Array(128);
  /** the losses the lumped tube leaves out above a few kHz (the walls' and the air's grow with frequency: Flanagan
   *  1972 §3.4), one pole at 5 kHz on what each singer's lips radiate (before her ear hears it): without it the band 6–10 kHz stood 9 dB over the
   *  2.5–3.5 kHz of the singer's formant */
  private lpA = 1;
  /** the breath's band: its high-pass pole and its low-passes' coefficient */
  private nHp = 0.85;
  private nLp = 1;
  /** a section's singers' glottal flows this sample */
  private pK = new Float64Array(MAX_FOLDS);
  /** the next note's words, as the controllers bring them (the onset good for the notes begun on its frame) */
  private pOn = new Int8Array(4);
  private pOnN = 0;
  private pHold = false;
  private pOnFrame = -1;
  private pVowel = NaN;

  constructor(opts: { sampleRate: number; params?: Partial<ChoirParams>; dry?: boolean; player?: number }) {
    this.fs = opts.sampleRate;
    this.dry = !!opts.dry;
    this.params = { ...CHOIR_DEFAULTS, ...opts.params };
    this.hum = new Human(2389, opts.player);
    this.room = new Room(this.fs);
    this.limiter = new Limiter(this.fs);
    this.lpA = 1 - Math.exp((-2 * Math.PI * Math.min(5000, 0.4 * this.fs)) / this.fs);
    this.nHp = Math.exp((-2 * Math.PI * BREATH_HP) / this.fs);
    this.nLp = 1 - Math.exp((-2 * Math.PI * Math.min(BREATH_LP, 0.4 * this.fs)) / this.fs);
    this.build();
    this.voiced();
  }

  private get human(): number {
    return clamp(Number(this.params.human) || 0, 0, 1);
  }

  /** the tubes, for the size asked (allocates: `size` is not live) */
  private build(): void {
    const size = clamp(Number(this.params.size) || 1, 0.7, 1.3);
    const g = tractGrid(this.fs, 14.5 * size);
    this.steps = g.steps;
    this.n = g.n;
    this.voices = [];
    for (let i = 0; i < this.maxVoices; i++) {
      const v = new Singer(g.n, this.fs * g.steps, i + 1);
      // (the voices stand across the field in turn: 0, then right, left, further right …)
      const k = i === 0 ? 0 : ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) / Math.ceil((this.maxVoices - 1) / 2);
      v.pan = k;
      this.voices.push(v);
    }
    this.pans();
  }

  private pans(): void {
    const w = clamp(this.params.width, 0, 1);
    for (const v of this.voices) {
      const a = ((v.pan * w + 1) * Math.PI) / 4;
      v.gL = Math.cos(a) * Math.SQRT2;
      v.gR = Math.sin(a) * Math.SQRT2;
    }
  }

  private voiced(): void {
    this.eq.set([biquadHighpass(70, 0.7, this.fs), biquadLowpass(Math.min(toneHz(this.params.tone ?? 0.5), 0.45 * this.fs), 0.6, this.fs)]);
    this.room.configure(this.params.room, this.params.seat);
    this.gain = Math.pow(10, GAIN_DB / 20) * this.params.volume;
    this.pans();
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
    const H = this.human;
    const hum = this.hum;
    const m = clamp(midi, 24, 108);
    // the singer already on this pitch, else one silent, else the one let go longest ago, else the oldest
    let v = this.voices.find((x) => x.midi === m && (x.on || !x.idle)) ?? this.voices.find((x) => x.idle) ?? null;
    if (!v) {
      let best: Singer | null = null;
      for (const x of this.voices) if (!x.on && (!best || x.env < best.env)) best = x;
      v = best ?? this.voices.reduce((a, b) => (b.started < a.started ? b : a));
    }
    const fresh = v.idle || v.env < 0.05;
    v.midi = m;
    v.vel = clamp(velocity, 1, 127);
    v.on = true;
    v.held = false;
    v.idle = false;
    v.started = this.frame;
    v.envTarget = 1;
    // (a pressed, loud onset is quick: a glottal attack; a soft one breathes in)
    const eff = clamp(this.params.effort + 0.3 * (v.vel / 100 - 0.8), 0, 1);
    v.envTau = 0.012 + 0.05 * (1 - eff);
    v.scoop = -Math.max(0, this.params.scoop) * (fresh ? 1 : 0.5) * (1 + 0.3 * H * hum.near());
    v.yelpT = -1;
    const S = this.folds;
    for (let k = 0; k < MAX_FOLDS; k++) {
      // (the section's singers spread evenly about the pitch, each a little off where she means to be)
      v.detune[k] = S > 1 ? (k - (S - 1) / 2) * this.params.spread + 0.25 * this.params.spread * H * hum.near() : 0;
      if (fresh) {
        v.phase[k] = k / MAX_FOLDS + 0.13 * k;
        v.drift[k] = v.driftTo[k] = 0;
        v.period[k] = v.amp[k] = 1;
        v.oq[k] = 0.6;
        v.sharp[k] = 0.7;
      }
    }
    // the note's words
    v.vowel = this.pVowel;
    v.codaN = 0;
    v.votT = 0;
    v.burst = 0;
    if (this.pOnFrame === this.frame && this.pOnN > 0) {
      v.onset.set(this.pOn);
      v.onsetN = this.pOnN;
      v.hold = this.pHold;
      v.mode = 1;
      v.cur = 0;
      v.pt = 0;
      this.startPhone(v, v.onset[0]);
      if (fresh) {
        v.voice = v.voiceTo;
        v.velum = v.velumTo;
      }
    } else {
      v.onsetN = 0;
      v.hold = false;
      v.mode = 0;
      this.vowelOpen(v);
      if (fresh) {
        v.voice = 1;
        v.fric = v.asp = v.velum = 0;
      }
    }
    if (fresh) {
      v.earDb = this.learned[m];
      v.ms = NaN;
      for (const t of v.tracts) t.reset();
      v.oPrev = v.gPrev = v.hp = v.hpIn = v.nl1 = v.nl2 = v.lp = 0;
      v.gPrevK.fill(0);
      v.oPrevK.fill(0);
      v.lpK.fill(0);
      v.tl.fill(0);
      v.hpK.fill(0);
      v.hpInK.fill(0);
      v.nl1K.fill(0);
      v.nl2K.fill(0);
      v.vibPhase = 0;
      this.tubeShape(v, true);
    }
    this.trVoice = v;
    this.trN = 0;
  }

  private noteOff(midi: number): void {
    for (const v of this.voices) {
      if (!v.on || v.midi !== Math.round(midi)) continue;
      if (this.sustain >= 0.5) {
        v.held = true;
        continue;
      }
      this.release(v);
    }
  }

  private release(v: Singer): void {
    v.on = false;
    v.held = false;
    // words: the coda sung as the note ends; a hum ends where it is
    if (v.codaN > 0) {
      v.mode = 2;
      v.cur = 0;
      v.pt = 0;
      v.votT = 0;
      this.startPhone(v, v.coda[0]);
      v.envTarget = 1;
      return;
    }
    if (v.mode === 1 && v.hold) {
      v.mode = 3;
      v.envTarget = 0;
      v.envTau = 0.04;
      return;
    }
    const y = clamp(this.params.yelp, 0, 1);
    if (y > 0.01) {
      // the izvik: the voice flipped up and cut by the glottis
      v.yelpT = 0;
      v.yelpDepth = y * 700 * (1 + 0.15 * this.human * this.hum.near());
      v.envTarget = 1;
    } else {
      v.envTarget = 0;
      v.envTau = 0.07;
    }
  }

  /** the diction, 0 soft … 1 crisp, and a value between its soft and its crisp end */
  private get diction(): number {
    const d = Number(this.params.diction);
    return Number.isFinite(d) ? clamp(d, 0, 1) : 1;
  }
  private dict(gentle: number, crisp: number): number {
    return gentle + (crisp - gentle) * this.diction;
  }

  private get folds(): number {
    return clamp(Math.round(Number(this.params.singers) || 1), 1, MAX_FOLDS);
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
      case 'sustain':
        this.sustain = clamp(ev.value, 0, 1);
        if (this.sustain < 0.5) for (const v of this.voices) if (v.held) this.release(v);
        break;
      case 'bend':
        this.bend = clamp(ev.value, -24, 24);
        break;
      case 'control':
        if (ev.cc === 1) this.mod = ev.value < 0 ? 0 : clamp(ev.value, 0, 1);
        else if (ev.cc === 2 || ev.cc === 11) this.exprTo = ev.value < 0 ? 1 : 0.3 + 1.2 * clamp(ev.value, 0, 1);
        else if (ev.cc === CC_DYNAMICS) this.dynTo = clamp(ev.value, -64, 64);
        else if (ev.cc === CC_SLIDE) this.slideTo = clamp(ev.value, -2400, 2400);
        else if (ev.cc === CC_ONSET) this.onsetCC(ev.value);
        else if (ev.cc === CC_CODA) this.codaCC(ev.value);
        else if (ev.cc === CC_VOWEL) this.pVowel = ev.value < 0 ? NaN : clamp(ev.value, 0, 5);
        break;
      case 'allNotesOff':
        for (const v of this.voices) {
          v.on = v.held = false;
          v.yelpT = -1;
          v.envTarget = 0;
          v.envTau = 0.03;
          if (v.mode !== 0) v.mode = 3;
          v.codaN = 0;
        }
        break;
      default:
        break;
    }
  }

  setParams(p: Record<string, unknown>): void {
    const old = this.params;
    this.params = { ...old, ...(p as Partial<ChoirParams>) };
    // the vowel knob moved: the notes sounding follow it, a sung syllable's own vowel too (a call's е drawn out to
    // и); a note begun after it keeps its syllable's
    if (this.params.vowel !== old.vowel) for (const v of this.voices) if (v.on && v.mode === 0) v.vowel = NaN;
    if (this.params.size !== old.size) {
      this.build();
      this.queue.length = 0;
    }
    this.voiced();
  }

  /** the tube's target shape for the vowel and the note (a high note opens the jaw and the tongue: a singer tunes
   *  her first formant up to the pitch, Sundberg 1987 ch. 6), and the areas glided toward it */
  private tubeShape(v: Singer, snap: boolean, n = 0): void {
    const f0 = 440 * Math.pow(2, (v.midi - 69) / 12);
    const open = 1 + Math.max(0, (f0 - 420) / 500);
    shapeAt(CHOIR_SHAPES, Number.isNaN(v.vowel) ? this.params.vowel : v.vowel, this.shapeTmp);
    areaFunction(this.shapeTmp, this.params.twang, open, v.target);
    if (v.cArea < 50) constrict(v.target, v.place, v.cArea);
    const quick = v.mode !== 0 || v.fast > 0;
    const a = snap ? 1 : 1 - Math.exp(-n / (this.fs * (quick ? this.dict(SOFT.consTau, CONS_TAU) : ARTIC_TAU)));
    const A = v.area;
    const T = v.target;
    for (let i = 0; i < A.length; i++) A[i] += (T[i] - A[i]) * a;
    v.tract.setAreas(A);
    // the velum
    v.velum += (v.velumTo - v.velum) * (snap ? 1 : 1 - Math.exp(-n / (this.fs * this.dict(SOFT.consTau, CONS_TAU))));
    if (v.velum < 1e-3 && v.velumTo === 0) v.velum = 0;
    for (const t of v.tracts) t.setVelum(v.velum);
    const S = this.folds;
    if (S > 1) {
      const d = OWN * this.human;
      const B = v.ownArea;
      for (let k = 1; k < S; k++) {
        const o = v.own[k];
        for (let i = 0; i < A.length; i++) B[i] = A[i] * (1 + d * o[i]);
        v.tracts[k].setAreas(B);
      }
    }
  }

  /** a consonant begun: its targets */
  private startPhone(v: Singer, i: number): void {
    const p = PHONES[i];
    const n = v.area.length;
    v.place = p.place;
    v.cArea = p.place > 0 ? Math.max(p.area, this.dict(SOFT.leak, 0)) : 99;
    v.voiceTo = Math.max(p.voice, this.dict(SOFT.voice, 0));
    v.fricTo = p.fric;
    v.aspTo = p.asp;
    v.velumTo = p.velum;
    v.turbAt = p.place > 0 ? (p.place >= 0.95 ? n - 1 : Math.min(n - 1, Math.round((p.place + 0.045) * n))) : -1;
    v.fast = 0;
  }

  /** the tube opened onto the vowel */
  private vowelOpen(v: Singer): void {
    v.cArea = 99;
    v.voiceTo = 1;
    v.fricTo = 0;
    v.aspTo = 0;
    v.velumTo = 0;
  }

  /** the words' clock, a block on: a consonant's taps, its end and release, the next */
  private articulate(v: Singer, n: number): void {
    const dt = n / this.fs;
    if (v.fast > 0) v.fast -= dt;
    if (v.votT > 0) {
      v.votT -= dt;
      if (v.votT <= 0 && v.mode === 0) {
        v.voiceTo = 1;
        v.aspTo = 0;
      }
    }
    if (v.mode !== 1 && v.mode !== 2) return;
    const seq = v.mode === 1 ? v.onset : v.coda;
    const N = v.mode === 1 ? v.onsetN : v.codaN;
    const p = PHONES[seq[v.cur]];
    v.pt += dt;
    // (a trill: closed and open by turns, 15 ms each)
    if (p.taps) {
      const k = Math.floor(v.pt / 0.015);
      v.cArea = k < 2 * p.taps && k % 2 === 0 ? this.dict(SOFT.leak, 0) : 0.5;
    }
    const holdIt = v.mode === 1 && v.hold && v.cur === N - 1 && v.on;
    if (holdIt || v.pt < p.dur) return;
    if (p.burst > 0) {
      v.burst = p.burst;
      v.burstAt = v.turbAt;
    }
    v.cur++;
    v.pt = 0;
    if (v.cur < N) {
      this.startPhone(v, seq[v.cur]);
      return;
    }
    if (v.mode === 1) {
      v.mode = 0;
      this.vowelOpen(v);
      v.fast = 0.05;
      if (p.vot > 0) {
        v.voiceTo = this.dict(SOFT.voice, 0);
        v.aspTo = 0.5;
        v.votT = p.vot;
      }
    } else {
      // the coda done: the voice let go where the tube is
      v.mode = 3;
      v.fricTo = 0;
      v.aspTo = 0;
      v.envTarget = 0;
      v.envTau = 0.025;
    }
  }

  private onsetCC(value: number): void {
    const x = Math.round(value);
    if (this.pOnFrame !== this.frame) {
      this.pOnN = 0;
      this.pHold = false;
    }
    this.pOnFrame = this.frame;
    if (x <= 0) {
      this.pOnN = 0;
      return;
    }
    const held = x >= 64;
    const i = (held ? x - 64 : x) - 1;
    if (i < 0 || i >= PHONES.length || this.pOnN >= 4) return;
    this.pOn[this.pOnN++] = i;
    if (held) this.pHold = true;
  }

  private codaCC(value: number): void {
    const x = Math.round(value);
    for (const v of this.voices) {
      if (!v.on) continue;
      if (x <= 0) v.codaN = 0;
      else if (x - 1 < PHONES.length && v.codaN < 4) v.coda[v.codaN++] = x - 1;
    }
  }

  sounding(): number[] {
    const out: number[] = [];
    for (const v of this.voices) if (!v.idle && (v.on || v.held || v.env > 0.1)) out.push(v.midi);
    return out;
  }

  allSoundOff(): void {
    this.queue.length = 0;
    this.slide = this.slide0 = this.slideTo = 0;
    for (const v of this.voices) {
      v.on = v.held = false;
      v.idle = true;
      v.env = v.envTarget = 0;
      v.midi = -1;
      v.yelpT = -1;
      v.mode = 0;
      v.onsetN = v.codaN = 0;
      v.votT = v.burst = v.fric = v.fricTo = v.asp = v.aspTo = v.velum = v.velumTo = 0;
      v.voice = v.voiceTo = 1;
      v.cArea = 99;
      for (const t of v.tracts) t.reset();
      v.oPrev = v.gPrev = v.hp = v.hpIn = v.nl1 = v.nl2 = v.lp = v.level = 0;
      v.gPrevK.fill(0);
      v.oPrevK.fill(0);
      v.lpK.fill(0);
      v.tl.fill(0);
    }
    this.room.reset();
    this.eq.reset();
    this.limiter.reset();
  }

  get activeVoiceCount(): number {
    let k = 0;
    for (const v of this.voices) if (!v.idle) k++;
    return k;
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
    const P = this.params;
    const H = this.human;
    // the hand on the controllers, glided (a breath, not a fader)
    const gl = 1 - Math.exp(-n / (fs * DYN_TAU));
    this.expr += (this.exprTo - this.expr) * gl;
    this.dyn += (this.dynTo - this.dyn) * gl;
    // (the slide: a singer's glide, 25 ms; within the block a straight line to where it is at its end)
    this.slide0 = this.slide;
    this.slide += (this.slideTo - this.slide) * (1 - Math.exp(-n / (fs * 0.025)));
    if (Math.abs(this.slide - this.slideTo) < 0.01) this.slide = this.slideTo;
    for (const v of this.voices) if (!v.idle) this.sing(v, n, P, H);
    this.frame += n;
    this.eq.process(oL, oR, n);
    if (!this.dry) {
      this.room.process(oL, oR, n, 1, P.room * 0.8);
      this.limiter.process(oL, oR, n);
    }
  }

  /** one singer for n samples, added into the output */
  private sing(v: Singer, n: number, P: ChoirParams, H: number): void {
    const fs = this.fs;
    const hum = this.hum;
    const steps = this.steps;
    const tract = v.tract;
    this.articulate(v, n);
    this.tubeShape(v, false, n);
    const S = this.folds;
    const vel = clamp(v.vel + this.dyn, 1, 127);
    // the effort: the knob, the note's strength and the breath behind it
    const eff = clamp(P.effort + 0.3 * (vel / 100 - 0.8) + 0.2 * (this.expr - 1), 0, 1);
    let oq = clamp(0.62 - 0.36 * (eff - 0.5), 0.3, 0.9);
    let sharp = clamp(0.25 + 0.7 * eff, 0, 1);
    const skew = 0.62;
    // (the lips' derivative lifts a higher note 6 dB an octave; a singer's high notes are louder, but by about
    // half that: the flow is taken down 3 dB an octave from A3)
    const asked = Math.pow(vel / 127, 1.4) * this.expr;
    const level0 = asked * Math.pow(2, -(v.midi - 57) / 24);
    const ear = Math.pow(10, v.earDb / 20);
    const level = level0 * ear;
    const breath = clamp(P.breath, 0, 1);
    const jitter = 0.004 * H;
    const shimmer = 0.03 * H;
    const vibC = Math.max(0, P.vibrato) + 35 * this.mod;
    const vibW = (2 * Math.PI * Math.max(0.1, P.vibRate)) / fs;
    // the slow wander: a new place every ~0.3 s for each pair of folds, glided to (1/f-like at a phrase's scale)
    const wanderC = 7 * H;
    const dGlide = 1 - Math.exp(-n / (fs * 0.25));
    for (let k = 0; k < S; k++) {
      if (hum.even() > 1 - (2 * n) / (fs * 0.3)) v.driftTo[k] = wanderC * hum.near() * 0.5;
      v.drift[k] += (v.driftTo[k] - v.drift[k]) * dGlide;
    }
    const scoopFall = Math.exp(-1 / (fs * 0.05));
    const envA = 1 - Math.exp(-1 / (fs * v.envTau));
    const base = 440 * Math.pow(2, (v.midi - 69 + this.bend) / 12) / fs;
    const slideA = this.slide0;
    const slideD = (this.slide - this.slide0) / n;
    const gL = v.gL * this.gain;
    const gR = v.gR * this.gain;
    const norm = 1 / Math.sqrt(S);
    // (a section: each singer's place, spread about the note's)
    if (S > 1) {
      const w = clamp(P.width, 0, 1);
      for (let k = 0; k < S; k++) {
        const p = clamp(v.pan * w + SECTION_SPREAD * w * ((2 * k) / (S - 1) - 1), -1, 1);
        const a = ((p + 1) * Math.PI) / 4;
        v.gLK[k] = Math.cos(a) * Math.SQRT2 * this.gain;
        v.gRK[k] = Math.sin(a) * Math.SQRT2 * this.gain;
      }
    }
    const lpA = this.lpA;
    const nHp = this.nHp;
    const nLp = this.nLp;
    const bAmt = breath * BREATH_GAIN;
    // words: the folds, the turbulence and the breath glided each sample; none, and nothing here is drawn or changed
    const aV = 1 - Math.exp(-1 / (fs * this.dict(SOFT.voiceTau, VOICE_TAU)));
    const burstFall = Math.exp(-1 / (fs * this.dict(SOFT.burstTau, BURST_TAU)));
    const fricG = FRIC_GAIN * this.dict(SOFT.fric, 1);
    const burstG = BURST_GAIN * this.dict(SOFT.burst, 1);
    // (the turbulence's band: at 1 the white noise as it was, below it a pole rising from SOFT.turbHz)
    const dict = this.diction;
    const tLp = dict >= 1 ? 1 : 1 - Math.exp((-2 * Math.PI * Math.min(0.45 * fs, SOFT.turbHz * Math.pow(2, 4 * dict))) / fs);
    const words = v.mode !== 0 || v.votT > 0 || v.voice < 1 || v.fric > 1e-5 || v.asp > 1e-5 || v.burst > 1e-5;
    const tHp = this.nHp;
    const trace = this.trVoice === v;
    let pk = 0;
    let ss = 0;
    const oq0 = oq;
    const sharp0 = sharp;
    for (let t = 0; t < n; t++) {
      oq = oq0;
      sharp = sharp0;
      // the yelp: the pitch thrown up, the folds flipped thin (a longer open phase), then the glottis shuts
      let yc = 0;
      let amp = 1;
      if (v.yelpT >= 0) {
        const T = v.yelpT;
        yc = v.yelpDepth * (1 - Math.exp(-T / 0.035));
        if (T > 0.075) {
          v.envTarget = 0;
          v.envTau = 0.012;
        }
        const flip = Math.min(1, T / 0.04);
        oq = Math.min(0.9, oq0 + 0.25 * flip);
        sharp = sharp0 * (1 - 0.6 * flip);
        v.yelpT += 1 / fs;
        if (T > 0.2) v.yelpT = -1;
      }
      v.env += (v.envTarget - v.env) * envA;
      amp = v.env * level;
      let voice = 1;
      let tAt = -1;
      let tAmp = 0;
      let asp = 0;
      if (words) {
        v.voice += (v.voiceTo - v.voice) * aV;
        v.fric += (v.fricTo - v.fric) * aV;
        v.asp += (v.aspTo - v.asp) * aV;
        v.burst *= burstFall;
        voice = v.voice;
        asp = ASP_GAIN * v.asp;
        if (v.fric > 1e-5) {
          tAt = v.turbAt;
          tAmp = fricG * v.fric + burstG * v.burst;
        } else if (v.burst > 1e-5) {
          tAt = v.burstAt;
          tAmp = burstG * v.burst;
        }
        if (tAt < 0) tAmp = 0;
      }
      // (the flip is to a lighter voice: its level falls as it rises, 12 dB over a fifth, past the lips' lift and
      // the longer open phase, which alone put the yelps of three voices 3–4 dB over the notes they end)
      if (yc > 0) amp *= Math.pow(2, -yc / 350);
      v.scoop *= scoopFall;
      v.vibPhase += vibW;
      if (v.vibPhase > 2 * Math.PI) v.vibPhase -= 2 * Math.PI;
      const cents = v.scoop + yc + vibC * Math.sin(v.vibPhase) + slideA + slideD * t;
      // the folds: each pair its pulse
      let flow = 0;
      let yS = 0;
      let yL = 0;
      let yR = 0;
      for (let k = 0; k < S; k++) {
        const inc = (base * Math.pow(2, (cents + v.detune[k] + v.drift[k]) / 1200)) / v.period[k];
        let ph = v.phase[k] + (inc > 0.45 ? 0.45 : inc);
        if (ph >= 1) {
          ph -= 1;
          // a new cycle: its length and strength a little off the last (jitter, shimmer)
          v.period[k] = clamp(1 + jitter * hum.near(), 0.9, 1.1);
          v.amp[k] = Math.max(0.5, 1 + shimmer * hum.near());
          v.oq[k] = oq;
          v.sharp[k] = sharp;
        }
        v.phase[k] = ph;
        const oqk = v.oq[k];
        if (ph < oqk) {
          const x = ph / oqk;
          let p: number;
          if (x < skew) p = 0.5 - 0.5 * Math.cos((Math.PI * x) / skew);
          else {
            const u = (x - skew) / (1 - skew);
            const soft = 0.5 + 0.5 * Math.cos(Math.PI * u);
            const hard = Math.cos(0.5 * Math.PI * u);
            p = soft + (hard - soft) * v.sharp[k];
          }
          flow += p * v.amp[k];
          if (S > 1) this.pK[k] = p * v.amp[k];
        } else if (S > 1) this.pK[k] = 0;
      }
      flow *= norm;
      if (S > 1) {
        // a section: each singer through her own tube, her breath her own
        for (let k = 0; k < S; k++) {
          const fk = this.pK[k];
          const wk = hum.even();
          const hk = wk - v.hpInK[k] + nHp * v.hpK[k];
          v.hpInK[k] = wk;
          v.hpK[k] = hk;
          v.nl1K[k] += (hk - v.nl1K[k]) * nLp;
          v.nl2K[k] += (v.nl1K[k] - v.nl2K[k]) * nLp;
          const fv = fk * voice;
          const gk = amp * norm * (fv + (bAmt * (0.15 + fv) * 0.5 + asp) * v.nl2K[k]);
          const rgk = 0.78 - 0.3 * (fk > 1 ? 1 : fk);
          const tk = v.tracts[k];
          if (tAmp > 0) {
            const wt = hum.even();
            const ht = wt - v.tbIn[k] + tHp * v.tb[k];
            v.tbIn[k] = wt;
            v.tb[k] = ht;
            const lt = tLp === 1 ? ht : (v.tl[k] += (ht - v.tl[k]) * tLp);
            tk.turbAt = tAt;
            tk.turb = (amp * norm * tAmp * lt) / steps;
          } else tk.turbAt = -1;
          let ok = 0;
          const gpk = v.gPrevK[k];
          for (let s2 = 1; s2 <= steps; s2++) ok += tk.step(gpk + ((gk - gpk) * s2) / steps, rgk);
          v.gPrevK[k] = gk;
          ok /= steps;
          const lk = v.lpK[k] + (ok - v.oPrevK[k] - v.lpK[k]) * lpA;
          v.lpK[k] = lk;
          v.oPrevK[k] = ok;
          yS += lk;
          yL += lk * v.gLK[k];
          yR += lk * v.gRK[k];
        }
        this.oL[t] += yL;
        this.oR[t] += yR;
        const ay = yS < 0 ? -yS : yS;
        if (ay > pk) pk = ay;
        ss += yS * yS;
        if (trace) {
        if (this.trN < TRACE) this.tr[this.trN++] = flow * amp;
        this.flowRing[this.flowI] = flow * amp;
        this.flowI = (this.flowI + 1) & (TRACE - 1);
      }
        continue;
      }
      // breath: noise in the flow, most while the folds are apart, in the turbulence's band
      const w = hum.even();
      const hz = w - v.hpIn + nHp * v.hp;
      v.hpIn = w;
      v.hp = hz;
      v.nl1 += (hz - v.nl1) * nLp;
      v.nl2 += (v.nl1 - v.nl2) * nLp;
      const fv = flow * voice;
      const g = amp * (fv + (bAmt * (0.15 + fv) * 0.5 + asp) * v.nl2);
      const rg = 0.78 - 0.3 * (flow > 1 ? 1 : flow);
      if (tAmp > 0) {
        const wt = hum.even();
        const ht = wt - v.tbIn[0] + tHp * v.tb[0];
        v.tbIn[0] = wt;
        v.tb[0] = ht;
        const lt = tLp === 1 ? ht : (v.tl[0] += (ht - v.tl[0]) * tLp);
        tract.turbAt = tAt;
        tract.turb = (amp * tAmp * lt) / steps;
      } else tract.turbAt = -1;
      // the tube: `steps` steps a sample, the flow between this sample's and the last's
      let o = 0;
      const gp = v.gPrev;
      for (let s = 1; s <= steps; s++) o += tract.step(gp + ((g - gp) * s) / steps, rg);
      v.gPrev = g;
      o /= steps;
      // the lips radiate the derivative
      // (and lose what the tube's walls take above a few kHz: lpA)
      v.lp += (o - v.oPrev - v.lp) * lpA;
      v.oPrev = o;
      const y = v.lp;
      this.oL[t] += y * gL;
      this.oR[t] += y * gR;
      const a = y < 0 ? -y : y;
      if (a > pk) pk = a;
      ss += y * y;
      if (trace) {
        if (this.trN < TRACE) this.tr[this.trN++] = flow * amp;
        this.flowRing[this.flowI] = flow * amp;
        this.flowI = (this.flowI + 1) & (TRACE - 1);
      }
    }
    v.level = Math.max(pk * this.gain, v.level * Math.exp(-n / fs / 0.05));
    // the ear, while the note is sung (not as it begins or ends): the level heard, the correction's share undone
    if (v.on && v.env > 0.6 && v.yelpT < 0 && v.mode === 0 && v.votT <= 0) {
      const l2 = asked * asked * v.env * v.env;
      const msN = ss / n / (l2 * ear * ear || 1);
      const a = 1 - Math.exp(-n / (fs * EAR_TAU));
      v.ms = Number.isNaN(v.ms) ? msN : v.ms + (msN - v.ms) * a;
      // (what she means: the reference, 3 dB louder an octave up)
      const want = clamp(EAR_SHARE * (EAR_REF_DB + (v.midi - 57) / 4 - 10 * Math.log10(v.ms + 1e-30)), -15, 12);
      v.earDb += (want - v.earDb) * a;
      this.learned[v.midi] = v.earDb;
    }
    if (!v.on && !v.held && v.yelpT < 0 && v.env < 1e-4 && v.energy() < 1e-14) {
      v.idle = true;
      v.env = 0;
      v.level = 0;
      v.midi = -1;
    }
  }

  keySummary(): KeySummary[] {
    const out: KeySummary[] = [];
    for (let m = CHOIR_LO; m <= CHOIR_HI; m++) out.push({ midi: m, f1: 440 * Math.pow(2, (m - 69) / 12), B: 0, nStrings: 1, lengthM: 0.145 * this.params.size, hasDamper: false, preparation: null });
    return out;
  }

  private flowNow(midi: number): Float32Array {
    const n = Math.min(TRACE, Math.round((3.2 * this.fs) / (440 * Math.pow(2, (midi - 69) / 12))));
    return Float32Array.from({ length: n }, (_, i) => this.flowRing[(this.flowI - n + i + TRACE) & (TRACE - 1)]);
  }
  getVisual(): object {
    // the tube of the singer last begun (its areas), and every singer's pitch and level
    const v = this.trVoice && !this.trVoice.idle ? this.trVoice : (this.voices.find((x) => !x.idle) ?? null);
    const nA = Math.min(this.visArea.length, this.n);
    if (v) for (let i = 0; i < nA; i++) this.visArea[i] = v.area[i];
    const excite: ExciteTrace = {
      title: 'Glottal flow',
      unit: '',
      rate: this.fs,
      trace: this.tr.slice(0, Math.max(16, Math.min(this.trN, TRACE))),
      caption: 'The air the folds let through, cycle by cycle, since the last note began.',
      meta: `vowel ${this.params.vowel.toFixed(2)} · twang ${this.params.twang.toFixed(2)} · ${this.folds} singer${this.folds > 1 ? 's' : ''} a note`,
    };
    return {
      frame: this.frame,
      voices: this.activeVoiceCount,
      sympathetic: 0,
      focus: null,
      strike: null,
      excite,
      modes: this.modeFreqs,
      choir: {
        area: this.visArea.slice(0, nA),
        singers: this.voices.filter((x) => !x.idle).map((x) => ({ midi: x.midi, level: x.level, on: x.on })),
      },
      voice: v ? { midi: v.midi, on: v.on, level: v.level, f: 440 * Math.pow(2, (v.midi - 69) / 12), size: this.params.size, rate: this.fs, flow: this.flowNow(v.midi) } : null,
      sustain: this.sustain,
      soft: 0,
      gainReduction: this.dry ? 1 : this.limiter.reduction,
    };
  }
}
