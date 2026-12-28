// @dzhambore/workbench: descriptions; the models are in cores.ts, for the audio side, and the makers of new instruments
// in design.ts.
//
// Instruments computed on a grid (strings, tubes) or from their standing waves (whatever is struck), each a recipe. They
// are sketches: lengths, tensions, bodies and mallets are set by hand, and none has been compared with a recording.

import type { InstrumentDef, InstrumentSet, Program } from '@dzhambore/engine';
import { BOWED, DRUM, PLUCKED, STROKED, STRUCK, winds } from './controls.ts';
import { DRUMS } from './drums.ts';
import { STRINGS, STRUCK_THINGS, WINDS, type Listed } from './list.ts';
import { assetKey, thingsOf } from './things.ts';

const DESK = { width: 0.3, depth: 0.3, hall: 0.45, cloud: 0.3 };
const DEEP = new Set(['didgeridoo', 'gong-ageng', 'tapan-modes', 'earth-harp', 'kettledrums']);
const DRONES = new Set(['dvojnice', 'gaida-grid', 'arghul']);
const JETS = new Set(['ney', 'kaval-grid', 'shakuhachi', 'simple-flute', 'panpipes', 'dvojnice']);

const def = (d: Listed, depth: number, more: Pick<InstrumentDef, 'controls'> & Partial<InstrumentDef>): InstrumentDef => ({
  id: d.id, label: d.label, family: d.family, blurb: d.blurb, lo: d.lo, hi: d.hi, centre: d.centre, poly: d.poly, capacity: d.poly, maxPlayers: d.players, depth,
  desk: { strip: { ...DESK, trim: d.trim ?? 0, cut: DEEP.has(d.id) ? 24 : 50 }, ...(DEEP.has(d.id) ? { middle: true } : {}) },
  ...more,
});

const instruments: InstrumentDef[] = [
  ...STRINGS.map((d) => def(d, 2, { controls: d.family === 'plucked' ? PLUCKED : d.family === 'stroked' ? STROKED : BOWED })),
  ...STRUCK_THINGS.map((d) => def(d, d.family === 'percussion' ? 8 : 5, { controls: DRUMS[d.id] ? DRUM : STRUCK, assets: async ({ has }) => (has(assetKey(d.id)) ? [] : [{ key: assetKey(d.id), spec: thingsOf(d) }]) })),
  ...WINDS.map((d) => def(d, 4.5, { controls: winds(!JETS.has(d.id), DRONES.has(d.id)) })),
];

const programs = [...STRINGS, ...STRUCK_THINGS, ...WINDS].map(
  (d, program): Program => ({
    program, id: d.id, name: d.label, kind: 'model', family: d.family, voices: [d.id], names: d.names,
    ...(DRUMS[d.id] ? { strokes: DRUMS[d.id].map((k) => ({ id: k.id, name: k.name, keys: k.keys, written: k.midi, voice: d.id, midi: k.midi })) } : {}),
  }),
);

export const workbench: InstrumentSet = {
  id: 'workbench',
  label: 'Workbench',
  blurb: 'Strings, struck things and winds from many places, computed on a grid or from their standing waves. Sketches to try and to reshape, not fitted to recordings.',
  instruments,
  banks: [{ bank: 10, label: 'Workbench', programs }],
};
