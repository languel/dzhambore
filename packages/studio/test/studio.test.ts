import { describe, expect, it } from 'vitest';
import { Desk } from '@dzhambore/studio/desk';
import { SCENES } from '@dzhambore/studio/scenes';
import { defaults, patch, type StudioPatch } from '@dzhambore/studio/state';
import { BLOCK, Studio } from '@dzhambore/studio/studio';
import { balkan } from '@dzhambore/balkan';
import { voice } from '@dzhambore/voice';

const DESK = new Map([...balkan.instruments, ...voice.instruments].map((d) => [d.id, d.desk]));
const voicing = (id: string) => DESK.get(id);
const FS = 48000;
/** a signal on channel 0 (or none), through the desk: both sides */
function run(st: Studio, seconds: number, f: ((t: number) => number) | null, ch = 0): [Float32Array, Float32Array] {
  const N = Math.ceil((seconds * FS) / BLOCK) * BLOCK, L = new Float32Array(N), R = new Float32Array(N);
  const ins: Float32Array[][] = Array.from({ length: 16 }, () => []);
  const x = new Float32Array(BLOCK);
  if (f) ins[ch] = [x];
  for (let a = 0; a < N; a += BLOCK) {
    if (f) for (let t = 0; t < BLOCK; t++) x[t] = f((a + t) / FS);
    st.process(ins, [L.subarray(a, a + BLOCK), R.subarray(a, a + BLOCK)], BLOCK);
  }
  return [L, R];
}
const peak = (x: Float32Array, a = 0, b = x.length / FS) => x.subarray(a * FS, b * FS).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rms = (x: Float32Array, a: number, b: number) => Math.sqrt(x.subarray(a * FS, b * FS).reduce((s, v) => s + v * v, 0) / ((b - a) * FS));
const tone = (hz: number, a: number, until = 1e9) => (t: number) => (t < until ? a * Math.sin(2 * Math.PI * hz * t) : 0);
function desk(scene: string, by: StudioPatch = {}, inst = 'kaval'): Studio {
  const st = new Studio(FS), d = new Desk((p) => st.set(p), voicing);
  d.voice(0, inst);
  d.setScene(scene);
  d.set(by);
  st.set(d.state as unknown as StudioPatch);
  return st;
}

describe('the desk', () => {
  it('is silent with nothing in it, in every scene', () => {
    for (const s of SCENES) expect(Math.max(...run(desk(s.id), 0.3, null).map((x) => peak(x)))).toBe(0);
  });
  it('never passes its ceiling, however hard it is driven', () => {
    const st = desk('close', { strips: { 0: { gain: 24 } } });
    const [L, R] = run(st, 1.5, (t) => (t % 0.25 < 0.002 ? 4 : 0) + tone(330, 0.9)(t));
    expect(Math.max(peak(L), peak(R))).toBeLessThanOrEqual(Math.pow(10, -1 / 20) + 1e-3);
    expect(peak(L)).toBeGreaterThan(0.4);
  });
  it('makes two sides of one, and leaves the bass in the middle', () => {
    const side = (hz: number) => {
      const [L, R] = run(desk('cinema'), 1.5, tone(hz, 0.1));
      return rms(L.map((v, i) => v - R[i]), 0.7, 1.5) / rms(L.map((v, i) => v + R[i]), 0.7, 1.5);
    };
    expect(side(660)).toBeGreaterThan(0.1);
    const low = new Studio(FS);
    low.set({ strips: { 0: { width: 1, pan: 0.8, hall: 0, depth: 0 } } });
    const [L, R] = run(low, 1, tone(50, 0.1));
    expect(rms(L.map((v, i) => v - R[i]), 0.5, 1) / rms(L.map((v, i) => v + R[i]), 0.5, 1)).toBeLessThan(0.15);
  });
  it('a hall rings as long as it is asked to', () => {
    const tail = (decay: number) => {
      const st = new Studio(FS);
      st.set({ strips: { 0: { hall: 1 } }, hall: { decay, shimmer: 0 }, master: { ride: 0, glue: 0, tape: 0 } });
      const [L] = run(st, 2.4, (t) => (t < 0.05 ? Math.sin(2 * Math.PI * 700 * t) * 0.2 : 0));
      return (60 * 1.2) / (20 * Math.log10(rms(L, 0.5, 0.8) / rms(L, 1.7, 2)));
    };
    for (const d of [1.5, 4]) expect(tail(d) / d).toBeGreaterThan(0.75), expect(tail(d) / d).toBeLessThan(1.25);
  });
  it('everything fed back as far as it goes stays bounded, and dies away when it is let go', () => {
    const st = desk('cloud', { cloud: { feedback: 1, density: 140, size: 1600, level: 2 }, echo: { feedback: 0.9 }, hall: { shimmer: 1, decay: 12 }, strips: { 0: { cloud: 1, echo: 1, hall: 1 } } });
    const [L] = run(st, 8, tone(440, 0.3, 4));
    expect(L.every((v) => Number.isFinite(v))).toBe(true);
    st.set({ cloud: { feedback: 0 }, echo: { feedback: 0 }, hall: { shimmer: 0, decay: 1 } });
    const [M] = run(st, 14, null);
    expect(rms(M, 13, 14)).toBeLessThan(1e-3);
  });
  it('a frozen cloud holds its moment with nothing coming in', () => {
    const st = desk('cloud', { hall: { decay: 0.5 }, cloud: { reach: 1 } });
    run(st, 2, tone(440, 0.2));
    st.set({ cloud: { freeze: true } });
    const [L] = run(st, 6, null);
    expect(rms(L, 5, 6)).toBeGreaterThan(0.003);
  });
  it('mute and solo', () => {
    expect(peak(run(desk('close', { strips: { 0: { mute: true } } }), 0.6, tone(440, 0.2))[0], 0.3)).toBeLessThan(1e-4);
    expect(peak(run(desk('close', { strips: { 3: { solo: true } } }), 0.6, tone(440, 0.2))[0], 0.3)).toBeLessThan(1e-4);
  });
  it('the same notes give the same samples', () => {
    const [a] = run(desk('cloud'), 0.8, tone(440, 0.2)), [b] = run(desk('cloud'), 0.8, tone(440, 0.2));
    expect(a).toEqual(b);
  });
});

describe('what the desk is set to', () => {
  it('a patch takes numbers for numbers and nothing else', () => {
    const s = defaults();
    patch(s, { hall: { decay: NaN, size: 0.2 }, cloud: { freeze: 1 as never }, strips: { 0: { gain: 'x' as never }, 40: { gain: 3 } } });
    expect([s.hall.decay, s.hall.size, s.cloud.freeze, s.strips[0].gain]).toEqual([defaults().hall.decay, 0.2, false, 0]);
  });
  it('a scene moves the effects and leaves the faders; another instrument takes its own strip', () => {
    const d = new Desk(() => {}, voicing);
    d.voice(0, 'kaval');
    d.set({ strips: { 0: { gain: -5, hall: 0.9 } } });
    expect(d.state.strips[0].hall).toBe(0.9);
    d.setScene('close');
    expect(d.state.strips[0].gain).toBe(-5);
    expect(d.state.strips[0].hall).not.toBe(0.9);
    d.voice(0, 'choir');
    expect([d.state.strips[0].gain, d.state.strips[0].trim]).toEqual([0, DESK.get('choir')!.strip.trim]);
  });
  it('is kept and put back whole', () => {
    const d = new Desk(() => {}, voicing), e = new Desk(() => {}, voicing);
    for (const x of [d, e]) x.voice(0, 'tambura');
    d.setScene('tape');
    d.setAmounts({ cloud: 1.4 });
    d.set({ hall: { decay: 5 }, strips: { 0: { pan: -0.4 } } });
    e.restore(JSON.parse(JSON.stringify(d.save())));
    expect(e.state).toEqual(d.state);
  });
});
