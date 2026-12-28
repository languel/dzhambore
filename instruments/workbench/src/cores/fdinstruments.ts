// The instruments of the grid string (fdstring.ts) as data: four written out, and the rest as recipes, the
// same form the page's builder edits. Tunings are the common ones; lengths, tensions and above all the
// bodies are set by hand, sketches of each instrument's character and not measurements of one.

import type { BodyModeSpec, StringInstrumentSpec, StringSpec } from './fdstring.ts';
import { mulberry32 } from '@dzhambore/engine/dsp/util';

/** modes scattered above the named ones, where a real body's are too many to name */
function dense(lo: number, hi: number, n: number, q: number, g: number, seed: number): BodyModeSpec[] {
  const r = mulberry32(seed);
  return Array.from({ length: n }, (_, i) => ({ f: lo * (hi / lo) ** ((i + r()) / n), q: q * (0.7 + 0.6 * r()), g: g * (0.4 + 1.2 * r()) * (r() < 0.5 ? -1 : 1) }));
}
const modes = (list: [number, number, number][]): BodyModeSpec[] => list.map(([f, q, g]) => ({ f, q, g }));

/** a violin body's signature modes (A0, CBR, B1−, B1+) and the bridge hill near 2.5 kHz */
const VIOLIN_BODY: BodyModeSpec[] = [...modes([[275, 20, 1.1], [405, 30, 0.35], [465, 35, 1], [550, 35, 0.9], [2400, 4, 1.4]]), ...dense(650, 7000, 28, 28, 0.55, 7)];
const scaled = (m: BodyModeSpec[], k: number): BodyModeSpec[] => m.map((x) => ({ ...x, f: x.f * k }));
/** a round stretched skin: its modes stand at the zeros of Bessel's functions over the first */
const skin = (f: number): BodyModeSpec[] => [1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.16, 3.5, 3.6, 4.06, 4.15, 4.6].map((r, i) => ({ f: f * r, q: 14, g: (i % 2 ? -1 : 1) / (1 + 0.18 * i) }));

export const BODIES: Record<string, { body: BodyModeSpec[]; hp: number }> = {
  violin: { body: VIOLIN_BODY, hp: 190 },
  cello: { body: scaled(VIOLIN_BODY, 0.38), hp: 75 },
  'small box': { body: [...modes([[520, 9, 1.2], [980, 12, 1.3], [1650, 8, 1]]), ...dense(2200, 6000, 14, 20, 0.35, 11)], hp: 260 },
  'long box': { body: [...modes([[180, 18, 1], [390, 25, 0.8]]), ...dense(600, 5000, 22, 30, 0.45, 3)], hp: 90 },
  'snake skin': { body: [...skin(480), ...dense(2000, 6500, 10, 18, 0.25, 5)], hp: 300 },
  'hide on a box': { body: [...skin(190), ...modes([[320, 25, 0.8], [640, 25, 0.6]]), ...dense(900, 5000, 18, 30, 0.35, 9)], hp: 110 },
  gourd: { body: [...modes([[112, 12, 1.2], [205, 20, 0.8], [330, 25, 0.7]]), ...dense(500, 6000, 34, 45, 0.55, 13)], hp: 80 },
  'long soundboard': { body: [...modes([[95, 18, 0.8], [160, 22, 1], [255, 25, 0.8]]), ...dense(350, 6000, 34, 35, 0.45, 17)], hp: 60 },
  'stage chamber': { body: [...modes([[58, 10, 1.1], [92, 12, 1], [139, 14, 0.9], [211, 18, 0.8]]), ...dense(260, 4000, 40, 28, 0.5, 19)], hp: 40 },
};

export type Material = 'gut' | 'steel' | 'silk' | 'brass, along its length' | 'steel, along its length';
export type Excitation = 'bow' | 'pluck' | 'glove';

export interface Recipe {
  name: string;
  /** open notes, low to high, as MIDI or names ("C4 G4") */
  tuning: string;
  material: Material;
  play: Excitation;
  /** m (across-ways strings; along-ways strings are as long as their pitch needs) */
  length: number;
  /** N, of the first string */
  tension: number;
  /** how long it rings, 1 as a violin's */
  sustain: number;
  /** a flat, curved bridge the string slaps against (the sitar's jawari), 0 none … 1 */
  buzz: number;
  /** strings never touched, ringing from the bridge: their tuning */
  sympathetic: string;
  body: string;
  /** loudness, 1 as set (quiet ones are raised) */
  gain?: number;
}

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "C#4", "Bb2" or a MIDI number; what is neither is left out */
export function parseTuning(text: string): number[] {
  return text
    .trim()
    .split(/[\s,]+/)
    .map((w) => {
      const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(w);
      return m ? 12 * (Number(m[3]) + 1) + NAMES[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : Number(w || NaN);
    })
    .filter((n) => n >= 24 && n <= 100)
    .slice(0, 16);
}

/** stiffness (inharmonicity B), and along-ways: the wave's speed (m/s) and a wire's mass (kg/m) */
const MATERIALS: Record<Material, { B: number; c?: number; mass?: number }> = {
  gut: { B: 6e-5 },
  steel: { B: 1.5e-4 },
  silk: { B: 2e-5 },
  'brass, along its length': { B: 0, c: 3480, mass: 0.0054 },
  'steel, along its length': { B: 0, c: 5100, mass: 0.004 },
};

export function fromRecipe(r: Recipe): StringInstrumentSpec {
  const m = MATERIALS[r.material] ?? MATERIALS.gut;
  const along = m.c !== undefined;
  let notes = parseTuning(r.tuning);
  if (!notes.length) notes = [48];
  const f = (n: number) => 440 * 2 ** ((n - 69) / 12);
  const length = Math.min(3, Math.max(0.1, r.length));
  const make = (open: number, sym: boolean): StringSpec => {
    if (along) return { open, T: m.mass! * m.c! * m.c!, B: 0, L: m.c! / (2 * f(open)), mass: m.mass, sym };
    // (thicker for the low ones, thinner for the high: tension a little up with pitch)
    return { open, T: Math.max(5, r.tension * 2 ** ((open - notes[0]) / 48) * (sym ? 0.3 : 1)), B: m.B, sym };
  };
  const body = BODIES[r.body] ?? BODIES.violin;
  const strings = [...notes.map((n) => make(n, false)), ...parseTuning(r.sympathetic).map((n) => make(n, true))];
  const L = along ? Math.max(...strings.map((s) => s.L!)) : length;
  return {
    name: r.name,
    L,
    strings,
    body: body.body,
    hp: body.hp,
    gain: (along ? 0.012 : 0.9) * (r.gain ?? 1),
    along,
    play: r.play,
    buzz: Math.min(1, Math.max(0, r.buzz)),
    sig0: 2.6 / Math.max(0.1, r.sustain),
    sig1: along ? 0.05 : 7e-4 * (r.material === 'silk' ? 1.8 : r.material === 'steel' ? 0.6 : 1),
  };
}

const recipe = (name: string, tuning: string, material: Material, play: Excitation, length: number, tension: number, sustain: number, body: string, more: Partial<Recipe> = {}): Recipe => ({ name, tuning, material, play, length, tension, sustain, body, buzz: 0, sympathetic: '', ...more });

export const RECIPES: Record<string, Recipe> = {
  erhu: recipe('Erhu (China)', 'D4 A4', 'steel', 'bow', 0.38, 45, 1, 'snake skin', { gain: 3 }),
  morinkhuur: recipe('Morin khuur (Mongolia)', 'F3 Bb3', 'silk', 'bow', 0.58, 70, 1.2, 'hide on a box'),
  sarangi: recipe('Sarangi (India)', 'C3 G3 C4', 'gut', 'bow', 0.4, 60, 1, 'hide on a box', { sympathetic: 'C4 D4 E4 F4 G4 A4 B4 C5 D5', gain: 2.2 }),
  sitar: recipe('Sitar (India)', 'C3 G3 C4 F4', 'steel', 'pluck', 0.88, 55, 2.5, 'gourd', { buzz: 0.75, sympathetic: 'C4 D4 E4 F4 G4 A4 B4 C5', gain: 4 }),
  guqin: recipe('Guqin (China)', 'C2 D2 F2 G2 A2 C3 D3', 'silk', 'pluck', 1.1, 60, 2, 'long soundboard', { gain: 4 }),
  koto: recipe('Koto (Japan)', 'D3 G3 A3 Bb3 D4 Eb4 G4 A4 Bb4 D5 Eb5 G5 A5', 'silk', 'pluck', 0.9, 45, 1.5, 'long soundboard', { gain: 3 }),
  earthharp: recipe('Earth harp', 'C2 G2 C3 D3 E3 G3 A3 C4', 'brass, along its length', 'glove', 1, 0, 6, 'stage chamber'),
  treeharp: recipe('Tree harp', 'D2 A2 D3 F3 A3 D4', 'steel, along its length', 'glove', 1, 0, 9, 'long soundboard'),
};

export const STRING_INSTRUMENTS: Record<string, StringInstrumentSpec> = {
  violin: { name: 'Violin', L: 0.328, strings: [{ open: 55, T: 45, B: 9e-5 }, { open: 62, T: 48, B: 7e-5 }, { open: 69, T: 55, B: 4e-5 }, { open: 76, T: 76, B: 3e-5 }], ...BODIES.violin, gain: 1 },
  cello: { name: 'Cello', L: 0.69, strings: [{ open: 36, T: 135, B: 1.2e-4 }, { open: 43, T: 130, B: 9e-5 }, { open: 50, T: 135, B: 6e-5 }, { open: 57, T: 170, B: 4e-5 }], ...BODIES.cello, gain: 0.6 },
  fiddle2: { name: 'Two-string fiddle', L: 0.4, strings: [{ open: 62, T: 45, B: 6e-5 }, { open: 69, T: 55, B: 4e-5 }], ...BODIES['small box'], gain: 0.9 },
  monochord: { name: 'Monochord', L: 0.65, strings: [{ open: 48, T: 80, B: 5e-5 }], ...BODIES['long box'], gain: 0.8 },
  ...Object.fromEntries(Object.entries(RECIPES).map(([id, r]) => [id, fromRecipe(r)])),
};
