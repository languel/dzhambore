// The gadulka: the bowed strings' core (bowed.ts) with three melody strings stopped by the nail, ten sympathetic
// strings under them and a small, damped carved body (gadulka.ts). The violin, viola, cello and bass are unchanged by
// what let it in (a string that is never bowed, a finger's loss of the design's own): golden.test.ts holds them.
import { describe, expect, it } from 'vitest';
import { BowedCore } from '@dzhambore/symphonic/cores/bowed';
import { GADULKA, GADULKA_HI, GADULKA_LO } from '@dzhambore/balkan/cores/gadulka';
import { createCore } from '@dzhambore/engine';
import { FOLK_IDS, INSTRUMENT_INFO, isBowed } from '../../../test/support.ts';

const FS = 48000;
type Ev = [number, { type: 'noteOn'; midi: number; velocity: number } | { type: 'noteOff'; midi: number }];

function render(events: Ev[], seconds: number, params: object = { human: 0, vibrato: 0 }, fs = FS): Float32Array {
  const c = createCore({ instrument: 'gadulka', sampleRate: fs, dry: true, params: params as never });
  for (const [t, e] of events) c.schedule(e as never, Math.round(t * fs));
  const n = Math.round(seconds * fs), out = new Float32Array(n), L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < n; i += 128) { const k = Math.min(128, n - i); c.process(L, R, k); out.set(L.subarray(0, k), i); }
  return out;
}

/** the period (Hz) of a stretch: the shortest lag whose correlation is within 0.05 of the best between half and twice
 *  the note's (a signal of period P is as periodic at 2P), refined by a parabola */
function pitch(x: Float32Array, from: number, f: number, fs = FS): { f0: number; per: number } {
  const s0 = Math.round(from * fs), W = Math.round(0.2 * fs);
  const ac = (lag: number) => { let s = 0, a = 0, b = 0; for (let i = 0; i < W; i++) { s += x[s0 + i] * x[s0 + i + lag]; a += x[s0 + i] ** 2; b += x[s0 + i + lag] ** 2; } return s / Math.sqrt(a * b + 1e-20); };
  const lo = Math.floor(fs / (f * 2.1)), hi = Math.ceil(fs / (f / 2.1)), rs: number[] = [];
  for (let lag = lo; lag <= hi; lag++) rs[lag] = ac(lag);
  const top = Math.max(...rs.slice(lo));
  let lb = lo;
  for (let lag = lo + 1; lag < hi; lag++) if (rs[lag] >= top - 0.05 && rs[lag] >= rs[lag - 1] && rs[lag] >= rs[lag + 1]) { lb = lag; break; }
  const y1 = rs[lb - 1], y2 = rs[lb], y3 = rs[lb + 1], d = (0.5 * (y1 - y3)) / (y1 - 2 * y2 + y3 || 1);
  return { f0: fs / (lb + d), per: y2 };
}
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const rmsDb = (x: Float32Array, a: number, b: number) => { let e = 0; const i0 = Math.round(a * FS), i1 = Math.round(b * FS); for (let i = i0; i < i1; i++) e += x[i] ** 2; return 10 * Math.log10(e / (i1 - i0) + 1e-30); };

/** a harmonic's level (dB) in the last 16384 samples, by a Hann-windowed DFT at k·f0 (±3 bins summed) */
function harmonics(x: Float32Array, f0: number, K: number): number[] {
  const N = 16384, at = x.length - N, out: number[] = [];
  for (let k = 1; k <= K; k++) {
    let p = 0;
    for (let d = -3; d <= 3; d++) {
      const w = (2 * Math.PI * (Math.round((k * f0 * N) / FS) + d)) / N;
      let re = 0, im = 0;
      for (let i = 0; i < N; i++) { const v = x[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); re += v * Math.cos(w * i); im -= v * Math.sin(w * i); }
      p += re * re + im * im;
    }
    out.push(10 * Math.log10(p + 1e-30));
  }
  return out;
}

describe('the gadulka', () => {
  it('is a folk core, bowed, with its compass, and the factory makes it', () => {
    expect(FOLK_IDS).toContain('gadulka');
    expect(isBowed('gadulka')).toBe(true);
    expect(INSTRUMENT_INFO.gadulka).toMatchObject({ family: 'bowed', lo: GADULKA_LO, hi: GADULKA_HI });
    const c = createCore({ instrument: 'gadulka', sampleRate: FS, dry: true }) as unknown as BowedCore;
    expect(c.strings.length).toBe(13);
    expect(c.strings.filter((s) => s.def.sym).length).toBe(10);
    // (its keys: the bowed strings' reach, not the sympathetic ones')
    const keys = c.keySummary();
    expect(keys[0].midi).toBe(57);
    expect(keys.every((k) => !/sym/.test(k.preparation ?? ''))).toBe(true);
  });

  it('bows only its three melody strings; the sympathetic ones ring from the bridge', () => {
    const c = createCore({ instrument: 'gadulka', sampleRate: FS, dry: true, params: { human: 0 } }) as unknown as BowedCore;
    const L = new Float32Array(128), R = new Float32Array(128);
    for (let m = GADULKA_LO; m <= GADULKA_HI; m += 2) {
      c.noteOn(m, 80);
      c.process(L, R, 128);
      expect(c.strings.filter((s) => s.bowing).every((s) => !s.def.sym)).toBe(true);
      c.noteOff(m);
      c.process(L, R, 128);
    }
  });

  it('plays every third note of its compass on its pitch, at 44.1 and 48 kHz', () => {
    for (const fs of [44100, 48000]) for (let m = GADULKA_LO; m <= GADULKA_HI; m += 3) {
      const x = render([[0, { type: 'noteOn', midi: m, velocity: 80 }]], 1.1, { human: 0, vibrato: 0 }, fs);
      const { f0, per } = pitch(x, 0.8, hz(m), fs);
      expect(Math.abs(1200 * Math.log2(f0 / hz(m))), `${fs} ${m}`).toBeLessThan(15);
      expect(per, `${fs} ${m}`).toBeGreaterThan(0.8);
    }
  });

  it('radiates a low note’s fundamental weakly and a high note’s strongly, as its relatives do (the body’s air mode)', () => {
    // (the kemençe's A3 and B3: h1 31 and 14 dB under the strongest; its E4 to D5 and the lyra's: h1 the strongest)
    const low = harmonics(render([[0, { type: 'noteOn', midi: 57, velocity: 80 }]], 1.1), hz(57), 4);
    expect(Math.max(low[1], low[2]) - low[0]).toBeGreaterThan(6);
    const high = harmonics(render([[0, { type: 'noteOn', midi: 74, velocity: 80 }]], 1.1), hz(74), 4);
    expect(high[0]).toBeGreaterThan(Math.max(high[1], high[2], high[3]));
  });

  it('rings on after a note its sympathetic strings answer', () => {
    // (E5: one of them is tuned to it)
    const ev: Ev[] = [[0, { type: 'noteOn', midi: 76, velocity: 80 }], [1, { type: 'noteOff', midi: 76 }]];
    const on = render(ev, 2.1, { human: 0, vibrato: 0, sympathetic: true });
    const off = render(ev, 2.1, { human: 0, vibrato: 0, sympathetic: false });
    const tail = (x: Float32Array) => rmsDb(x, 1.9, 2.1) - rmsDb(x, 0.7, 0.95);
    expect(tail(on)).toBeGreaterThan(-45);
    expect(tail(on) - tail(off)).toBeGreaterThan(20);
  });

  it('keeps its notes level with their neighbours (a carved body, damped: no note on a mode stands out)', () => {
    const lv: number[] = [];
    for (let m = GADULKA_LO; m <= GADULKA_HI; m++) lv.push(rmsDb(render([[0, { type: 'noteOn', midi: m, velocity: 80 }]], 1.0), 0.7, 1.0));
    const steps = lv.slice(1).map((v, i) => Math.abs(v - lv[i])).sort((a, b) => a - b);
    expect(steps[steps.length >> 1]).toBeLessThan(3.5);
    expect(steps[steps.length - 1]).toBeLessThan(10);
  });

  it('is the same notes for the same player, and its left hand places them by ear (human)', () => {
    const ev: Ev[] = [[0, { type: 'noteOn', midi: 71, velocity: 80 }], [0.4, { type: 'noteOff', midi: 71 }], [0.45, { type: 'noteOn', midi: 72, velocity: 80 }]];
    const a = render(ev, 0.9, { human: 1 }), b = render(ev, 0.9, { human: 1 });
    expect(a).toEqual(b);
    const plain = render(ev, 0.9, { human: 0 });
    expect(plain).not.toEqual(a);
  });

  it('has its fitted body within its bounds and no band far from its neighbours', () => {
    const g = GADULKA.body!.bands.map(([, x]) => x);
    for (const x of g) expect(x > -24 && x < 12).toBe(true);
    for (let i = 1; i < g.length - 1; i++) expect(Math.abs(g[i] - 0.5 * (g[i - 1] + g[i + 1]))).toBeLessThan(6.5);
  });
});
