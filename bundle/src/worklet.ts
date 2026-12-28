// The audio thread's module: the engine's host, every category's models, the mixing desk. A further category can come
// in a worklet module of its own (it calls registerCores too); this one need not change.
import { registerCores } from '@dzhambore/engine';
import '@dzhambore/engine/worklet';
import '@dzhambore/studio/worklet';
import { CORES } from './cores.ts';

registerCores(CORES);
