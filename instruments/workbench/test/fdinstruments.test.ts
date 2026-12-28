import { describe, expect, it } from 'vitest';
import { treeModes, treeShape } from '../src/cores/bodymodes.ts';
import { RECIPES, STRING_INSTRUMENTS, fromRecipe, parseTuning } from '../src/cores/fdinstruments.ts';
import { StringInstrument, type StringNote } from '../src/cores/fdstring.ts';
import { PLACES, echoes } from '../src/cores/places.ts';

const fs = 48000;

function render(core: StringInstrument, notes: StringNote[], sec: number, block = 512) {
  core.play(notes);
  const L = new Float64Array(sec * fs);
  const R = new Float64Array(sec * fs);
  for (let a = 0; a < L.length; a += block) {
    const n = Math.min(block, L.length - a);
    core.process(L.subarray(a, a + n), R.subarray(a, a + n), n);
  }
  return { L, R };
}
const power = (x: Float64Array, from: number, to: number) => x.subarray(from * fs, to * fs).reduce((s, v) => s + v * v, 0) / ((to - from) * fs);

/** cents between what repeats in x (from 1 s on) and f */
function cents(x: Float64Array, f: number): number {
  const at = fs;
  const len = 8192;
  let best = 0;
  let most = -Infinity;
  const c = (lag: number) => {
    let s = 0;
    for (let i = at; i < at + len; i++) s += x[i] * x[i + lag];
    return s;
  };
  for (let lag = Math.floor(fs / f / 1.1); lag <= Math.ceil((fs / f) * 1.1); lag++) if (c(lag) > most) [most, best] = [c(lag), lag];
  const [a, b, d] = [c(best - 1), most, c(best + 1)];
  return 1200 * Math.log2(fs / (best + (0.5 * (a - d)) / (a - 2 * b + d)) / f);
}

describe('string instruments', () => {
  it('builds every one of them', () => {
    for (const spec of Object.values(STRING_INSTRUMENTS)) expect(() => new StringInstrument(fs, 'violin').setSpec(spec)).not.toThrow();
  });

  it('reads a tuning', () => {
    expect(parseTuning('C4, C#4 Bb3 60 nonsense')).toEqual([60, 61, 58, 60]);
  });

  it('sounds a wire along its length at the pitch its length gives, and holds it', () => {
    const spec = STRING_INSTRUMENTS.earthharp;
    const f = 440 * 2 ** ((spec.strings[0].open - 69) / 12);
    expect(spec.strings[0].L).toBeCloseTo(3480 / (2 * f), 3);
    const core = new StringInstrument(fs, 'earthharp');
    core.room = 0;
    const { L } = render(core, [{ t: 0, dur: 2, s: 0, n: 0, v: 0.25 }], 3);
    expect(Math.abs(cents(L, f))).toBeLessThan(15);
    expect(power(L, 2.5, 3)).toBeGreaterThan(0.1 * power(L, 1, 1.5));
  });

  it('rings the sympathetic strings after the bowed one has stopped', () => {
    const after = (sympathetic: string) => {
      const core = new StringInstrument(fs, 'violin');
      core.setSpec(fromRecipe({ ...RECIPES.sarangi, sympathetic }));
      core.room = 0;
      return power(render(core, [{ t: 0, dur: 0.8, s: 1, n: 2 }], 3).L, 2.4, 3);
    };
    expect(after(RECIPES.sarangi.sympathetic)).toBeGreaterThan(4 * after(''));
  });

  it('is brighter with a buzzing bridge', () => {
    const bright = (buzz: number) => {
      const core = new StringInstrument(fs, 'violin');
      core.setSpec(fromRecipe({ ...RECIPES.sitar, buzz, sympathetic: '' }));
      core.room = 0;
      const { L } = render(core, [{ t: 0, dur: 1, s: 1, n: 0, stroke: 'pizz' }], 1);
      const d = L.map((v, i) => v - (L[i - 1] ?? 0));
      return power(d, 0, 1) / power(L, 0, 1);
    };
    expect(bright(0.75)).toBeGreaterThan(1.5 * bright(0));
  });

  it('gives the same samples whatever the block size, with several players in a place', () => {
    const run = (block: number) => {
      const core = new StringInstrument(fs, 'earthharp');
      core.setPlace('cave');
      return render(core, [0, 2, 4].map((s, who) => ({ t: 0.1 * who, dur: 0.6, s, n: 0, who })), 1, block);
    };
    const a = run(37);
    const b = run(500);
    expect(a.L).toEqual(b.L);
    expect(a.R).toEqual(b.R);
  });
});

describe('places and trees', () => {
  it('sends no echo back in a room, and late ones between mountains', () => {
    expect(echoes(PLACES.room)).toEqual([]);
    expect(Math.min(...echoes(PLACES.mountains).map((e) => e.delay))).toBeGreaterThan(1);
  });

  it('bends a trunk as a root-held beam: still at the root, moving at the crown', () => {
    for (const m of treeModes(9, 0.2)) {
      expect(Math.abs(treeShape(m.beta, 0))).toBeLessThan(1e-3);
      expect(Math.abs(treeShape(m.beta, 1))).toBeGreaterThan(0.8);
      expect(Math.abs(treeShape(m.beta, 1))).toBeLessThan(1.2);
    }
  });
});
