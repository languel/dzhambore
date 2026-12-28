// The finite-difference wind instruments: resonances where theory puts them, every instrument built in tune,
// the tube changed by hand, and the same sound whatever block the host asks for.

import { describe, expect, it } from 'vitest';
import { WIND_SPEC } from '../src/cores.ts';
import { WindInstrument, type PipeSpec, type WindNote } from '../src/cores/fdwind.ts';
import { pitchNear, hz, resonances, retell, sound } from '../src/cores/winddesign.ts';
import { fromWindRecipe, WIND_RECIPES } from '../src/cores/windinstruments.ts';

const FS = 44100;

const tube = (more: Partial<PipeSpec>): PipeSpec => ({
  exciter: 'jet',
  length: 0.6,
  radii: [0.008, 0.008],
  holes: [],
  wall: 1,
  volume: 0,
  reed: { pM: 5200, zeta: 0.45, hz: 2200, q: 1.2 },
  lips: { q: 7, pM: 3000 },
  jet: { ratio: 0.4, r: 0.004, pressure: 600 },
  notes: [{ midi: 60, holes: [] }],
  ...more,
});

const render = (inst: WindInstrument, seconds: number, block = 128) => {
  const n = Math.round(seconds * FS);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let at = 0; at < n; at += block) inst.process(L.subarray(at), R.subarray(at), Math.min(block, n - at));
  return L;
};

describe('the tube', () => {
  it('stopped at one end has the odd harmonics, open at both all of them', () => {
    const stopped = resonances(tube({ exciter: 'single', length: 0.5 }), [], 60, 1000, 3);
    expect(stopped[0]).toBeGreaterThan(160);
    expect(stopped[0]).toBeLessThan(175);
    expect(stopped[1] / stopped[0]).toBeCloseTo(3, 1);
    expect(stopped[2] / stopped[0]).toBeCloseTo(5, 1);
    const open = resonances(tube({}), [], 100, 1000, 2);
    expect(open[1] / open[0]).toBeCloseTo(2, 1);
  });

  it('a reed on a cylinder sounds its first resonance', () => {
    const pipe = tube({ exciter: 'single', length: 0.5 });
    const f = resonances(pipe, [], 60, 600)[0];
    const [got, periodic] = sound({ ...pipe, notes: [{ midi: 52, holes: [] }] }, 0, f, 0.4);
    expect(periodic).toBeGreaterThan(0.8);
    expect(Math.abs(1200 * Math.log2(got / f))).toBeLessThan(60);
  });

  it('opening a hole raises the note, and a hole moved by hand is told', () => {
    const pipe = tube({ holes: [{ x: 0.45, r: 0.004 }], notes: [{ midi: 60, holes: [1], lip: 300 }] });
    const shut = resonances(pipe, [0], 100, 900)[0];
    const open = resonances(pipe, [1], 100, 900)[0];
    expect(open).toBeGreaterThan(shut * 1.1);
    const moved = retell(pipe, { ...pipe, holes: [{ x: 0.35, r: 0.004 }] });
    expect(moved.notes[0].midi).toBeGreaterThan(61);
    expect(moved.notes[0].lip!).toBeGreaterThan(310);
  });
});

describe('the instruments', () => {
  it('the tubes made ahead of time are the ones the recipe makes', () => {
    const made = fromWindRecipe(WIND_RECIPES.duduk).pipes[0];
    const kept = WIND_SPEC.duduk.pipes[0];
    expect(JSON.parse(JSON.stringify(made.notes))).toEqual(kept.notes.slice(0, made.notes.length));
    expect(JSON.parse(JSON.stringify({ ...made, notes: [] }))).toEqual({ ...kept, notes: [] });
  });

  for (const [id, spec] of Object.entries(WIND_SPEC)) {
    it(`${id} is made, sounds, and falls silent`, () => {
      const inst = new WindInstrument(FS, spec);
      inst.room = 0;
      const pipe = spec.pipes[0];
      const n = Math.min(1, pipe.notes.length - 1);
      inst.setHand({ pipe: 0, n, breath: 0.8, on: true });
      const on = render(inst, 0.4);
      const want = hz(pipe.notes[n].midi);
      let peak = 0;
      for (const v of on) {
        expect(Number.isFinite(v)).toBe(true);
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak).toBeGreaterThan(0.02);
      expect(peak).toBeLessThan(1);
      // (a drone would be heard under it)
      if (!spec.pipes.some((p) => p.drone)) {
        const [got] = pitchNear(on, FS, want);
        expect(Math.abs(1200 * Math.log2(got / want))).toBeLessThan(40);
      }
      inst.setHand(null);
      const off = render(inst, 1.5);
      let left = 0;
      for (let i = off.length - 4000; i < off.length; i++) left = Math.max(left, Math.abs(off[i]));
      expect(left).toBeLessThan(peak * 0.02);
    });
  }
});

describe('determinism', () => {
  it('is the same whatever block is asked for', () => {
    const spec = WIND_SPEC.duduk;
    const notes: WindNote[] = [
      { t: 0, dur: 0.2, pipe: 0, n: 0 },
      { t: 0.2, dur: 0.2, pipe: 0, n: 3, attack: 'slur' },
    ];
    const run = (block: number) => {
      const inst = new WindInstrument(FS, spec);
      Object.assign(inst.controls, { vibrato: 0.2, voice: 0.3, vowel: 'o' });
      inst.play(notes);
      return render(inst, 0.5, block);
    };
    expect(run(37)).toEqual(run(500));
  });
});
