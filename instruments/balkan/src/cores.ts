// The Balkan instruments' models, for the audio side: `registerCores(balkanCores)`. Several are a symphonic model with a
// body and a player of their own: the zurna and the gaida from the oboe, the drone from the clarinet, the kaval from the
// flute, the fiddles from the bowed string.

import type { CoreEntry, CoreOptions } from '@dzhambore/engine/contract';
import { fine, physical } from '@dzhambore/symphonic/cores';
import { BowedCore, type BowedDesign } from '@dzhambore/symphonic/cores/bowed';
import { AccordionCore } from './cores/accordion.ts';
import { DrumCore } from './cores/drums.ts';
import { GUSLE, KEMENCHE, LYRA, NYCKELHARPA } from './cores/fiddles.ts';
import { GADULKA } from './cores/gadulka.ts';
import { GaidaDroneCore } from './cores/gaida-drone.ts';
import { GaidaCore } from './cores/gaida.ts';
import { GurdyCore } from './cores/gurdy.ts';
import { KavalCore } from './cores/kaval.ts';
import { TamburaCore } from './cores/tambura.ts';
import { TarabukaCore } from './cores/tarabuka.ts';
import { ZurnaCore } from './cores/zurna.ts';

const fiddle = (design: BowedDesign): CoreEntry => physical(design.id, fine((o: CoreOptions) => new BowedCore({ ...o, instrument: design }), 32000, true), { foresees: true });

export const balkanCores: CoreEntry[] = [
  physical('kaval', fine((o) => new KavalCore(o)), { foresees: true }),
  physical('gaida', (o) => new GaidaCore(o), { foresees: true }),
  physical('gaida-drone', (o) => new GaidaDroneCore(o), { foresees: true }),
  physical('zurna', (o) => new ZurnaCore(o), { foresees: true }),
  ...[GADULKA, LYRA, KEMENCHE, GUSLE, NYCKELHARPA].map(fiddle),
  physical('hurdy-gurdy', fine((o) => new GurdyCore(o)), { foresees: true, movingModes: true }),
  physical('tambura', (o) => new TamburaCore(o)),
  physical('accordion', (o) => new AccordionCore(o)),
  physical('tapan', (o) => new DrumCore('tapan', o), { movingModes: true }),
  physical('daire', (o) => new DrumCore('daire', o), { movingModes: true }),
  physical('tarabuka', (o) => new TarabukaCore(o), { movingModes: true }),
];
