// The gadulka's relatives (fiddles.ts) and the hurdy-gurdy (gurdy.ts): registered, on their pitch, each with what makes
// it that instrument. Every note at four rates: scripts/survey-fiddles.ts.
import { describe, expect, it } from 'vitest';
import { createCore } from '@dzhambore/engine';
import { CC_DRONE, type InstrumentId } from '@dzhambore/engine';
import { FOLK_IDS, foresees, INSTRUMENT_INFO } from '../../../test/support.ts';
import { type BowedCore } from '@dzhambore/symphonic/cores/bowed';
import { type GurdyCore } from '@dzhambore/balkan/cores/gurdy';

const FS = 48000;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const core = (id: InstrumentId, params: object = {}) => createCore({ instrument: id, sampleRate: FS, dry: true, params: { human: 0, vibrato: 0, ...params } as never });
type C = ReturnType<typeof core>;
const on = (c: C, midi: number, velocity: number, t = 0) => c.schedule({ type: 'noteOn', midi, velocity } as never, Math.round(t * FS));
const off = (c: C, midi: number, t: number) => c.schedule({ type: 'noteOff', midi } as never, Math.round(t * FS));
const run = (c: C, s: number): Float32Array => { const n = Math.round(s * FS), L = new Float32Array(n), R = new Float32Array(n); c.process(L, R, n); return L; };
const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
/** the strength of one frequency */
const at = (x: Float32Array, f: number): number => { let a = 0, b = 0; for (let i = 0; i < x.length; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length), p = (2 * Math.PI * f * i) / FS; a += w * x[i] * Math.cos(p); b += w * x[i] * Math.sin(p); } return (2 * Math.hypot(a, b)) / x.length; };
/** how far its first partials stand from the pitch, in cents */
const cents = (x: Float32Array, f: number): number => { let best = -1, c = 0; for (let q = -60; q <= 60; q += 4) { const g = f * 2 ** (q / 1200), e = at(x, g) ** 2 + at(x, 2 * g) ** 2; if (e > best) (best = e), (c = q); } return c; };

const NOTES: [InstrumentId, number[], object][] = [['lyra', [55, 69, 79], {}], ['kemenche', [59, 69, 81], {}], ['gusle', [53, 60], {}], ['nyckelharpa', [48, 62, 76], {}], ['hurdy-gurdy', [55, 67, 79], { drones: 0, octave: 0, coup: 0, course: 0, round: 0 }]];

describe('the new strings', () => {
  it.each(NOTES)('%s: in the folk bank, on its pitch, louder when played harder', (id, notes, params) => {
    expect(FOLK_IDS).toContain(id);
    expect(foresees(id)).toBe(true);
    expect(INSTRUMENT_INFO[id].lo).toBeLessThanOrEqual(notes[0]);
    for (const m of notes) {
      const c = core(id, params);
      on(c, m, 80);
      run(c, 0.7);
      expect(Math.abs(cents(run(c, 0.3), hz(m))), `${id} ${m}`).toBeLessThanOrEqual(16);
    }
    const loud = [45, 110].map((v) => { const c = core(id, params); on(c, notes[1], v); run(c, 0.4); return rms(run(c, 0.4)); });
    expect(loud[1]).toBeGreaterThan(1.25 * loud[0]);
  });

  it('every sympathetic string rings (the gadulka’s ten, the nyckelharpa’s twelve)', () => {
    for (const [id, own, n] of [['gadulka', 3, 13], ['nyckelharpa', 4, 16]] as const) {
      const c = core(id) as unknown as BowedCore;
      on(c as unknown as C, 76, 90);
      run(c as unknown as C, 1);
      const s = (c.getVisual() as unknown as { strings: { level: number }[] }).strings;
      expect(s).toHaveLength(n);
      for (const q of s.slice(own)) expect(q.level).toBeGreaterThan(0);
    }
  });

  it('the nyckelharpa’s keys misplace no note; the lyra’s fingers do', () => {
    const spread = (id: InstrumentId) => [71, 73, 74, 76].map((m) => { const c = createCore({ instrument: id, sampleRate: FS, dry: true, params: { human: 1 } }) as unknown as { strings: { place: number }[] } & C; on(c, m, 80); run(c, 0.05); return Math.max(...c.strings.map((s) => Math.abs(s.place))); });
    expect(Math.max(...spread('nyckelharpa'))).toBe(0);
    expect(Math.max(...spread('lyra'))).toBeGreaterThan(0);
  });
});

describe('the hurdy-gurdy', () => {
  it('its drones are tuned to the tonic it is told, and can be lifted off', () => {
    const c = core('hurdy-gurdy') as unknown as GurdyCore & C;
    c.schedule({ type: 'control', cc: CC_DRONE, value: 62 } as never, 0);
    on(c, 74, 80);
    run(c, 0.6);
    expect(c.str.slice(3, 7).map((s) => s.midi)).toEqual([62, 57, 50, 45]);
    const x = run(c, 0.4);
    expect(at(x, hz(62)) + at(x, 2 * hz(50))).toBeGreaterThan(10 * at(x, hz(63)));
    c.schedule({ type: 'control', cc: CC_DRONE, value: -1 } as never, 1 * FS);
    run(c, 0.6);
    expect(c.str.slice(3, 7).every((s) => s.on === 0)).toBe(true);
  });

  it('the wheel turns on between two notes and runs down after the last', () => {
    const c = core('hurdy-gurdy') as unknown as GurdyCore & C;
    on(c, 72, 80);
    off(c, 72, 0.5);
    on(c, 74, 80, 0.8);
    off(c, 74, 1.2);
    run(c, 0.7);
    expect(c.wheel.v).toBeGreaterThan(0.5);
    run(c, 3.3);
    expect(c.wheel.v).toBeLessThan(0.01);
    expect(c.sounding()).toEqual([]);
    run(c, 8);
    expect(rms(run(c, 0.2))).toBeLessThan(1e-3);
  });

  it('its loose bridge is held down while the wheel is even, and buzzes when the wrist jerks it', () => {
    const lifted = (vel: number, params: object = {}) => {
      const c = core('hurdy-gurdy', params) as unknown as GurdyCore & C;
      on(c, 72, 60);
      off(c, 72, 0.6);
      on(c, 74, vel, 0.6);
      run(c, 0.6);
      let a = 0;
      const x = new Float32Array(64), y = new Float32Array(64);
      for (let i = 0; i < (0.15 * FS) / 64; i++) { c.process(x, y, 64); a += c.dog.off; }
      return a;
    };
    expect(lifted(55)).toBe(0);
    expect(lifted(115)).toBeGreaterThan(5);
    expect(lifted(115, { coup: 0 })).toBeLessThan(1);
  });

  it('the drones: each in tune, the trompette and the mouche slipping once a period (a firmer grip presses them flat)', () => {
    const c = core('hurdy-gurdy', { coup: 0, round: 0, octave: 0, fifth: 1 }) as unknown as GurdyCore & C;
    on(c, 72, 80);
    run(c, 0.6);
    const n = 0.4 * FS, one = new Float32Array(1), x = [3, 4, 5, 6].map(() => new Float32Array(n));
    for (let i = 0; i < n; i++) {
      // (an event each sample: the core renders one at a time)
      c.schedule({ type: 'sustain', value: 0 } as never, c.frame + 1);
      c.process(one, one, 1);
      for (let k = 0; k < 4; k++) x[k][i] = c.str[k + 3].ly;
    }
    x.forEach((y, k) => expect(Math.abs(cents(y, hz(c.str[k + 3].midi))), `drone ${k}`).toBeLessThanOrEqual(12));
    // (the saw-tooth's force at the bridge: Z·v/β, β = 0.0686 on a drone)
    for (let k = 0; k < 2; k++) expect(-2 * Math.min(...x[k]) / (c.wheel.base / 0.0686), `drone ${k}`).toBeGreaterThan(0.85);
  });

  it('plays one tune: the last key down, and back to the one still held', () => {
    const c = core('hurdy-gurdy') as unknown as GurdyCore & C;
    on(c, 72, 80);
    on(c, 76, 80, 0.2);
    off(c, 76, 0.4);
    run(c, 0.3);
    expect(c.sounding()).toEqual([76]);
    run(c, 0.2);
    expect(c.sounding()).toEqual([72]);
    c.allSoundOff();
    expect(rms(run(c, 0.1))).toBeLessThan(1e-4);
  });
});
