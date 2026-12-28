// The struck instruments as data: recipes, the same form the page's builder edits. Each comes to a row of
// objects (bars, heads, sheets or courses of strings), each with its shape (struckmodes.ts), weight and
// ring. Tunings are common ones or plain ones; weights, rings, loads and resonators are set by hand,
// sketches of each instrument's character and not measurements of one.

import { barShape, stringShape, surfaceShape, tunedArch, type Shape, type SurfaceSpec } from './struckmodes.ts';
import { parseTuning } from './fdinstruments.ts';
import type { Outline } from './bodymodes.ts';

export type StruckObject = 'bar' | 'membrane' | 'plate' | 'string';

/** what strikes it: weight (kg), how long it stays on a hard thing at 1 m/s (s), and the felt's or
 *  flesh's exponent (F = K·δ^α) */
export const MALLETS = {
  'soft yarn': { mass: 0.04, contact: 0.004, alpha: 2.6 },
  rubber: { mass: 0.035, contact: 0.0016, alpha: 2.3 },
  hard: { mass: 0.028, contact: 0.0005, alpha: 1.8 },
  stick: { mass: 0.05, contact: 0.0009, alpha: 2 },
  'felt beater': { mass: 0.14, contact: 0.008, alpha: 2.5 },
  hand: { mass: 0.16, contact: 0.006, alpha: 2 },
  finger: { mass: 0.018, contact: 0.0018, alpha: 2 },
  'wooden hammer': { mass: 0.004, contact: 0.0004, alpha: 2.2 },
  'felt hammer': { mass: 0.006, contact: 0.0018, alpha: 2.8 },
} as const;
export type Mallet = keyof typeof MALLETS;

/** how it loses energy: σ = s0 + s1·(f/1 kHz)^p, s⁻¹ */
export const MATERIALS = {
  rosewood: { s0: 2.6, s1: 5, p: 1.6 },
  'soft wood': { s0: 6, s1: 9, p: 1.5 },
  aluminium: { s0: 0.45, s1: 0.5, p: 1.4 },
  bronze: { s0: 0.4, s1: 0.2, p: 1.3 },
  steel: { s0: 0.8, s1: 0.45, p: 1.3 },
  'animal skin': { s0: 5, s1: 7, p: 1.1 },
  'plastic head': { s0: 3, s1: 3.5, p: 1.1 },
  'steel wire': { s0: 0.7, s1: 0.7, p: 1.5 },
  'brass wire': { s0: 0.9, s1: 1.2, p: 1.5 },
} as const;
export type Material = keyof typeof MATERIALS;

export const SHAPES: Record<StruckObject, string[]> = {
  bar: ['plain', 'tuned 1:4:10', 'tuned 1:3:6', 'tongue'],
  membrane: ['even', 'loaded', 'kettle', 'square frame'],
  plate: ['square', 'disc', 'cymbal', 'gong', 'clamped disc', 'bell plate'],
  string: ['single', 'pairs', 'courses of three'],
};

export type Resonator = 'none' | 'tubes' | 'gourd' | 'shell' | 'soundboard';

export interface StruckRecipe {
  name: string;
  object: StruckObject;
  /** one object to a note, low to high ("C3 D3" or MIDI) */
  tuning: string;
  material: Material;
  mallet: Mallet;
  shape: string;
  /** how long it rings, 1 as the material has it */
  sustain: number;
  resonator: Resonator;
  /** loose things that rattle against it (snares, a buzzing skin, shells), 0 none … 1 */
  buzz: number;
  /** how many semitones a hard stroke is off before it settles (a stretched head, a gong); may be below 0 */
  glide: number;
  /** the resonator's fans turning, Hz (the vibraphone's) */
  motor: number;
}

export interface PieceSpec {
  name: string;
  /** the note it is named by, MIDI */
  note: number;
  shape: Shape;
  /** which of its modes sounds that note */
  principal: number;
  /** each mode's frequency, Hz, and loss, s⁻¹ */
  f: Float64Array;
  sig: Float64Array;
  /** which shape mode each is (strings in unison repeat them) */
  mode: Int32Array;
  /** kg */
  mass: number;
  /** a tube under it tuned to the note, how much of it is heard */
  tube: number;
}

export interface StruckSpec {
  name: string;
  object: StruckObject;
  mallet: Mallet;
  pieces: PieceSpec[];
  resonator: Resonator;
  buzz: number;
  glide: number;
  motor: number;
  /** the arch cut in the bars, for pictures */
  arch?: { depth: number; width: number };
  /** an outline drawn for it */
  outline?: Outline;
}

export const hzOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (midi: number) => NOTE[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);

/** the air a head drags with it weighs more on long waves than short (ρ_air/k on each side), and pulls a
 *  kettledrum's overtones up towards a chord (Rossing 1982) */
const AIR = 1.2 * 1.9;

export interface Custom {
  /** a sheet or head of this outline instead of the recipe's */
  outline?: Outline;
}

/** `more`: notes to have beside the recipe's own (`extra` in what comes back) */
export function fromStruckRecipe(r: StruckRecipe, custom: Custom = {}, more: number[] = []): StruckSpec & { extra: PieceSpec[] } {
  let notes = parseTuning(r.tuning);
  if (!notes.length) notes = [60];
  if (r.object === 'membrane' || r.object === 'plate') notes = notes.slice(0, 6);
  const mat = MATERIALS[r.material] ?? MATERIALS.rosewood;
  const ring = Math.min(8, Math.max(0.1, r.sustain));

  let shape: Shape;
  let principal = 0;
  let arch: StruckSpec['arch'];
  if (r.object === 'bar') {
    const spec =
      r.shape === 'tongue' ? { ends: 'clamped' as const, depth: 0, width: 0 } : r.shape === 'tuned 1:4:10' ? tunedArch([4, 10]) : r.shape === 'tuned 1:3:6' ? tunedArch([3, 6]) : { ends: 'free' as const, depth: 0, width: 0 };
    shape = barShape(spec, 8);
    arch = { depth: spec.depth, width: spec.width };
  } else if (r.object === 'string') {
    shape = stringShape(r.material === 'brass wire' ? 2e-4 : 3.5e-4, 28);
  } else {
    let s: SurfaceSpec;
    if (r.object === 'membrane') {
      s = { kind: 'membrane', outline: r.shape === 'square frame' ? 'square' : 'disc' };
      // (the tabla's black patch: heavy enough and wide enough to bring the overtones near whole numbers)
      if (r.shape === 'loaded') s.load = { density: 11.6, radius: 0.45, taper: 5.6 };
      if (r.shape === 'kettle') principal = 1;
    } else {
      s = { kind: 'plate', outline: r.shape === 'square' || r.shape === 'bell plate' ? 'square' : 'disc', edge: r.shape === 'clamped disc' ? 'clamped' : 'free' };
      if (r.shape === 'cymbal') s.held = true;
      if (r.shape === 'gong') Object.assign(s, { boss: 2.6 });
      if (r.shape === 'bell plate') s.outline = [[-0.32, 0], [0.32, 0], [0.32, 1], [-0.32, 1]];
    }
    if (custom.outline) s.outline = custom.outline;
    shape = surfaceShape(s, r.object === 'plate' ? 90 : 70);
    // a gong speaks by its boss: the lowest mode that moves much air is its note
    if (r.shape === 'gong') principal = loudest(shape, 12);
  }

  const unison = r.object !== 'string' ? [0] : r.shape === 'courses of three' ? [-2.2, 0, 2.6] : r.shape === 'pairs' ? [-1.6, 1.8] : [0];
  const piece = (note: number): PieceSpec => {
    const f0 = hzOf(note);
    // smaller things sound higher and weigh less
    const size = (261.6 / f0) ** 0.5;
    const radius = 0.2 * size;
    const air = (m: number) => (r.shape === 'kettle' ? 1 / Math.sqrt(1 + AIR / Math.max(1, shape.wave[m]) / (0.26 / (2 * radius))) : 1);
    const ref = shape.freq[principal] * air(principal);
    const f: number[] = [];
    const mode: number[] = [];
    for (const cents of unison)
      for (let m = 0; m < shape.freq.length; m++) {
        const hz = (f0 * (shape.freq[m] * air(m))) / ref * 2 ** (cents / 1200);
        // (a string's waves above this are too faint to pay for)
        if (hz < 20 || hz > (r.object === 'string' ? 9000 : 15000)) continue;
        f.push(hz);
        mode.push(m);
      }
    const mass = r.object === 'bar' ? 0.3 * size : r.object === 'string' ? 0.004 * size : r.object === 'membrane' ? 0.16 * size * size : 2.2 * size * size;
    return {
      name: noteName(note),
      note,
      shape,
      principal,
      f: Float64Array.from(f),
      sig: Float64Array.from(f, (hz) => (mat.s0 + mat.s1 * (hz / 1000) ** mat.p) / ring),
      mode: Int32Array.from(mode),
      mass: r.object === 'string' ? mass * unison.length : mass,
      tube: r.resonator === 'tubes' ? 1 : 0,
    };
  };
  return { name: r.name, object: r.object, mallet: r.mallet, pieces: notes.map(piece), extra: more.filter((n) => !notes.includes(n)).map(piece), resonator: r.resonator, buzz: Math.min(1, Math.max(0, r.buzz)), glide: Math.min(4, Math.max(-4, r.glide)), motor: Math.min(12, Math.max(0, r.motor)), arch, outline: custom.outline };
}

/** how far a mode moves air as a whole: the mean of its shape */
export function volume(shape: Shape, m: number): number {
  let s = 0;
  for (let c = 0; c < shape.share.length; c++) s += shape.share[c] * shape.phi[m][c];
  return s;
}
function loudest(shape: Shape, among: number): number {
  let best = 0;
  for (let m = 1; m < Math.min(among, shape.freq.length); m++) if (Math.abs(volume(shape, m)) > Math.abs(volume(shape, best))) best = m;
  return best;
}

const recipe = (name: string, object: StruckObject, tuning: string, material: Material, mallet: Mallet, shape: string, more: Partial<StruckRecipe> = {}): StruckRecipe => ({ name, object, tuning, material, mallet, shape, sustain: 1, resonator: 'none', buzz: 0, glide: 0, motor: 0, ...more });

export const STRUCK_RECIPES: Record<string, StruckRecipe> = {
  // bars
  marimba: recipe('Marimba', 'bar', 'C3 D3 E3 G3 A3 C4 D4 E4 G4 A4 C5 D5 E5', 'rosewood', 'soft yarn', 'tuned 1:4:10', { resonator: 'tubes' }),
  xylophone: recipe('Xylophone', 'bar', 'C5 D5 E5 F5 G5 A5 B5 C6 D6 E6 F6 G6', 'rosewood', 'hard', 'tuned 1:3:6', { resonator: 'tubes' }),
  vibraphone: recipe('Vibraphone', 'bar', 'F3 G3 A3 C4 D4 E4 F4 G4 A4 C5 D5 E5', 'aluminium', 'rubber', 'tuned 1:4:10', { resonator: 'tubes', motor: 5, sustain: 1.6 }),
  balafon: recipe('Balafon (West Africa)', 'bar', 'F3 G3 A3 C4 D4 F4 G4 A4 C5 D5 F5', 'rosewood', 'rubber', 'tuned 1:3:6', { resonator: 'gourd', buzz: 0.6 }),
  saron: recipe('Saron (Java)', 'bar', 'D4 E4 F4 A4 B4 D5 E5', 'bronze', 'stick', 'plain', { sustain: 1.2 }),
  mbira: recipe('Mbira tongues (Zimbabwe)', 'bar', 'G3 A3 B3 C4 D4 E4 G4 A4 B4 D5', 'steel', 'finger', 'tongue', { resonator: 'gourd', buzz: 0.45 }),
  txalaparta: recipe('Txalaparta planks (Basque)', 'bar', 'D3 G3 C4 E4 A4', 'soft wood', 'stick', 'plain'),
  // membranes
  tabla: recipe('Tabla (India)', 'membrane', 'C3 C4', 'animal skin', 'finger', 'loaded', { resonator: 'shell', sustain: 2.2 }),
  timpani: recipe('Kettledrums', 'membrane', 'F2 A#2 C3 F3', 'plastic head', 'felt beater', 'kettle', { resonator: 'shell', sustain: 2.2, glide: 0.35 }),
  bendir: recipe('Bendir (North Africa)', 'membrane', 'D3', 'animal skin', 'hand', 'even', { buzz: 0.75, resonator: 'shell' }),
  tapan: recipe('Tapan (Balkans)', 'membrane', 'C2 G2', 'animal skin', 'felt beater', 'even', { resonator: 'shell', glide: 1.2 }),
  snare: recipe('Snare drum', 'membrane', 'G3', 'plastic head', 'stick', 'even', { buzz: 1, resonator: 'shell', glide: 0.6 }),
  darbuka: recipe('Darbuka (Middle East)', 'membrane', 'G3', 'plastic head', 'finger', 'even', { resonator: 'gourd', glide: 0.7 }),
  // plates
  gong: recipe('Gong ageng (Java)', 'plate', 'G1 C2', 'bronze', 'felt beater', 'gong', { sustain: 3, glide: -0.4 }),
  operagong: recipe('Opera gong (China)', 'plate', 'A3 D4', 'bronze', 'stick', 'clamped disc', { sustain: 1.5, glide: 2.5 }),
  cymbal: recipe('Cymbal', 'plate', 'C3', 'bronze', 'stick', 'cymbal', { sustain: 2 }),
  bellplate: recipe('Bell plates', 'plate', 'C4 E4 G4 C5', 'aluminium', 'rubber', 'bell plate', { sustain: 2 }),
  chladni: recipe('Chladni plate', 'plate', 'C3', 'steel', 'hard', 'square', { sustain: 2 }),
  // struck strings
  cimbalom: recipe('Cimbalom (Hungary, Balkans)', 'string', 'C3 D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 C5', 'steel wire', 'felt hammer', 'courses of three', { resonator: 'soundboard' }),
  santur: recipe('Santur (Iran)', 'string', 'E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 C5 D5 E5', 'brass wire', 'wooden hammer', 'courses of three', { resonator: 'soundboard', sustain: 1.4 }),
  dulcimer: recipe('Hammered dulcimer', 'string', 'D3 E3 F#3 G3 A3 B3 C#4 D4 E4 F#4 G4 A4 B4 D5', 'steel wire', 'wooden hammer', 'pairs', { resonator: 'soundboard' }),
  yangqin: recipe('Yangqin (China)', 'string', 'G3 A3 B3 D4 E4 G4 A4 B4 D5 E5 G5 A5', 'steel wire', 'rubber', 'pairs', { resonator: 'soundboard' }),
};
