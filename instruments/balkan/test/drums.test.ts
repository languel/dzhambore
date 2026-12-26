import { describe, expect, it } from 'vitest';
import { renderInstrument } from '@dzhambore/engine';
import { DRUM_VOICES } from '@dzhambore/balkan/cores/drums';

const fs = 48000;
const hit = (id: 'tapan' | 'daire', key: number, o: { vel?: number; dur?: number; human?: number; then?: [number, number][] } = {}) =>
  renderInstrument({
    sampleRate: fs,
    instrument: id,
    dry: true,
    params: { human: o.human ?? 0 } as never,
    duration: o.dur ?? 1,
    events: [[0.02, key] as [number, number], ...(o.then ?? [])].map(([t, k]) => ({ time: t, event: k < 0 ? { type: 'allNotesOff' } : { type: 'noteOn', midi: k, velocity: o.vel ?? 100 } })) as never,
  }).left;
const db = (x: Float32Array, a: number, b: number) => {
  let s = 0;
  const i0 = Math.round(a * fs), i1 = Math.round(b * fs);
  for (let i = i0; i < i1; i++) s += x[i] * x[i];
  return 10 * Math.log10(s / (i1 - i0) + 1e-30);
};
/** the share of a stretch's energy above `fc` (dB), by a DFT with a rectangular window (a stroke's first
 *  milliseconds are its brightest: a tapering window would hide them) */
const over = (x: Float32Array, a: number, n: number, fc: number) => {
  let hi = 0, all = 0;
  const i0 = Math.round(a * fs);
  for (let k = 1; k < n / 2; k += 2) {
    let re = 0, im = 0;
    const w = (2 * Math.PI * k) / n;
    for (let i = 0; i < n; i++) { re += x[i0 + i] * Math.cos(w * i); im += x[i0 + i] * Math.sin(w * i); }
    const m = re * re + im * im;
    all += m;
    if ((k * fs) / n > fc) hi += m;
  }
  return 10 * Math.log10(hi / all);
};
const key = (id: 'tapan' | 'daire', s: string) => DRUM_VOICES[id].strokes.find((x) => x.id === s)!.key;

describe('the tapan', () => {
  it('booms on the kukuda and cracks on the prachka: the switch’s stroke 20 dB brighter', () => {
    const boom = hit('tapan', key('tapan', 'kukuda'));
    const crack = hit('tapan', key('tapan', 'prachka'));
    expect(over(crack, 0.02, 4096, 2000) - over(boom, 0.02, 4096, 2000)).toBeGreaterThan(20);
    expect(db(boom, 0.03, 0.3) - db(crack, 0.03, 0.3)).toBeGreaterThan(6);
  });
  it('its boom is the heads’ coupled pair, under the first head’s own (0,1)', () => {
    const x = hit('tapan', key('tapan', 'kukuda'), { dur: 1.2 });
    // the lower of the pair dominates the stretch after the stroke: the period between rising zero crossings
    const i0 = Math.round(0.25 * fs), i1 = Math.round(0.9 * fs);
    let n = 0, first = -1, lastZ = -1;
    for (let i = i0 + 1; i < i1; i++) if (x[i - 1] < 0 && x[i] >= 0) { if (first < 0) first = i; lastZ = i; n++; }
    const f = ((n - 1) * fs) / (lastZ - first);
    const pair = DRUM_VOICES.tapan.heads[0].f01 * DRUM_VOICES.tapan.pair[0].ratio;
    expect(Math.abs(f / pair - 1)).toBeLessThan(0.1);
  });
  it('a muted stroke dies sooner; all notes off stops it', () => {
    const open = hit('tapan', key('tapan', 'kukuda'));
    const muted = hit('tapan', key('tapan', 'kukuda-muted'));
    expect(db(open, 0.4, 0.6) - db(muted, 0.4, 0.6)).toBeGreaterThan(8);
    const stopped = hit('tapan', key('tapan', 'kukuda'), { then: [[0.2, -1]] });
    expect(db(stopped, 0.45, 0.6)).toBeLessThan(-80);
  });
});

describe('the daire', () => {
  it('its jingles knock on after a tek, for a tenth of a second and more; held, they do not', () => {
    const tek = hit('daire', key('daire', 'tek'));
    const held = hit('daire', key('daire', 'tek-muted'));
    expect(over(tek, 0.1, 2048, 2500) - over(held, 0.1, 2048, 2500)).toBeGreaterThan(15);
    const shake = hit('daire', key('daire', 'jingles'));
    expect(db(shake, 0.1, 0.15)).toBeGreaterThan(-60);
    expect(over(shake, 0.02, 2048, 2500)).toBeGreaterThan(-1);
  });
  it('its doum is deeper than its tek', () => {
    expect(over(hit('daire', key('daire', 'doum')), 0.02, 4096, 2000)).toBeLessThan(over(hit('daire', key('daire', 'tek')), 0.02, 4096, 2000) - 6);
  });
});

describe('both drums', () => {
  it('are deterministic with their players, and every stroke stays under the limiter’s ceiling at velocity 100', () => {
    for (const id of ['tapan', 'daire'] as const) {
      for (const s of DRUM_VOICES[id].strokes) {
        const a = hit(id, s.key, { human: 1, dur: 0.4 });
        const b = hit(id, s.key, { human: 1, dur: 0.4 });
        expect(Array.from(a)).toEqual(Array.from(b));
        let pk = 0;
        for (const v of a) pk = Math.max(pk, Math.abs(v));
        expect(20 * Math.log10(pk), `${id} ${s.id}`).toBeLessThan(-2);
      }
    }
  });
});
