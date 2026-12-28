// The workbench played as any instrument is, by events: every one sounds, in tune and dry, the same in any block, and
// falls silent.

import { describe, expect, it } from 'vitest';
import { Catalog, createCore, renderInstrument, renderWith, type TimedEvent } from '@dzhambore/engine';
import '../../../test/setup.ts';
import { WIND_SPEC } from '../src/cores.ts';
import { hz, pitchNear } from '../src/cores/winddesign.ts';
import { DRUMS } from '../src/drums.ts';
import { workbench } from '../src/index.ts';
import { STRINGS, STRUCK_THINGS, WINDS } from '../src/list.ts';

const FS = 48000;
const catalog = new Catalog([workbench]);
const note = (midi: number, on: number, off: number, velocity = 80): TimedEvent[] => [
  { time: on, event: { type: 'noteOn', midi, velocity } },
  { time: off, event: { type: 'noteOff', midi } },
];
const peak = (x: Float32Array, from = 0, to = x.length) => {
  let p = 0;
  for (let i = from; i < to; i++) p = Math.max(p, Math.abs(x[i]));
  return p;
};
const cents = (x: Float32Array, midi: number) => 1200 * Math.log2(pitchNear(x.slice(Math.round(0.2 * FS)), FS, hz(midi), true)[0] / hz(midi));

describe('every instrument', () => {
  for (const d of catalog.instruments) {
    it(`${d.id} sounds, and stops when told to`, () => {
      const core = createCore({ instrument: d.id, sampleRate: FS, dry: true });
      const r = renderWith(core, { duration: 0.5, events: note(d.centre, 0, 0.7, 100) });
      expect(r.left.every(Number.isFinite)).toBe(true);
      expect(peak(r.left)).toBeGreaterThan(0.01);
      expect(peak(r.left)).toBeLessThan(1.2);
      core.allSoundOff();
      const after = renderWith(core, { duration: 0.1, events: [] }).left;
      expect(peak(after, after.length / 2)).toBeLessThan(1e-4);
    });
  }
});

describe('the winds, by keys', () => {
  it('have a fingering for every semitone of their compass', () => {
    const without = WINDS.flatMap((d) => {
      const has = WIND_SPEC[d.recipe].pipes.filter((p) => !p.drone).flatMap((p) => p.notes.map((f) => f.midi));
      return Array.from({ length: d.hi - d.lo + 1 }, (_, i) => d.lo + i).filter((m) => !has.some((h) => Math.abs(h - m) < 0.5)).map((m) => `${d.id} ${m}`);
    });
    expect(without).toEqual([]);
  });

  for (const d of WINDS)
    it(`${d.id} is in tune at its centre, softly and loudly`, () => {
      for (const velocity of [40, 80, 120]) {
        const r = renderInstrument({ instrument: d.id, sampleRate: FS, dry: true, params: d.id === 'gaida-grid' || d.id === 'arghul' || d.id === 'dvojnice' ? { drones: 0 } : {}, duration: 0.6, events: note(d.centre, 0, 0.6, velocity) });
        expect(Math.abs(cents(r.left, d.centre)), `velocity ${velocity}`).toBeLessThan(60);
      }
    });
});

describe('one of each kind', () => {
  for (const id of ['erhu', 'koto', 'vibraphone', 'tabla', 'duduk']) {
    it(`${id} is the same whatever block is asked for`, () => {
      const c = catalog.instruments.find((d) => d.id === id)!.centre;
      const run = (quantum: number) => renderInstrument({ instrument: id, sampleRate: FS, dry: true, duration: 0.4, quantum, events: [...note(c, 0.01, 0.2), ...note(c + 2, 0.15, 0.35)] }).left;
      expect(run(37)).toEqual(run(512));
    });
    it(`${id} is louder for a harder key`, () => {
      const c = catalog.instruments.find((d) => d.id === id)!.centre;
      const at = (velocity: number) => peak(renderInstrument({ instrument: id, sampleRate: FS, dry: true, duration: 0.4, events: note(c, 0, 0.4, velocity) }).left);
      expect(at(115)).toBeGreaterThan(at(45) * 1.2);
    });
  }
});

describe('the list', () => {
  it('gives each stroke of a drum keys of its own', () => {
    for (const [id, strokes] of Object.entries(DRUMS)) {
      expect(STRUCK_THINGS.some((d) => d.id === id)).toBe(true);
      expect(new Set(strokes.map((s) => s.midi)).size, id).toBe(strokes.length);
    }
  });
  it('has every string, struck thing and wind once', () => {
    const ids = [...STRINGS, ...STRUCK_THINGS, ...WINDS].map((d) => d.id);
    expect(ids.length).toBe(51);
    expect(new Set(ids).size).toBe(51);
  });
});
