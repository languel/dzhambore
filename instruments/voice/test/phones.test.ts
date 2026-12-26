import { describe, expect, it } from 'vitest';
import { renderInstrument } from '@dzhambore/engine';
import { CC_CODA, CC_ONSET, CC_VOWEL, parseSyllable, PHONE_INDEX } from '@dzhambore/voice/cores/phones';
import { levelTrack, spectralFrames } from '@dzhambore/engine/analysis';

const fs = 48000;
/** one syllable on E4 from 0.2 s to 1.0 s, sent as the ABC side sends it */
const sing = (word: string, quantum?: number, diction = 1) => {
  const s = parseSyllable(word);
  const ev: { time: number; event: object }[] = [];
  s.onset.forEach((c, k) => ev.push({ time: 0.2, event: { type: 'control', cc: CC_ONSET, value: PHONE_INDEX[c] + 1 + (s.vowel === null && k === s.onset.length - 1 ? 64 : 0) } }));
  ev.push({ time: 0.2, event: { type: 'control', cc: CC_VOWEL, value: s.vowel ?? 3 } });
  ev.push({ time: 0.2, event: { type: 'noteOn', midi: 64, velocity: 90 } });
  for (const c of s.coda) ev.push({ time: 1, event: { type: 'control', cc: CC_CODA, value: PHONE_INDEX[c] + 1 } });
  ev.push({ time: 1, event: { type: 'noteOff', midi: 64 } });
  return renderInstrument({ sampleRate: fs, instrument: 'choir', dry: true, quantum, params: { human: 0, diction } as never, events: ev as never, duration: 1.4 }).left;
};
const level = (x: Float32Array, a: number, b: number) => {
  const L = levelTrack(x, fs, 0.01);
  let s = 0;
  for (let j = Math.round(a / 0.01); j < Math.round(b / 0.01); j++) s += 10 ** (L.db[j] / 10);
  return 10 * Math.log10(s / Math.round((b - a) / 0.01));
};
const centroid = (x: Float32Array, a: number, b: number) => {
  const fr = spectralFrames(x, fs, 1024, 240).filter((f) => f.t >= a && f.t < b);
  return fr.reduce((p, f) => p + f.centroid, 0) / fr.length;
};

describe('a sung syllable read', () => {
  it('reads Bulgarian in Cyrillic and in Latin letters alike, and English well enough', () => {
    expect(parseSyllable('Зла')).toEqual({ onset: ['z', 'l'], vowel: 2, coda: [] });
    expect(parseSyllable('zla')).toEqual(parseSyllable('Зла'));
    expect(parseSyllable('дъж')).toEqual({ onset: ['d'], vowel: 3, coda: ['zh'] });
    expect(parseSyllable('dazh').coda).toEqual(['zh']);
    expect(parseSyllable('цвет')).toEqual({ onset: ['t_', 's', 'v'], vowel: 4, coda: ['t'] });
    expect(parseSyllable('щом').onset).toEqual(['sh', 't']);
    expect(parseSyllable('юг')).toEqual({ onset: ['j'], vowel: 0, coda: ['g'] });
    expect(parseSyllable('Джур')).toEqual({ onset: ['d_', 'zh'], vowel: 0, coda: ['r'] });
    expect(parseSyllable('night')).toEqual({ onset: ['n'], vowel: 5, coda: ['g', 'h', 't'] });
    expect(parseSyllable('stay')).toEqual({ onset: ['s', 't'], vowel: 4, coda: ['j'] });
    expect(parseSyllable('mmm')).toEqual({ onset: ['m'], vowel: null, coda: [] });
    expect(parseSyllable('ст')).toEqual({ onset: ['s', 't'], vowel: 3, coda: [] });
  });
});

describe('the choir’s consonants (crisp: diction 1, the gestures as measured)', () => {
  const a = sing('a');
  const vowelDb = level(a, 0.4, 0.9);
  it('an s hisses high at its narrowing, under its vowel; an sh lower', () => {
    const s = sing('sa');
    expect(centroid(s, 0.22, 0.29)).toBeGreaterThan(4500);
    expect(centroid(sing('sha'), 0.22, 0.29)).toBeLessThan(centroid(s, 0.22, 0.29) - 800);
    const d = vowelDb - level(s, 0.22, 0.29);
    expect(d).toBeGreaterThan(5);
    expect(d).toBeLessThan(16);
  });
  it('a t is a silence, then its burst and the vowel', () => {
    const t = sing('ta');
    expect(level(t, 0.21, 0.26)).toBeLessThan(vowelDb - 30);
    expect(level(t, 0.4, 0.9)).toBeGreaterThan(vowelDb - 1.5);
  });
  it('an m hums low through the nose, under its vowel; mmm hums the whole note and ends closed', () => {
    const m = sing('ma');
    expect(centroid(m, 0.21, 0.26)).toBeLessThan(700);
    const d = vowelDb - level(m, 0.21, 0.26);
    expect(d).toBeGreaterThan(5);
    expect(d).toBeLessThan(18);
    const hum = sing('mmm');
    expect(centroid(hum, 0.4, 0.9)).toBeLessThan(800);
    expect(level(hum, 0.4, 0.9)).toBeGreaterThan(vowelDb - 18);
    expect(level(hum, 1.15, 1.3)).toBeLessThan(vowelDb - 40);
  });
  it('a coda is sung as the note ends: an s after the vowel, then silence', () => {
    const as = sing('as');
    expect(centroid(as, 1.01, 1.06)).toBeGreaterThan(4500);
    expect(level(as, 1.2, 1.35)).toBeLessThan(vowelDb - 40);
  });
  it('is the same samples at every host block size, with words', () => {
    for (const w of ['zdrav', 'mmm', 'sht']) {
      const x = sing(w, 128), y = sing(w, 37);
      let d = 0;
      for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(x[i] - y[i]));
      expect(d, w).toBe(0);
    }
  });
});

describe('soft diction (the default, 0.3): heard, and part of the line', () => {
  const soft = (w: string) => sing(w, undefined, 0.3);
  const vowelDb = level(sing('a'), 0.4, 0.9);
  // the largest rise of level from one 5 ms frame to the next, over a stretch (dB)
  const jump = (x: Float32Array, a: number, b: number) => {
    const L = levelTrack(x, fs, 0.005);
    let m = 0;
    for (let j = Math.round(a / 0.005) + 1; j < Math.round(b / 0.005); j++) m = Math.max(m, L.db[j] - L.db[j - 1]);
    return m;
  };
  it('an s is still a hiss, softer and darker than spoken', () => {
    const crisp = sing('sa'), s = soft('sa');
    const dc = vowelDb - level(crisp, 0.22, 0.29), ds = vowelDb - level(s, 0.22, 0.29);
    expect(centroid(s, 0.22, 0.29)).toBeLessThan(centroid(crisp, 0.22, 0.29) - 1000);
    expect(centroid(s, 0.22, 0.29)).toBeGreaterThan(1200);
    expect(ds).toBeGreaterThan(dc - 3);
  });
  it('a t: the voice hums on through its closure and its release is no crack', () => {
    const crisp = sing('ta'), t = soft('ta');
    expect(level(t, 0.21, 0.26)).toBeGreaterThan(level(crisp, 0.21, 0.26) + 10);
    expect(jump(t, 0.2, 0.4)).toBeLessThan(jump(crisp, 0.2, 0.4) - 6);
    expect(level(t, 0.4, 0.9)).toBeGreaterThan(vowelDb - 1.5);
  });
  it('is the same samples at every host block size', () => {
    const x = renderSoft(128), y = renderSoft(37);
    let d = 0;
    for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(x[i] - y[i]));
    expect(d).toBe(0);
  });
});
function renderSoft(quantum: number) {
  return sing('zdrav', quantum, 0.3);
}
