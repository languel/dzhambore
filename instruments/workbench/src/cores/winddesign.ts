// Making a wind instrument: from a bore and a scale, the length and the places of the holes.
//
// First in frequency: the tube as a chain of short cylinders (transmission-line matrices), its holes and
// open end as loads, the mouth as a compliance (reeds, lips) or an open hole (a jet). It resonates where the
// admittance seen from the mouth has no imaginary part, rising. Each hole in turn, from the far end, is slid
// until that falls on its note. Then each note is played on the model itself, what the player's end of it
// does to the pitch is measured, and the holes are placed again to make up for it.

import { AIR, SOUND, WindInstrument, radiusAt, wallLoss, type Fingering, type PipeSpec } from './fdwind.ts';

/** the admittance seen from the mouth at f: [real, imaginary] */
export function admittance(spec: PipeSpec, f: number, open: number[], reg = false, slide = 0): [number, number] {
  const w = 2 * Math.PI * f;
  const length = spec.length + slide;
  const end = spec.radii[spec.radii.length - 1];
  // the open end: R beside jωL
  let yr = 0;
  let yi = 0;
  if (!spec.stopped) {
    const S = Math.PI * end * end;
    yr = S / (AIR * SOUND);
    yi = -S / (w * 0.6133 * AIR * end);
  }
  const loads: { x: number; r: number; open: number }[] = spec.holes.map((h, i) => ({ x: h.x, r: h.r, open: open[i] ?? 0 }));
  if (reg && spec.register) loads.push({ x: spec.register.x, r: spec.register.r, open: 1 });
  const vent = (r: number, share: number, len: number) => {
    const A = Math.PI * r * r * share;
    const M = (AIR * len) / A;
    const R = (0.015 * AIR * SOUND) / A + 250 * M;
    const d = R * R + w * w * M * M;
    yr += R / d;
    yi -= (w * M) / d;
  };
  const cuts = loads.filter((l) => l.open > 0.004 && l.x < length).sort((a, b) => b.x - a.x);
  const marks = [length, ...cuts.map((c) => c.x), 0];
  for (let part = 0; part < marks.length - 1; part++) {
    const from = marks[part];
    const to = marks[part + 1];
    const n = Math.max(1, Math.ceil((from - to) / 0.015));
    const l = (from - to) / n;
    for (let i = 0; i < n; i++) {
      const a = radiusAt(spec, Math.min(spec.length, from - (i + 0.5) * l));
      const G = (Math.PI * a * a) / (AIR * SOUND);
      const al = (wallLoss(f, a, spec.wall) / SOUND) * l;
      const bl = (w / SOUND) * l;
      // cosh and sinh of (α + jβ) l
      const ch = Math.cosh(al);
      const sh = Math.sinh(al);
      const c = Math.cos(bl);
      const s = Math.sin(bl);
      const Cr = ch * c;
      const Ci = sh * s;
      const Sr = sh * c;
      const Si = ch * s;
      // Y' = (G·sinh + Y·cosh) / (cosh + Y·sinh/G)
      const nr = G * Sr + yr * Cr - yi * Ci;
      const ni = G * Si + yr * Ci + yi * Cr;
      const dr = Cr + (yr * Sr - yi * Si) / G;
      const di = Ci + (yr * Si + yi * Sr) / G;
      const d = dr * dr + di * di;
      yr = (nr * dr + ni * di) / d;
      yi = (ni * dr - nr * di) / d;
    }
    const cut = cuts[part];
    if (cut) vent(cut.r, cut.open, 0.006 + 1.5 * cut.r);
  }
  if (spec.exciter === 'jet') vent(spec.jet.r, 1, 0.008 + 1.4 * spec.jet.r);
  else yi += (w * spec.volume) / (AIR * SOUND * SOUND);
  return [yr, yi];
}

/** the tube's resonances between lo and hi, lowest first */
export function resonances(spec: PipeSpec, open: number[], lo: number, hi: number, most = 1, reg = false, slide = 0): number[] {
  const out: number[] = [];
  let f = lo;
  let was = admittance(spec, f, open, reg, slide)[1];
  while (f < hi && out.length < most) {
    const next = f * 1.02;
    const now = admittance(spec, next, open, reg, slide)[1];
    if (was < 0 && now >= 0) {
      let a = f;
      let b = next;
      for (let i = 0; i < 24; i++) {
        const m = (a + b) / 2;
        if (admittance(spec, m, open, reg, slide)[1] < 0) a = m;
        else b = m;
      }
      out.push((a + b) / 2);
    }
    f = next;
    was = now;
  }
  return out;
}

/** the value in [a, b] at which `f` crosses `target`, f falling as the value grows */
function bisect(f: (v: number) => number, target: number, a: number, b: number): number {
  for (let i = 0; i < 22; i++) {
    const m = (a + b) / 2;
    if (f(m) > target) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** the length that puts the tube's first resonance, all holes shut, on f */
export function lengthFor(spec: PipeSpec, f: number): number {
  const first = (L: number) => resonances({ ...spec, length: L }, [], f * 0.6, f * 2.5)[0] ?? f * 3;
  // (from half a quarter wave to past a half: a long lossy tube hardly resonates at all so far up it)
  return bisect(first, f, (0.5 * SOUND) / (4 * f), (1.4 * SOUND) / (2 * f));
}

/** holes (ordered from the mouth's far side inward: hole i is opened for note i+1) for these resonances */
export function placeHoles(spec: PipeSpec, targets: number[], holeR: number[]): PipeSpec {
  const length = lengthFor(spec, targets[0]);
  const out: PipeSpec = { ...spec, length, holes: [] };
  let last = length;
  for (let k = 1; k < targets.length; k++) {
    const r = holeR[k - 1];
    const at = (x: number) => {
      const holes = [...out.holes, { x, r }];
      return resonances({ ...out, holes }, holes.map(() => 1), targets[k] * 0.6, targets[k] * 1.7)[0] ?? targets[k] * 2;
    };
    const lo = Math.max(0.035, 0.12 * length);
    const hi = Math.max(lo + 0.005, last - 2.2 * r);
    const x = bisect(at, targets[k], lo, hi);
    out.holes.push({ x, r });
    last = x;
  }
  return out;
}

const FS = 44100;

/** the note a fingering sounds on the model: Hz and how periodic (0 … 1) */
export function sound(pipe: PipeSpec, n: number, expect: number, seconds = 0.3, breath = 0.8, fs = FS): [number, number] {
  const inst = new WindInstrument(fs, { name: '', gain: 0.02, pipes: [{ ...pipe, drone: false }] });
  inst.room = 0;
  inst.controls.noise = 0.5;
  inst.setHand({ pipe: 0, n, breath, on: true });
  const L = new Float32Array(Math.round(seconds * fs));
  inst.process(L, new Float32Array(L.length), L.length);
  return pitchNear(L, fs, expect);
}

/** autocorrelation over the last part, looked for within a fifth either way of `expect` (or anywhere) */
export function pitchNear(x: Float32Array, fs: number, expect: number, wide = false): [number, number] {
  const lo = Math.max(2, Math.floor(fs / (expect * (wide ? 4 : 1.45))));
  const hi = Math.ceil(fs / (expect / (wide ? 3 : 1.45)));
  const n = Math.min(3000, x.length - hi - 1);
  const at = x.length - n - hi;
  let mean = 0;
  for (let i = at; i < x.length; i++) mean += x[i] / (x.length - at);
  const corr: number[] = [];
  let best = 0;
  for (let lag = lo - 1; lag <= hi; lag++) {
    let s = 0;
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      const u = x[at + i] - mean;
      const v = x[at + i + lag] - mean;
      s += u * v;
      a += u * u;
      b += v * v;
    }
    corr[lag] = s / Math.sqrt(a * b + 1e-30);
    best = Math.max(best, corr[lag]);
  }
  for (let l = lo; l < hi; l++)
    if (corr[l] > 0.9 * best && corr[l] >= corr[l - 1] && corr[l] >= corr[l + 1]) {
      const d = (corr[l - 1] - corr[l + 1]) / (2 * (corr[l - 1] - 2 * corr[l] + corr[l + 1]) || 1);
      return [fs / (l + d), corr[l]];
    }
  return [0, best];
}

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export const midiOf = (f: number) => 69 + 12 * Math.log2(f / 440);

/** all the fingerings of a holed pipe: each note one more hole opened from the far end */
export function fingerings(midis: number[], holes: number, register: { ratio: number; hole: boolean } | null): Fingering[] {
  const low = midis.map((midi, k): Fingering => ({ midi, holes: Array.from({ length: holes }, (_, i) => (i < k ? 1 : 0)), lip: hz(midi) }));
  if (!register) return low;
  const up = 12 * Math.log2(register.ratio);
  const top = low[low.length - 1].midi;
  return [
    ...low,
    ...low.filter((f) => f.midi + up > top + 0.4).map((f): Fingering => ({ midi: f.midi + up, holes: f.holes, reg: register.hole, lip: hz(f.midi + up), push: register.hole ? 1.05 : 1.25 })),
  ];
}

/** place the holes, then play and correct: `midis` the low register's notes */
export function tune(pipe: PipeSpec, midis: number[], holeR: number[], register: { ratio: number; hole: boolean } | null, passes = 2): PipeSpec {
  const want = midis.map(hz);
  const aim = [...want];
  let out = placeHoles(pipe, aim, holeR);
  for (let pass = 0; pass < passes; pass++) {
    out.notes = fingerings(midis, out.holes.length, register);
    const off = want.map((f, k) => {
      const [got, periodic] = sound(out, k, f);
      return got && periodic > 0.7 ? got / f : 0;
    });
    // (a note that did not speak takes the middle of what the others are off by)
    const spoke = off.filter((x) => x > 0.75 && x < 1.3).sort((a, b) => a - b);
    const middle = spoke[spoke.length >> 1] ?? 1;
    off.forEach((x, k) => (aim[k] /= x > 0.75 && x < 1.3 ? x : middle));
    out = placeHoles(pipe, aim, holeR);
  }
  out.notes = fingerings(midis, out.holes.length, register);
  return out;
}

/** every note tried: one that does not speak in tune is blown harder or softer (a jet aimed longer or
 *  shorter) until it does, and one that will not is left out. The list keeps at least one. */
export function mend(pipe: PipeSpec): PipeSpec {
  const notes: Fingering[] = [];
  let closest: { f: Fingering; off: number } | null = null;
  for (const [n, note] of pipe.notes.entries()) {
    const want = hz(note.midi);
    const push = note.push ?? 1;
    const tries: Partial<Fingering>[] = [{}, { push: push * 0.72 }, { push: push * 1.3 }, { push: push * 0.55 }, { push: push * 1.65 }];
    if (pipe.exciter === 'jet') tries.push({ jet: 0.3 }, { jet: 0.52 });
    for (const change of tries) {
      const f = { ...note, ...change };
      const [got, periodic] = sound({ ...pipe, notes: pipe.notes.map((x, i) => (i === n ? f : x)) }, n, want, 0.35);
      const off = got && periodic > 0.8 ? Math.abs(1200 * Math.log2(got / want)) : 1e4;
      if (!closest || off < closest.off) closest = { f, off };
      if (off < 35) {
        notes.push(f);
        break;
      }
    }
  }
  return { ...pipe, notes: notes.length ? notes : [closest!.f] };
}

/** a tube changed by hand: what each of its notes now is, from how far the resonance under it has moved.
 *  (The lips, and the time the jet takes, go with it.) */
export function retell(was: PipeSpec, now: PipeSpec): PipeSpec {
  const notes = now.notes.map((note, n) => {
    const old = was.notes[n] ?? note;
    const f = hz(old.midi);
    const at = (spec: PipeSpec) => resonances(spec, old.holes, f * 0.35, f * 3, 8, old.reg, old.slide);
    const before = at(was);
    let i = 0;
    for (let q = 1; q < before.length; q++) if (Math.abs(Math.log(before[q] / f)) < Math.abs(Math.log(before[i] / f))) i = q;
    const after = at(now)[i];
    if (!before[i] || !after) return old;
    const r = after / before[i];
    return { ...old, midi: old.midi + 12 * Math.log2(r), lip: old.lip && old.lip * r };
  });
  return { ...now, notes };
}
