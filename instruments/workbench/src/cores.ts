// The workbench's models, for the audio side: `registerCores(workbenchCores)`.

import type { CoreEntry, CoreModel, CoreOptions, InstrumentCore } from '@dzhambore/engine';
import { oversampled } from '@dzhambore/engine/dsp/oversample';
import { STRING_INSTRUMENTS } from './cores/fdstring.ts';
import type { WindSpec } from './cores/fdwind.ts';
import { StringsCore } from './cores/string.ts';
import { StruckCore, type Made } from './cores/struck-things.ts';
import { WindCore } from './cores/wind.ts';
import WIND_SPECS from './cores/winds.json';
import { DRUMS } from './drums.ts';
import { STRINGS, STRUCK_THINGS, WINDS } from './list.ts';
import { assetKey, sweetSpot, thingsOf } from './things.ts';

/** under 32 kHz a grid is too coarse for the top notes: run at twice the rate */
const fine = (make: (o: CoreOptions) => InstrumentCore) => (o: CoreOptions): InstrumentCore => (o.sampleRate < 32000 ? oversampled((sampleRate) => make({ ...o, sampleRate }), o.sampleRate) : make(o));
const entry = (id: string, model: string, create: CoreModel['create']): CoreEntry => ({ id, models: { [model]: { create } } });

/** the winds as tools/design-winds.ts made them */
export const WIND_SPEC = WIND_SPECS as unknown as Record<string, WindSpec>;

export const workbenchCores: CoreEntry[] = [
  ...STRINGS.map((d) => entry(d.id, 'grid', fine((o) => new StringsCore(d.id, STRING_INSTRUMENTS[d.recipe], d.poly, o)))),
  ...STRUCK_THINGS.map((d) =>
    entry(d.id, 'modes', (o) => {
      const spec = (o.assets?.get(assetKey(d.id))?.spec as Made | undefined) ?? thingsOf(d);
      return new StruckCore(d.id, spec, DRUMS[d.id] ?? null, sweetSpot(spec, d.recipe), o);
    }),
  ),
  ...WINDS.map((d) => entry(d.id, 'grid', fine((o) => new WindCore(d.id, WIND_SPEC[d.recipe], o)))),
];
