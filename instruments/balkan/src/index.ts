// @dzhambore/balkan: descriptions only; the models are in cores.ts, for the audio side.

import type { InstrumentDef, InstrumentSet } from '@dzhambore/engine';
import { CONTROLS } from './controls.ts';
import { FOLK_BANK } from './programs.ts';

const instruments: InstrumentDef[] = [
  {
    id: 'kaval', label: 'Kaval', family: 'wind', lo: 60, hi: 96, centre: 76, poly: 1, depth: 4,
    blurb: 'A long open tube blown across its bare rim: a flute’s tone in a halo of breath, the pitch never quite still.',
    controls: CONTROLS.kaval,
    desk: { strip: { trim: -4, cut: 150, body: -1, presence: 1.5, air: 1.5, shine: 0.12, press: 0.3, warmth: 0.22, width: 0.4, depth: 0.3, hall: 0.62, cloud: 0.5, echo: 0.35 }, section: { db: -11, pan: 0.7, late: [11, 17] } },
  },
  {
    id: 'gaida', label: 'Gaida', family: 'reed', lo: 55, hi: 84, centre: 69, poly: 1, depth: 4.5,
    blurb: 'A cane reed on a conical chanter, blown from a bag: one pressure, no tongue, the notes parted by grace notes.',
    controls: CONTROLS.gaida,
    desk: { strip: { trim: -4, cut: 120, low: 1, body: 1.5, presence: -2.5, air: -1, shine: 0, press: 0.3, warmth: 0.35, width: 0.45, depth: 0.4, hall: 0.52, cloud: 0.3, echo: 0.2 }, section: { db: -9, pan: 0.75, late: [11, 17] } },
  },
  {
    id: 'gaida-drone', label: 'Gaida drone', family: 'reed', lo: 36, hi: 57, centre: 40, poly: 1, depth: 4.5,
    blurb: 'The gaida’s drone: a long cylindrical pipe with a cane reed cut in its wall, two octaves under the chanter’s tonic.',
    controls: CONTROLS['gaida-drone'],
    desk: { strip: { trim: 0, cut: 40, low: 2, warmth: 0.3, width: 0.3, depth: 0.3, hall: 0.5, cloud: 0.3 }, section: { db: -3, pan: 0.9, late: [23, 37] }, middle: true },
  },
  {
    id: 'zurna', label: 'Zurna', family: 'reed', lo: 60, hi: 88, centre: 74, poly: 1, depth: 4.5,
    blurb: 'A double reed held inside the mouth on a wide cone and a flared bell: loud and brassy, the fundamental under its harmonics.',
    controls: CONTROLS.zurna,
    desk: { strip: { trim: -5, cut: 180, body: 2, presence: -3.5, air: -2, press: 0.35, warmth: 0.4, width: 0.35, depth: 0.55, hall: 0.55, cloud: 0.25, echo: 0.25 }, section: { db: -9, pan: 0.7, late: [11, 17] } },
  },
  {
    id: 'gadulka', label: 'Gadulka', family: 'bowed', lo: 57, hi: 84, centre: 69, poly: 2, depth: 1.5,
    blurb: 'A pear-shaped fiddle held upright: three strings stopped by the side of the nail, ten sympathetic strings ringing under them.',
    controls: CONTROLS.gadulka,
    desk: { strip: { trim: 2.5, cut: 110, low: 1.5, body: 1, presence: 1.5, air: 4, shine: 0.4, press: 0.3, warmth: 0.35, width: 0.12, depth: 0.35, hall: 0.6, cloud: 0.45, echo: 0.15 }, section: { db: -8, pan: 0.55, late: [11, 17] } },
  },
  {
    id: 'lyra', label: 'Cretan lyra', family: 'bowed', lo: 55, hi: 86, centre: 71, poly: 2, depth: 1.5,
    blurb: 'A pear carved from one piece, three strings in fifths stopped by the side of the nail: the gadulka’s island cousin, with no strings ringing under it.',
    controls: CONTROLS.lyra,
    desk: { strip: { trim: 2, cut: 120, low: 1.5, body: 1, presence: 1, air: 3.5, shine: 0.35, press: 0.3, warmth: 0.35, width: 0.12, depth: 0.32, hall: 0.6, cloud: 0.45, echo: 0.18 }, section: { db: -9, pan: 0.55, late: [11, 17] } },
  },
  {
    id: 'kemenche', label: 'Black Sea kemenche', family: 'bowed', lo: 59, hi: 88, centre: 72, poly: 2, depth: 1.5,
    blurb: 'A narrow box with three thin steel strings in fourths, two stopped at once: quick, nasal, in parallel fourths.',
    controls: CONTROLS.kemenche,
    desk: { strip: { trim: 1, cut: 150, low: 2, body: 1.5, presence: -1.5, air: 1, shine: 0.15, press: 0.35, warmth: 0.4, width: 0.12, depth: 0.3, hall: 0.5, cloud: 0.3, echo: 0.15 }, section: { db: -10, pan: 0.5, late: [11, 17] } },
  },
  {
    id: 'gusle', label: 'Gusle', family: 'bowed', lo: 53, hi: 65, centre: 58, poly: 1, depth: 1.5,
    blurb: 'One string of thirty horsehairs over a skin, bowed with horsehair and only touched by the fingers: half note, half breath.',
    controls: CONTROLS.gusle,
    desk: { strip: { trim: 1, cut: 80, low: 1.5, body: 0.5, presence: 1.5, air: 2, shine: 0.2, press: 0.35, warmth: 0.35, width: 0.1, depth: 0.25, hall: 0.5, cloud: 0.35, echo: 0.1 } },
  },
  {
    id: 'nyckelharpa', label: 'Nyckelharpa', family: 'bowed', lo: 48, hi: 88, centre: 69, poly: 2, depth: 1.6,
    blurb: 'A bowed fiddle with keys: wooden tangents stop the strings, and twelve more ring under them, one for each semitone.',
    controls: CONTROLS.nyckelharpa,
    desk: { strip: { trim: 0.5, cut: 90, low: 1, body: -0.5, presence: 1.5, air: 3, shine: 0.3, press: 0.3, warmth: 0.25, width: 0.35, depth: 0.38, hall: 0.68, cloud: 0.55, echo: 0.2 }, section: { db: -9, pan: 0.7, late: [11, 17] } },
  },
  {
    id: 'hurdy-gurdy', label: 'Hurdy-gurdy', family: 'bowed', lo: 55, hi: 91, centre: 74, poly: 1, maxPlayers: 1, depth: 2.5,
    blurb: 'Strings rubbed by a wheel that never lifts: a tune on keys, drones under it, and a loose bridge that buzzes when the wrist jerks the crank.',
    controls: CONTROLS['hurdy-gurdy'],
    desk: { strip: { trim: -1, cut: 60, low: 1, body: 0.5, presence: -1, air: 1.5, shine: 0.15, press: 0.3, warmth: 0.3, width: 0.4, depth: 0.35, hall: 0.5, cloud: 0.35, echo: 0.12 } },
  },
  {
    id: 'tambura', label: 'Tambura', family: 'plucked', lo: 43, hi: 88, centre: 62, poly: 10, maxPlayers: 1, depth: 3,
    blurb: 'A long-necked lute: metal strings in pairs a hair apart, crossed with a plectrum, on a small carved body.',
    controls: CONTROLS.tambura,
    desk: { strip: { trim: 0, cut: 80, low: 1.5, body: -1.5, presence: 1.5, air: 2.5, shine: 0.2, press: 0.35, warmth: 0.3, width: 0.5, depth: 0.2, hall: 0.45, cloud: 0.55, echo: 0.35 }, section: { db: -5, pan: 0.85, late: [9, 14] } },
  },
  {
    id: 'accordion', label: 'Accordion', family: 'reed', lo: 41, hi: 96, centre: 69, poly: 12, maxPlayers: 1, depth: 4,
    blurb: 'Free reeds swinging through their slots, sounded by a bellows: two or three reeds a key, a few cents apart, beating.',
    controls: CONTROLS.accordion,
    desk: { strip: { trim: 4.5, cut: 55, low: 1.5, body: -1.5, presence: -1, air: 2.5, shine: 0.18, press: 0.3, warmth: 0.35, width: 0.6, depth: 0.25, hall: 0.45, cloud: 0.35, echo: 0.1 } },
  },
  {
    id: 'tapan', label: 'Tapan', family: 'percussion', lo: 60, hi: 73, centre: 60, poly: 1, depth: 8.5,
    blurb: 'A deep two-headed drum slung from the shoulder: a padded beater on the thick head, a thin switch on the thin one, the air between them coupling the two.',
    controls: CONTROLS.tapan,
    desk: { strip: { trim: -2.5, cut: 34, low: 0.5, body: -3, presence: 3, air: 3, shine: 0.3, press: 0.5, warmth: 0.45, width: 0.35, depth: 0.45, hall: 0.4, cloud: 0.1 }, middle: true },
  },
  {
    id: 'tarabuka', label: 'Tarabuka', family: 'percussion', lo: 59, hi: 67, centre: 60, poly: 1, depth: 8,
    blurb: 'A goblet drum struck with the hands: a head over a goblet of air, whose deep note is the head and the air together.',
    controls: CONTROLS.tarabuka,
    desk: { strip: { trim: -1, cut: 55, low: 1.5, body: -2.5, presence: 1.5, air: 3, shine: 0.25, press: 0.4, warmth: 0.35, width: 0.45, depth: 0.35, hall: 0.4, cloud: 0.18, echo: 0.12 } },
  },
  {
    id: 'daire', label: 'Daire', family: 'percussion', lo: 60, hi: 74, centre: 60, poly: 1, depth: 8,
    blurb: 'A frame drum with one thin head and pairs of brass jingles in its frame, which knock together after every stroke.',
    controls: CONTROLS.daire,
    desk: { strip: { trim: -4, cut: 90, body: -2, presence: 0, air: 2, shine: 0.1, press: 0.35, warmth: 0.25, width: 0.5, depth: 0.4, hall: 0.42, cloud: 0.2, echo: 0.1 } },
  },
];

export const balkan: InstrumentSet = {
  id: 'balkan',
  label: 'Balkan',
  blurb: 'Kaval, gaida, zurna, gadulka and its relatives, tambura, accordion and the hand drums, each a physical model.',
  instruments,
  banks: [FOLK_BANK],
};
export { FOLK_BANK };
