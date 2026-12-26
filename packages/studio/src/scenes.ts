// The scenes: what the whole desk is set to for a kind of sound. A scene moves the room, the cloud, the echo and the
// master, and scales what every channel sends to them. Where each instrument starts on its strip is its own
// (InstrumentDef.desk): what an engineer would do to it on any record. A hand on a control stays over both.

import type { Cloud, Echo, Hall, Master } from './state.ts';
import { CLOUD, ECHO, HALL, MASTER } from './state.ts';

export interface Scene {
  id: string;
  name: string;
  /** what it is for, in a line */
  blurb: string;
  hall: Hall;
  cloud: Cloud;
  echo: Echo;
  master: Master;
  /** what every channel's own amounts are multiplied by */
  scale: { hall: number; cloud: number; echo: number; width: number; depth: number; warmth: number; shine: number; press: number };
  /** the second and third players: 0 none … 1 as voiced … 2 */
  players: number;
}

const scene = (id: string, name: string, blurb: string, o: { hall?: Partial<Hall>; cloud?: Partial<Cloud>; echo?: Partial<Echo>; master?: Partial<Master>; scale?: Partial<Scene['scale']>; players?: number }): Scene => ({
  id, name, blurb,
  hall: { ...HALL, ...o.hall },
  cloud: { ...CLOUD, ...o.cloud },
  echo: { ...ECHO, ...o.echo },
  master: { ...MASTER, ...o.master },
  scale: { hall: 1, cloud: 0, echo: 0, width: 1, depth: 1, warmth: 1, shine: 1, press: 1, ...o.scale },
  players: o.players ?? 1,
});

export const SCENES: readonly Scene[] = [
  scene('cinema', 'Cinema', 'A large warm hall, the band wide in front of it, a faint halo of grains. For a film.', {
    hall: { decay: 3.6, size: 0.85, predelay: 32, bright: 0.55, bass: 1.25, motion: 0.45, shimmer: 0.1, level: 1.05 },
    cloud: { density: 14, size: 340, reach: 2.2, pitch: 0.35, reverse: 0.3, hall: 0.9, tone: 0.55, level: 0.8 },
    master: { low: 1.5, mud: -1.2, air: 2.2, shine: 0.16, glue: 0.4, tape: 0.3, width: 0.68, target: -16 },
    scale: { cloud: 0.65, echo: 0.25 },
  }),
  scene('close', 'Close', 'The band in the room with you: dry, wide and forward. For a dance.', {
    hall: { decay: 1.1, size: 0.35, predelay: 8, bright: 0.65, bass: 1.05, motion: 0.3, level: 1.7 },
    master: { low: 1.5, mud: -1.5, air: 1.5, shine: 0.14, glue: 0.55, tape: 0.35, width: 0.62, target: -14 },
    scale: { hall: 0.75, depth: 0.7, press: 1.3 },
    players: 0.8,
  }),
  scene('chamber', 'Chamber', 'A stone chapel and nothing else: the instruments as they are, in a good room.', {
    hall: { decay: 2.3, size: 0.6, predelay: 20, bright: 0.6, bass: 1.1, motion: 0.3, level: 1.2 },
    master: { mud: -0.5, air: 0.8, shine: 0.06, glue: 0.2, tape: 0.15, width: 0.58, target: -18 },
    scale: { hall: 0.95, warmth: 0.6, press: 0.6, shine: 0.7 },
    players: 0.6,
  }),
  scene('cloud', 'Cloud', 'The tune inside a cloud of its own last seconds: octaves, backwards grains, a tail that climbs.', {
    hall: { decay: 6.5, size: 1, predelay: 40, bright: 0.6, bass: 1.2, motion: 0.65, shimmer: 0.34, level: 0.8 },
    cloud: { density: 26, size: 420, reach: 3.6, pitch: 0.6, reverse: 0.4, spread: 1, feedback: 0.45, hall: 0.9, tone: 0.65, level: 1.15 },
    echo: { feedback: 0.45, tone: 0.4, wow: 0.5, hall: 0.6 },
    master: { low: 2, mud: -2, air: 1.5, shine: 0.1, glue: 0.45, tape: 0.35, width: 0.6, target: -17 },
    scale: { hall: 1.12, cloud: 1.35, echo: 0.7, depth: 1.4, width: 1 },
  }),
  scene('deep', 'Deep field', 'Long slow grains an octave down under the tune, a very long dark tail. For dread, or dusk.', {
    hall: { decay: 11, size: 1, predelay: 50, bright: 0.28, bass: 1.45, motion: 0.8, shimmer: 0.12, level: 0.6 },
    cloud: { density: 12, size: 1100, reach: 6, pitch: 0.35, shift: -12, reverse: 0.5, spread: 1, feedback: 0.5, hall: 0.8, tone: 0.42, level: 1.7 },
    echo: { feedback: 0.4, tone: 0.2, wow: 0.7, hall: 0.8 },
    master: { low: 2.5, mud: -2, air: 1, shine: 0.1, glue: 0.5, tape: 0.45, width: 0.58, target: -18 },
    scale: { hall: 1.12, cloud: 1.5, echo: 0.4, depth: 1.6, width: 1 },
  }),
  scene('tape', 'Tape', 'Pushed into tape, with a drifting echo from side to side. Warm, close and worn on purpose.', {
    hall: { decay: 1.8, size: 0.5, predelay: 12, bright: 0.35, bass: 1.2, motion: 0.5, level: 1.1 },
    cloud: { density: 9, size: 160, reach: 1.2, pitch: 0.15, reverse: 0.1, hall: 0.4, tone: 0.4 },
    echo: { feedback: 0.5, tone: 0.35, wow: 0.8, hall: 0.4, level: 1.1 },
    master: { low: 2, mud: -1, air: -0.5, shine: 0.05, glue: 0.6, tape: 0.85, width: 0.6, target: -15 },
    scale: { hall: 0.8, cloud: 0.35, echo: 1.3, warmth: 1.9, press: 1.4, shine: 0.6 },
  }),
];
