import { describe, expect, it } from 'vitest';
import { createCore, renderInstrument } from '@dzhambore/engine';

type Ev = [midi: number, t0: number, t1: number, vel?: number];
const play = (notes: Ev[], o: { fs?: number; quantum?: number; params?: Record<string, unknown>; dur?: number } = {}) =>
  renderInstrument({
    sampleRate: o.fs ?? 48000,
    instrument: 'accordion',
    dry: true,
    quantum: o.quantum,
    params: { human: 0, ...o.params } as never,
    events: notes
      .flatMap(([m, a, b, v]) => [
        { time: a, event: { type: 'noteOn', midi: m, velocity: v ?? 96 } },
        { time: b, event: { type: 'noteOff', midi: m } },
      ])
      .sort((x, y) => x.time - y.time) as never,
    duration: o.dur ?? 1.2,
  });
const rmsDb = (x: Float32Array, fs: number, a: number, b: number) => {
  let s = 0;
  const i0 = Math.round(a * fs), i1 = Math.round(b * fs);
  for (let i = i0; i < i1; i++) s += x[i] * x[i];
  return 10 * Math.log10(s / (i1 - i0) + 1e-30);
};
/** the pitch heard (cents from `f`): the harmonic sieve over the first eight partials, ±40 ¢ in steps of 0.5 */
const sieve = (x: Float32Array, fs: number, f: number, a: number, b: number) => {
  const i0 = Math.round(a * fs), i1 = Math.round(b * fs);
  let best = -1, at = 0;
  for (let c = -40; c <= 40; c += 0.5) {
    const f0 = f * 2 ** (c / 1200);
    let e = 0;
    for (let h = 1; h <= 8 && h * f0 < 0.45 * fs; h++) {
      const c2 = 2 * Math.cos((2 * Math.PI * h * f0) / fs);
      let s1 = 0, s2 = 0;
      for (let i = i0; i < i1; i++) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - i0)) / (i1 - i0));
        const s0 = x[i] * w + c2 * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      e += Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c2 * s1 * s2));
    }
    if (e > best) { best = e; at = c; }
  }
  return at;
};

describe('the accordion’s reeds', () => {
  it('speak on their pitch across the keyboard and the rates: within 8 ¢ (the pressure flattens them a few cents, as a reed’s)', () => {
    for (const fs of [22050, 44100, 48000, 96000])
      for (const m of [43, 57, 69, 81, 93]) {
        if (440 * 2 ** ((m - 69) / 12) * 8 > 0.45 * fs && m > 81) continue;
        const x = play([[m, 0, 0.9]], { fs, params: { register: 0 } }).left;
        const c = sieve(x, fs, 440 * 2 ** ((m - 69) / 12), 0.4, 0.85);
        expect(Math.abs(c), `midi ${m} at ${fs}: ${c} ¢`).toBeLessThan(8);
        expect(c, `midi ${m} at ${fs}: not sharp (3 ¢ at most, a coarse rate's)`).toBeLessThanOrEqual(3);
      }
  });

  it('a harder key speaks sooner, louder and flatter; the softest still speaks', () => {
    const fs = 48000;
    const soft = play([[69, 0, 1.5, 20]], { dur: 1.6, params: { register: 0 } }).left;
    const hard = play([[69, 0, 1.5, 127]], { dur: 1.6, params: { register: 0 } }).left;
    expect(rmsDb(soft, fs, 1.1, 1.45)).toBeGreaterThan(-90);
    expect(rmsDb(hard, fs, 1.1, 1.45) - rmsDb(soft, fs, 1.1, 1.45)).toBeGreaterThan(12);
    // (40 ms in: the hard key has spoken, the soft one is still growing)
    expect(rmsDb(hard, fs, 0.03, 0.05) - rmsDb(hard, fs, 1.1, 1.45)).toBeGreaterThan(-6);
    expect(rmsDb(soft, fs, 0.03, 0.05) - rmsDb(soft, fs, 1.1, 1.45)).toBeLessThan(-10);
    expect(sieve(hard, fs, 440, 0.8, 1.4)).toBeLessThan(sieve(soft, fs, 440, 0.8, 1.4));
  });

  it('the musette beats: the violin register’s level wavers at the reeds’ difference, the clarinet’s does not', () => {
    const fs = 48000;
    const wob = (register: number) => {
      const x = play([[69, 0, 3]], { dur: 3, params: { register, musette: 20 } }).left;
      const e: number[] = [];
      for (let t = 0.8; t < 2.9; t += 0.01) e.push(rmsDb(x, fs, t, t + 0.01));
      return Math.max(...e) - Math.min(...e);
    };
    expect(wob(1)).toBeGreaterThan(6);
    expect(wob(0)).toBeLessThan(2);
  });

  it('is quiet once its keys are let go: under −90 dB 0.15 s after', () => {
    const fs = 48000;
    const x = play([[57, 0, 0.5], [64, 0, 0.5], [69, 0.1, 0.5]], { dur: 0.8, params: { register: 5 } }).left;
    expect(rmsDb(x, fs, 0.65, 0.8)).toBeLessThan(-90);
  });

  it('is deterministic with its player, and twelve keys sound together', () => {
    const notes: Ev[] = [41, 45, 48, 52, 55, 59, 62, 65, 69, 72, 76, 79].map((m, i) => [m, 0.01 * i, 0.6]);
    const a = play(notes, { params: { human: 1, register: 5 }, dur: 0.7 });
    const b = play(notes, { params: { human: 1, register: 5 }, dur: 0.7 });
    expect(Array.from(a.left)).toEqual(Array.from(b.left));
    const core = createCore({ instrument: 'accordion', sampleRate: 48000, dry: true });
    notes.forEach(([m]) => core.schedule({ type: 'noteOn', midi: m, velocity: 90 }));
    const L = new Float32Array(128), R = new Float32Array(128);
    for (let i = 0; i < 40; i++) core.process(L, R, 128);
    expect(core.activeVoiceCount).toBe(12);
  });
});
