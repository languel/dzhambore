import { describe, expect, it } from 'vitest';
import { compile } from '../src/expr.ts';

describe('expressions', () => {
  it('compute over time and inputs', () => {
    const f = compile('mix(0.2, 0.8, pointer.x) + 0 * sine(1)');
    expect(f(0, (n) => (n === 'pointer.x' ? 0.5 : 0))).toBeCloseTo(0.5);
    expect(f.inputs).toEqual(['pointer.x']);
    expect(compile('sine(1)')(0.25, () => 0)).toBeCloseTo(1);
    expect(compile('energy > 0.5 ? 1 : 0.3')(0, () => 0.7)).toBe(1);
  });
  it('allow nothing but arithmetic', () => {
    for (const bad of ['alert(1)["x"]', 'F.sin = 1', 'x = 1', '"a"', 'a[0]', '`x`', '{}', 'a;b', 'constructor.constructor("x")()']) {
      let f: ReturnType<typeof compile> | undefined;
      try { f = compile(bad); } catch { continue; }
      // what compiles may only read inputs, never reach anything else
      expect(() => f!(0, () => 0), bad).not.toThrow();
      expect(typeof f!(0, () => 0)).toBe('number');
    }
    expect(() => compile('x = 1')).toThrow();
    expect(() => compile('a[0]')).toThrow();
    expect(() => compile('window.alert(1)')).toThrow(/no function/);
    expect(() => compile('energy(2)')).toThrow(/no function/);
  });
});
