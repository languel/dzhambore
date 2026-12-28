// Every category's models: what the audio thread registers (worklet.ts), and the tests in Node (test/setup.ts).
import type { CoreEntry } from '@dzhambore/engine';
import { balkanCores } from '@dzhambore/balkan/cores';
import { symphonicCores } from '@dzhambore/symphonic/cores';
import { throatCores } from '@dzhambore/throat/cores';
import { voiceCores } from '@dzhambore/voice/cores';
import { workbenchCores } from '@dzhambore/workbench/cores';

export const CORES: CoreEntry[] = [...symphonicCores, ...balkanCores, ...voiceCores, ...throatCores, ...workbenchCores];
