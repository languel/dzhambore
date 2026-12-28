// The wind instruments as data: recipes, the same form the page's builder edits. Scales are common ones or
// plain ones; bores, holes, reeds and mouths are set by hand, sketches of each instrument's kind and not
// measurements of one. Each recipe is made into pipes by winddesign.ts.

import { WindInstrument, type Exciter, type Fingering, type PipeSpec, type WindSpec } from './fdwind.ts';
import { fingerings, hz, lengthFor, mend, midiOf, resonances, sound, tune } from './winddesign.ts';
import { parseTuning } from './fdinstruments.ts';

/** how the notes are got: holes in one tube, a tube to a note, the tube's own harmonics, or a slide */
export type Kind = 'holes' | 'pipes' | 'harmonics' | 'slide';
export type Bore = 'cylinder' | 'cone' | 'flare' | 'bell' | 'drawn';
export type Wall = 'wood' | 'metal' | 'bamboo' | 'horn';

export interface WindRecipe {
  name: string;
  exciter: Exciter;
  kind: Kind;
  bore: Bore;
  /** radius at the mouth and at the far end, mm */
  r0: number;
  r1: number;
  /** the lowest note ("D4" or MIDI) */
  note: string;
  /** semitones above it, fractions allowed ("0 2 3.5 5") */
  scale: string;
  /** finger hole radius, mm */
  hole: number;
  /** the second register: none, the octave or the twelfth */
  register: 'none' | 'octave' | 'twelfth';
  wall: Wall;
  /** pipes that sound all the while ("D3") */
  drones: string;
  /** a drawn bore: radii in mm from mouth to far end */
  radii?: number[];
}

const WALLS: Record<Wall, number> = { wood: 1, metal: 0.65, bamboo: 1.3, horn: 1.5 };

/** radius (m) along the bore, 41 steps */
export function boreRadii(r: WindRecipe): number[] {
  const r0 = Math.min(60, Math.max(1.5, r.r0)) / 1000;
  const r1 = Math.min(160, Math.max(1.5, r.r1)) / 1000;
  if (r.bore === 'drawn' && r.radii && r.radii.length > 1) return r.radii.map((x) => Math.min(160, Math.max(1.5, x)) / 1000);
  return Array.from({ length: 41 }, (_, i) => {
    const x = i / 40;
    if (r.bore === 'cylinder') return r0;
    if (r.bore === 'cone') return r0 + (r1 - r0) * x;
    // a flare widens ever faster; a bell is straight nearly to the end
    if (r.bore === 'flare') return r0 * (r1 / r0) ** (x ** 2.2);
    return r0 + (r1 - r0) * Math.max(0, (x - 0.82) / 0.18) ** 2;
  });
}

function blank(r: WindRecipe): PipeSpec {
  const radii = boreRadii(r);
  const cone = isCone(r, radii);
  const lips = r.exciter === 'lips';
  const double = r.exciter === 'double';
  const spec: PipeSpec = {
    exciter: r.exciter,
    length: 0.5,
    radii,
    holes: [],
    wall: WALLS[r.wall] ?? 1,
    volume: 0,
    // (a cone wants a wide reed blown gently, or it goes to its octave)
    reed: cone ? { pM: 3600, zeta: 1, hz: double ? 2000 : 1600, q: 1.2 } : { pM: double ? 7000 : 5200, zeta: double ? 0.35 : 0.45, hz: 2200, q: 1.2 },
    lips: { q: 7, pM: 3000 },
    jet: { ratio: 0.4, r: Math.max(0.003, Math.min(0.006, radii[0] * 0.55)), pressure: 600 },
    notes: [{ midi: 60, holes: [] }],
  };
  if (lips) spec.volume = 3e-6;
  return spec;
}

const isCone = (r: WindRecipe, radii: number[]) => r.bore === 'cone' && radii[radii.length - 1] > radii[0] * 2.5;

/** a cone's mouth volume depends on its length: set it, then place what depends on it */
function withVolume(spec: PipeSpec, r: WindRecipe, length: number): PipeSpec {
  const a = spec.radii[0];
  const b = spec.radii[spec.radii.length - 1];
  if (!isCone(r, spec.radii)) return spec;
  const tip = (a * length) / (b - a);
  return { ...spec, volume: (Math.PI * a * a * tip) / 3 };
}

export function parseScale(text: string): number[] {
  const out = text
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter((x) => Number.isFinite(x) && x >= 0 && x <= 36);
  const sorted = [...new Set([0, ...out])].sort((a, b) => a - b);
  return sorted.slice(0, 12);
}

/** a lip-blown tube's own notes: where the lips must be set for each resonance, and what then sounds */
function harmonics(pipe: PipeSpec, lowest: number, count: number, slide = 0): Fingering[] {
  const all = resonances(pipe, [], lowest * 0.5, lowest * 14, count + 1, false, slide);
  const out: Fingering[] = [];
  for (const f of all) {
    if (out.length >= count) break;
    // (the lips are set under the resonance: try a few and keep what sounds nearest it)
    let best: { lip: number; got: number; off: number } | null = null;
    for (const share of [0.78, 0.68, 0.9]) {
      const [got, periodic] = sound({ ...pipe, notes: [{ midi: midiOf(f), holes: [], lip: f * share, slide }] }, 0, f, 0.4);
      const off = got && periodic > 0.8 ? Math.abs(Math.log2(got / f)) : 9;
      if (!best || off < best.off) best = { lip: f * share, got, off };
      if (off < 0.04) break;
    }
    if (best && best.off < 0.2) out.push({ midi: midiOf(best.got), holes: [], lip: best.lip, slide });
  }
  return out;
}

const kept = new Map<string, WindSpec>();

export function fromWindRecipe(r: WindRecipe): WindSpec {
  const key = JSON.stringify(r);
  const had = kept.get(key);
  if (had) return structuredClone(had);
  const base = parseTuning(r.note)[0] ?? 60;
  const scale = parseScale(r.scale);
  const midis = scale.map((s) => base + s);
  const make = blank({ ...r });
  make.volume = 0;
  if (r.exciter === 'lips') make.volume = 3e-6;
  const pipes: PipeSpec[] = [];
  const register = r.register === 'none' || r.exciter === 'lips' ? null : { ratio: r.register === 'octave' ? 2 : 3, hole: r.exciter !== 'jet' };

  /** a plain tube (no holes) on one note */
  const single = (midi: number, stopped: boolean): PipeSpec => {
    const want = hz(midi);
    let pipe: PipeSpec = { ...make, stopped, holes: [] };
    pipe = withVolume(pipe, r, 346 / (2 * want));
    let aim = want;
    for (let pass = 0; pass < 3; pass++) {
      pipe.length = lengthFor(pipe, aim);
      pipe.notes = [{ midi, holes: [], lip: want }];
      if (pass === 2) break;
      const [got, periodic] = sound(pipe, 0, want);
      if (got && periodic > 0.7 && got / want > 0.75 && got / want < 1.3) aim /= got / want;
    }
    return pipe;
  };

  if (r.kind === 'pipes') {
    for (const midi of midis) pipes.push(single(midi, r.exciter === 'jet'));
  } else if (r.kind === 'harmonics' || r.kind === 'slide') {
    let pipe = withVolume(make, r, 346 / (2 * hz(base)));
    // the drone, the lowest note, is the tube's first resonance
    pipe = { ...pipe, length: lengthFor(pipe, hz(base) * (r.bore === 'flare' || r.bore === 'bell' ? 0.5 : 1)) };
    let notes: Fingering[];
    if (r.kind === 'harmonics') notes = harmonics(pipe, hz(base) * 0.5, 9);
    else {
      // a slide or valve: a harmonic, and tube let out to each semitone below it
      const open = harmonics(pipe, hz(base) * 0.5, 4);
      const high = open[open.length - 1];
      notes = [];
      const f = high ? hz(high.midi) : hz(base) * 3;
      for (const s of [...scale].reverse()) {
        const let_ = pipe.length * (2 ** (s / 12) - 1);
        const lip = (high?.lip ?? f * 0.78) * 2 ** (-s / 12);
        const midi = (high?.midi ?? midiOf(f)) - s;
        let out = let_;
        const want = hz(midi);
        // (the tube as let out does not fall quite by its length: tried, and let out again)
        for (let pass = 0; pass < 2; pass++) {
          const [got, periodic] = sound({ ...pipe, notes: [{ midi, holes: [], lip, slide: out }] }, 0, want, 0.4);
          if (got && periodic > 0.8 && Math.abs(got / want - 1) < 0.1) out = Math.max(0, out + (pipe.length + out) * (got / want - 1));
        }
        notes.push({ midi, holes: [], lip, slide: out });
      }
    }
    pipe.notes = notes.length ? notes.sort((a, b) => a.midi - b.midi) : [{ midi: base, holes: [], lip: hz(base) * 0.78 }];
    pipes.push(pipe);
  } else {
    let pipe = withVolume(make, r, 346 / ((r.exciter === 'jet' || r.bore === 'cone' ? 2 : 4) * hz(base)));
    const holes = scale.slice(1).map(() => Math.min(pipe.radii[0] * 0.9 + 0.001 + (r.bore === 'cone' ? 0.002 : 0), Math.max(0.0015, r.hole / 1000)));
    if (register?.hole) {
      const L = lengthFor(pipe, hz(base));
      pipe = { ...pipe, register: { x: L * (r.register === 'octave' ? 0.42 : 0.3), r: 0.0016 } };
    }
    pipes.push(tune(pipe, midis, holes, register));
  }

  for (const midi of parseTuning(r.drones).slice(0, 3)) {
    const drone = single(midi, false);
    drone.drone = true;
    pipes.push(drone);
  }

  for (let i = 0; i < pipes.length; i++) pipes[i] = mend(pipes[i]);
  const spec: WindSpec = { name: r.name, pipes, gain: 0.02 };
  // how loud it comes out, tried on a middle note
  const trial = new WindInstrument(44100, spec);
  trial.room = 0;
  const at = r.kind === 'pipes' ? midis.length >> 1 : 0;
  trial.setHand({ pipe: at, n: r.kind === 'pipes' ? 0 : pipes[0].notes.length >> 2, breath: 0.8, on: true });
  const L = new Float32Array(13230);
  trial.process(L, new Float32Array(L.length), L.length);
  let peak = 0;
  for (let i = 6000; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]));
  spec.gain = peak > 1e-5 ? Math.min(40, (0.02 * 0.28) / peak) : 1;
  kept.set(key, spec);
  return structuredClone(spec);
}

export { fingerings };

const recipe = (name: string, exciter: Exciter, kind: Kind, bore: Bore, r0: number, r1: number, note: string, scale: string, more: Partial<WindRecipe> = {}): WindRecipe => ({ name, exciter, kind, bore, r0, r1, note, scale, hole: 4, register: 'none', wall: 'wood', drones: '', ...more });

const MAJOR = '0 2 4 5 7 9 11 12';

export const WIND_RECIPES: Record<string, WindRecipe> = {
  // jets
  ney: recipe('Ney (Middle East)', 'jet', 'holes', 'cylinder', 9.5, 9.5, 'D4', '0 2 3.5 5 7 9 10.5 12', { register: 'octave', wall: 'bamboo' }),
  kaval: recipe('Kaval (Balkans)', 'jet', 'holes', 'cylinder', 8.5, 8.5, 'D4', '0 2 3 5 6 7 9 12', { register: 'octave' }),
  shakuhachi: recipe('Shakuhachi (Japan)', 'jet', 'holes', 'cone', 11, 8.5, 'D4', '0 3 5 7 10 12', { register: 'octave', hole: 5, wall: 'bamboo' }),
  flute: recipe('Simple flute', 'jet', 'holes', 'cylinder', 9, 9, 'D4', MAJOR, { register: 'octave', wall: 'metal' }),
  panpipes: recipe('Pan pipes (nai)', 'jet', 'pipes', 'cylinder', 7, 7, 'D4', '0 2 4 7 9 12 14 16 19', { wall: 'bamboo' }),
  dvojnice: recipe('Dvojnice (Balkan double flute)', 'jet', 'holes', 'cylinder', 6.5, 6.5, 'A4', '0 2 3 5 7 8', { drones: 'E4', hole: 3 }),
  // single reeds
  clarinet: recipe('Clarinet', 'single', 'holes', 'bell', 7.5, 28, 'D3', MAJOR, { register: 'twelfth', hole: 5 }),
  saxophone: recipe('Saxophone', 'single', 'holes', 'cone', 6.5, 36, 'D3', MAJOR, { register: 'octave', hole: 14, wall: 'metal' }),
  gaida: recipe('Gaida (Balkan bagpipe)', 'single', 'holes', 'cylinder', 4, 4, 'A4', '0 2 3 5 6 8 10 12', { drones: 'A2', hole: 3 }),
  arghul: recipe('Arghul (Egypt)', 'single', 'holes', 'cylinder', 5, 5, 'A3', '0 2 3.5 5 7 8.5', { drones: 'A2', hole: 3.5, wall: 'bamboo' }),
  // double reeds
  duduk: recipe('Duduk (Armenia)', 'double', 'holes', 'cylinder', 6, 6, 'A3', '0 2 3 5 7 8 10 12', { hole: 4 }),
  oboe: recipe('Oboe', 'double', 'holes', 'cone', 2.2, 9, 'C4', MAJOR, { register: 'octave', hole: 3.5 }),
  zurna: recipe('Zurna (Turkey, Balkans)', 'double', 'holes', 'cone', 3, 18, 'D4', '0 1 4 5 7 8 11 12', { register: 'octave', hole: 5 }),
  // lips
  didgeridoo: recipe('Didgeridoo (Australia)', 'lips', 'harmonics', 'cone', 16, 24, 'D2', '0', { wall: 'wood' }),
  horn: recipe('Natural horn', 'lips', 'harmonics', 'flare', 6, 130, 'G2', '0', { wall: 'metal' }),
  alphorn: recipe('Alphorn', 'lips', 'harmonics', 'flare', 7, 85, 'A2', '0', { wall: 'wood' }),
  slide: recipe('Slide trumpet', 'lips', 'slide', 'bell', 6, 60, 'A2', '0 1 2 3 4 5 6', { wall: 'metal' }),
};
