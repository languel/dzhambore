// The voices' models, for the audio side: `registerCores(voiceCores)`.

import type { CoreEntry } from '@dzhambore/engine/contract';
import { ChantCore } from './cores/chant.ts';
import { ChoirCore } from './cores/choir.ts';

export const voiceCores: CoreEntry[] = [
  { id: 'choir', models: { physical: { create: (o) => new ChoirCore(o) } } },
  { id: 'chant', models: { physical: { create: (o) => new ChantCore(o) } } },
];
