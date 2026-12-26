// The audio thread's module: the engine's host, every category's models, the mixing desk. A further category can come
// in a worklet module of its own (it calls registerCores too); this one need not change.
import { registerCores } from '@dzhambore/engine';
import { balkanCores } from '@dzhambore/balkan/cores';
import { symphonicCores } from '@dzhambore/symphonic/cores';
import { throatCores } from '@dzhambore/throat/cores';
import { voiceCores } from '@dzhambore/voice/cores';
import '@dzhambore/engine/worklet';
import '@dzhambore/studio/worklet';

registerCores([...symphonicCores, ...balkanCores, ...voiceCores, ...throatCores]);
