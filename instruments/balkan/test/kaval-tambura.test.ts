// The kaval and the tambura: on their pitch over the compass, there at every dynamic, silent when let go.
import { describe, expect, it } from 'vitest';
import { renderInstrument, type InstrumentId } from '@dzhambore/engine';

const FS = 48000;
const render = (instrument: InstrumentId, midi: number, velocity = 85, off = 0.9, duration = 1.1) =>
  renderInstrument({ instrument, sampleRate: FS, duration, dry: true, events: [{ time: 0.02, event: { type: 'noteOn', midi, velocity } }, { time: off, event: { type: 'noteOff', midi } }] } as never).left;
/** cents from the note: the best lag of the normalised autocorrelation within a semitone */
function cents(x: Float32Array, midi: number): number {
  const f = 440 * 2 ** ((midi - 69) / 12), a = Math.round(0.35 * FS), n = 12000;
  let best = -2, at = 0;
  const T = FS / f, m = Math.max(1, Math.min(8, Math.floor(1500 / T)));
  const r = (lag: number) => { let s = 0, p = 0, q = 0; for (let i = a; i < a + n; i++) { s += x[i] * x[i + lag]; p += x[i] ** 2; q += x[i + lag] ** 2; } return s / Math.sqrt(p * q + 1e-30); };
  for (let l = Math.floor(m * T * 0.96); l <= m * T * 1.04; l++) { const v = r(l); if (v > best) { best = v; at = l; } }
  const [p, q, s] = [r(at - 1), best, r(at + 1)];
  return 1200 * Math.log2((FS * m) / (at + (0.5 * (p - s)) / (p - 2 * q + s)) / f);
}
const rms = (x: Float32Array, a: number, b: number) => Math.sqrt(x.subarray(a * FS, b * FS).reduce((s, v) => s + v * v, 0) / ((b - a) * FS));

describe('the kaval and the tambura', () => {
  it.each([['kaval', [62, 69, 74, 81, 86]], ['tambura', [45, 50, 57, 64, 71, 79]]] as [InstrumentId, number[]][])('%s: on its pitch', (id, notes) => {
    for (const m of notes) expect(Math.abs(cents(render(id, m), m)), `${id} ${m}`).toBeLessThan(18);
  });
  it.each(['kaval', 'tambura'] as InstrumentId[])('%s: louder when played harder, and speaks softly', (id) => {
    const [p, f] = [35, 115].map((v) => rms(render(id, id === 'kaval' ? 74 : 57, v), 0.1, 0.6));
    expect(p).toBeGreaterThan(1e-3);
    expect(f).toBeGreaterThan(p * 1.3);
  });
  it('are quiet once let go', () => {
    for (const [id, m] of [['kaval', 74], ['tambura', 57]] as [InstrumentId, number][]) {
      const x = render(id, m, 90, 0.4, 1.6);
      expect(20 * Math.log10(rms(x, 1.4, 1.6) / rms(x, 0.1, 0.4))).toBeLessThan(-35);
    }
  });
});
