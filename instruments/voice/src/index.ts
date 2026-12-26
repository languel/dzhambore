// @dzhambore/voice: descriptions only; the models are in cores.ts, for the audio side.

import type { InstrumentDef, InstrumentSet } from '@dzhambore/engine';
import { CONTROLS } from './controls.ts';

const instruments: InstrumentDef[] = [
  {
    id: 'choir', label: 'Choir', family: 'voice', lo: 45, hi: 86, centre: 67, poly: 8, maxPlayers: 1, depth: 3,
    blurb: 'Women’s voices as a Bulgarian choir sings: folds pulsing into a tube shaped as a vowel, a narrowed throat ringing over everything, a slide into the note and a yelp off it.',
    controls: CONTROLS.choir,
    desk: { strip: { trim: 2, cut: 95, low: 1, body: -1, presence: 2, air: 7, shine: 0.6, press: 0.35, warmth: 0.25, width: 0.3, depth: 0.45, hall: 0.42, cloud: 0.5, echo: 0.1 } },
  },
  {
    id: 'chant', label: 'Chant', family: 'voice', lo: 26, hi: 60, centre: 36, poly: 4, maxPlayers: 1, depth: 3.5,
    blurb: 'A deep throat voice after the Tibetan chanters: air driving the vocal folds and the false folds over them, which beat once for every two and drop the voice an octave, a mouth set on one overtone.',
    controls: CONTROLS.chant,
    desk: { strip: { trim: 1, cut: 26, low: 1.5, body: -1.5, presence: 1.5, air: 2.5, shine: 0.25, press: 0.3, warmth: 0.35, width: 0.25, depth: 0.3, hall: 0.5, cloud: 0.55, echo: 0.1 } },
  },
];

export const voice: InstrumentSet = {
  id: 'voice',
  label: 'Voice',
  blurb: 'Voices from folds and a tube: a choir that sings words, and a low chant.',
  instruments,
};
export type * from './visual.ts';
