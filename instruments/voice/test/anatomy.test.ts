// The mouth and the throat as parts: against the vowels the geometry was fitted on, and moving without a jump.
import { describe, expect, it } from 'vitest';
import { Articulators, JAW, NEUTRAL, resonances, Throat } from '@dzhambore/voice/cores/anatomy';
import { LARYNX, LIPS, TBX, TBY, VELUM } from '@dzhambore/voice/cores/anatomy';

// the Chimera vocal synth's postures for a man's vowels and the second and third resonances it measured on them
// (jamesondh/chimera-vocal-synth, MIT, vowelTargets.generated.json): jaw, tongue x, y, root, lips, rounding, width, larynx
const VOWELS: [string, number[], number, number][] = [
  ['i', [0.413, 3.683, 7.739, 0.514, 1.046, 0, 1, 0.798], 2225, 2901],
  ['e', [0.745, 3.6, 7.236, 0.269, 1.315, 0, 1, 0.506], 1995, 2591],
  ['a', [1.649, 2.292, 5.667, -0.373, 2, 0, 1, 0.37], 1452, 2554],
  ['ɔ', [1.182, 1.501, 6.115, -0.328, 0.844, 0.31, 0.539, 0.175], 1010, 2443],
  ['o', [0.668, 1.519, 6.592, 0.227, 0.405, 0.597, 0.027, 0.061], 915, 2308],
  ['u', [0.203, 2.419, 7.428, 0.402, 0.291, 1.4, 0.065, 0.252], 997, 2238],
];
const tube = (t: Throat, A: ArrayLike<number>, n = 100) => { t.shape(A); const a = new Float64Array(n); t.sections(a, t.length / n, 1, 1.3); return a; };

describe('the mouth and the throat', () => {
  it('make the vowels their postures were fitted to', () => {
    const t = new Throat();
    for (const [name, [jaw, x, y, root, lips, prot, wide, larynx], f2, f3] of VOWELS) {
      const a = tube(t, [jaw, x, y, root, lips, prot, wide, -0.15, larynx]);
      const f = resonances(a, t.length / a.length, 0, 3);
      expect(Math.abs(f[1] / f2 - 1), `${name} second`).toBeLessThan(0.08);
      expect(Math.abs(f[2] / f3 - 1), `${name} third`).toBeLessThan(0.08);
    }
  });
  it('belong to one body: the jaw carries the tongue’s tip and the lip, a low larynx makes a longer throat, the lips shut', () => {
    const t = new Throat(), at = (k: number, v: number) => { const A = [...NEUTRAL]; A[k] = v; return A; };
    const rest = tube(t, NEUTRAL), len = t.length;
    tube(t, at(LARYNX, -1));
    expect(t.length).toBeGreaterThan(len + 0.5);
    const dropped = tube(t, at(JAW, 1.8));
    expect(dropped[80]).toBeGreaterThan(rest[80]);
    const back = tube(t, at(TBX, 1.4));
    expect(back[55]).toBeLessThan(rest[55]);
    tube(t, at(LIPS, -0.1));
    expect(t.lipArea).toBeLessThan(0.01);
  });
  it('move as masses do: gently off, no part past its goal, the tube never jumping', () => {
    const t = new Throat(), p = new Articulators();
    p.to[LIPS] = -0.1; p.to[VELUM] = 0.8; p.to[TBY] = 7.6; p.to[JAW] = 0.1;
    p.snap();
    p.to[LIPS] = 1.2; p.to[VELUM] = -0.15; p.to[TBY] = 5.4; p.to[JAW] = 1.2;
    let last = tube(t, p.x), step = 0, first = 0, lips = p.x[LIPS];
    for (let i = 0; i < 300; i++) {
      p.step(1 / 750, 0.55);
      if (i === 0) first = p.x[LIPS] - lips;
      step = Math.max(step, p.x[LIPS] - lips);
      lips = p.x[LIPS];
      expect(lips).toBeLessThan(1.2001);
      const a = tube(t, p.x);
      for (let k = 0; k < a.length; k++) expect(Math.abs(a[k] - last[k])).toBeLessThan(0.35);
      last = a;
    }
    expect(first).toBeLessThan(0.2 * step);
    expect(lips).toBeGreaterThan(1.19);
  });
});
