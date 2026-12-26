// The chant: two pairs of folds locking two to one by themselves, on the note, for any singer; plain above; quiet after.
import { describe, expect, it } from 'vitest';
import { LIPS, TBY, VELUM } from '@dzhambore/voice/cores/anatomy';
import { ChantCore, mouthPath, type ChantParams } from '@dzhambore/voice/cores/chant';

const fs = 48000;
function sing(midi: number, o: { vel?: number; player?: number; params?: Partial<ChantParams>; sec?: number; off?: number; fs?: number } = {}): Float32Array {
  const rate = o.fs ?? fs, c = new ChantCore({ sampleRate: rate, dry: true, player: o.player, params: o.params }), n = Math.round((o.sec ?? 2) * rate), L = new Float32Array(n), R = new Float32Array(n);
  c.schedule({ type: 'noteOn', midi, velocity: o.vel ?? 85 }, 0);
  if (o.off) c.schedule({ type: 'noteOff', midi }, Math.round(o.off * rate));
  for (let i = 0; i < n; i += 256) c.process(L.subarray(i, Math.min(n, i + 256)), R.subarray(i, Math.min(n, i + 256)), Math.min(256, n - i));
  return L;
}
/** how alike the sound is to itself a lag later, from second `at` */
function like(x: Float32Array, lag: number, at: number, len: number): number {
  let s = 0, p = 0, q = 0;
  for (let i = at; i < at + len; i++) { s += x[i] * x[i + lag]; p += x[i] ** 2; q += x[i + lag] ** 2; }
  return s / Math.sqrt(p * q + 1e-30);
}
function period(x: Float32Array, midi: number, rate = fs, at = 1.4): { cents: number; r: number; half: number } {
  const T = rate / (440 * 2 ** ((midi - 69) / 12)), a = Math.round(at * rate);
  let r = -1, l = 0;
  for (let k = Math.floor(T * 0.94); k < T * 1.06; k++) { const v = like(x, k, a, Math.round(2 * T)); if (v > r) { r = v; l = k; } }
  return { cents: 1200 * Math.log2(T / l), r, half: like(x, Math.round(l / 2), a, Math.round(2 * T)) };
}
const rms = (x: Float32Array, a: number, b: number) => Math.sqrt(x.subarray(Math.round(a * fs), Math.round(b * fs)).reduce((s, v) => s + v * v, 0) / ((b - a) * fs));

describe('the chant', () => {
  it('falls an octave by itself: every other beat of the folds held back, on the note, whoever sings', () => {
    for (const m of [29, 33, 36, 38, 41]) for (const player of [0, 1, 2]) {
      const p = period(sing(m, { player }), m);
      expect(p.r, `${m} singer ${player}: repeats`).toBeGreaterThan(0.85);
      expect(Math.abs(p.cents), `${m} singer ${player}: on the note`).toBeLessThan(50);
      expect(p.half, `${m} singer ${player}: two beats unlike`).toBeLessThan(0.85);
    }
  });
  it('with the false folds apart is a plain bass voice, and above G2 always', () => {
    for (const [m, params] of [[41, { grind: 0 }], [46, {}], [53, {}], [60, {}]] as [number, Partial<ChantParams>][]) {
      const p = period(sing(m, { params }), m);
      expect(p.r, `${m}`).toBeGreaterThan(0.9);
      expect(Math.abs(p.cents), `${m}`).toBeLessThan(50);
    }
  });
  it('is louder for a harder note, never past full scale, and gone half a second after it is let go', () => {
    const x = sing(36, { vel: 50, off: 1.2, sec: 2 }), y = sing(36, { vel: 115, off: 1.2, sec: 2 });
    expect(rms(y, 0.6, 1.1)).toBeGreaterThan(1.3 * rms(x, 0.6, 1.1));
    expect(y.reduce((a, v) => Math.max(a, Math.abs(v)), 0)).toBeLessThan(1);
    expect(rms(y, 1.75, 1.95)).toBeLessThan(0.002 * rms(y, 0.6, 1.1));
  });
  it('keeps its hold while it moves: starts, steps and leaps on the note meant, never an octave out', () => {
    // (the note meant is known at each moment, the singer's own glide: the sound repeats at it, and not at half of it)
    const cases: [string, [number, number, number][], number, number, number][] = [
      ['a soft start', [[36, 0, 0.8]], 0.2, 0.7, 45], ['a hard start', [[43, 0, 0.8]], 0.17, 0.7, 120],
      ['a step', [[36, 0, 0.7], [38, 0.7, 1.4]], 0.68, 1.3, 85], ['a fourth', [[36, 0, 0.7], [41, 0.7, 1.4]], 0.9, 1.3, 85],
      ['an octave down', [[43, 0, 0.7], [31, 0.7, 1.6]], 1.05, 1.5, 85], ['from the plain voice', [[48, 0, 0.7], [36, 0.7, 1.6]], 1.05, 1.5, 85],
    ];
    for (const [name, notes, from, to, velocity] of cases) for (const player of [0, 1]) {
      const c = new ChantCore({ sampleRate: fs, dry: true, player }), n = Math.round((to + 0.12) * 375) * 128, L = new Float32Array(n), R = new Float32Array(n), f: number[] = [];
      for (const [midi, a, b] of notes) { c.schedule({ type: 'noteOn', midi, velocity }, Math.round(a * fs)); c.schedule({ type: 'noteOff', midi }, Math.round(b * fs)); }
      for (let i = 0; i < n; i += 128) { c.process(L.subarray(i, i + 128), R.subarray(i, i + 128), 128); f.push(c.probe()?.f ?? 0); }
      let lost = 0, all = 0;
      for (let t = from; t < to; t += 0.01) {
        const T = fs / f[Math.round(t * 375)], a = Math.round(t * fs);
        let r = -1, h = -1;
        for (let l = Math.floor(0.94 * T); l < 1.06 * T; l += 2) r = Math.max(r, like(L, l, a - Math.round(T), Math.round(1.5 * T)));
        for (let l = Math.floor(0.47 * T); l < 0.53 * T; l += 2) h = Math.max(h, like(L, l, a - Math.round(T), Math.round(1.5 * T)));
        all++;
        if (r < 0.75 || h > 0.93) lost++;
      }
      expect(lost / all, `${name}, singer ${player}`).toBeLessThan(0.1);
    }
  });
  it('a soft note opens out of a hum and closes back into one, each part in its own time', () => {
    const c = new ChantCore({ sampleRate: fs, dry: true }), b = new Float32Array(480), at: Record<number, Float64Array> = {};
    c.schedule({ type: 'noteOn', midi: 36, velocity: 45 }, 0); c.schedule({ type: 'noteOff', midi: 36 }, fs);
    for (let i = 1; i <= 130; i++) { c.process(b, b, 480); if ([8, 90, 118].includes(i)) at[i] = Float64Array.from(c.probe()!.parts); }
    expect(at[8][LIPS]).toBeLessThan(0.2);
    expect(at[90][LIPS]).toBeGreaterThan(at[8][LIPS] + 0.25);
    expect(at[118][LIPS]).toBeLessThan(at[90][LIPS] - 0.2);
    expect(at[8][VELUM]).toBeGreaterThan(0.5);
    expect(at[90][VELUM]).toBeLessThan(0);
    expect(at[8][TBY]).toBeGreaterThan(at[90][TBY] + 0.3);
  });
  it('the mouth’s path climbs without turning back, and holds its first resonance', () => {
    const { f1, f2 } = mouthPath();
    for (let i = 1; i < f2.length; i++) expect(f2[i]).toBeGreaterThan(f2[i - 1]);
    expect(f2[0]).toBeLessThan(720);
    expect(f2[f2.length - 1]).toBeGreaterThan(1500);
    expect(Math.min(...f1)).toBeGreaterThan(300);
    expect(Math.max(...f1)).toBeLessThan(480);
  });
  it('stays finite and on its note at every rate and at its controls’ ends', () => {
    for (const rate of [22050, 44100, 96000]) expect(period(sing(36, { fs: rate }), 36, rate).r, `${rate}`).toBeGreaterThan(0.8);
    for (const params of [{ mouth: 0, overtone: 1 }, { mouth: 1, overtone: 0 }, { effort: 0 }, { effort: 1, breath: 3 }, { singers: 4, spread: 2, drift: 2 }, { lips: 1, nose: 1 }, { shaping: 2 }, { shaping: 0 }]) {
      const x = sing(36, { params, vel: 120 });
      expect(x.every(Number.isFinite)).toBe(true);
      expect(rms(x, 1, 1.9), JSON.stringify(params)).toBeGreaterThan(5e-3);
    }
  });
});
