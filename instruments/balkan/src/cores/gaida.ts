// Gaida (gajda, gayda; the Bulgarian dzhura gaida and the Rhodope kaba gaida): the chanter, a single cane reed
// on a conical bore (the Bulgarian chanter's is conical, in steps; the kaba gaida's a reversed cone; Macedonian
// chanters are cylindrical), blown from a bag. Derived from the oboe's core (oboe.ts: a conical bore and a
// quasi-static reed, whose flow is a single reed's as much as a double reed's: Almeida, Vergez & Caussé 2007),
// with the gaida's own geometry and voicing and the bag:
//   * the bag holds one pressure: every note at one velocity (ConeSpec.bag), with no tongue: a joined or repeated
//     note is a change of fingers (the notes are parted by grace notes, which the music writes), and a rest
//     foreseen is not stopped;
//   * a cane reed, stiff and undamped by any lip: it beats on every note;
//   * the radiation's colour fitted to the one open recording of a Bulgarian gaida, the kaba gaidas of the Gela
//     contest of 2013 (Wikimedia Commons, CC BY 3.0, outdoors and among other pipes; read in the browser, its
//     chanter's notes E4–B4: harmonics 1–3 level, the even ones present, about 12 dB an octave down above
//     3 kHz; scripts/fit-cone.ts, docs/TIMBRE-GAP.md). The dzhura gaida is fitted to the same: it is higher and,
//     by every account, brighter, which no open recording yet measures.
// The drone is still the bassoon's (packages/gm folk.ts): a cylindrical pipe two octaves down is the next step.
import { OboeCore, OBOE_HUMAN, OBOE_VOICE, type ConeSpec, type OboeParams, type OboeVoice } from '@dzhambore/symphonic/cores/oboe';
import gaidaTuning from './gaida-tuning.json';

/** the chanter's compass: the kaba gaida's lowest note to the dzhura gaida's highest with the flea hole */
export const GAIDA_LO = 55;
export const GAIDA_HI = 84;
/** the bag's pressure, as a velocity */
export const GAIDA_BAG = 100;

export const GAIDA_VOICE: OboeVoice = {
  ...OBOE_VOICE,
  zeta: 1.097,
  zetaTop: 2.572,
  gammaLo: 0.7,
  gammaHi: 0.8,
  gammaCurve: 1,
  openPp: 1,
  apex: 0.06172,
  cutoff: 4254,
  wall: 0.9988,
  noise: 0.2,
  hp: 329.4,
  lowG: -0.7696,
  f1: 1578,
  g1: 3.888,
  q1: 1.342,
  f2: 4909,
  g2: 9.117,
  q2: 0.8037,
  lp: 9024,
  lpQ: 0.6996,
  lpExp: 1.084,
  lpDyn: 0,
  shelfF: 5980,
  shelfG: 4.554,
  // the bag is full before the finger lifts: the pressure is at the reed at once (a slower rise, 30–60 ms, left
  // the reed choosing a register by its attack, and F4 or A3 spoke on their octave)
  riseLo: 0.015,
  riseHi: 0.015,
  tongueHold: 0.002,
  attackBoost: 0.1,
};

// its level: as loud (LUFS, through the room) as the clarinet that stood in for it at velocity 96, the level the
// abcmidi pieces were balanced with (it measured 10 LU over it at first, set by RMS: a bright tone weighs more)
export const GAIDA_SPEC: ConeSpec = { id: 'gaida', lo: GAIDA_LO, hi: GAIDA_HI, voice: GAIDA_VOICE, human: OBOE_HUMAN, vibrato: 0, gain: 0.146, seed: 109, bag: GAIDA_BAG };

export type GaidaParams = OboeParams;

export class GaidaCore extends OboeCore {
  static override tuningTable: { fs: number[]; midi: number[]; cents: number[][] } = gaidaTuning as { fs: number[]; midi: number[]; cents: number[][] };
  constructor(opts: { sampleRate: number; params?: Partial<OboeParams>; dry?: boolean; player?: number }) {
    super(opts, GAIDA_SPEC);
  }
}
