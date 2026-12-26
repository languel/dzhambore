// The symphonic instruments' models, for the audio side (a worklet, Node, a test): `registerCores(symphonicCores)`.

import type { CoreEntry, CoreModel, CoreOptions, InstrumentCore } from '@dzhambore/engine/contract';
import { oversampled } from '@dzhambore/engine/dsp/oversample';
import { BassoonCore } from './cores/bassoon.ts';
import { BowedCore } from './cores/bowed.ts';
import { ClarinetCore } from './cores/clarinet.ts';
import { FluteCore } from './cores/flute.ts';
import { GlockenspielCore } from './cores/glockenspiel.ts';
import { HarpCore } from './cores/harp.ts';
import { HornCore } from './cores/horn.ts';
import { OboeCore } from './cores/oboe.ts';
import { PRESETS } from './cores/piano-design.ts';
import type { DesignEntry } from './cores/piano-string.ts';
import { PianoCore } from './cores/piano.ts';
import { TimpaniCore } from './cores/timpani.ts';
import { TromboneCore } from './cores/trombone.ts';
import { TrumpetCore } from './cores/trumpet.ts';
import { TubaCore } from './cores/tuba.ts';

/**
 * A model run at twice the host's rate where the host's is `under` this many Hz (`upTo`: that rate too). At 22.05–32 kHz
 * a flute's or a kaval's top notes are too few samples long to speak, a violin's shortest stopped string can settle over
 * two semitones flat under a hard bow, and a timpani mallet's contact step grows until it rebounds faster than it came.
 */
export const fine = (make: (o: CoreOptions) => InstrumentCore, under = 32000, upTo = false) => (o: CoreOptions): InstrumentCore =>
  o.sampleRate < under || (upTo && o.sampleRate === under) ? oversampled((sampleRate) => make({ ...o, sampleRate }), o.sampleRate) : make(o);

/** one physical model under one name */
export const physical = (id: string, create: CoreModel['create'], traits: Omit<CoreModel, 'create'> = {}): CoreEntry => ({ id, models: { physical: { create, ...traits } } });

const bowed = (instrument: string) => (o: CoreOptions) => new BowedCore({ ...o, instrument });

const piano: CoreModel = {
  create: (o) => new PianoCore({ ...o, designs: o.assets && ([...o.assets.values()] as unknown as DesignEntry[]) }),
  hostPolyphony: true,
  retunes: true,
  withPreset: (preset, params) => (PRESETS[preset] ? { ...params, ...PRESETS[preset].defaults } : null),
  // (about ten full parameter sets)
  assetLimit: 2000,
};

export const symphonicCores: CoreEntry[] = [
  { id: 'piano', models: { physical: piano } },
  physical('violin', fine(bowed('violin'), 32000, true), { foresees: true }),
  physical('viola', bowed('viola'), { foresees: true }),
  // (at 22.05 kHz a 205 Hz mode of the body can take its top notes)
  physical('cello', fine(bowed('cello')), { foresees: true }),
  physical('bass', bowed('bass'), { foresees: true }),
  physical('harp', (o) => new HarpCore(o), { foresees: true, movingModes: true }),
  physical('flute', fine((o) => new FluteCore(o)), { foresees: true, movingModes: true }),
  physical('oboe', (o) => new OboeCore(o), { foresees: true, movingModes: true }),
  physical('clarinet', (o) => new ClarinetCore(o), { foresees: true, movingModes: true }),
  physical('bassoon', (o) => new BassoonCore(o), { foresees: true, movingModes: true }),
  physical('horn', (o) => new HornCore(o), { foresees: true, movingModes: true }),
  physical('trumpet', (o) => new TrumpetCore(o), { foresees: true }),
  physical('trombone', (o) => new TromboneCore(o), { foresees: true, movingModes: true }),
  physical('tuba', (o) => new TubaCore(o), { foresees: true, movingModes: true }),
  physical('timpani', fine((o) => new TimpaniCore(o)), { movingModes: true }),
  physical('glockenspiel', (o) => new GlockenspielCore(o), { movingModes: true }),
];
