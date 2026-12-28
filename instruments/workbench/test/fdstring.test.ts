import { describe, expect, it } from 'vitest';
import { StringInstrument, type StringNote } from '../src/cores/fdstring.ts';

const fs = 48000;
function render(notes: StringNote[], sec: number, block = 128) {
  const core = new StringInstrument(fs);
  core.play(notes);
  const L = new Float64Array(Math.round(sec * fs));
  const R = new Float64Array(L.length);
  for (let i = 0; i < L.length; i += block) core.process(L.subarray(i, i + block), R.subarray(i, i + block), Math.min(block, L.length - i));
  return { L, core };
}
/** the pitch near f, and how periodic the sound is there */
function pitch(x: Float64Array, from: number, f: number) {
  const r: number[] = [];
  const lo = Math.floor(fs / f / 1.2);
  const hi = Math.ceil((fs / f) * 1.2);
  let best = lo;
  for (let l = lo - 1; l <= hi + 1; l++) {
    let p = 0;
    let a = 0;
    let b = 0;
    for (let i = from; i < from + 9600; i++) {
      p += x[i] * x[i + l];
      a += x[i] ** 2;
      b += x[i + l] ** 2;
    }
    r[l] = p / Math.sqrt(a * b + 1e-30);
    if (l >= lo && l <= hi && (l === lo || r[l] > r[best])) best = l;
  }
  const d = (0.5 * (r[best - 1] - r[best + 1])) / (r[best - 1] - 2 * r[best] + r[best + 1]);
  return { cents: 1200 * Math.log2(fs / (best + d) / f), periodic: r[best] };
}
const note = (s: number, n: number, more: Partial<StringNote> = {}): StringNote => ({ t: 0, dur: 1.5, s, n, ...more });

describe('the generic string on a grid', () => {
  it('a bowed note settles on its pitch, open and stopped', () => {
    for (const [s, n, f] of [[0, 0, 196], [2, 7, 659.26]]) {
      const p = pitch(render([note(s, n)], 1.3).L, 40000, f);
      expect(Math.abs(p.cents)).toBeLessThan(15);
      expect(p.periodic).toBeGreaterThan(0.9);
    }
  });
  it('a finger only touching gives the harmonic', () => {
    const p = pitch(render([note(2, 0, { touch: 12 })], 1.3).L, 40000, 880);
    expect(Math.abs(p.cents)).toBeLessThan(30);
    expect(p.periodic).toBeGreaterThan(0.9);
  });
  it('the host’s block size does not change the sound', () => {
    const notes = [note(1, 3, { dur: 0.2, stroke: 'spiccato' }), note(2, 0, { t: 0.2, dur: 0.2, stroke: 'pizz' })];
    expect(render(notes, 0.5, 37).L).toEqual(render(notes, 0.5, 500).L);
  });
});
