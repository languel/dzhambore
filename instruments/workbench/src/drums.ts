// The keys of the things struck by stroke, not by pitch: where each lands. Read by both halves, the description (the
// strokes' names, for a MIDI map) and the model.

import type { Blow } from './cores/struck-things.ts';

export interface DrumKey extends Blow {
  id: string;
  name: string;
  /** the keys it answers on channel 10 when the workbench's bank is selected there */
  keys: number[];
}

const head = { x: 0.36, y: 0.4 }, edge = { x: 0.87, y: 0.45, v: 0.8 };
export const DRUMS: Record<string, DrumKey[]> = {
  tabla: [
    { id: 'ge', name: 'ge (the low head)', keys: [65], midi: 60, p: 0, ...head },
    { id: 'na', name: 'na (the high head, at its edge)', keys: [66], midi: 72, p: 1, ...edge },
    { id: 'tin', name: 'tin (the high head)', keys: [67], midi: 73, p: 1, ...head },
    { id: 'ke', name: 'ke (the low head, muted)', keys: [68], midi: 62, p: 0, ...head, muted: 0.3 },
    { id: 'te', name: 'te (the high head, muted)', keys: [69], midi: 74, p: 1, ...head, muted: 0.3 },
  ],
  bendir: [
    { id: 'doum', name: 'doum (centre)', keys: [61], midi: 60, p: 0, ...head },
    { id: 'tek', name: 'tek (edge)', keys: [60], midi: 72, p: 0, ...edge },
    { id: 'mute', name: 'muted', keys: [], midi: 62, p: 0, ...head, muted: 0.3 },
  ],
  'tapan-modes': [
    { id: 'low', name: 'the low head (beater)', keys: [36], midi: 60, p: 0, ...head },
    { id: 'high', name: 'the high head (stick)', keys: [43], midi: 72, p: 1, ...edge, mallet: 'stick' },
    { id: 'mute', name: 'the low head, muted', keys: [35], midi: 62, p: 0, ...head, muted: 0.3 },
  ],
  'snare-drum': [
    { id: 'centre', name: 'centre', keys: [38], midi: 60, p: 0, ...head },
    { id: 'edge', name: 'edge', keys: [40], midi: 72, p: 0, ...edge },
    { id: 'mute', name: 'muted', keys: [37], midi: 62, p: 0, ...head, muted: 0.3 },
  ],
  'darbuka-modes': [
    { id: 'doum', name: 'doum (centre)', keys: [64], midi: 60, p: 0, ...head },
    { id: 'tek', name: 'tek (edge)', keys: [63], midi: 72, p: 0, ...edge },
    { id: 'slap', name: 'slap (muted)', keys: [62], midi: 62, p: 0, ...head, muted: 0.2 },
  ],
  cymbal: [
    { id: 'ride', name: 'ride', keys: [51, 59], midi: 60, p: 0, x: 0.78, y: 0.42 },
    { id: 'crash', name: 'crash (edge)', keys: [49, 57], midi: 72, p: 0, x: 0.95, y: 0.48, v: 1.3 },
    { id: 'bell', name: 'near the middle', keys: [53], midi: 74, p: 0, x: 0.56, y: 0.5 },
    { id: 'choke', name: 'choked', keys: [55], midi: 62, p: 0, x: 0.78, y: 0.42, muted: 0.6 },
  ],
};
