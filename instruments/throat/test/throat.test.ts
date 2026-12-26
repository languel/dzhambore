// The throats: a pitch that muscles make and the ear holds, bodies that change under it, the same whatever the block.
import { describe, expect, it } from 'vitest';
import { type InstrumentEvent, renderInstrument } from '@dzhambore/engine';
import { throat } from '@dzhambore/throat';
import { atRest, Folds } from '../src/cores/folds.ts';
import { LESHY, MAN, way, WOMAN } from '../src/cores/body.ts';

const FS = 48000;
type Timed = [time: number, event: InstrumentEvent];
const on = (midi: number, velocity = 85): InstrumentEvent => ({ type: 'noteOn', midi, velocity });
const off = (midi: number): InstrumentEvent => ({ type: 'noteOff', midi });
const still = { vibrato: 0, human: 0 };
const play = (id: string, duration: number, events: Timed[], params: Record<string, unknown> = {}, quantum = 128, sampleRate = FS) =>
  renderInstrument({ instrument: id, sampleRate, params: { ...still, ...params }, duration, quantum, events: events.map(([time, event]) => ({ time, event })) });
const rms = (x: Float32Array, from: number, to: number) => Math.sqrt(x.subarray(from * FS, to * FS).reduce((s, v) => s + v * v, 0) / ((to - from) * FS));
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** how alike the sound at t is to itself a period of `f` later (1: the same) */
function alike(x: Float32Array, t: number, f: number, fs = FS): number {
  const a = x.subarray(Math.round(t * fs), Math.round((t + 0.12) * fs));
  let best = -1;
  for (let lag = Math.floor((fs / f) * 0.99); lag <= (fs / f) * 1.01; lag++) {
    let c = 0, p = 1e-12, q = 1e-12;
    for (let i = 0; i + lag < a.length; i++) {
      c += a[i] * a[i + lag];
      p += a[i] ** 2;
      q += a[i + lag] ** 2;
    }
    best = Math.max(best, c / Math.sqrt(p * q));
  }
  return best;
}
/** the pitch at t against a note (cents), by autocorrelation within a fifth of it */
function cents(x: Float32Array, t: number, midi: number, fs = FS): number {
  const a = x.subarray(Math.round(t * fs), Math.round((t + 0.08) * fs)), n = a.length >> 1, T = fs / hz(midi), r: number[] = [];
  let at = Math.floor(T / 1.5);
  for (let lag = at - 1; lag < T * 1.5 + 2; lag++) {
    let c = 0, p = 1e-12, q = 1e-12;
    for (let i = 0; i < n; i++) {
      c += a[i] * a[i + lag];
      p += a[i] ** 2;
      q += a[i + lag] ** 2;
    }
    r[lag] = c / Math.sqrt(p * q);
    if (lag > at && lag < T * 1.5 && r[lag] > r[at]) at = lag;
  }
  const lag = at + (0.5 * (r[at - 1] - r[at + 1])) / (r[at - 1] - 2 * r[at] + r[at + 1]);
  return 1200 * Math.log2(fs / lag / hz(midi));
}
/** the level of the note's harmonic k (dB) */
function harmonic(x: Float32Array, midi: number, k: number): number {
  const y = x.subarray(0.4 * FS, 0.7 * FS), w = (2 * Math.PI * hz(midi) * k) / FS;
  let a = 0, b = 0;
  for (let i = 0; i < y.length; i++) {
    const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / y.length);
    a += h * y[i] * Math.cos(w * i);
    b += h * y[i] * Math.sin(w * i);
  }
  return 10 * Math.log10(a * a + b * b + 1e-12);
}

describe('the throats', () => {
  for (const id of ['throat-low', 'throat-high'])
    it(`${id} sings every vowel in tune over its compass`, () => {
      const d = throat.instruments.find((i) => i.id === id)!;
      for (const vowel of [0, 1, 2, 3, 4, 5])
        for (const midi of [d.lo + 2, d.centre, d.hi - 2]) {
          const x = play(id, 0.65, [[0, on(midi)]], { vowel }).left, what = `${id} ${'uoaъei'[vowel]} ${midi}`;
          expect(Math.abs(cents(x, 0.5, midi)), what).toBeLessThan(25);
          expect(rms(x, 0.4, 0.6), what).toBeGreaterThan(0.1);
        }
    });

  it('every one sounds over its compass, and is silent after', () => {
    for (const d of throat.instruments)
      for (const midi of [d.lo, d.centre, d.hi]) {
        const x = play(d.id, 1.1, [[0, on(midi)], [0.5, off(midi)]], {}).left;
        expect(rms(x, 0.3, 0.5), `${d.id} ${midi}`).toBeGreaterThan(0.05);
        expect(Math.max(...x.map(Math.abs)), `${d.id} ${midi}`).toBeLessThan(0.99);
        expect(rms(x, 1.05, 1.1), `${d.id} ${midi}`).toBe(0);
      }
  });

  it('begins again after a rest as it began, on another note and vowel', () => {
    for (const d of throat.instruments) {
      const x = play(d.id, 2.4, [[0, on(d.centre)], [0.4, off(d.centre)], [1.3, { type: 'control', cc: 89, value: 5 }], [1.3, on(d.centre + 2)]], { growl: 0 }).left;
      expect(rms(x, 1.1, 1.3), d.id).toBe(0);
      expect(rms(x, 1.7, 2.3), d.id).toBeGreaterThan(0.05);
      expect(alike(x, 2.1, hz(d.centre + 2)), d.id).toBeGreaterThan(0.85);
    }
  });

  it('is the same whatever the block, and the same twice', () => {
    const line: Timed[] = [[0.003, on(55)], [0.0511, on(57)], [0.1, off(55)], [0.2, off(57)]];
    expect(play('throat-high', 0.3, line, { human: 1 }, 37).left).toEqual(play('throat-high', 0.3, line, { human: 1 }).left);
  });

  it('a chord is a singer to a key; one singer slurs, and goes back to the key still held', () => {
    const chord = play('throat-high', 0.5, [[0, on(62)], [0, on(64)], [0, on(69)]]);
    expect(chord.core.activeVoiceCount).toBe(3);
    const x = play('throat-low', 1.9, [[0, on(50)], [0.4, on(57)], [0.8, off(57)], [1.3, off(50)]], { legato: 1 });
    expect(x.core.activeVoiceCount).toBe(0);
    expect(Math.abs(cents(x.left, 0.65, 57))).toBeLessThan(25);
    expect(Math.abs(cents(x.left, 1.15, 50))).toBeLessThan(25);
    for (let t = 0.1; t < 1.25; t += 0.05) expect(rms(x.left, t, t + 0.05), `at ${t.toFixed(2)} s`).toBeGreaterThan(0.05);
  });

  it('keeps the note while the body changes, and without her ear does not', () => {
    const { core } = play('throat-low', 0.4, [[0, on(55)]]);
    const L = new Float32Array(FS * 0.6), R = new Float32Array(FS * 0.6);
    for (const body of [{ size: 0.75 }, { size: 1.3 }, { folds: 1.25 }, { weight: 1.4 }, { neck: 1.4 }]) {
      core.setParams({ size: 1, folds: 1, weight: 1, neck: 1, ...body });
      core.process(L, R, L.length);
      expect(Math.abs(cents(L, 0.5, 55)), JSON.stringify(body)).toBeLessThan(25);
      expect(rms(L, 0.1, 0.6), JSON.stringify(body)).toBeGreaterThan(0.05);
    }
    core.setParams({ neck: 1, ear: 0 });
    core.process(L, R, L.length);
    const alone = cents(L, 0.5, 55);
    core.schedule({ type: 'control', cc: 2, value: 1 });
    core.process(L, R, L.length);
    expect(Math.abs(cents(L, 0.5, 55) - alone)).toBeGreaterThan(8);
  });

  it('drops an octave when the false folds come in', () => {
    for (const midi of [40, 46, 50]) {
      const plain = play('throat-low', 0.7, [[0, on(midi)]], { vowel: 1, press: 0.6, breath: 0 }).left;
      const deep = play('throat-low', 0.7, [[0, on(midi)]], { vowel: 1, press: 0.6, breath: 0, growl: 0.85 }).left;
      expect(alike(plain, 0.5, hz(midi)), `${midi}`).toBeGreaterThan(0.95);
      // (every second period is another: only two together are the same again)
      expect(alike(deep, 0.5, hz(midi)), `${midi}`).toBeLessThan(0.85);
      expect(alike(deep, 0.5, hz(midi) / 2), `${midi}`).toBeGreaterThan(0.93);
    }
  });

  it('drops an octave under a note already sounding, and comes back', () => {
    const { core } = play('throat-low', 1, [[0, on(46)]], { vowel: 1, press: 0.6, breath: 0 });
    const L = new Float32Array(FS * 1.5), R = new Float32Array(FS * 1.5);
    core.setParams({ growl: 0.85 });
    core.process(L, R, L.length);
    expect(alike(L, 1.3, hz(46))).toBeLessThan(0.85);
    expect(alike(L, 1.3, hz(46) / 2)).toBeGreaterThan(0.93);
    core.setParams({ growl: 0 });
    core.process(L, R, L.length);
    expect(alike(L, 1.3, hz(46))).toBeGreaterThan(0.95);
  });

  it('whistles the harmonic it is told to', () => {
    for (const k of [8, 9, 10]) {
      const x = play('overtone', 0.75, [[0, on(50 + (k === 8 ? 3 : 0))]], { overtone: k }).left, midi = 50 + (k === 8 ? 3 : 0);
      const up = harmonic(x, midi, k) - Math.max(harmonic(x, midi, k - 2), harmonic(x, midi, k + 2));
      expect(up, `harmonic ${k}`).toBeGreaterThan(10);
    }
  });

  it('whispers without a pitch', () => {
    const x = play('throat-low', 0.6, [[0, on(55)]], { whisper: 1 }).left;
    expect(alike(x, 0.4, hz(55))).toBeLessThan(0.6);
    expect(rms(x, 0.3, 0.6)).toBeGreaterThan(0.01);
  });

  it('sings louder for a harder key, bends, and sings at another sample rate', () => {
    const at = (velocity: number) => rms(play('throat-high', 0.6, [[0, on(62, velocity)]]).left, 0.4, 0.6);
    expect(at(120) / at(30)).toBeGreaterThan(1.15);
    expect(Math.abs(cents(play('throat-high', 0.9, [[0, on(60)], [0.3, { type: 'bend', value: 2 }]]).left, 0.75, 62))).toBeLessThan(25);
    expect(Math.abs(cents(play('throat-high', 0.65, [[0, on(62)]], {}, 128, 44100).left, 0.5, 62, 44100))).toBeLessThan(25);
  });
});

describe('the bodies', () => {
  it('longer folds are lower, stretched ones higher', () => {
    const f = new Folds(), rate = (b: typeof MAN, ct: number, ta: number) => (f.muscles(b.folds, ct, ta, 0.5), atRest(f));
    expect(rate(LESHY, 0.3, 0.2)).toBeLessThan(rate(MAN, 0.3, 0.2));
    expect(rate(MAN, 0.3, 0.2)).toBeLessThan(rate(WOMAN, 0.3, 0.2));
    for (const ct of [0.1, 0.3, 0.5]) expect(rate(MAN, ct + 0.2, 0.2)).toBeGreaterThan(rate(MAN, ct, 0.2));
  });
  it('the overtone’s way climbs in every body', () => {
    for (const b of [MAN, WOMAN, LESHY]) {
      const w = way(b);
      for (let i = 1; i < w.length; i++) expect(w[i]).toBeGreaterThan(w[i - 1]);
      expect(w[w.length - 1] - w[0]).toBeGreaterThan(1);
    }
  });
});
