// The one place that names every category: the page's half of what a harness loads. The other half is cores.ts, and
// the two lists must agree (bundle/test/bundle.test.ts).
import { balkan } from '@dzhambore/balkan';
import { createSynth as create, type Synth, type SynthOptions } from '@dzhambore/midi';
import { symphonic } from '@dzhambore/symphonic';
import { throat } from '@dzhambore/throat';
import { voice } from '@dzhambore/voice';
import { workbench } from '@dzhambore/workbench';

export * from '@dzhambore/engine';
export * from '@dzhambore/midi';
export { balkan, symphonic, throat, voice, workbench };
/** makers of new strings, struck things and winds for the workbench's models */
export * as workbenchDesign from '@dzhambore/workbench/design';

export const SETS = [symphonic, balkan, voice, throat, workbench] as const;

/** the MIDI synth with every category, unless `sets` says otherwise */
export const createSynth = (ctx: BaseAudioContext, opts: Omit<SynthOptions, 'sets'> & Partial<Pick<SynthOptions, 'sets'>>): Promise<Synth> => create(ctx, { sets: SETS, ...opts });
