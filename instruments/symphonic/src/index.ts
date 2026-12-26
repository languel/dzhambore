// @dzhambore/symphonic: the orchestra. Descriptions only; the models are in cores.ts, for the audio side.

import type { Asset, InstrumentDef, InstrumentSet } from '@dzhambore/engine';
import { CONTROLS } from './controls.ts';
import { DEFAULT_PARAMS, PRESETS, type PianoParams } from './cores/piano-design.ts';
import { computeDesigns } from './cores/piano-precompute.ts';
import { GENERAL_MIDI } from './programs.ts';

/** the piano's string filters are designed off the audio thread, by preset and by the two parameters that shape them */
const PIANO: Partial<InstrumentDef> = {
  presets: Object.entries(PRESETS).map(([id, d]) => ({ id, label: d.label })),
  voices: [{ id: 'grand', label: 'grand piano', preset: 'grand' }, { id: 'upright', label: 'upright piano', preset: 'upright' }],
  pedals: true,
  defaults: (preset = 'grand') => ({ ...DEFAULT_PARAMS, ...PRESETS[preset]?.defaults }),
  redesign: ['stringStiffness', 'sustain'],
  assets: async ({ preset = 'grand', params, sampleRate, has }) => (await computeDesigns(preset, params as Partial<PianoParams>, sampleRate, { yieldEvery: 4, skip: has })) as unknown as Asset[],
};

const instruments: InstrumentDef[] = [
  {
    id: 'piano', label: 'Piano', family: 'piano', lo: 21, hi: 108, centre: 60, poly: 88, maxPlayers: 1, depth: 2,
    blurb: 'Felt hammers, 2–3 stiff strings per note, a shared soundboard.',
    controls: CONTROLS.piano,
    ...PIANO,
    desk: { strip: { trim: 0, cut: 34, low: 1, body: -2, presence: 0.5, air: 2, press: 0.25, warmth: 0.25, width: 0.2, depth: 0.25, hall: 0.5, cloud: 0.4, echo: 0.15 } },
  },
  {
    id: 'violin', label: 'Violin', family: 'bowed', lo: 55, hi: 100, centre: 74, poly: 4, capacity: 2, depth: 1.5,
    blurb: 'Four strings G3–E5, bowed with stick–slip friction, on a resonant body.',
    controls: CONTROLS.violin,
    desk: { strip: { trim: 2, cut: 170, body: 0.5, presence: -1, air: 1.5, shine: 0.1, press: 0.25, warmth: 0.3, width: 0.15, depth: 0.45, hall: 0.6, cloud: 0.4 }, section: { db: -8, pan: 0.55, late: [11, 17] } },
  },
  {
    id: 'viola', label: 'Viola', family: 'bowed', lo: 48, hi: 88, centre: 63, poly: 4, capacity: 2, depth: 1.8,
    blurb: 'Four strings C3–A4: longer, heavier, a darker and larger body.',
    controls: CONTROLS.viola,
    desk: { strip: { trim: 2, cut: 110, air: 2, shine: 0.15, press: 0.25, warmth: 0.3, width: 0.15, depth: 0.45, hall: 0.58, cloud: 0.4 }, section: { db: -8, pan: 0.55, late: [11, 17] } },
  },
  {
    id: 'cello', label: 'Cello', family: 'bowed', lo: 36, hi: 81, centre: 52, poly: 4, capacity: 2, depth: 2,
    blurb: 'Four strings C2–A3 on a big body with low air and wood resonances.',
    controls: CONTROLS.cello,
    desk: { strip: { trim: 2, cut: 55, low: 1, body: -1, air: 2, shine: 0.15, press: 0.25, warmth: 0.35, width: 0.15, depth: 0.4, hall: 0.55, cloud: 0.4 }, section: { db: -9, pan: 0.5, late: [11, 17] } },
  },
  {
    id: 'bass', label: 'Double bass', family: 'bowed', lo: 28, hi: 67, centre: 40, poly: 4, capacity: 2, depth: 3,
    blurb: 'Four strings tuned in fourths, E1–G2, on the largest body: sloped shoulders, a flat back.',
    controls: CONTROLS.bass,
    desk: { strip: { trim: 2, cut: 34, low: 2, body: -2, air: 1, press: 0.35, warmth: 0.4, width: 0.15, depth: 0.35, hall: 0.35 }, middle: true },
  },
  {
    id: 'harp', label: 'Harp', family: 'plucked', lo: 24, hi: 103, centre: 64, poly: 47, maxPlayers: 1, depth: 3.5,
    blurb: 'Forty-seven strings plucked with the fingers and left to ring on a long soundboard; seven pedals set their scale.',
    controls: CONTROLS.harp,
    desk: { strip: { trim: 2, cut: 60, body: -1, presence: 1, air: 3, shine: 0.25, press: 0.2, warmth: 0.2, width: 0.45, depth: 0.35, hall: 0.6, cloud: 0.6, echo: 0.3 } },
  },
  {
    id: 'flute', label: 'Flute', family: 'wind', lo: 60, hi: 96, centre: 79, poly: 1, depth: 4.5,
    blurb: 'An air jet driving a resonant tube; harder blowing jumps registers.',
    controls: CONTROLS.flute,
    desk: { strip: { trim: -4, cut: 160, presence: 1, air: 3, shine: 0.25, press: 0.25, warmth: 0.2, width: 0.4, depth: 0.35, hall: 0.6, cloud: 0.45, echo: 0.3 }, section: { db: -10, pan: 0.7, late: [11, 17] } },
  },
  {
    id: 'oboe', label: 'Oboe', family: 'reed', lo: 58, hi: 93, centre: 74, poly: 1, depth: 4.5,
    blurb: 'A double reed blown closed, on a conical bore: every harmonic, overblown at the octave.',
    controls: CONTROLS.oboe,
    desk: { strip: { trim: 0, cut: 150, body: 1, air: 2, shine: 0.15, press: 0.25, warmth: 0.25, width: 0.35, depth: 0.45, hall: 0.6, cloud: 0.4, echo: 0.2 } },
  },
  {
    id: 'clarinet', label: 'Clarinet', family: 'reed', lo: 50, hi: 94, centre: 70, poly: 1, depth: 5.5,
    blurb: 'A single reed beating on a mouthpiece, on a cylindrical bore: odd harmonics low down, overblown at the twelfth.',
    controls: CONTROLS.clarinet,
    desk: { strip: { trim: 0, cut: 120, air: 2.5, shine: 0.2, press: 0.25, warmth: 0.25, width: 0.35, depth: 0.45, hall: 0.6, cloud: 0.4, echo: 0.2 } },
  },
  {
    id: 'bassoon', label: 'Bassoon', family: 'reed', lo: 34, hi: 76, centre: 50, poly: 1, depth: 5.5,
    blurb: 'A double reed on a long, narrow conical bore folded in two: a dark, reedy bass, overblown at the octave.',
    controls: CONTROLS.bassoon,
    desk: { strip: { trim: 0, cut: 50, air: 2, shine: 0.15, press: 0.25, warmth: 0.3, width: 0.3, depth: 0.45, hall: 0.55, cloud: 0.3 } },
  },
  {
    id: 'horn', label: 'Horn', family: 'brass', lo: 34, hi: 77, centre: 60, poly: 1, depth: 6.5,
    blurb: 'Buzzing lips on a long tube wound in a circle, the hand in its bell: the lips pick a partial high in its series.',
    controls: CONTROLS.horn,
    desk: { strip: { trim: 0, cut: 60, low: 1, air: 2, shine: 0.15, press: 0.3, warmth: 0.35, width: 0.45, depth: 0.7, hall: 0.68, cloud: 0.35 }, section: { db: -5, pan: 0.6, late: [11, 17] } },
  },
  {
    id: 'trumpet', label: 'Trumpet', family: 'brass', lo: 52, hi: 86, centre: 68, poly: 1, depth: 7.5,
    blurb: 'Buzzing lips driving a bore; the valves lengthen it, the lips pick its partial.',
    controls: CONTROLS.trumpet,
    desk: { strip: { trim: -2, cut: 130, presence: -1.5, press: 0.3, warmth: 0.35, width: 0.35, depth: 0.6, hall: 0.6, cloud: 0.25, echo: 0.15 } },
  },
  {
    id: 'trombone', label: 'Trombone', family: 'brass', lo: 24, hi: 79, centre: 53, poly: 1, depth: 7.5,
    blurb: 'Buzzing lips on a cylindrical slide and a wide bell: the slide lengthens the tube, the lips pick its partial.',
    controls: CONTROLS.trombone,
    desk: { strip: { trim: 0, cut: 55, low: 1, press: 0.3, warmth: 0.35, width: 0.4, depth: 0.6, hall: 0.6 }, section: { db: -6, pan: 0.6, late: [11, 17] } },
  },
  {
    id: 'tuba', label: 'Tuba', family: 'brass', lo: 24, hi: 65, centre: 41, poly: 1, depth: 7.5,
    blurb: 'Buzzing lips on the widest, most conical bore of the brass, five metres long: four valves lengthen it, the lips pick its partial.',
    controls: CONTROLS.tuba,
    desk: { strip: { trim: 0, cut: 34, low: 1.5, press: 0.35, warmth: 0.4, width: 0.2, depth: 0.5, hall: 0.45 }, middle: true },
  },
  {
    id: 'timpani', label: 'Timpani', family: 'percussion', lo: 36, hi: 57, centre: 46, poly: 2, maxPlayers: 2, depth: 8.5,
    blurb: 'Four kettledrums struck with felt mallets: the air on the heads draws their modes into a pitch; pedals tune them.',
    controls: CONTROLS.timpani,
    desk: { strip: { trim: 0, cut: 32, low: 1.5, body: -2, air: 2, shine: 0.15, press: 0.35, warmth: 0.35, width: 0.35, depth: 0.6, hall: 0.5 }, middle: true },
  },
  {
    id: 'glockenspiel', label: 'Glockenspiel', family: 'mallet', lo: 79, hi: 108, centre: 93, poly: 30, maxPlayers: 1, depth: 8.5,
    blurb: 'Thirty steel bars struck with hard mallets and left to ring, two octaves above where they are written.',
    controls: CONTROLS.glockenspiel,
    desk: { strip: { trim: -3, cut: 300, air: 1, width: 0.45, depth: 0.5, hall: 0.65, cloud: 0.6, echo: 0.35 } },
  },
];

export const symphonic: InstrumentSet = {
  id: 'symphonic',
  label: 'Symphonic',
  blurb: 'A piano, the strings, the harp, the woodwinds, the brass, the timpani and a glockenspiel, each a physical model.',
  instruments,
  banks: [GENERAL_MIDI],
};
export { GENERAL_MIDI };
export type * from './visual.ts';
