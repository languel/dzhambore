// Zurna (zurla, surla, zournas): a double reed on a short, wide cone that ends in a flared bell, blown hard with
// the reed held inside the mouth on a pirouette, so the lips do not touch the blades. Derived from the oboe's
// core (oboe.ts: a conical bore as a cylinder and its missing apex, driven by a quasi-static reed), with the
// zurna's own geometry and voicing:
//   * the reed free of the lips: a wide embouchure (Kergomard's ζ high) and a blowing pressure near the reed's
//     closing pressure at every dynamic, so it beats (shuts once a cycle) on every note: the loud, brassy tone;
//     the player's dynamics are small (ZURNA_VOICE openPp near 1: no lips to close the reed for a soft note);
//   * a wider cone, so a shorter missing apex for the same staple;
//   * the bell: it radiates the upper harmonics and sends the fundamental back (its cutoff is low for its
//     size), so the fundamental stands well under the 3rd and 4th harmonics; the radiation's colour is fitted
//     to an open recording (cdrk "zurna 4 shots", Freesound 18661, CC BY 4.0, read as its preview only:
//     the fundamental 17 dB under the strongest harmonics, a peak near 1.4 kHz and another near 3.8 kHz, flat
//     to about 7 kHz and then a steep fall; scripts/fit-cone.ts, docs/TIMBRE-GAP.md).
// What is not modelled: the pirouette's own resonance, circular breathing (the player's breath never ends
// here anyway: a note lasts as long as it is held), and the lip-bent pitch slides (the player's pitch wander,
// winds-human.ts, and pitch bend do what they can).
import { OboeCore, OBOE_HUMAN, OBOE_VOICE, type ConeSpec, type OboeParams, type OboeVoice } from '@dzhambore/symphonic/cores/oboe';
import zurnaTuning from './zurna-tuning.json';

/** the compass of a common zurna, its lowest note with every hole shut to the top of its second register */
export const ZURNA_LO = 60;
export const ZURNA_HI = 88;

export const ZURNA_VOICE: OboeVoice = {
  ...OBOE_VOICE,
  zeta: 1.642,
  zetaTop: 1.585,
  gammaLo: 0.6,
  gammaHi: 0.7981,
  gammaCurve: 1,
  openPp: 0.8,
  apex: 0.04795,
  cutoff: 7345,
  wall: 0.9984,
  noise: 0.3,
  hp: 1270,
  lowG: -11.78,
  f1: 779,
  g1: -5.564,
  q1: 1.569,
  f2: 3388,
  g2: -6.797,
  q2: 1.241,
  lp: 7747,
  lpQ: 0.8826,
  lpExp: 0.1812,
  lpDyn: 0.4,
  shelfF: 10000,
  shelfG: 0,
};

// its level: as loud (LUFS, through the room) as the oboe that stood in for it at velocity 112, the level the
// abcmidi pieces were balanced with (it measured 2.7 LU over it at first)
export const ZURNA_SPEC: ConeSpec = { id: 'zurna', lo: ZURNA_LO, hi: ZURNA_HI, voice: ZURNA_VOICE, human: OBOE_HUMAN, vibrato: 0.035, gain: 0.756, seed: 111 };

export type ZurnaParams = OboeParams;

export class ZurnaCore extends OboeCore {
  static override tuningTable: { fs: number[]; midi: number[]; cents: number[][] } = zurnaTuning as { fs: number[]; midi: number[]; cents: number[][] };
  constructor(opts: { sampleRate: number; params?: Partial<OboeParams>; dry?: boolean; player?: number }) {
    super(opts, ZURNA_SPEC);
  }
}
