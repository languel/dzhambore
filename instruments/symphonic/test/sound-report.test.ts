import { describe, expect, it } from 'vitest';
import { findDropouts, floorBands, harmonicNoise, levelTrack, powerSpectrum, soundReport, spectrumFloor } from '@dzhambore/engine/analysis';

const fs = 48000;
const tone = (sec: number, f0: number, noise = 0, seed = 1) => {
  const x = new Float32Array(Math.round(sec * fs));
  let s = seed;
  for (let i = 0; i < x.length; i++) {
    s = (s * 16807) % 2147483647;
    let v = 0;
    for (let h = 1; h <= 6; h++) v += Math.sin((2 * Math.PI * h * f0 * i) / fs) / h;
    x[i] = 0.2 * v + noise * ((s / 2147483647) * 2 - 1);
  }
  return x;
};

describe('a sound’s report', () => {
  it('finds a 40 ms dropout, and none in a steady tone', () => {
    const x = tone(2, 220);
    expect(findDropouts(levelTrack(x, fs))).toHaveLength(0);
    for (let i = Math.round(1.0 * fs); i < Math.round(1.04 * fs); i++) x[i] *= 0.05;
    const d = findDropouts(levelTrack(x, fs));
    expect(d).toHaveLength(1);
    expect(d[0].at).toBeCloseTo(1.0, 1);
    expect(d[0].depth).toBeGreaterThan(20);
  });
  it('does not call a note’s end a dropout', () => {
    const x = tone(2, 220);
    for (let i = fs; i < x.length; i++) x[i] = 0;
    expect(findDropouts(levelTrack(x, fs))).toHaveLength(0);
  });
  it('tells the harmonics from the noise between them, band by band', () => {
    const clean = harmonicNoise(tone(1, 220), fs, [220], 0.1, 0.9);
    const noisy = harmonicNoise(tone(1, 220, 0.05), fs, [220], 0.1, 0.9);
    expect(clean[1].noise).toBeLessThan(clean[1].harm - 40);
    // white noise: its floor is over the harmonics high up, where they have none
    expect(noisy[7].noise).toBeGreaterThan(noisy[7].harm);
    expect(noisy[7].noise).toBeGreaterThan(clean[7].noise + 30);
  });
  it('reads a click, digital silence, clipping and NaN', () => {
    const x = tone(1, 220);
    x[24000] += 0.9;
    for (let i = 30000; i < 30500; i++) x[i] = 0;
    x[100] = 1;
    x[200] = NaN;
    const r = soundReport(x, fs);
    expect(r.clicks.some((t) => Math.abs(t - 0.5) < 0.01)).toBe(true);
    expect(r.silences).toHaveLength(1);
    expect(r.clipped).toBe(1);
    expect(r.nans).toBe(1);
  });
  it('puts the centroid of a low tone under that of white noise', () => {
    expect(soundReport(tone(1, 220), fs).centroid.mean).toBeLessThan(1000);
    expect(soundReport(tone(1, 220, 0.3), fs).centroid.mean).toBeGreaterThan(5000);
  });
  it('finds the floor under a spectrum without being told the notes: a tone’s harmonics stand over it, white noise is it', () => {
    const read = (x: Float32Array) => {
      const P = powerSpectrum(x, 4096, 8);
      return floorBands(P, spectrumFloor(P, fs, 4096), fs, 4096);
    };
    const clean = read(tone(1, 220));
    expect(clean[1].harm).toBeGreaterThan(clean[1].noise + 30);
    const noisy = read(tone(1, 220, 0.05));
    // above the sixth harmonic there is only the noise: nearly all of it is floor
    expect(noisy[7].noise).toBeGreaterThan(noisy[7].harm + 3);
    expect(noisy[7].noise).toBeGreaterThan(clean[7].noise + 30);
  });
  it('calls neither a drum’s strokes nor the space between them a fault', () => {
    // a stroke every 0.15 s: a burst of noise and a ring decaying 30 dB before the next
    const x = new Float32Array(2 * fs);
    let r = 7;
    for (let s = 0; s < x.length; s += Math.round(0.15 * fs))
      for (let i = 0; i < 0.15 * fs && s + i < x.length; i++) {
        r = (r * 16807) % 2147483647;
        const e = Math.exp(-i / (0.02 * fs));
        x[s + i] = 0.5 * e * (Math.sin((2 * Math.PI * 90 * i) / fs) + (i < 0.004 * fs ? (r / 2147483647) * 2 - 1 : 0));
      }
    const rep = soundReport(x, fs);
    expect(rep.dropouts).toHaveLength(0);
    expect(rep.clicks).toHaveLength(0);
  });
});
