// The one place that names every category: the page's half of what a harness loads. The other half is worklet.ts, and
// the two lists must agree (bundle/test/bundle.test.ts).
import { balkan } from '@dzhambore/balkan';
import { createSynth as create, type Synth, type SynthOptions } from '@dzhambore/midi';
import { symphonic } from '@dzhambore/symphonic';
import { throat } from '@dzhambore/throat';
import { voice } from '@dzhambore/voice';

export * from '@dzhambore/engine';
export * from '@dzhambore/midi';
export { balkan, symphonic, throat, voice };

export const SETS = [symphonic, balkan, voice, throat] as const;

/** the MIDI synth with every category, unless `sets` says otherwise */
export const createSynth = (ctx: BaseAudioContext, opts: Omit<SynthOptions, 'sets'> & Partial<Pick<SynthOptions, 'sets'>>): Promise<Synth> => create(ctx, { sets: SETS, ...opts });
