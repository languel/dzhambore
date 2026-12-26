// The throats' models, for the audio side: `registerCores(throatCores)`.

import type { CoreEntry } from '@dzhambore/engine/contract';
import { KIKIMORA, LESHY, MAN, RUSALKA, WOMAN, type Body } from './cores/body.ts';
import type { Params } from './cores/singer.ts';
import { ThroatCore } from './cores/throat.ts';

const throat = (id: string, body: Body, own: Partial<Params>, poly = 4, gain = 0.25): CoreEntry => ({ id, models: { physical: { create: (o) => new ThroatCore(id, body, own, poly, gain, o) } } });

export const throatCores: CoreEntry[] = [
  throat('throat-low', MAN, {}),
  throat('throat-high', WOMAN, { register: 0.55, press: 0.6, twang: 0.6 }),
  throat('overtone', MAN, { overtone: 8, press: 0.85, twang: 0.9, breath: 0, legato: 1, glide: 0.05 }),
  throat('rusalka', RUSALKA, { vowel: 0.6, register: 0.1, press: 0.55, breath: 0.25, vibrato: 25, rate: 4.2, scoop: 200, glide: 0.09 }),
  throat('kikimora', KIKIMORA, { vowel: 4.4, register: 0.6, press: 0.7, twang: 0.9, rough: 0.1, scoop: 250, pace: 1.2 }),
  throat('leshy', LESHY, { vowel: 0.8, register: 0.5, press: 0.8, breath: 0.05, growl: 0.85, twang: 0.2, glide: 0.08, pace: 0.35 }),
];
