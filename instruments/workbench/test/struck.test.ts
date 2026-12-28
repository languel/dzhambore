// The struck things: their standing waves against theory, and the strokes against what is known of them.
import { describe, expect, it } from 'vitest';
import { StruckInstrument } from '../src/cores/struck.ts';
import { STRUCK_RECIPES, fromStruckRecipe } from '../src/cores/struckinstruments.ts';
import { barShape, stringShape, surfaceShape, tunedArch, type Shape } from '../src/cores/struckmodes.ts';

const FS = 22050;
const ratios = (s: Shape, n: number) => s.freq.slice(0, n).map((f) => f / s.freq[0]);
const near = (got: number[], want: number[], within: number) => want.forEach((w, i) => expect(Math.abs(got[i] / w - 1), `mode ${i + 1}: ${got[i]} for ${w}`).toBeLessThan(within));

function render(id: string, seconds: number, hit: (core: StruckInstrument) => void, block = 256): Float32Array {
  const core = new StruckInstrument(FS, id);
  core.room = 0;
  hit(core);
  const L = new Float32Array(Math.round(seconds * FS));
  const R = new Float32Array(L.length);
  for (let i = 0; i < L.length; i += block) core.process(L.subarray(i, i + block), R.subarray(i, i + block), Math.min(block, L.length - i));
  return L;
}
const rms = (a: Float32Array, from: number, to: number) => {
  let s = 0;
  for (let i = Math.round(from * FS); i < Math.round(to * FS); i++) s += a[i] * a[i];
  return Math.sqrt(s / ((to - from) * FS));
};
/** how bright: the size of the sample-to-sample steps over the size of the samples */
const bright = (a: Float32Array) => {
  let d = 0;
  let s = 0;
  for (let i = 1; i < a.length; i++) {
    d += (a[i] - a[i - 1]) ** 2;
    s += a[i] * a[i];
  }
  return d / s;
};

describe('the standing waves', () => {
  it('a bar’s are the beam’s', () => {
    near(ratios(barShape({ ends: 'free', depth: 0, width: 0 }), 4), [1, 2.756, 5.404, 8.933], 0.02);
    near(ratios(barShape({ ends: 'clamped', depth: 0, width: 0 }), 3), [1, 6.267, 17.55], 0.02);
  });
  it('an arch cut under it tunes its overtones', () => {
    near(ratios(barShape(tunedArch([4, 10])), 3), [1, 4, 10], 0.05);
    near(ratios(barShape(tunedArch([3, 6])), 3), [1, 3, 6], 0.03);
  });
  it('a round head’s are Bessel’s, and both of each twin are found', () => {
    near(ratios(surfaceShape({ kind: 'membrane', outline: 'disc' }, 9), 9), [1, 1.593, 1.593, 2.135, 2.135, 2.295, 2.653, 2.653, 2.917], 0.015);
  });
  it('plates’ are the plate’s, free and held', () => {
    near(ratios(surfaceShape({ kind: 'plate', outline: 'square', edge: 'free' }, 5), 5), [1, 1.455, 1.802, 2.583, 2.583], 0.02);
    near(ratios(surfaceShape({ kind: 'plate', outline: 'square', edge: 'simple' }, 6), 6), [1, 2.5, 2.5, 4, 5, 5], 0.02);
  });
  it('a tabla’s loaded middle brings the overtones near whole numbers', () => {
    near(ratios(fromStruckRecipe(STRUCK_RECIPES.tabla).pieces[0].shape, 10), [1, 2, 2, 3, 3, 3, 4, 4, 4, 4], 0.03);
  });
  it('a stiff string’s run a little sharp', () => {
    const r = ratios(stringShape(3.5e-4, 10), 10);
    expect(r[9]).toBeGreaterThan(10.1);
    expect(r[9]).toBeLessThan(10.3);
  });
});

describe('the strokes', () => {
  it('every instrument builds, sounds and dies away', () => {
    for (const id of Object.keys(STRUCK_RECIPES)) {
      const a = render(id, 0.4, (c) => c.strike({ p: 0, x: 0.37, y: 0.42, v: 0.75 }));
      let peak = 0;
      for (const x of a) peak = Math.max(peak, Math.abs(x));
      expect(Number.isFinite(peak), id).toBe(true);
      expect(peak, id).toBeGreaterThan(0.03);
      expect(peak, id).toBeLessThan(1);
    }
  }, 60_000);

  it('harder is louder and brighter, a soft head duller than a hard one', () => {
    const at = (v: number, mallet?: 'hard' | 'soft yarn') => render('marimba', 0.15, (c) => c.strike({ p: 0, x: 0.3, y: 0.5, v, mallet }));
    expect(rms(at(0.9), 0, 0.1)).toBeGreaterThan(3 * rms(at(0.2), 0, 0.1));
    expect(bright(at(0.7, 'hard'))).toBeGreaterThan(1.5 * bright(at(0.7, 'soft yarn')));
  });

  it('a hand stops what rings', () => {
    const open = render('vibraphone', 1.2, (c) => c.strike({ p: 3, x: 0.45, y: 0.5, v: 0.7 }));
    const held = render('vibraphone', 1.2, (c) => {
      c.strike({ p: 3, x: 0.45, y: 0.5, v: 0.7 });
      c.damp(3, 0.45, 0.5, 1);
    });
    expect(rms(held, 0.8, 1.2)).toBeLessThan(0.1 * rms(open, 0.8, 1.2));
  });

  it('a hard stroke starts a gong flat and an opera gong sharp', () => {
    for (const [id, sign] of [['gong', -1], ['operagong', 1]] as const) {
      const core = new StruckInstrument(FS, id);
      core.strike({ p: 0, x: 0.5, y: 0.5, v: 1 });
      const L = new Float32Array(2048);
      core.process(L, new Float32Array(2048), 2048);
      expect(Math.sign(core.view().bend), id).toBe(sign);
    }
  });

  it('the same stroke, the same sound, whatever the host’s block', () => {
    const play = (block: number) =>
      render('bendir', 0.3, (c) => c.play([{ t: 0, p: 0, x: 0.4, y: 0.4, v: 0.8 }, { t: 0.1, p: 0, x: 0.8, y: 0.5, v: 0.5 }]), block);
    expect(play(500)).toEqual(play(37));
  });
});
