// Bodies: whose throat it is. A body is numbers only (how long and heavy the folds are, how long the neck and the mouth,
// what else is in there), so a creature is made by changing a person, and every number can move while the voice sounds.
//
// The mouth is @dzhambore/voice's (anatomy.ts: a jaw, a tongue, lips and a larynx, after Chimera), its neck and its mouth
// stretched each by its own measure.

import { COLLAR, resonances, Throat } from '@dzhambore/voice/cores/anatomy';
import type { FoldAnatomy } from './folds.ts';

export interface Body {
  folds: FoldAnatomy;
  /** the throat (folds to soft palate), the mouth (to the lips) and their width, against a man's */
  neck: number;
  mouth: number;
  girth: number;
  /** the tube just over the folds (cm²): narrow, it rings */
  collar: number;
  /** a sac at the side of the throat, as many apes and frogs have: its neck (cm², cm) and its room (cm³); room 0: none */
  sac: { neck: number; long: number; room: number };
  /** a gap behind the folds that never shuts (cm²), and how much the soft palate always hangs open (0 … 1) */
  chink: number;
  nose: number;
  /** the false folds: how heavy against a man's */
  false: number;
}

export const MAN: Body = {
  folds: { length: 1.6, thick: 0.3, mucosa: 0.2, ligament: 0.2, muscle: 0.4, mass: 1, stiff: 1, uneven: 0 },
  neck: 1, mouth: 1, girth: 1, collar: 0.5, sac: { neck: 0.5, long: 1, room: 0 }, chink: 0.004, nose: 0, false: 1,
};
/** (a woman's neck is shorter against a man's than her mouth is: Fitch & Giedd 1999) */
export const WOMAN: Body = {
  folds: { length: 1, thick: 0.2, mucosa: 0.15, ligament: 0.15, muscle: 0.3, mass: 1, stiff: 1, uneven: 0 },
  neck: 0.78, mouth: 0.9, girth: 0.88, collar: 0.4, sac: { neck: 0.4, long: 1, room: 0 }, chink: 0.006, nose: 0, false: 0.6,
};
/** the drowned girl: small thin folds that never quite shut, a long swan's neck, water's room at its side */
export const RUSALKA: Body = {
  folds: { length: 0.76, thick: 0.17, mucosa: 0.14, ligament: 0.14, muscle: 0.24, mass: 0.9, stiff: 1, uneven: 0 },
  neck: 1.12, mouth: 0.74, girth: 0.8, collar: 0.5, sac: { neck: 0.3, long: 1.5, room: 0 }, chink: 0.012, nose: 0.2, false: 0.5,
};
/** the hag behind the stove: a head like a hen's, dry folds that do not match */
export const KIKIMORA: Body = {
  folds: { length: 0.72, thick: 0.17, mucosa: 0.1, ligament: 0.14, muscle: 0.26, mass: 1.1, stiff: 1.15, uneven: 0.035 },
  neck: 0.55, mouth: 0.72, girth: 0.68, collar: 0.16, sac: { neck: 0.3, long: 1, room: 0 }, chink: 0.004, nose: 0.4, false: 0.6,
};
/** the master of the forest: folds twice a man's, a trunk for a neck, a hollow in it, the false folds never far away */
export const LESHY: Body = {
  folds: { length: 2.7, thick: 0.5, mucosa: 0.32, ligament: 0.3, muscle: 0.7, mass: 1.1, stiff: 0.9, uneven: 0.015 },
  neck: 1.6, mouth: 1.3, girth: 1.65, collar: 1, sac: { neck: 0.4, long: 2, room: 0 }, chink: 0.01, nose: 0.1, false: 3,
};

/** the parts of the mouth for u o a ъ e i (anatomy.ts's order), each found by a search for its first three resonances in a man's
 *  throat: 300 720 2250, 450 820 2400, 680 1130 2450, 480 1300 2400, 500 1750 2450, 280 2150 2900 Hz */
export const VOWELS: readonly (readonly number[])[] = [
  [2.19, 1.26, 6.26, 0.58, 0.12, -0.2, 0.23, -0.15, 0.1],
  [1.42, 1.31, 6.2, -0.02, 0.33, 0.33, 0.32, -0.15, -0.2],
  [1.36, 1.52, 6.11, 0.2, 1.49, -0.1, 0.51, -0.15, 0.13],
  [0.72, 2.35, 6.57, -0.44, 0.4, 0.02, 0.17, -0.15, 0.07],
  [0.82, 2.95, 7.1, -0.17, 1.43, -0.01, 0.71, -0.15, -0.07],
  [0.65, 3.89, 7.65, -0.99, 0.97, -0.03, 0.62, -0.15, -0.29],
];
/** the parts between two of a list's places */
export function between(list: readonly (readonly number[])[], at: number, to: { [i: number]: number }): void {
  const x = Math.min(list.length - 1, Math.max(0, at)), i = Math.min(list.length - 2, Math.floor(x));
  for (let j = 0; j < list[i].length; j++) to[j] = list[i][j] + (x - i) * (list[i + 1][j] - list[i][j]);
}

const FINE = 0.25;
/** the throat's tube as this body has it */
export class Tube {
  readonly throat = new Throat();
  private readonly fine = new Float64Array(120);
  length = 17;
  velumAt = 9;
  shape(parts: ArrayLike<number>): void {
    this.throat.shape(parts);
  }
  measure(b: Body): void {
    const { velumAt: v, length: l } = this.throat;
    this.velumAt = v * b.neck;
    this.length = this.velumAt + (l - v) * b.mouth;
  }
  /** the areas of n sections dx long, the collar `collar` cm² */
  fill(out: Float64Array, dx: number, n: number, b: Body, collar: number): void {
    const { throat: t, fine } = this, g = b.girth * b.girth, last = Math.min(fine.length, Math.ceil(t.length / FINE)) - 1;
    t.sections(fine.subarray(0, last + 1), FINE, 1, collar / g, COLLAR);
    const v = this.velumAt;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * dx, y = (x < v ? x / b.neck : v / b.neck + (x - v) / b.mouth) / FINE - 0.5;
      const j = Math.min(last - 1, Math.max(0, Math.floor(y))), u = Math.min(1, Math.max(0, y - j));
      out[i] = g * (fine[j] + u * (fine[j + 1] - fine[j]));
    }
  }
}

/** The way of the overtone singer's mouth: from a dark /u/ to a tight /i/ with the lips near shut, the first resonance
 *  held down under the harmonics that make the melody and the second climbing through them. It stands out best from
 *  about 1200 Hz up; darker, more open mouths ring louder lower down but carry four or five harmonics at once */
const WAY: readonly (readonly number[])[] = [
  [1.2, 1.2, 6.1, 0.4, 0.14, 0.6, 0.1, -0.15, -0.2],
  [0.9, 2.2, 6.6, 0, 0.2, 0.7, 0.1, -0.15, -0.2],
  [0.7, 3.1, 7.15, -0.5, 0.26, 0.6, 0.1, -0.15, -0.2],
  [0.6, 3.9, 7.62, -0.95, 0.4, 0.2, 0.25, -0.15, -0.2],
];
const WAYS = 25;
/** where on it the second resonance is, for a body: log2 Hz at each step */
export function way(b: Body): Float64Array {
  const t = new Tube(), parts = new Float64Array(9), dx = 0.4, out = new Float64Array(WAYS);
  for (let i = 0; i < WAYS; i++) {
    between(WAY, (i / (WAYS - 1)) * (WAY.length - 1), parts);
    t.shape(parts);
    t.measure(b);
    const n = Math.floor(t.length / dx), a = new Float64Array(n);
    t.fill(a, dx, n, b, b.collar);
    out[i] = Math.log2(resonances(a, dx, t.length - n * dx, 2)[1] ?? 2000);
  }
  // (only ever upward, so that a pitch has one place)
  for (let i = 1; i < WAYS; i++) out[i] = Math.max(out[i], out[i - 1] + 1e-4);
  return out;
}
/** the parts that set the second resonance at log2 rate `f` */
export function tuned(w: Float64Array, f: number, to: { [i: number]: number }): void {
  let i = 0;
  while (i < WAYS - 2 && w[i + 1] < f) i++;
  between(WAY, ((i + Math.min(1, Math.max(0, (f - w[i]) / (w[i + 1] - w[i])))) / (WAYS - 1)) * (WAY.length - 1), to);
}
