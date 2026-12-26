// The zurna and the gaida's chanter: the oboe's core (oboe.ts) with their own voicing (zurna.ts, gaida.ts); the
// gaida's drone: the clarinet's (clarinet.ts, gaida-drone.ts). The oboe and the clarinet themselves are unchanged
// by the refactors that let them in: golden.test.ts holds them bit for bit.
import { describe, expect, it } from 'vitest';
import { ZurnaCore, ZURNA_LO, ZURNA_HI } from '@dzhambore/balkan/cores/zurna';
import { GaidaCore, GAIDA_LO, GAIDA_HI } from '@dzhambore/balkan/cores/gaida';
import { GaidaDroneCore, DRONE_LO, DRONE_HI } from '@dzhambore/balkan/cores/gaida-drone';
import { createCore } from '@dzhambore/engine';
import { FOLK_IDS, INSTRUMENT_INFO, isMono } from '../../../test/support.ts';

const FS = 22050;
type Core = typeof ZurnaCore | typeof GaidaCore | typeof GaidaDroneCore;
type Ev = [number, { type: 'noteOn'; midi: number; velocity: number } | { type: 'noteOff'; midi: number }];

function render(Core: Core, events: Ev[], seconds: number, params: object = { human: 0 }): Float32Array {
  const c = new Core({ sampleRate: FS, dry: true, params: params as never });
  for (const [t, e] of events) c.schedule(e as never, Math.round(t * FS));
  const n = Math.round(seconds * FS), out = new Float32Array(n), L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < n; i += 128) { const k = Math.min(128, n - i); c.process(L, R, k); out.set(L.subarray(0, k), i); }
  return out;
}

/** the sounding frequency of a stretch, by autocorrelation within a fourth either side of the expected note */
function pitch(x: Float32Array, from: number, f: number): number {
  const s0 = Math.round(from * FS), W = Math.round(0.15 * FS);
  let best = -Infinity, lagB = 0;
  const rs = new Map<number, number>();
  for (let lag = Math.floor(FS / (f * 1.35)) - 1; lag <= Math.ceil(FS / (f / 1.35)) + 1; lag++) {
    let s = 0, a = 0, b = 0;
    for (let i = 0; i < W; i++) { s += x[s0 + i] * x[s0 + i + lag]; a += x[s0 + i] ** 2; b += x[s0 + i + lag] ** 2; }
    const r = s / Math.sqrt(a * b + 1e-20);
    rs.set(lag, r);
    if (r > best) { best = r; lagB = lag; }
  }
  // (between samples: a parabola through the peak and its neighbours)
  const ra = rs.get(lagB - 1) ?? best, rc = rs.get(lagB + 1) ?? best, den = ra - 2 * best + rc;
  return FS / (lagB + (den < 0 ? (0.5 * (ra - rc)) / den : 0));
}
const rms = (x: Float32Array, a: number, b: number) => { let e = 0; const i0 = Math.round(a * FS), i1 = Math.round(b * FS); for (let i = i0; i < i1; i++) e += x[i] ** 2; return Math.sqrt(e / (i1 - i0)); };
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** the level of harmonic k (dB) over a stretch, by a single-frequency DFT */
function harmonic(x: Float32Array, from: number, f: number, k: number): number {
  const s0 = Math.round(from * FS), N = Math.round(0.2 * FS);
  let re = 0, im = 0;
  for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N), ph = (2 * Math.PI * k * f * i) / FS; re += x[s0 + i] * w * Math.cos(ph); im += x[s0 + i] * w * Math.sin(ph); }
  return 10 * Math.log10(re * re + im * im + 1e-30);
}

describe('the zurna and the gaida', () => {
  it('are folk cores, one player each, made by the factory', () => {
    for (const id of ['zurna', 'gaida', 'gaida-drone'] as const) {
      expect(FOLK_IDS).toContain(id);
      expect(isMono(id)).toBe(true);
      expect(createCore({ instrument: id, sampleRate: FS } as never).id).toBe(id);
    }
    expect(INSTRUMENT_INFO.zurna).toMatchObject({ lo: ZURNA_LO, hi: ZURNA_HI });
    expect(INSTRUMENT_INFO.gaida).toMatchObject({ lo: GAIDA_LO, hi: GAIDA_HI });
    expect(INSTRUMENT_INFO['gaida-drone']).toMatchObject({ lo: DRONE_LO, hi: DRONE_HI });
  });

  for (const [name, Core, lo, hi] of [['zurna', ZurnaCore, ZURNA_LO, ZURNA_HI], ['gaida', GaidaCore, GAIDA_LO, GAIDA_HI], ['gaida-drone', GaidaDroneCore, DRONE_LO, DRONE_HI]] as const) {
    it(`${name}: every third note of its compass speaks on its own pitch and register`, () => {
      for (let m = lo; m <= hi; m += 3) {
        const x = render(Core, [[0, { type: 'noteOn', midi: m, velocity: name === 'gaida-drone' ? 58 : 100 }]], 1.2);
        expect(rms(x, 0.8, 1.0), `midi ${m} sounds`).toBeGreaterThan(1e-3);
        const c = 1200 * Math.log2(pitch(x, 0.85, hz(m)) / hz(m));
        expect(Math.abs(c), `midi ${m}: ${c.toFixed(1)} ¢`).toBeLessThan(15);
      }
    });
  }

  it('zurna: the bell sends the fundamental back: it stands well under the 3rd and 4th harmonics (as the recording’s, 17 dB)', () => {
    const x = render(ZurnaCore, [[0, { type: 'noteOn', midi: 67, velocity: 110 }]], 0.8);
    const h = [1, 2, 3, 4].map((k) => harmonic(x, 0.5, hz(67), k));
    expect(Math.max(h[2], h[3]) - h[0]).toBeGreaterThan(10);
  });

  it('gaida drone: a cylinder: its 2nd harmonic 5 dB or more under its 1st and 3rd (the model’s 6–7, the recording’s 10 and 15), and steady', () => {
    const x = render(GaidaDroneCore, [[0, { type: 'noteOn', midi: 40, velocity: 58 }]], 1.6);
    const h = [1, 2, 3].map((k) => harmonic(x, 1.2, hz(40), k));
    expect(Math.min(h[0], h[2]) - h[1]).toBeGreaterThan(5);
    // (over ζ 1 this core's reed goes chaotic: the drone stands near that edge and must keep its period)
    const s0 = Math.round(1.2 * FS), W = Math.round(0.2 * FS), lag = Math.round(FS / pitch(x, 1.2, hz(40)));
    let s = 0, a = 0, b = 0;
    for (let i = 0; i < W; i++) { s += x[s0 + i] * x[s0 + i + lag]; a += x[s0 + i] ** 2; b += x[s0 + i + lag] ** 2; }
    expect(s / Math.sqrt(a * b)).toBeGreaterThan(0.9);
  });

  it('gaida: the bag holds one pressure: the velocity changes nothing', () => {
    const a = render(GaidaCore, [[0, { type: 'noteOn', midi: 69, velocity: 30 }]], 0.4);
    const b = render(GaidaCore, [[0, { type: 'noteOn', midi: 69, velocity: 120 }]], 0.4);
    expect(b).toEqual(a);
  });

  it('gaida: a note joined to the last or struck again is a change of fingers, the sound never stops', () => {
    const ev: Ev[] = [
      [0, { type: 'noteOn', midi: 69, velocity: 100 }], [0.4, { type: 'noteOff', midi: 69 }],
      [0.4, { type: 'noteOn', midi: 69, velocity: 100 }], [0.8, { type: 'noteOff', midi: 69 }],
      [0.8, { type: 'noteOn', midi: 71, velocity: 100 }],
    ];
    const x = render(GaidaCore, ev, 1.2);
    const held = rms(x, 0.25, 0.35);
    // through each join, every 5 ms stays within 10 dB of the note held
    for (let t = 0.36; t < 0.9; t += 0.005) expect(rms(x, t, t + 0.005), `at ${t.toFixed(3)} s`).toBeGreaterThan(held * 0.3);
  });

  it('zurna: a repeated note is tongued (its sound dips by 6 dB or more), as the oboe’s', () => {
    const ev: Ev[] = [[0, { type: 'noteOn', midi: 69, velocity: 100 }], [0.4, { type: 'noteOff', midi: 69 }], [0.4, { type: 'noteOn', midi: 69, velocity: 100 }]];
    const x = render(ZurnaCore, ev, 0.8);
    let least = Infinity;
    for (let t = 0.38; t < 0.5; t += 0.005) least = Math.min(least, rms(x, t, t + 0.005));
    expect(least).toBeLessThan(rms(x, 0.25, 0.35) * 0.5);
  });

  it('their players (human 1) keep every note on its pitch, and the same notes give the same samples', () => {
    for (const Core of [ZurnaCore, GaidaCore, GaidaDroneCore]) {
      const d = Core === GaidaDroneCore ? -24 : 0;
      const ev: Ev[] = [[0, { type: 'noteOn', midi: 69 + d, velocity: 100 }], [0.8, { type: 'noteOff', midi: 69 + d }], [0.8, { type: 'noteOn', midi: 72 + d, velocity: 100 }]];
      const a = render(Core, ev, 1.6, { human: 1 }), b = render(Core, ev, 1.6, { human: 1 });
      expect(b).toEqual(a);
      for (const [m, t] of [[69 + d, 0.55], [72 + d, 1.35]]) expect(Math.abs(1200 * Math.log2(pitch(a, t, hz(m)) / hz(m)))).toBeLessThan(25);
    }
  });
});
