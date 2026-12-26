import { describe, expect, it } from 'vitest';
import { Catalog, fromNormal, fromRelative, toNormal } from '@dzhambore/engine';
import { SETS } from '@dzhambore/bundle';
import { bindingOf, ccNormal, defaultMap, describeControls, mergeMaps, RESERVED_CC, resolve } from '../src/map.ts';
import { Router } from '../src/router.ts';
import { parseSmf } from '../src/smf.ts';

const catalog = new Catalog(SETS), router = new Router(catalog);
const PROGRAMS = Array.from({ length: 128 }, (_, i) => router.plain(i));
const CONTROLS = Object.fromEntries(catalog.instruments.map((d) => [d.id, d.controls]));
const DEFAULT_CC_MAP = defaultMap(catalog.instruments);

describe('the General MIDI map', () => {
  it('has all 128 programs, every sounding one with a voice and every silent one with none', () => {
    expect(PROGRAMS).toHaveLength(128);
    for (const p of PROGRAMS) expect(p.kind === 'none').toBe(p.voices.length === 0);
  });

  it('plays each modelled instrument on its own program', () => {
    const own: [number, string][] = [[0, 'grand'], [9, 'glockenspiel'], [40, 'violin'], [41, 'viola'], [42, 'cello'], [43, 'bass'], [46, 'harp'], [47, 'timpani'], [56, 'trumpet'], [57, 'trombone'], [58, 'tuba'], [60, 'horn'], [68, 'oboe'], [70, 'bassoon'], [71, 'clarinet'], [73, 'flute']];
    for (const [p, v] of own) {
      expect(PROGRAMS[p].kind).toBe('model');
      expect(PROGRAMS[p].voices[0]).toBe(v);
    }
  });

  it('sends every note of every program to a voice whose compass holds the pitch it plays', () => {
    for (const p of PROGRAMS)
      for (let n = 0; n < 128; n++) {
        const to = router.voiceFor(p.voices, n, p.split);
        if (!p.voices.length) expect(to).toBeNull();
        else {
          const { lo, hi } = router.voice(to!.voice).instrument;
          expect(to!.midi).toBeGreaterThanOrEqual(lo);
          expect(to!.midi).toBeLessThanOrEqual(hi);
          expect(Math.abs((to!.midi - n) % 12)).toBe(0);
        }
      }
  });

  it('splits a section by register and keeps a solo instrument on itself', () => {
    expect([36, 48, 62, 76].map((n) => router.voiceFor(PROGRAMS[48].voices, n, PROGRAMS[48].split)!.voice)).toEqual(['bass', 'cello', 'viola', 'violin']);
    expect([40, 50, 60, 70].map((n) => router.voiceFor(PROGRAMS[61].voices, n, PROGRAMS[61].split)!.voice)).toEqual(['tuba', 'trombone', 'horn', 'trumpet']);
    // the violin program's middle C on the violin, not on the viola whose middle it is nearer
    expect(router.voiceFor(PROGRAMS[40].voices, 60, PROGRAMS[40].split)!.voice).toBe('violin');
  });

  it('plays the bass drum and toms on the timpani, in order, and leaves the cymbals silent', () => {
    const toms = [41, 43, 45, 47, 48, 50].map((n) => router.kit(0).get(n)!);
    for (const d of toms) expect(d.voice).toBe('timpani');
    for (let i = 1; i < toms.length; i++) expect(toms[i].midi).toBeGreaterThan(toms[i - 1].midi);
    for (const n of [42, 46, 49, 51, 57]) expect(router.kit(0).get(n)?.voice).toBeUndefined();
    expect(router.kit(0).get(81)!.voice).toBe('glockenspiel');
  });
});

describe('a Standard MIDI File', () => {
  const smf = (tracks: number[][], division = 480): Uint8Array => {
    const u32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
    const out = [...'MThd'].map((c) => c.charCodeAt(0)).concat(u32(6), [0, 1, 0, tracks.length, division >> 8, division & 255]);
    for (const t of tracks) out.push(...[...'MTrk'].map((c) => c.charCodeAt(0)), ...u32(t.length), ...t);
    return new Uint8Array(out);
  };

  it('reads every channel message in seconds through the tempo map, with running status', () => {
    const conductor = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 0x83, 0x60, 0xff, 0x51, 3, 0x0f, 0x42, 0x40, 0, 0xff, 0x2f, 0]; // 120 bpm, at 480 ticks 60 bpm
    // program 40, a note at 0 held a beat (running status for its off), a second note at 960 ticks, a bend
    const part = [0, 0xc1, 40, 0, 0x91, 67, 100, 0x83, 0x60, 67, 0, 0x83, 0x60, 0x91, 69, 90, 0, 0xe1, 0, 0x50, 0x83, 0x60, 0x81, 69, 0, 0, 0xff, 0x2f, 0];
    const s = parseSmf(smf([conductor, part]));
    const ons = s.events.filter((e) => (e.data[0] & 0xf0) === 0x90 && e.data[2]! > 0);
    expect(ons.map((e) => e.t)).toEqual([0, 1.5]);
    expect(s.events[0].data).toEqual([0xc1, 40]);
    expect(s.events.some((e) => e.data[0] === 0xe1 && e.data[2] === 0x50)).toBe(true);
    expect(s.duration).toBeCloseTo(2.5);
  });

  it('puts a tick’s note-off before its note-on, so a repeated note is struck again', () => {
    const part = [0, 0x90, 60, 100, 0x83, 0x60, 0x90, 60, 100, 0, 0x80, 60, 0, 0x83, 0x60, 0x80, 60, 0, 0, 0xff, 0x2f, 0];
    const s = parseSmf(smf([part]));
    const at = s.events.filter((e) => e.t === 0.5).map((e) => e.data[0] & 0xf0);
    expect(at).toEqual([0x80, 0x90]);
  });

  it('refuses a file that is not one', () => {
    expect(() => parseSmf(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow(/Standard MIDI/);
  });
});


describe('the models’ controls', () => {
  it('describes every instrument, each control inside its range, and maps no CC General MIDI keeps', () => {
    for (const [inst, specs] of Object.entries(CONTROLS)) {
      expect(specs.length).toBeGreaterThan(2);
      for (const s of specs) {
        expect(s.min).toBeLessThan(s.max);
        expect(s.doc.length).toBeGreaterThan(10);
        if (s.kind === 'native') expect(s.native).toBeTypeOf('number');
      }
      for (const cc of Object.keys(DEFAULT_CC_MAP[inst] ?? {})) expect(RESERVED_CC.has(+cc)).toBe(false);
    }
  });

  it('gives one CC per role across instruments: 71 is force, 74 brightness, 2 pressure', () => {
    const at = (inst: string, cc: number) => resolve(catalog.get(inst), bindingOf(DEFAULT_CC_MAP, inst, cc)!)!.spec.id;
    expect(at('violin', 71)).toBe('bowPressure');
    expect(at('flute', 71)).toBe('breath');
    expect(at('trombone', 71)).toBe('breath');
    expect(at('violin', 74)).toBe('bowPosition');
    expect(at('timpani', 74)).toBe('mallet');
    expect(at('piano', 74)).toBe('hammerHardness');
    expect(at('cello', 2)).toBe('pressure');
    // the piano's string stiffness redesigns its filters: in no default binding
    expect(describeControls(catalog, DEFAULT_CC_MAP).instruments.piano.find((s) => s.id === 'stringStiffness')!.cc).toEqual([]);
  });

  it('turns the curves round exactly, and a CC of 64 is the middle', () => {
    for (const specs of Object.values(CONTROLS))
      for (const s of specs) if (s.curve !== 'step') for (const x of [0, 0.25, 0.5, 0.9, 1]) expect(toNormal(s, fromNormal(s, x))).toBeCloseTo(x, 9);
    expect(ccNormal(0)).toBe(0);
    expect(ccNormal(64)).toBe(0.5);
    expect(ccNormal(127)).toBe(1);
  });

  it('a relative controller leaves the model as it is at its rest: GM2’s 64, the mod wheel’s 0', () => {
    const force = CONTROLS.violin.find((s) => s.id === 'bowPressure')!;
    expect(fromRelative(force, 0.5, 0.42, 'around')).toBeCloseTo(0.42);
    expect(fromRelative(force, 0, 0.42, 'around')).toBe(force.min);
    expect(fromRelative(force, 1, 0.42, 'around')).toBe(force.max);
    const vib = CONTROLS.violin.find((s) => s.id === 'vibrato')!;
    expect(fromRelative(vib, 0, 12, 'above')).toBe(12);
    expect(fromRelative(vib, 1, 12, 'above')).toBe(vib.max);
  });

  it('lets a page rebind, unbind and describe its own controls', () => {
    const m = mergeMaps(DEFAULT_CC_MAP, { violin: { 71: null, 20: 'bowPressure', 21: { param: 'bowChangeTime', min: 0.01, max: 0.2, curve: 'log' } }, '*': { 22: 'room' } });
    expect(bindingOf(m, 'violin', 71)).toBeNull();
    expect(resolve(catalog.get('violin'), bindingOf(m, 'violin', 20)!)!.spec.id).toBe('bowPressure');
    const own = resolve(catalog.get('violin'), bindingOf(m, 'violin', 21)!)!;
    expect(own.spec.param).toBe('bowChangeTime');
    expect(fromNormal(own.spec, 1)).toBeCloseTo(0.2);
    expect(resolve(catalog.get('tuba'), bindingOf(m, 'tuba', 22)!)!.spec.id).toBe('room');
    // other instruments keep theirs
    expect(resolve(catalog.get('cello'), bindingOf(m, 'cello', 71)!)!.spec.id).toBe('bowPressure');
  });
});
