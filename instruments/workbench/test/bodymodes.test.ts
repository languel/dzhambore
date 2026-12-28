import { describe, expect, it } from 'vitest';
import { makeBody, OUTLINES } from '../src/cores/bodymodes.ts';
import { StringInstrument } from '../src/cores/fdstring.ts';

describe('the standing waves of a body from its outline', () => {
  const box = makeBody({ outline: OUTLINES.box, length: 0.4, depth: 0.04, hole: 0.02 });
  const first = (kind: string) => box.modes.filter((m) => m.kind === kind).map((m) => m.f);

  it('a box’s air and plate resonate where a rectangle’s do', () => {
    // 0.2 × 0.4 m: f = c/2 · √((m/a)² + (n/b)²), and the plate 0.42 · π² · ((m/a)² + (n/b)²)
    expect(first('air')[0] / (343 / 0.8)).toBeCloseTo(1, 1);
    expect(first('plate')[0] / (0.42 * Math.PI ** 2 * (25 + 6.25))).toBeCloseTo(1, 1);
  });

  it('a body twice the size sounds its plate as the square of its size lower', () => {
    const big = makeBody({ outline: OUTLINES.box, length: 0.6, depth: 0.04, hole: 0.02 });
    expect(big.modes.find((m) => m.kind === 'plate')!.f * 2.25).toBeCloseTo(first('plate')[0], 0);
  });

  it('a knock rings the body alone', () => {
    const core = new StringInstrument(48000);
    core.setBody(box.modes, 100);
    core.tap(Float32Array.from(box.modes, () => 0.5));
    const L = new Float64Array(2400);
    core.process(L, new Float64Array(2400), 2400);
    expect(Math.max(...L.map(Math.abs))).toBeGreaterThan(1e-3);
    expect(core.view().modes.some((a) => a !== 0)).toBe(true);
  });
});
