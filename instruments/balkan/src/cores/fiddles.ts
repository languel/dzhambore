// The gadulka's relatives, on the bowed strings' core (bowed.ts), each with what makes it that instrument and not a
// small violin:
//
// * The Cretan lyra: a pear carved from one piece like the gadulka, three strings in fifths G3 D4 A4 over 29 cm (en.wikipedia
//   "Cretan lyra": the standard lyra's sounding length and its G–d–a′), stopped by the side of the nail, no sympathetic
//   strings. Its air mode was measured at 336 Hz and its wood at 550–650 kg/m³ (Papadakis et al., Vibration 6:945, 2023).
// * The Black Sea kemençe (Karadeniz kemençesi, the Pontic lyra): a narrow trough of a box, three thin steel strings in
//   fourths, the fingertips stopping two at once, so that a tune runs in parallel fourths. Tuned here B3 E4 A4. Its
//   top resonates near 340 and 900 Hz, 700 with a thicker one (Oktav, Acoustics Australia 2024).
// * The gusle: one string of some thirty horsehairs (en.wikipedia "Gusle") over a skin stretched on a bowl, touched and
//   never pressed to the neck. Thirty hairs of 0.2 mm at 1300 kg/m³ are 1.2 g/m: F3 over 36 cm is 19 N. Twisted hair
//   loses its upper partials at once, a skin is a light, lossy plate, and the sound is as much breath as note.
// * The nyckelharpa: bowed, but stopped by wooden tangents on keys, a hard end that never moves (no vibrato to speak of,
//   no finger to misplace: design.keyed), three melody strings A4 C4 G3 and a C3 drone, and twelve sympathetic strings,
//   one to each semitone, over a long, deep box.
//
// None is fitted to recordings of itself: no open recording of any of them was found that would carry a fit
// (docs/REFERENCES.md). The lyra's radiated envelope is the gadulka's, which was fitted to a lyra and a kemençe; the
// others' envelopes, and every tension and body mode not cited above, are estimates, and stand as such.

import type { BowedDesign } from '@dzhambore/symphonic/cores/bowed';
import { GADULKA } from './gadulka.ts';

export const LYRA_LO = 55, LYRA_HI = 86;
export const KEMENCHE_LO = 59, KEMENCHE_HI = 88;
export const GUSLE_LO = 53, GUSLE_HI = 65;
export const NYCKEL_LO = 48, NYCKEL_HI = 88;

const shared = {
  bridgeY: 0.02,
  eq: [] as [number, number, number][],
  hf: [0.00493, 900] as [number, number],
  forceDyn: [1, 1] as [number, number],
  betaDyn: [1.25, 0.6] as [number, number],
  bowWidth: 0.008,
  rateInvariant: true,
  wander: { vibRate: 0.06, vibDepth: 0.2, speed: 0.03, force: 0.04, tau: 0.3 },
};

export const LYRA: BowedDesign = {
  ...shared,
  id: 'lyra',
  label: 'Lyra',
  L: 0.29,
  strings: [
    { name: 'G3', open: 55, T: 34 },
    { name: 'D4', open: 62, T: 36 },
    { name: 'A4', open: 69, T: 44 },
  ],
  t60: [8, 1.1],
  stopLoss: [0.32, 0.42],
  signature: [
    { f: 336, eta: 0.24, m: 0.3, rad: 0.55 },
    { f: 540, eta: 0.12, m: 0.33, rad: 0.5 },
    { f: 760, eta: 0.1, m: 0.28, rad: 0.95 },
    { f: 980, eta: 0.1, m: 0.3, rad: 1.0 },
    { f: 640, eta: 0.12, m: 1.0, rad: 0.4 },
  ],
  stat: { fLo: 1100, fHi: 6000, spacing: 55, mass: 0.35, eta: 0.12 },
  bowSpeed: [0.05, 0.45],
  bowLength: 0.55,
  forceDyn: [1, 0.85],
  outputGain: 176,
  defaults: { bowPosition: 0.095, bowPressure: 0.42, vibrato: 9, bodyDamping: 1, room: 0.3, volume: 1, sympathetic: true },
  seed: 37,
  idleCoupling: 0.3,
  rosinNoise: 1,
  // (the gadulka's, fitted to the lyra and the kemençe; the lyra of the two is the brighter)
  body: { ...GADULKA.body!, bands: GADULKA.body!.bands.map(([f, g]) => [f, f > 1800 ? g + 2.5 : g] as [number, number]) },
};

export const KEMENCHE: BowedDesign = {
  ...shared,
  id: 'kemenche',
  label: 'Kemenche',
  L: 0.285,
  strings: [
    { name: 'B3', open: 59, T: 30 },
    { name: 'E4', open: 64, T: 33 },
    { name: 'A4', open: 69, T: 38 },
  ],
  t60: [9, 1.5],
  stopLoss: [0.45, 0.6],
  signature: [
    { f: 340, eta: 0.2, m: 0.26, rad: 0.45 },
    { f: 700, eta: 0.1, m: 0.26, rad: 0.8 },
    { f: 900, eta: 0.08, m: 0.24, rad: 1.0 },
    { f: 1250, eta: 0.09, m: 0.28, rad: 0.9 },
    { f: 520, eta: 0.12, m: 0.9, rad: 0.35 },
  ],
  stat: { fLo: 1400, fHi: 6500, spacing: 65, mass: 0.3, eta: 0.1 },
  bowSpeed: [0.06, 0.5],
  bowLength: 0.45,
  outputGain: 75,
  defaults: { bowPosition: 0.08, bowPressure: 0.32, vibrato: 4, bodyDamping: 1, room: 0.28, volume: 1, sympathetic: true },
  seed: 41,
  idleCoupling: 0.3,
  rosinNoise: 1.1,
  // a narrow box with a thin top: little under 400 Hz, a hard nasal middle about 1–3 kHz
  body: {
    bands: [[200, -20], [283, -12], [400, -2], [566, 0], [800, 3], [1131, 4], [1600, 2], [2263, 0], [3200, -3], [4525, -6], [6400, -11], [9051, -14]],
    q: 1.642,
    corner: [4.2, 0.8],
  },
};

export const GUSLE: BowedDesign = {
  ...shared,
  id: 'gusle',
  label: 'Gusle',
  L: 0.36,
  strings: [{ name: 'F3', open: 53, T: 19 }],
  t60: [1.6, 0.16],
  stopLoss: [0.5, 0.5],
  // the skin over the bowl's air: light, broad modes, a membrane's ratios (1, 1.6, 2.1, 2.3, 2.65) from 210 Hz
  signature: [
    { f: 210, eta: 0.22, m: 0.09, rad: 0.9 },
    { f: 335, eta: 0.18, m: 0.1, rad: 0.7 },
    { f: 448, eta: 0.16, m: 0.1, rad: 0.9 },
    { f: 482, eta: 0.16, m: 0.12, rad: 0.7 },
    { f: 557, eta: 0.15, m: 0.12, rad: 0.8 },
  ],
  stat: { fLo: 650, fHi: 4200, spacing: 80, mass: 0.16, eta: 0.16 },
  bridgeY: 0.03,
  bowSpeed: [0.06, 0.4],
  bowLength: 0.4,
  outputGain: 60,
  defaults: { bowPosition: 0.12, bowPressure: 0.17, vibrato: 14, bodyDamping: 1, room: 0.25, volume: 1, sympathetic: true },
  seed: 43,
  // hair on hair, both rosined
  rosinNoise: 2.2,
  body: {
    bands: [[200, -2], [283, 1], [400, 2], [566, 2], [800, 1], [1131, 0], [1600, -2], [2263, -5], [3200, -9], [4525, -13], [6400, -17], [9051, -20]],
    q: 1.642,
    corner: [5, 0.6],
  },
};

/** one string to each semitone, G♯3 to G4, under the four that are bowed; the C an octave up, off the bowed C4 (in unison
 *  with it, it takes the bridge from it) */
const RESONANCE = [56, 57, 58, 59, 61, 62, 63, 64, 65, 66, 67, 72];
export const NYCKELHARPA: BowedDesign = {
  ...shared,
  id: 'nyckelharpa',
  label: 'Nyckelharpa',
  L: 0.38,
  strings: [
    { name: 'C3', open: 48, T: 58 },
    { name: 'G3', open: 55, T: 54 },
    { name: 'C4', open: 60, T: 52 },
    { name: 'A4', open: 69, T: 62 },
    ...RESONANCE.map((open, i) => ({ name: `sym ${i + 1}`, open, T: 26 + i, sym: true })),
  ],
  t60: [12, 1.6],
  // a wooden tangent on a key: a hard stop
  stopLoss: [0.75, 0.8],
  keyed: true,
  signature: [
    { f: 205, eta: 0.2, m: 0.5, rad: 0.45 },
    { f: 330, eta: 0.14, m: 0.45, rad: 0.7 },
    { f: 455, eta: 0.13, m: 0.38, rad: 0.9 },
    { f: 610, eta: 0.12, m: 0.35, rad: 1.0 },
    { f: 395, eta: 0.07, m: 1.0, rad: 0.4 },
  ],
  stat: { fLo: 720, fHi: 5200, spacing: 45, mass: 0.42, eta: 0.1 },
  bowSpeed: [0.06, 0.5],
  // (eased at fortissimo, where the full force pressed the lowest notes 16 cents flat)
  forceDyn: [1, 0.7],
  // short, for its strong bow strokes
  bowLength: 0.42,
  outputGain: 72,
  defaults: { bowPosition: 0.1, bowPressure: 0.45, vibrato: 0, bodyDamping: 1, room: 0.4, volume: 1, sympathetic: true },
  seed: 47,
  idleCoupling: 0.35,
  rosinNoise: 0.6,
  body: {
    bands: [[200, -5], [283, 1], [400, 2], [566, 2], [800, 0], [1131, -1], [1600, -2], [2263, -3], [3200, -5], [4525, -9], [6400, -14], [9051, -18]],
    q: 1.642,
    corner: [3.4, 0.7],
  },
};
