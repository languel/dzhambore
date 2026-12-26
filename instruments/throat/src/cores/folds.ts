// A pair of folds: tissue that air sets beating. Each side is a body with a cover of two masses on it (Story & Titze,
// "Voice simulation with a body-cover model of the vocal folds", JASA 97, 1995), and what the masses and springs are
// follows from the muscles (Titze & Story, "Rules for controlling low-dimensional vocal fold models with muscle
// activation", JASA 112, 2002): the cricothyroid stretches the folds, the thyroarytenoid shortens and thickens them and
// stiffens their body, the lateral cricoarytenoid brings them together. So a pitch is nowhere set: it is what a length,
// a tension and a breath make. Centimetres, grams, seconds, dynes.

/** a pair's anatomy: what a creature may have otherwise */
export interface FoldAnatomy {
  /** length and thickness at rest (cm) */
  length: number;
  thick: number;
  /** depth of the mucosa, the ligament and the muscle (cm) */
  mucosa: number;
  ligament: number;
  muscle: number;
  /** the tissue's weight against ours, and its stiffness */
  mass: number;
  stiff: number;
  /** how unlike the two sides are: the left's springs against the right's (0 alike) */
  uneven: number;
}

const RHO_T = 1.04;
/** the most a muscle pulls by itself (dyn/cm²). Titze & Story have 1.05e6; with that a contracted body is a wall, and the
 *  chest voice wants more breath than a singer has. This much lets it beat at 5 … 10 cmH2O, as people do */
const ACTIVE = 2.2e5;
const pos = (x: number): number => (x > 0 ? x : 0);
/** a tissue's stress when stretched by e (dyn/cm²): a line, and past e2 an exponential */
const stress = (e: number, e1: number, e2: number, s0: number, s2: number, c: number): number => {
  let s = e > e1 ? (-s0 / e1) * (e - e1) : 0;
  if (e > e2) s += s2 * (Math.exp(c * (e - e2)) - 1 - c * (e - e2));
  return s;
};

export class Folds {
  /** the pair's length, thickness and where the cover's two masses meet, now */
  L = 1;
  T = 0.3;
  z = 0.15;
  /** rest half-gaps at the lower and the upper mass */
  g1 = 0.02;
  g2 = 0.02;
  m1 = 0.01;
  m2 = 0.01;
  mb = 0.05;
  k1 = 1;
  k2 = 1;
  kc = 1;
  kb = 1;
  /** damping ratios (lower, upper, body) */
  z1 = 0.06;
  z2 = 0.2;
  zb = 0.06;
  uneven = 0;
  // (left, right) × (lower, upper, body)
  readonly x = new Float64Array(6);
  readonly v = new Float64Array(6);
  /** the openings (cm²) */
  a1 = 0;
  a2 = 0;

  /** the muscles, 0 … 1 each: cricothyroid, thyroarytenoid, adduction */
  muscles(b: FoldAnatomy, ct: number, ta: number, lc: number): void {
    const e = Math.max(-0.35, 0.2 * (3 * ct - ta) - 0.2 * lc);
    const L = (this.L = b.length * (1 + e));
    const T = (this.T = b.thick / (1 + 0.8 * e));
    const z = (this.z = ((1 + ta) * T) / 3), r = z / T;
    const thin = 1 + 0.2 * e;
    const db = (ta * b.muscle + 0.5 * b.ligament) / thin, dc = (b.mucosa + 0.5 * b.ligament) / thin;
    const muc = stress(e, -0.5, -0.35, 5000, 300000, 4.4), lig = stress(e, -0.5, 0, 4000, 13930, 17);
    const mus = ACTIVE * ta * pos(1 - 1.07 * (e - 0.4) ** 2) + stress(e, -0.5, -0.05, 10000, 15000, 6.5);
    const sc = (b.mucosa * muc + 0.5 * b.ligament * lig) / (b.mucosa + 0.5 * b.ligament);
    const sb = (0.5 * b.ligament * lig + ta * b.muscle * mus) / (ta * b.muscle + 0.5 * b.ligament);
    const muC = 5000, muB = 6000, pp = Math.PI * Math.PI;
    this.m1 = RHO_T * b.mass * L * dc * z;
    this.m2 = RHO_T * b.mass * L * dc * (T - z);
    this.mb = RHO_T * b.mass * L * T * db;
    this.k1 = b.stiff * (2 * muC * ((L * T) / dc) * r + pp * sc * (dc / L) * z);
    this.k2 = b.stiff * (2 * muC * ((L * T) / dc) * (1 - r) + pp * sc * (dc / L) * (T - z));
    this.kb = b.stiff * (2 * muB * ((L * T) / db) + pp * sb * (db / L) * T);
    this.kc = b.stiff * pos(((0.5 * muC * L * dc) / T) / (1 / 3 - r * (1 - r)) - 2 * muC * ((L * T) / dc) * r * (1 - r));
    this.g2 = 0.25 * b.length * (1 - 2 * lc);
    this.g1 = this.g2 + T * (0.05 - 0.15 * e) * (1 - ta);
    this.uneven = b.uneven;
  }

  /** `p1`, `p2`: the air's pressure on the lower and the upper mass */
  step(dt: number, p1: number, p2: number): void {
    const { x, v, L, T, z } = this;
    const f1 = p1 * L * z, f2 = p2 * L * (T - z);
    let o1 = 0, o2 = 0;
    for (let s = 0; s < 6; s += 3) {
      const u = s ? 1 + this.uneven : 1 - this.uneven;
      const k1 = this.k1 * u, k2 = this.k2 * u, kb = this.kb * u;
      const h1 = this.g1 + x[s], h2 = this.g2 + x[s + 1];
      // (tissue against tissue: a spring three times as stiff over the overlap, and loss)
      const c1 = h1 < 0 ? -3 * k1 * h1 : 0, c2 = h2 < 0 ? -3 * k2 * h2 : 0;
      const r1 = 2 * (this.z1 + (h1 < 0 ? 1 : 0)) * Math.sqrt(k1 * this.m1), r2 = 2 * (this.z2 + (h2 < 0 ? 1 : 0)) * Math.sqrt(k2 * this.m2);
      const s1 = k1 * (x[s] - x[s + 2]) + r1 * (v[s] - v[s + 2]), s2 = k2 * (x[s + 1] - x[s + 2]) + r2 * (v[s + 1] - v[s + 2]);
      const sc = this.kc * (x[s] - x[s + 1]);
      v[s] += (dt * (f1 + c1 - s1 - sc)) / this.m1;
      v[s + 1] += (dt * (f2 + c2 - s2 + sc)) / this.m2;
      v[s + 2] += (dt * (s1 + s2 - kb * x[s + 2] - 2 * this.zb * Math.sqrt(kb * this.mb) * v[s + 2])) / this.mb;
      x[s] += dt * v[s];
      x[s + 1] += dt * v[s + 1];
      x[s + 2] += dt * v[s + 2];
      o1 += pos(this.g1 + x[s]);
      o2 += pos(this.g2 + x[s + 1]);
    }
    this.a1 = L * o1;
    this.a2 = L * o2;
  }
  still(): void {
    this.x.fill(0);
    this.v.fill(0);
    this.a1 = this.a2 = 0;
  }
}

/** The rate (Hz) the pair would swing at in still air: the lowest mode of the cover's two masses on their body. Air and
 *  the knock of side on side put the voice about four semitones over it, in every body tried (singer.ts) */
export function atRest(f: Folds): number {
  const { k1, k2, kc, kb, m1, m2, mb } = f;
  // (how many modes lie under w²: the negative pivots of K − w²M)
  const under = (w: number): boolean => {
    const a = k1 + kc - w * m1, b = k2 + kc - w * m2 - (kc * kc) / a, e = -k2 - (kc * k1) / a;
    return a < 0 || b < 0 || kb + k1 + k2 - w * mb - (k1 * k1) / a - (e * e) / b < 0;
  };
  let lo = 0, hi = Math.min((k1 + k2) / (m1 + m2), kb / mb);
  while (!under(hi)) hi *= 2;
  for (let i = 0; i < 16; i++) {
    const m = (lo + hi) / 2;
    if (under(m)) hi = m;
    else lo = m;
  }
  return Math.sqrt(hi) / (2 * Math.PI);
}
