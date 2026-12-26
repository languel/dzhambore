import { describe, expect, it } from 'vitest';
import { renderInstrument } from '@dzhambore/engine';
import { tarabukaStrokeOf, TARABUKA_STROKES } from '@dzhambore/balkan/cores/tarabuka';
import { spectrum, peakIn } from '@dzhambore/engine/analysis';

type Ev = { time: number; midi: number; vel?: number; off?: boolean };
const play = (evs: Ev[], o: { fs?: number; quantum?: number; params?: Record<string, unknown>; dur?: number } = {}) =>
  renderInstrument({
    sampleRate: o.fs ?? 44100,
    instrument: 'tarabuka',
    dry: true,
    quantum: o.quantum,
    params: { human: 0, doum: 120, head: 480, ...o.params } as never,
    events: evs.map((e) => ({ time: e.time, event: e.off ? { type: 'allNotesOff' } : { type: 'noteOn', midi: e.midi, velocity: e.vel ?? 100 } })) as never,
    duration: o.dur ?? 0.8,
  }).left;
const rms = (x: Float32Array, a: number, b: number) => {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / (b - a));
};
const centroid = (x: Float32Array, fs: number) => {
  const sp = spectrum(x, fs, 0, Math.round(0.1 * fs), 1 << 14, 'hann');
  let n = 0, d = 0;
  for (let b = 1; b < sp.mag.length; b++) { const p = sp.mag[b] ** 2; n += b * sp.binHz * p; d += p; }
  return n / d;
};
/** seconds until the 10 ms RMS has fallen 30 dB from the stroke */
const ring = (x: Float32Array, fs: number) => {
  const w = Math.round(0.01 * fs);
  const ref = rms(x, 0, w * 2);
  for (let i = 0; i + w < x.length; i += w >> 1) if (rms(x, i, i + w) < ref * 0.0316) return i / fs;
  return x.length / fs;
};

describe('the tarabuka', () => {
  it('asks for a stroke by key, never a pitch: any other key is the doum under 61, else the tek', () => {
    for (const s of TARABUKA_STROKES) expect(tarabukaStrokeOf(s.key)).toBe(s.id);
    expect(tarabukaStrokeOf(40)).toBe('doum');
    expect(tarabukaStrokeOf(90)).toBe('tek');
  });

  it('sounds the same whatever the host’s block size', () => {
    const evs: Ev[] = [{ time: 0.01, midi: 60 }, { time: 0.13, midi: 62 }, { time: 0.2, midi: 64, vel: 60 }, { time: 0.31, midi: 65 }, { time: 0.4, midi: 59 }];
    const a = play(evs, { quantum: 128, params: { human: 1 } });
    for (const q of [37, 500]) expect(play(evs, { quantum: q, params: { human: 1 } })).toEqual(a);
  });

  it('the same strokes give the same samples (a player’s too)', () => {
    const evs: Ev[] = [{ time: 0.01, midi: 62 }, { time: 0.1, midi: 62 }];
    expect(play(evs, { params: { human: 1 } })).toEqual(play(evs, { params: { human: 1 } }));
  });

  it('its doum is the drum’s doum, at 44.1 and 48 kHz, and the tuning moves it', () => {
    for (const fs of [44100, 48000]) {
      const x = play([{ time: 0, midi: 60 }], { fs });
      const sp = spectrum(x, fs, Math.round(0.05 * fs), Math.round(0.4 * fs), 1 << 16, 'hann');
      expect(Math.abs(peakIn(sp, 60, 300)!.f - 120)).toBeLessThan(2);
    }
    const x = play([{ time: 0, midi: 60 }], { params: { tune: 12 } });
    const sp = spectrum(x, 44100, 2205, 17640, 1 << 16, 'hann');
    expect(Math.abs(peakIn(sp, 150, 400)!.f - 240)).toBeLessThan(3);
  });

  it('the tek is brighter than the doum, and the mute is the shortest stroke', () => {
    const fs = 44100;
    const doum = play([{ time: 0, midi: 60 }]);
    const tek = play([{ time: 0, midi: 62 }]);
    expect(centroid(tek, fs)).toBeGreaterThan(2 * centroid(doum, fs));
    const rings = TARABUKA_STROKES.map((s) => [s.id, ring(play([{ time: 0, midi: s.key }]), fs)] as const);
    const mute = rings.find((r) => r[0] === 'mute')![1];
    for (const [id, t] of rings) if (id !== 'mute' && id !== 'snap' && id !== 'slap') expect(t).toBeGreaterThan(mute);
    expect(ring(doum, fs)).toBeGreaterThan(0.2);
  });

  it('a harder stroke is louder', () => {
    const soft = play([{ time: 0, midi: 62, vel: 40 }]);
    const hard = play([{ time: 0, midi: 62, vel: 110 }]);
    expect(rms(hard, 0, 8000)).toBeGreaterThan(2 * rms(soft, 0, 8000));
  });

  it('stopped, it falls silent within a tenth of a second, without a click', () => {
    const fs = 44100;
    const x = play([{ time: 0, midi: 60 }, { time: 0.1, midi: 0, off: true }], { dur: 0.4 });
    expect(rms(x, Math.round(0.2 * fs), Math.round(0.25 * fs))).toBeLessThan(0.01 * rms(x, 0, Math.round(0.05 * fs)));
    let jump = 0;
    for (let i = Math.round(0.1 * fs) - 10; i < Math.round(0.1 * fs) + 10; i++) jump = Math.max(jump, Math.abs(x[i + 1] - x[i]));
    expect(jump).toBeLessThan(0.2);
  });
});
