// The singing voice's tube: a vocal tract as a chain of short cylinders (Kelly & Lochbaum, "Speech synthesis",
// Proc. 4th Int. Congr. Acoustics, 1962), a pressure wave scattering at each change of area, closed at the
// glottis by the folds and open at the lips. The same scheme as Thapen's Pink Trombone (MIT, 2017) and the
// teaching tracts after it: one section a step each way, two or more steps an output sample, so the tube is
// 14–17 cm long at any host rate.
//
// Its shape is a few articulators, not a table of areas (after Mermelstein 1973 and Maeda 1990, reduced to what
// a singer moves): the epilarynx over the folds (narrowed, it gives the tube its "twang", the bright cluster of
// the third to fifth formants that a belting singer and the Bulgarian women's choirs carry over everything:
// Titze, "Principles of Voice Production", 1994; Sundberg, "The Science of the Singing Voice", 1987, ch. 6), the
// pharynx behind the tongue, the tongue's constriction (where along the tube, how narrow), the jaw's opening of the
// mouth and the lips (their area and how far they are pushed forward). Each vowel is these five numbers, fitted so
// that the tube's own first three resonances stand at a vowel's measured formants (scripts/fit-choir.ts; the
// targets are Hillenbrand, Getty, Clark & Wheeler 1995's women, as the Chimera vocal synth tabulates them
// (jamesondh/chimera-vocal-synth, MIT), and its central vowel /ɤ/ (the Bulgarian ъ) scaled from its men's).
//
// Units: centimetres and seconds; c = 35 000 cm/s (warm, moist air, as Chimera and Flanagan take it).

export const C_AIR = 35000;

/** a vowel's articulators */
export interface TractShape {
  /** where the tongue's constriction is: 0 low in the pharynx (/ɑ/) … 1 under the hard palate (/i/) */
  tongue: number;
  /** its narrowest area (cm²) */
  constrict: number;
  /** the mouth's area behind the lips, opened by the jaw (cm²) */
  jaw: number;
  /** the lips' area (cm²) */
  lips: number;
  /** the lips pushed forward: 0 spread … 1 rounded and protruded (a longer lip tube) */
  round: number;
}

export const VOWELS = ['u', 'o', 'a', 'ɤ', 'e', 'i'] as const;
export type Vowel = (typeof VOWELS)[number];

/** the formant targets the shapes are fitted to (Hz, F1–F3): women, Hillenbrand et al. 1995 (hoed, hod, head,
 *  heed); /ɤ/ Chimera's men's ×(1.17, 1.20, 1.15), its own rule for women. /u/ is Bulgarian у, a back vowel with
 *  the lips rounded and pushed out (women's F1 about 400, F2 850–950 Hz), not American who'd (459 / 1105: fronted,
 *  heard as unrounded, an open-mouthed u) */
export const VOWEL_TARGETS: Record<Vowel, [number, number, number]> = {
  u: [410, 880, 2700],
  o: [555, 1035, 2828],
  a: [936, 1551, 2815],
  'ɤ': [538, 1500, 2818],
  e: [731, 2058, 2979],
  i: [437, 2761, 3372],
};

const smooth = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** the areas (cm²) of n equal sections, glottis to lips, for a shape, `twang` (0 … 1) and `open` (the jaw and the
 *  tongue opened for a high note, ≥ 1). Nothing is allocated. */
export function areaFunction(s: TractShape, twang: number, open: number, out: Float64Array): void {
  const n = out.length;
  const tw = Math.min(1, Math.max(0, twang));
  // the epilarynx: 0.55 cm² and 1.5 cm at rest; narrowed to under a third by the aryepiglottic sphincter and drawn
  // out to 3 cm (twang). So narrow against the pharynx it rings on its own, a quarter wave closed at the folds:
  // c / 4L ≈ 3 kHz, the singer's formant (Sundberg 1974, JASA 55: an epilarynx 2–3 cm long, a sixth of the
  // pharynx's area or less)
  const aE = 0.55 - 0.4 * tw;
  const eEnd = 0.1 + 0.1 * tw;
  // the pharynx: widened a little as the larynx drops in an open-throated, ringing tone
  const aP = 2.6 + 1.2 * tw;
  const jaw = s.jaw * open;
  const con = Math.min(jaw, s.constrict * open);
  const lips = s.lips * open;
  const c = 0.1 + 0.78 * s.tongue;
  const w = 0.2;
  const lip0 = 1 - 0.07 - 0.07 * s.round;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    // the tube without the tongue: epilarynx → pharynx → the mouth
    let a = aE + (aP - aE) * smooth(eEnd - 0.02, eEnd + 0.03, x);
    a += (jaw - aP) * smooth(0.45, 0.62, x);
    // the tongue: a raised cosine of its width, down to `con` at its middle
    const d = Math.abs(x - c);
    if (d < w && x > 0.14) {
      const b = 0.5 + 0.5 * Math.cos((Math.PI * d) / w);
      a = a + (Math.min(a, con) - a) * b;
    }
    // the lips
    if (x > lip0) a = a + (lips - a) * smooth(lip0, lip0 + 0.03, x);
    out[i] = Math.max(0.05, a);
  }
}

/** a shape between the vowels: `v` along VOWELS (0 /u/ … 5 /i/), interpolated */
export function shapeAt(shapes: Record<Vowel, TractShape>, v: number, out: TractShape): TractShape {
  const x = Math.min(VOWELS.length - 1, Math.max(0, v));
  const i = Math.min(VOWELS.length - 2, Math.floor(x));
  const t = x - i;
  const A = shapes[VOWELS[i]];
  const B = shapes[VOWELS[i + 1]];
  out.tongue = A.tongue + (B.tongue - A.tongue) * t;
  // (areas interpolated geometrically: a constriction opens as the ear hears it)
  out.constrict = A.constrict * Math.pow(B.constrict / A.constrict, t);
  out.jaw = A.jaw * Math.pow(B.jaw / A.jaw, t);
  out.lips = A.lips * Math.pow(B.lips / A.lips, t);
  out.round = A.round + (B.round - A.round) * t;
  return out;
}

/** sections and steps a sample for a tube `lengthCm` long at the host's rate: at least 2 steps (the tube's own
 *  rate near 88–96 kHz), sections the length / (c / step rate) */
export function tractGrid(fs: number, lengthCm: number): { steps: number; n: number } {
  const steps = Math.max(2, Math.round(92000 / fs));
  const n = Math.max(8, Math.round((lengthCm * steps * fs) / C_AIR));
  return { steps, n };
}

/** the velum's place along the tube (glottis 0 … lips 1): the nasopharynx, some 6–7 cm above the folds of a
 *  14.5 cm tract (Fant 1960; Pink Trombone's nose leaves its tract a little under halfway) */
const VELUM_AT = 0.45;
/** the nose's length against the tract's (about 11 cm from the velum to the nostrils: Dang, Honda & Suzuki 1994) */
const NOSE_LEN = 0.75;

/** The tube, its waves going right (to the lips) and left, and the nose branching from it at the velum (its port
 *  shut for a vowel: then the nose is not run at all, and the tube is as it was without one). A turbulence can be put
 *  in at any junction (a fricative's noise at its narrowing, a stop's burst: what is in front of it shapes it, as a
 *  mouth does). Allocated once; nothing allocated after. */
export class Tract {
  readonly n: number;
  private R: Float64Array;
  private L: Float64Array;
  private jR: Float64Array;
  private jL: Float64Array;
  private k: Float64Array;
  private a: Float64Array;
  /** the nose: its sections, its junctions' reflections, its waves */
  private readonly m: number;
  private readonly vAt: number;
  private NR: Float64Array;
  private NL: Float64Array;
  private nJR: Float64Array;
  private nJL: Float64Array;
  private nk: Float64Array;
  private nA: Float64Array;
  private noseOn = false;
  private nFade: number;
  /** the velum's port (cm²): 0 shut */
  velum = 0;
  /** the junction a turbulence is put in at (−1 none), and its value this step */
  turbAt = -1;
  turb = 0;
  /** losses a step (the walls and the air's viscosity, lumped as in Pink Trombone: 0.999 at 96 kHz) */
  fade: number;
  /** the lips' reflection (an open end, a little of the wave radiated) */
  lipRefl = -0.85;

  constructor(n: number, stepRate: number) {
    this.n = n;
    this.R = new Float64Array(n);
    this.L = new Float64Array(n);
    this.jR = new Float64Array(n + 1);
    this.jL = new Float64Array(n + 1);
    this.k = new Float64Array(n + 1);
    this.a = new Float64Array(n).fill(1);
    this.fade = Math.pow(0.999, 96000 / stepRate);
    // the nose: from the port, widening to the nasal cavity (2–3 cm²) and narrowing to the nostrils (Pink
    // Trombone's profile, its diameters squared); its walls take more than the mouth's
    const m = Math.max(4, Math.round(n * NOSE_LEN));
    this.m = m;
    this.vAt = Math.max(2, Math.min(n - 2, Math.round(n * VELUM_AT)));
    this.NR = new Float64Array(m);
    this.NL = new Float64Array(m);
    this.nJR = new Float64Array(m + 1);
    this.nJL = new Float64Array(m + 1);
    this.nk = new Float64Array(m + 1);
    this.nA = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      const d = (2 * i) / m;
      const dia = Math.min(1.9, d < 1 ? 0.4 + 1.6 * d : 0.5 + 1.5 * (2 - d));
      this.nA[i] = dia * dia;
    }
    for (let i = 1; i < m; i++) this.nk[i] = (this.nA[i - 1] - this.nA[i]) / (this.nA[i - 1] + this.nA[i]);
    this.nFade = Math.pow(this.fade, 3);
  }

  /** the velum's port (cm²): opened, the nose is run from the next step; shut, it is let ring out and dropped */
  setVelum(area: number): void {
    this.velum = area > 1e-4 ? area : 0;
    if (this.velum > 0) this.noseOn = true;
  }

  /** each junction's reflection from the sections' areas */
  setAreas(a: Float64Array): void {
    const k = this.k;
    for (let i = 1; i < this.n; i++) {
      const s = a[i - 1] + a[i];
      k[i] = s > 0 ? (a[i - 1] - a[i]) / s : 0;
    }
    this.a.set(a.subarray(0, this.n));
  }

  /** one step: `gin` the flow the glottis puts in, `rg` its reflection; returns the wave at the lips */
  step(gin: number, rg: number): number {
    const n = this.n;
    const R = this.R;
    const L = this.L;
    const jR = this.jR;
    const jL = this.jL;
    const k = this.k;
    jR[0] = L[0] * rg + gin;
    jL[n] = R[n - 1] * this.lipRefl;
    for (let i = 1; i < n; i++) {
      const w = k[i] * (R[i - 1] + L[i]);
      jR[i] = R[i - 1] - w;
      jL[i] = L[i] + w;
    }
    let out = 0;
    if (this.noseOn) out = this.nose();
    if (this.turbAt > 0) {
      // (half each way, as Pink Trombone puts its turbulence in)
      jR[this.turbAt] += 0.5 * this.turb;
      jL[this.turbAt] += 0.5 * this.turb;
    }
    const f = this.fade;
    for (let i = 0; i < n; i++) {
      R[i] = jR[i] * f;
      L[i] = jL[i + 1] * f;
    }
    return R[n - 1] + out;
  }

  /** the velum's junction, three ways (the pharynx, the mouth, the nose: Pink Trombone's), and one step of the
   *  nose; returns what leaves the nostrils */
  private nose(): number {
    const j = this.vAt;
    const R = this.R;
    const L = this.L;
    const NR = this.NR;
    const NL = this.NL;
    const an = this.velum;
    if (an > 0) {
      const al = this.a[j - 1];
      const ar = this.a[j];
      const sum = al + ar + an;
      const rl = (2 * al - sum) / sum;
      const rr = (2 * ar - sum) / sum;
      const rn = (2 * an - sum) / sum;
      this.jL[j] = rl * R[j - 1] + (1 + rl) * (NL[0] + L[j]);
      this.jR[j] = rr * L[j] + (1 + rr) * (R[j - 1] + NL[0]);
      this.nJR[0] = rn * NL[0] + (1 + rn) * (L[j] + R[j - 1]);
    } else this.nJR[0] = -NL[0];
    const m = this.m;
    const nk = this.nk;
    const nJR = this.nJR;
    const nJL = this.nJL;
    nJL[m] = NR[m - 1] * this.lipRefl;
    for (let i = 1; i < m; i++) {
      const w = nk[i] * (NR[i - 1] + NL[i]);
      nJR[i] = NR[i - 1] - w;
      nJL[i] = NL[i] + w;
    }
    const f = this.nFade;
    let e = 0;
    for (let i = 0; i < m; i++) {
      NR[i] = nJR[i] * f;
      NL[i] = nJL[i + 1] * f;
      e += NR[i] * NR[i] + NL[i] * NL[i];
    }
    // (shut and quiet: dropped, the tube as it was without a nose)
    if (an === 0 && e < 1e-20) {
      this.noseOn = false;
      NR.fill(0);
      NL.fill(0);
    }
    return NR[m - 1];
  }

  /** the energy in the tube (silence when it is near zero) */
  energy(): number {
    let e = 0;
    for (let i = 0; i < this.n; i++) e += this.R[i] * this.R[i] + this.L[i] * this.L[i];
    if (this.noseOn) for (let i = 0; i < this.m; i++) e += this.NR[i] * this.NR[i] + this.NL[i] * this.NL[i];
    return e;
  }

  reset(): void {
    this.R.fill(0);
    this.L.fill(0);
    this.jR.fill(0);
    this.jL.fill(0);
    this.NR.fill(0);
    this.NL.fill(0);
    this.noseOn = false;
    this.velum = 0;
    this.turbAt = -1;
    this.turb = 0;
  }
}

/** the tube's resonances for a shape (Hz, the first `count` over 150 Hz): its response to an impulse at the
 *  glottis (closed: rg 0.97), windowed, read on a 6 Hz grid with each peak placed by a parabola. For fitting and tests
 *  (allocates). */
export function formantsOf(s: TractShape, opts: { twang?: number; open?: number; lengthCm?: number; fs?: number; count?: number } = {}): number[] {
  const fs = opts.fs ?? 48000;
  const { steps, n } = tractGrid(fs, opts.lengthCm ?? 14.5);
  const rate = fs * steps;
  const t = new Tract(n, rate);
  const a = new Float64Array(n);
  areaFunction(s, opts.twang ?? 0, opts.open ?? 1, a);
  t.setAreas(a);
  const N = 4000;
  const y = new Float64Array(N);
  // (a half-Hann window: the tube still rings after N steps, and cut off square its spectrum would ripple every
  // rate/N Hz, each ripple a false peak)
  for (let i = 0; i < N; i++) y[i] = t.step(i === 0 ? 1 : 0, 0.97) * (0.5 + 0.5 * Math.cos((Math.PI * i) / N));
  const df = 6;
  const fmax = 5000;
  const mag: number[] = [];
  for (let f = 0; f <= fmax; f += df) {
    // (Goertzel: the power at f)
    const c2 = 2 * Math.cos((2 * Math.PI * f) / rate);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < N; i++) {
      const s0 = y[i] + c2 * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    mag.push(Math.log(s1 * s1 + s2 * s2 - c2 * s1 * s2 + 1e-30));
  }
  const out: number[] = [];
  for (let i = 1; i < mag.length - 1 && out.length < (opts.count ?? 3); i++) {
    if (i * df > 150 && mag[i] > mag[i - 1] && mag[i] >= mag[i + 1]) {
      // (the peak between grid points: a parabola through the three)
      const den = mag[i - 1] - 2 * mag[i] + mag[i + 1];
      const d = den !== 0 ? (0.5 * (mag[i - 1] - mag[i + 1])) / den : 0;
      out.push((i + d) * df);
    }
  }
  return out;
}
