import { registerCores } from '@dzhambore/engine';
import { balkanCores } from '@dzhambore/balkan/cores';
import { symphonicCores } from '@dzhambore/symphonic/cores';
import { voiceCores } from '@dzhambore/voice/cores';

registerCores([...symphonicCores, ...balkanCores, ...voiceCores]);
