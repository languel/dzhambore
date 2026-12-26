// @dzhambore/throat: descriptions only; the models are in cores.ts, for the audio side.
//
// Voices whose pitch is not set but made, by muscles and breath in a simulated throat, and whose bodies can be changed.
// The idea is Glassvoice's (https://github.com/nicholaslocascio/glassvoice, Nicholas LoCascio); the model is written here
// from the literature, on the mouth of @dzhambore/voice, which like Glassvoice comes from Jameson Hodge's Chimera.

import type { InstrumentDef, InstrumentSet } from '@dzhambore/engine';
import { CONTROLS } from './controls.ts';

const desk = { strip: { trim: 0, cut: 60, low: 0.5, body: 0, presence: 1, air: 2, shine: 0.25, press: 0.3, warmth: 0.2, width: 0.3, depth: 0.35, hall: 0.42, cloud: 0.5, echo: 0.1 } };
const deep = { strip: { ...desk.strip, cut: 24, low: 1.5, body: -0.5, hall: 0.5 } };
const common = { family: 'voice', poly: 4, maxPlayers: 2, depth: 2.5, controls: CONTROLS, desk };

const instruments: InstrumentDef[] = [
  { ...common, id: 'throat-low', label: 'Throat, low', lo: 43, hi: 67, centre: 54, blurb: 'A man’s throat, simulated: air from the lungs sets two folds of flesh beating, and muscles and breath make the pitch. Bring the false folds in (growl) for the deep throat singing.' },
  { ...common, id: 'throat-high', label: 'Throat, high', lo: 51, hi: 75, centre: 62, blurb: 'A woman’s throat, simulated the same way, in the open chest voice of a village singer. Close seconds are two throats, each beating at its own rate.' },
  { ...common, id: 'overtone', label: 'Overtone singer', lo: 45, hi: 56, centre: 50, poly: 1, desk: deep, blurb: 'A man who holds one note and shapes his mouth so that single harmonics of it whistle: play the overtone control.' },
  { ...common, id: 'rusalka', label: 'Rusalka', lo: 57, hi: 74, centre: 67, blurb: 'The drowned girl of the river: small thin folds that never quite shut, a long neck, half in the nose.' },
  { ...common, id: 'kikimora', label: 'Kikimora', lo: 52, hi: 74, centre: 64, blurb: 'The spirit behind the stove: a head like a hen’s, a throat pinched shut over dry folds that do not match.' },
  { ...common, id: 'leshy', label: 'Leshy', lo: 34, hi: 54, centre: 40, desk: deep, blurb: 'The master of the forest: folds nearly twice a man’s, a neck like a trunk, and false folds that beat along and drop the voice an octave under the key.' },
];
const programs = ['throat low', 'throat high', 'overtone singer', 'rusalka', 'kikimora', 'leshy'];

export const throat: InstrumentSet = {
  id: 'throat',
  label: 'Throats',
  blurb: 'Voices made by muscles and breath in a body that can be changed: people, a throat singer, creatures.',
  instruments,
  banks: [
    {
      bank: 9,
      label: 'Throats',
      programs: instruments.map((d, program) => ({ program, id: d.id, name: d.label, kind: 'model' as const, family: 'voice', voices: [d.id], names: [programs[program]] })),
    },
  ],
};
