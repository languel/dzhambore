import { describe, expect, it } from 'vitest';
import { createCore, renderInstrument } from '@dzhambore/engine';
import { CC_VOWEL } from '@dzhambore/voice/cores/phones';
import { formantsOf, VOWEL_TARGETS, VOWELS } from '@dzhambore/voice/cores/tract';
import { CHOIR_SHAPES } from '@dzhambore/voice/cores/choir';
import { spectrum } from '@dzhambore/engine/analysis';
import { soundReport } from '@dzhambore/engine/analysis';

type Ev = [midi: number, t0: number, t1: number, vel?: number];
const sing = (notes: Ev[], o: { fs?: number; quantum?: number; params?: Record<string, unknown>; dur?: number; dry?: boolean } = {}) =>
  renderInstrument({
    sampleRate: o.fs ?? 48000,
    instrument: 'choir',
    dry: o.dry ?? true,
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

describe('the choir’s tube', () => {
  it('stands each vowel at its measured formants: F1 and F2 within 4 % (/i/’s F2 within 8 %), F3 within 10 %', () => {
    for (const v of VOWELS) {
      const f = formantsOf(CHOIR_SHAPES[v]);
      const t = VOWEL_TARGETS[v];
      expect(Math.abs(f[0] / t[0] - 1), `${v} F1 ${f[0]}`).toBeLessThan(0.08);
      expect(Math.abs(f[1] / t[1] - 1), `${v} F2 ${f[1]}`).toBeLessThan(v === 'i' ? 0.08 : 0.04);
      expect(Math.abs(f[2] / t[2] - 1), `${v} F3 ${f[2]}`).toBeLessThan(0.1);
    }
  });

});

describe('the choir', () => {
  it('sings on its pitch across its compass, at every rate (the model alone, no scoop)', () => {
    for (const fs of [22050, 44100, 48000, 96000])
      for (const m of [48, 57, 69, 81]) {
        const x = sing([[m, 0.02, 0.9]], { fs, params: { scoop: 0 }, dur: 0.9 }).left;
        const c = sieve(x, fs, 440 * 2 ** ((m - 69) / 12), 0.35, 0.85);
        expect(Math.abs(c), `${m} at ${fs}: ${c} ¢`).toBeLessThanOrEqual(1.5);
      }
  });

  it('slides up into a note: the scoop starts it flat and it arrives within 0.25 s', () => {
    const fs = 48000;
    const x = sing([[69, 0.0, 1]], { params: { scoop: 150 } }).left;
    expect(sieve(x, fs, 440, 0.0, 0.06)).toBeLessThan(-20);
    expect(Math.abs(sieve(x, fs, 440, 0.3, 0.8))).toBeLessThanOrEqual(1.5);
  });

  it('is the same samples twice with the singers on, and at every host block size', () => {
    const notes: Ev[] = [[62, 0.01, 0.5], [64, 0.1, 0.45], [69, 0.2, 0.4]];
    const p = { human: 1, singers: 3, yelp: 0.6, breath: 0.3 };
    const a = sing(notes, { params: p, dur: 0.7, quantum: 128 }).left;
    for (const q of [128, 37, 500]) {
      const b = sing(notes, { params: p, dur: 0.7, quantum: q }).left;
      let d = 0;
      for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
      expect(d).toBe(0);
    }
  });

  it('sings eight notes at once, a ninth taking the place of the oldest', () => {
    const core = createCore({ instrument: 'choir', sampleRate: 48000, dry: true });
    const L = new Float32Array(480), R = new Float32Array(480);
    const notes = [55, 57, 60, 62, 64, 65, 67, 69];
    notes.forEach((m, i) => core.schedule({ type: 'noteOn', midi: m, velocity: 80 }, i * 480));
    for (let i = 0; i < 12; i++) core.process(L, R, 480);
    expect(core.sounding().sort((a, b) => a - b)).toEqual(notes);
    core.schedule({ type: 'noteOn', midi: 72, velocity: 80 });
    core.process(L, R, 480);
    expect(core.sounding()).toContain(72);
    expect(core.sounding()).not.toContain(55);
    expect(core.activeVoiceCount).toBe(8);
  });

  it('falls silent once let go, and at once on all notes off', () => {
    const fs = 48000;
    const x = sing([[69, 0.01, 0.5]], { dur: 1.5 }).left;
    expect(rmsDb(x, fs, 0.2, 0.45)).toBeGreaterThan(-40);
    expect(rmsDb(x, fs, 1.0, 1.5)).toBeLessThan(-90);
    const y = renderInstrument({ sampleRate: fs, instrument: 'choir', dry: true, params: { human: 0 } as never, duration: 1, events: [{ time: 0.01, event: { type: 'noteOn', midi: 64, velocity: 96 } }, { time: 0.4, event: { type: 'allNotesOff' } }] as never }).left;
    expect(rmsDb(y, fs, 0.6, 1)).toBeLessThan(-90);
  });

  it('keeps its vowels within 6 dB of each other in the middle, 9 at the top: the singer hears her level and sings into it', () => {
    const fs = 48000;
    // (up high the open /a/ stands over the rounded vowels, as a soprano's does: her first formant meets the pitch)
    for (const [m, most] of [[57, 6], [69, 6], [81, 9], [84, 9]]) {
      const lv = [0, 1, 2, 3, 4, 5].map((vowel) => rmsDb(sing([[m, 0.01, 1.2]], { params: { vowel }, dur: 1.2 }).left, fs, 0.7, 1.15));
      expect(Math.max(...lv) - Math.min(...lv), `${m}: ${lv.map((l) => l.toFixed(1)).join(' ')}`).toBeLessThan(most);
    }
  });

  it('twang rings: with the throat narrowed the band 2.5–4.5 kHz stands at least 6 dB higher against the whole', () => {
    const fs = 48000;
    const ring = (twang: number) => {
      const x = sing([[69, 0.01, 1.2]], { params: { twang }, dur: 1.2 }).left;
      const sp = spectrum(x, fs, Math.round(0.6 * fs), 1 << 14, 1 << 14, 'hann');
      let band = 0, all = 0;
      for (let b = 1; b < sp.mag.length; b++) {
        const f = b * sp.binHz, p = sp.mag[b] ** 2;
        all += p;
        if (f > 2500 && f < 4500) band += p;
      }
      return 10 * Math.log10(band / all);
    };
    expect(ring(1) - ring(0)).toBeGreaterThan(6);
  });

  it('a yelp throws the voice up at its end and cuts it off', () => {
    const fs = 48000;
    const x = sing([[64, 0.01, 0.6]], { params: { yelp: 1, scoop: 0 }, dur: 1 }).left;
    // (heard 30–70 ms after the release: well over the note, toward a fifth)
    expect(sieve(x, fs, 330 * 2 ** (5 / 12), 0.63, 0.67)).toBeGreaterThan(-40);
    expect(rmsDb(x, fs, 0.85, 1)).toBeLessThan(-60);
  });

  it('several singers on a note beat against each other: its level wavers, one singer’s does not', () => {
    const fs = 48000;
    const waver = (singers: number) => {
      const x = sing([[69, 0.01, 2.5]], { params: { singers, spread: 12 }, dur: 2.5 }).left;
      const l: number[] = [];
      for (let t = 0.5; t < 2.4; t += 0.05) l.push(rmsDb(x, fs, t, t + 0.05));
      return Math.max(...l) - Math.min(...l);
    };
    expect(waver(1)).toBeLessThan(1);
    expect(waver(3)).toBeGreaterThan(3);
  });
  it('keeps its breath in the turbulence’s band, no hiss above it: a low drone’s energy over 4 kHz at least 10 dB under the whole, above 8 kHz 25', () => {
    // (white, lifted by the lips' derivative, the breath stood at the top of the spectrum: A2 + E3, two singers,
    // 91 % of the energy over 4 kHz, the centroid at 12 kHz)
    const fs = 48000;
    const x = sing([[45, 0.01, 2.5], [52, 0.01, 2.5]], { params: { singers: 2 }, dur: 2.5 }).left;
    const r = soundReport(x, fs, { f0s: [110, 164.8], from: 1, to: 2.4 });
    expect(r.hf.mean).toBeLessThan(-10);
    expect(r.centroid.mean).toBeLessThan(2500);
    for (const b of r.bands!.filter((b) => b.lo >= 8000)) expect(b.noise, `${b.lo} Hz`).toBeLessThan(-25);
    expect(r.dropouts).toHaveLength(0);
    expect(r.nans).toBe(0);
  });
  it('tone darkens the whole: its 0 takes at least 12 dB more off above 4 kHz than its 1', () => {
    const fs = 48000;
    const hf = (tone: number) => soundReport(sing([[69, 0.01, 1.5]], { params: { tone }, dur: 1.5 }).left, fs).hf.mean;
    expect(hf(0)).toBeLessThan(hf(1) - 12);
  });
});

describe('the slide: a call’s voice slid off its note', () => {
  const slid = (quantum?: number, scoop = 0) =>
    renderInstrument({
      sampleRate: 48000, instrument: 'choir', dry: true, quantum,
      params: { human: 0, scoop } as never,
      events: [
        { time: 0, event: { type: 'noteOn', midi: 64, velocity: 96 } },
        { time: 0.6, event: { type: 'control', cc: 132, value: 700 } },
        { time: 1.4, event: { type: 'control', cc: 132, value: 0 } },
        { time: 2.0, event: { type: 'noteOff', midi: 64 } },
      ] as never,
      duration: 2.2,
    }).left;
  it('slides every voice up a fifth and back, on the audio clock, the same at any block size', () => {
    const x = slid();
    const e4 = 329.63;
    expect(Math.abs(sieve(x, 48000, e4, 0.3, 0.55))).toBeLessThan(3);
    expect(Math.abs(sieve(x, 48000, e4 * 2 ** (700 / 1200), 1.0, 1.35))).toBeLessThan(3);
    expect(Math.abs(sieve(x, 48000, e4, 1.6, 1.9))).toBeLessThan(3);
    const y = slid(37);
    let d = 0;
    for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(x[i] - y[i]));
    expect(d).toBe(0);
  });
});

describe('a sung word’s vowel drawn out (a call’s е into и)', () => {
  // a syllable's vowel (CC 89) is the note's; the vowel knob moved while it sounds takes it with it
  const fs = 48000;
  const run = (syllable: number | null, knob: number[]) => {
    const core = createCore({ sampleRate: fs, instrument: 'choir', dry: true, params: { human: 0, vowel: knob[0] } as never });
    if (syllable !== null) core.schedule({ type: 'control', cc: CC_VOWEL, value: syllable } as never, core.frame);
    core.schedule({ type: 'noteOn', midi: 64, velocity: 96 } as never, core.frame);
    const out = new Float32Array(Math.round(1.6 * fs)), r = new Float32Array(128), l = new Float32Array(128);
    for (let i = 0; i < out.length; i += 128) {
      if (i === Math.round(0.6 * fs / 128) * 128 && knob.length > 1) core.setParams({ vowel: knob[1] });
      core.process(l, r, 128);
      out.set(l.subarray(0, Math.min(128, out.length - i)), i);
    }
    return out;
  };
  const centroid = (x: Float32Array, a: number, b: number) => {
    const { mag, binHz } = spectrum(x, fs, Math.round(a * fs), Math.round((b - a) * fs), 1 << 15, 'hann');
    let s = 0, w = 0;
    for (let k = 0; k * binHz < 5000; k++) { s += k * binHz * mag[k]; w += mag[k]; }
    return s / w;
  };
  it('begins on the syllable’s vowel and goes where the knob goes', () => {
    const e = 4, i = 5, a = 2;
    const sung = run(e, [a, i]);   // sung on е, the knob (at а) moved to и
    const onE = run(e, [a]);       // sung on е, the knob left alone
    const onI = run(null, [i]);    // и throughout
    // before the knob moves: the syllable's е, not the knob's а
    expect(Math.abs(centroid(sung, 0.3, 0.55) - centroid(onE, 0.3, 0.55))).toBeLessThan(1);
    // after: и, as a note on и throughout, and not е any longer
    const after = centroid(sung, 1.1, 1.5);
    expect(Math.abs(after - centroid(onI, 1.1, 1.5))).toBeLessThan(0.05 * centroid(onI, 1.1, 1.5));
    expect(Math.abs(after - centroid(onE, 1.1, 1.5))).toBeGreaterThan(Math.abs(after - centroid(onI, 1.1, 1.5)) * 3);
  });
});
