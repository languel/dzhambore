// A sound's report: what a listener would complain of, measured. Its level in time (and how it wobbles), dropouts,
// clicks, digital silence, clipping, NaN and DC; its spectrum in time (centroid, roll-off, flatness, the share above
// 4 kHz); and, given the fundamentals sounding, the harmonics' energy against the floor between them, band by band
// (noise heard as hiss is the floor's share in the bands above a few kHz). Pure: the same code runs in Node (scripts,
// tests) and on the page.

import { fft } from './fft.ts';

export interface LevelTrack {
  /** seconds between frames */
  hop: number;
  /** RMS of each frame, dBFS */
  db: Float64Array;
}

export interface Dropout {
  /** seconds */
  at: number;
  /** how long, seconds */
  length: number;
  /** how far under its surroundings, dB */
  depth: number;
}

export interface SpectralFrame {
  t: number;
  centroid: number;
  rolloff: number;
  flatness: number;
  /** energy above 4 kHz, dB under the whole frame's */
  hf: number;
}

export interface BandNoise {
  lo: number;
  hi: number;
  /** the harmonics' energy, dB of the whole */
  harm: number;
  /** the floor between harmonics, dB of the whole (scaled to the band) */
  noise: number;
}

export interface SoundReport {
  seconds: number;
  sampleRate: number;
  peakDb: number;
  rmsDb: number;
  /** the level's standard deviation over 10 ms frames while it sounds (over the stretch asked for), dB: a wobble or a flutter */
  wobbleDb: number;
  /** the largest frame-to-frame jump in level (10 ms), dB, while it sounds */
  jumpDb: number;
  dropouts: Dropout[];
  /** runs of exact zeros between sound longer than 2 ms */
  silences: Dropout[];
  /** sample-to-sample steps far over the signal's own (clicks), seconds */
  clicks: number[];
  clipped: number;
  nans: number;
  dc: number;
  centroid: { mean: number; max: number };
  rolloff: { mean: number; max: number };
  flatness: { mean: number; max: number };
  hf: { mean: number; max: number };
  bands: BandNoise[] | null;
  /** where the levels were read, for a plot */
  level: LevelTrack;
  frames: SpectralFrame[];
}

const db = (p: number) => 10 * Math.log10(p + 1e-30);

/** the RMS of frames `win` seconds long, every `win` seconds */
export function levelTrack(x: Float32Array, fs: number, win = 0.01): LevelTrack {
  const n = Math.max(1, Math.round(win * fs));
  const m = Math.floor(x.length / n);
  const out = new Float64Array(m);
  for (let j = 0; j < m; j++) {
    let s = 0;
    for (let i = j * n; i < (j + 1) * n; i++) s += x[i] * x[i];
    out[j] = db(s / n);
  }
  return { hop: n / fs, db: out };
}

const median = (a: number[]) => {
  if (!a.length) return -300;
  const s = a.slice().sort((p, q) => p - q);
  return s[s.length >> 1];
};

/** dips of more than `depth` dB under the median of the half second round them, while it sounds (above `floor` dB
 *  under the loudest frame), up to 0.25 s long, fallen into suddenly (`depth` × 0.7 within two frames) out of a steady
 *  stretch (the quarter-second before it within `depth`): a stutter. A note's own end is not one (what follows stays
 *  down), nor the space between a drum's strokes (its level is never steady). */
export function findDropouts(L: LevelTrack, depth = 9, floor = 40): Dropout[] {
  const d = L.db;
  let top = -300;
  for (const v of d) if (v > top) top = v;
  const w = Math.max(2, Math.round(0.25 / L.hop));
  const maxLen = Math.round(0.25 / L.hop);
  const out: Dropout[] = [];
  let j = w;
  while (j < d.length - w) {
    const around = median([...d.subarray(j - w, j), ...d.subarray(j + 1, j + 1 + w)]);
    if (around < top - floor || d[j] > around - depth || d[j - 2] - d[j] < 0.7 * depth) {
      j++;
      continue;
    }
    // (out of a steady stretch: the quarter-second before it within `depth`)
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = j - w; i < j - 2; i++) {
      if (d[i] < lo) lo = d[i];
      if (d[i] > hi) hi = d[i];
    }
    if (hi - lo > depth) {
      j++;
      continue;
    }
    let k = j;
    let low = d[j];
    while (k < d.length && d[k] < around - depth && k - j <= maxLen) {
      if (d[k] < low) low = d[k];
      k++;
    }
    // it must come back: what follows within the window returns near what came before
    const after = median([...d.subarray(k, Math.min(d.length, k + w))]);
    if (k - j <= maxLen && after > around - depth / 2) out.push({ at: j * L.hop, length: (k - j) * L.hop, depth: around - low });
    j = k + 1;
  }
  return out;
}

/** a short-time spectrum's descriptors, every `hop` samples */
export function spectralFrames(x: Float32Array, fs: number, size = 2048, hop = 1024): SpectralFrame[] {
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const w = new Float64Array(size);
  for (let i = 0; i < size; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
  const out: SpectralFrame[] = [];
  const k4 = Math.round((4000 * size) / fs);
  for (let s = 0; s + size <= x.length; s += hop) {
    let e = 0;
    for (let i = 0; i < size; i++) {
      re[i] = x[s + i] * w[i];
      im[i] = 0;
      e += re[i] * re[i];
    }
    if (e < 1e-9) continue;
    fft(re, im);
    let tot = 0;
    let fw = 0;
    let lg = 0;
    let hf = 0;
    const half = size >> 1;
    const P = new Float64Array(half);
    for (let k = 1; k < half; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      P[k] = p;
      tot += p;
      fw += p * ((k * fs) / size);
      lg += Math.log(p + 1e-30);
      if (k >= k4) hf += p;
    }
    let acc = 0;
    let ro = 0;
    for (let k = 1; k < half; k++) {
      acc += P[k];
      if (acc >= 0.95 * tot) {
        ro = (k * fs) / size;
        break;
      }
    }
    out.push({
      t: (s + size / 2) / fs,
      centroid: fw / tot,
      rolloff: ro,
      flatness: Math.exp(lg / (half - 1)) / (tot / (half - 1)),
      hf: db(hf / tot),
    });
  }
  return out;
}

const BANDS: [number, number][] = [
  [0, 500],
  [500, 1000],
  [1000, 2000],
  [2000, 4000],
  [4000, 6000],
  [6000, 8000],
  [8000, 12000],
  [12000, 24000],
];

/** the harmonics of `f0s` against the floor between them, band by band, over [a, b) seconds (a power-of-two window
 *  inside it). A bin within a quarter of the lowest f0 of a harmonic of any is the harmonics'; the floor's energy is
 *  scaled to the whole band by the share of its bins that are floor. */
export function harmonicNoise(x: Float32Array, fs: number, f0s: number[], a: number, b: number): BandNoise[] {
  let N = 1;
  while (N * 2 <= (b - a) * fs) N *= 2;
  const i0 = Math.round(a * fs);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = (x[i0 + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  fft(re, im);
  const half = N >> 1;
  let tot = 0;
  for (let k = 1; k < half; k++) tot += re[k] * re[k] + im[k] * im[k];
  const fmin = Math.min(...f0s);
  const out: BandNoise[] = [];
  for (const [lo, hi0] of BANDS) {
    const hi = Math.min(hi0, fs / 2);
    if (lo >= hi) break;
    let h = 0;
    let nz = 0;
    let nH = 0;
    let nN = 0;
    for (let k = Math.max(1, Math.round((lo * N) / fs)); k < Math.round((hi * N) / fs) && k < half; k++) {
      const f = (k * fs) / N;
      const p = re[k] * re[k] + im[k] * im[k];
      let near = false;
      for (const f0 of f0s) if (Math.abs(f - Math.round(f / f0) * f0) < 0.25 * fmin && f > 0.5 * f0) near = true;
      if (near) {
        h += p;
        nH++;
      } else {
        nz += p;
        nN++;
      }
    }
    const share = nN ? (nN + nH) / nN : 1;
    out.push({ lo, hi, harm: db(h / tot), noise: db((nz * share) / tot) });
  }
  return out;
}

const stat = (a: number[]) => ({ mean: a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0, max: a.length ? Math.max(...a) : 0 });

/** everything above, of one channel (or a mix) */
export function soundReport(
  x: Float32Array,
  fs: number,
  o: { f0s?: number[]; from?: number; to?: number } = {},
): SoundReport {
  let peak = 0;
  let ss = 0;
  let nans = 0;
  let clipped = 0;
  let sum = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (Number.isNaN(v)) {
      nans++;
      continue;
    }
    const a = v < 0 ? -v : v;
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
    ss += v * v;
    sum += v;
  }
  const L = levelTrack(x, fs, 0.01);
  let top = -300;
  for (const v of L.db) if (v > top) top = v;
  // while it sounds: frames within 30 dB of the loudest (inside [from, to) when given: a held stretch, no attack)
  const on: number[] = [];
  let jump = 0;
  const j0 = o.from !== undefined ? Math.floor(o.from / L.hop) : 0;
  const j1 = o.to !== undefined ? Math.min(L.db.length, Math.floor(o.to / L.hop)) : L.db.length;
  for (let j = j0; j < j1; j++) {
    if (L.db[j] < top - 30) continue;
    on.push(L.db[j]);
    if (j > j0 && L.db[j - 1] >= top - 30) jump = Math.max(jump, Math.abs(L.db[j] - L.db[j - 1]));
  }
  const mean = on.reduce((p, q) => p + q, 0) / (on.length || 1);
  const wobble = Math.sqrt(on.reduce((p, q) => p + (q - mean) ** 2, 0) / (on.length || 1));
  // exact zeros between sound
  const silences: Dropout[] = [];
  const minRun = Math.round(0.002 * fs);
  let first = -1;
  let last = -1;
  for (let i = 0; i < x.length; i++) if (x[i] !== 0) {
    if (first < 0) first = i;
    last = i;
  }
  for (let i = first, run = 0; first >= 0 && i <= last; i++) {
    if (x[i] === 0) run++;
    else {
      if (run >= minRun) silences.push({ at: (i - run) / fs, length: run / fs, depth: Infinity });
      run = 0;
    }
  }
  // clicks: a step over 8 × the RMS step of the 20 ms round it, and over 0.05, standing alone (at most two steps
  // over half its size within a millisecond: a jump or a spike, not a stroke's burst of noise)
  const ms1 = Math.max(2, Math.round(0.001 * fs));
  const clicks: number[] = [];
  const cw = Math.round(0.01 * fs);
  let dss = 0;
  const at = (i: number) => (Number.isNaN(x[i]) ? 0 : x[i]);
  const d = (i: number) => (i > 0 && i < x.length ? at(i) - at(i - 1) : 0);
  for (let i = 1; i < Math.min(x.length, 2 * cw); i++) dss += d(i) ** 2;
  for (let i = cw + 1; i < x.length - cw; i++) {
    dss += d(i + cw) ** 2 - d(i - cw) ** 2;
    const st = Math.abs(d(i));
    if (st > 0.05 && st > 8 * Math.sqrt(Math.max(0, dss) / (2 * cw))) {
      let big = 0;
      for (let k = i - ms1; k <= i + ms1; k++) if (Math.abs(d(k)) > 0.5 * st) big++;
      if (big > 2) continue;
      if (!clicks.length || i / fs - clicks[clicks.length - 1] > 0.05) clicks.push(i / fs);
    }
  }
  const frames = spectralFrames(x, fs);
  const sounding = frames.filter((f) => {
    const j = Math.min(L.db.length - 1, Math.round(f.t / L.hop));
    return L.db[j] >= top - 30;
  });
  const a = o.from ?? 0;
  const b = o.to ?? x.length / fs;
  return {
    seconds: x.length / fs,
    sampleRate: fs,
    peakDb: 20 * Math.log10(peak + 1e-30),
    rmsDb: db(ss / x.length),
    wobbleDb: wobble,
    jumpDb: jump,
    dropouts: findDropouts(L),
    silences,
    clicks,
    clipped,
    nans,
    dc: sum / x.length,
    centroid: stat(sounding.map((f) => f.centroid)),
    rolloff: stat(sounding.map((f) => f.rolloff)),
    flatness: stat(sounding.map((f) => f.flatness)),
    hf: stat(sounding.map((f) => f.hf)),
    bands: o.f0s && o.f0s.length ? harmonicNoise(x, fs, o.f0s, a, b) : null,
    level: L,
    frames,
  };
}

/** the report as a few lines of text */
export function formatReport(r: SoundReport, name = ''): string {
  const f = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : String(v));
  const lines = [
    `${name ? name + ': ' : ''}${f(r.seconds, 2)} s · peak ${f(r.peakDb)} dBFS · rms ${f(r.rmsDb)} dBFS · wobble ${f(r.wobbleDb, 2)} dB · largest 10 ms jump ${f(r.jumpDb)} dB`,
    `  spectrum: centroid ${f(r.centroid.mean, 0)} Hz (max ${f(r.centroid.max, 0)}) · 95 % roll-off ${f(r.rolloff.mean, 0)} Hz (max ${f(r.rolloff.max, 0)}) · flatness ${f(r.flatness.mean, 3)} · above 4 kHz ${f(r.hf.mean)} dB (max ${f(r.hf.max)})`,
    `  faults: ${r.dropouts.length} dropouts${r.dropouts.length ? ' (' + r.dropouts.slice(0, 6).map((d) => `${f(d.at, 2)} s −${f(d.depth)} dB`).join(', ') + ')' : ''} · ${r.silences.length} digital silences · ${r.clicks.length} clicks${r.clicks.length ? ' (' + r.clicks.slice(0, 6).map((c) => f(c, 3)).join(', ') + ' s)' : ''} · ${r.clipped} clipped · ${r.nans} NaN · DC ${r.dc.toExponential(1)}`,
  ];
  if (r.bands) lines.push('  harmonics | floor between them (dB of the whole):\n' + r.bands.map((b) => `    ${String(b.lo).padStart(5)}–${String(b.hi).padEnd(5)} ${f(b.harm).padStart(6)} | ${f(b.noise).padStart(6)}${b.noise > b.harm && b.noise > -30 ? '  ← noise over the tone' : ''}`).join('\n'));
  return lines.join('\n');
}

/** the floor under a power spectrum `P` (bins 0 … N/2 of an N-point FFT): at each of 120 points spaced by
 *  frequency's logarithm, the quarter-way value of the bins within a ninth of an octave (at least ±6 bins), and
 *  between them interpolated. What stands over it is tone (harmonics, partials); the floor is noise. Needs no
 *  fundamentals: it reads a chord, a drum or a recording alike. */
export function spectrumFloor(P: Float64Array, fs: number, N: number): Float64Array {
  const half = P.length;
  const out = new Float64Array(half);
  const pts: [number, number][] = [];
  const k0 = Math.max(2, Math.round((30 * N) / fs));
  const k1 = half - 1;
  const M = 120;
  const tmp: number[] = [];
  for (let j = 0; j < M; j++) {
    const k = Math.round(k0 * Math.pow(k1 / k0, j / (M - 1)));
    const w = Math.max(6, Math.round(k * (Math.pow(2, 1 / 9) - 1)));
    tmp.length = 0;
    for (let i = Math.max(1, k - w); i <= Math.min(k1, k + w); i++) tmp.push(P[i]);
    tmp.sort((a, b) => a - b);
    pts.push([k, tmp[Math.floor(tmp.length / 4)]]);
  }
  let p = 0;
  for (let k = 0; k < half; k++) {
    while (p < pts.length - 2 && pts[p + 1][0] <= k) p++;
    const [ka, va] = pts[p];
    const [kb, vb] = pts[Math.min(p + 1, pts.length - 1)];
    const u = kb === ka ? 0 : clamp01((k - ka) / (kb - ka));
    // (in decibels between the points)
    out[k] = Math.exp(Math.log(va + 1e-30) * (1 - u) + Math.log(vb + 1e-30) * u);
  }
  return out;
}

const clamp01 = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u);

/** tone and floor band by band, from a power spectrum and its floor: dB of the whole */
export function floorBands(P: Float64Array, floor: Float64Array, fs: number, N: number): BandNoise[] {
  let tot = 0;
  for (let k = 1; k < P.length; k++) tot += P[k];
  const out: BandNoise[] = [];
  for (const [lo, hi0] of BANDS) {
    const hi = Math.min(hi0, fs / 2);
    if (lo >= hi) break;
    let h = 0;
    let nz = 0;
    for (let k = Math.max(1, Math.round((lo * N) / fs)); k < Math.round((hi * N) / fs) && k < P.length; k++) {
      const f = Math.min(P[k], floor[k]);
      nz += f;
      h += P[k] - f;
    }
    out.push({ lo, hi, harm: db(h / tot), noise: db(nz / tot) });
  }
  return out;
}

/** the power spectrum of the last `count` frames of `size` (Hann, half-overlapping) ending at x's end */
export function powerSpectrum(x: Float32Array, size = 4096, count = 4): Float64Array {
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const P = new Float64Array(size / 2);
  let used = 0;
  for (let c = 0; c < count; c++) {
    const s = x.length - size - (c * size) / 2;
    if (s < 0) break;
    for (let i = 0; i < size; i++) {
      re[i] = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 0; k < size / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k];
    used++;
  }
  if (used) for (let k = 0; k < P.length; k++) P[k] /= used;
  return P;
}
