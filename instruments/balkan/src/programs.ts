// The Balkan and folk instruments as MIDI programs, beside General MIDI's 128, which has a bagpipe and a shanai but no
// kaval, no gadulka and no tapan.
//
// They are bank 8: CC 0 = 8 and a program change, so a General MIDI file, which never selects it, plays as it did. A
// line can also be routed by its name: a track or an ABC voice called "Kaval", "Гайда" or "Tapan" plays that instrument
// whatever program the file gives it.
//
// The drums are played by stroke, not by pitch: each stroke has the kit keys it answers on channel 10 (chosen beside
// General MIDI's own meaning of those keys) and, on a channel of its own, a written note (C the low stroke, c the high
// one, ^c the third, D the muted one).
//
// The choir and the chant are the voice category's; where it is not loaded their programs are silent.

import type { Program, ProgramBank, Stroke } from '@dzhambore/engine';

const s = (id: string, name: string, keys: number[], written: number, voice: string, midi: number, hold?: number): Stroke => ({ id, name, keys, written, voice, midi, ...(hold ? { hold } : {}) });

/** the folk bank, by program number. Models of their own: the zurna and the gaida's chanter (cores/zurna.ts,
 *  gaida.ts: the oboe's conical-bore core with their own voicing), the gaida's drone (gaida-drone.ts: the
 *  clarinet's cylindrical bore), the gadulka (gadulka.ts: the bowed strings' core with three strings stopped by the
 *  nail and ten sympathetic ones), the tarabuka, the tapan and the daire (tarabuka.ts, drums.ts: their heads'
 *  modes, the tapan's two heads coupled, the daire's jingles), the choir, the accordion (accordion.ts: free reeds),
 *  the kaval (kaval.ts: the flute's jet with a bare rim's breath in the tube) and the tambura (tambura.ts: paired
 *  metal strings and a plectrum), the lyra, the kemenche, the gusle and the nyckelharpa (fiddles.ts: the bowed
 *  strings' core) and the hurdy-gurdy (gurdy.ts: a wheel, drones, a buzzing bridge). None is on a stand-in now. */
const PROGRAMS: Program[] = [
  { id: 'kaval', program: 0, family: 'wind', name: 'Kaval', kind: 'model', voices: ['kaval'], names: ['kaval', 'kavali', 'кавал'] },
  {
    id: 'gaida',
    program: 1,
    family: 'wind',
    name: 'Gaida',
    kind: 'model',
    voices: ['gaida'],
    names: ['gaida', 'gajda', 'gajde', 'gaide', 'gayda', 'dzhura gaida', 'gaita', 'bagpipe', 'гайда', 'гајда', 'гајде', 'джура гайда'],
    drone: { voice: 'gaida-drone', velocity: 56 },
  },
  {
    id: 'kaba-gaida',
    program: 2,
    family: 'wind',
    name: 'Kaba gaida',
    kind: 'model',
    voices: ['gaida'],
    names: ['kaba gaida', 'kaba gajda', 'kaba-gaida', 'каба гайда'],
    drone: { voice: 'gaida-drone', velocity: 60 },
  },
  { id: 'zurna', program: 3, family: 'wind', name: 'Zurna', kind: 'model', voices: ['zurna'], names: ['zurna', 'zurla', 'surla', 'zournas', 'zourna', 'shawm', 'зурна', 'зурла'] },
  { id: 'gadulka', program: 4, family: 'string', name: 'Gadulka', kind: 'model', voices: ['gadulka'], names: ['gadulka', 'gudulka', 'gǎdulka', 'гъдулка', 'гадулка'] },
  { id: 'tambura', program: 5, family: 'string', name: 'Tambura', kind: 'model', voices: ['tambura'], names: ['tambura', 'tamboura', 'tamburica', 'tamburitza', 'тамбура', 'тамбурица'] },
  {
    id: 'tapan',
    program: 6,
    family: 'drum',
    name: 'Tapan',
    kind: 'model',
    voices: ['tapan'],
    names: ['tapan', 'tupan', 'tǎpan', 'davul', 'daul', 'тъпан', 'тапан', 'тупан'],
    strokes: [
      // its own model (cores/drums.ts): the keys are its strokes, DRUM_VOICES.tapan
      s('kukuda', 'kukuda (beater)', [36], 60, 'tapan', 60),
      s('prachka', 'prachka (switch)', [38, 40], 72, 'tapan', 72),
      s('prachka-rim', 'prachka on the rim', [37], 73, 'tapan', 73),
      s('kukuda-muted', 'kukuda, muted', [35], 62, 'tapan', 62),
    ],
  },
  {
    id: 'tarabuka',
    program: 7,
    family: 'drum',
    name: 'Tarabuka',
    kind: 'model',
    voices: ['tarabuka'],
    names: ['tarabuka', 'tarambuka', 'darbuka', 'darabukka', 'doumbek', 'tarabuk', 'тарабука', 'тарамбука'],
    strokes: [
      // its own model (cores/tarabuka.ts): the keys are its strokes, TARABUKA_STROKES; the hand on the
      // head is the model's, so nothing is let go after a hold
      s('doum', 'doum', [64], 60, 'tarabuka', 60),
      s('tek', 'tek', [63], 72, 'tarabuka', 62),
      s('ka', 'ka', [62], 73, 'tarabuka', 64),
      s('slap', 'slap', [65], 74, 'tarabuka', 65),
      s('snap', 'snap', [66], 76, 'tarabuka', 67),
      s('mute', 'mute', [], 62, 'tarabuka', 59),
    ],
  },
  {
    id: 'daire',
    program: 8,
    family: 'drum',
    name: 'Daire',
    kind: 'model',
    voices: ['daire'],
    names: ['daire', 'dajre', 'def', 'dahare', 'frame drum', 'даире', 'дайре', 'дахаре'],
    strokes: [
      // its own model (cores/drums.ts): the keys are its strokes, DRUM_VOICES.daire
      s('doum', 'doum (centre)', [61], 60, 'daire', 60),
      s('tek', 'tek (edge)', [60], 72, 'daire', 72),
      s('jingles', 'jingles', [54], 73, 'daire', 73),
      s('slap', 'slap', [], 74, 'daire', 74),
      s('tek-muted', 'tek, the jingles held', [], 62, 'daire', 62),
    ],
  },
  // its own model (cores/choir.ts): women's voices, each note a singer's folds and tube
  {
    id: 'choir',
    program: 9,
    family: 'voice',
    name: 'Choir',
    kind: 'model',
    voices: ['choir'],
    names: ['choir', 'voices', 'vocals', 'singers', 'glasove', 'pevitsi', 'хор', 'гласове', 'певици', 'zheni', 'жени'],
  },
  // its own model (cores/accordion.ts): free reeds and a bellows
  {
    id: 'accordion',
    program: 10,
    family: 'wind',
    name: 'Accordion',
    kind: 'model',
    voices: ['accordion'],
    names: ['accordion', 'akordeon', 'akkordeon', 'harmonika', 'harmonica', 'armonika', 'хармоника', 'акордеон', 'хармонь'],
  },
  // its own model (cores/chant.ts): lungs, two pairs of folds and a throat; no words. Not a Balkan voice: after
  // the low chanters of the Tibetan tantric colleges
  {
    id: 'chant',
    program: 11,
    family: 'voice',
    name: 'Chant',
    kind: 'model',
    voices: ['chant'],
    names: ['chant', 'monks', 'monk', 'throat', 'throat voice', 'throat singer', 'throat singers', 'throat singing', 'монаси', 'гърлено пеене'],
  },
  // their own models (cores/fiddles.ts): the gadulka's relatives, and a keyed cousin from the north
  { id: 'lyra', program: 12, family: 'string', name: 'Cretan lyra', kind: 'model', voices: ['lyra'], names: ['lyra', 'lira', 'cretan lyra', 'kritiki lyra', 'λύρα', 'критска лира'] },
  { id: 'kemenche', program: 13, family: 'string', name: 'Black Sea kemenche', kind: 'model', voices: ['kemenche'], names: ['kemenche', 'kemençe', 'kementche', 'kemenge', 'karadeniz', 'pontic lyra', 'kementzes', 'κεμεντζές', 'кеменче'] },
  { id: 'gusle', program: 14, family: 'string', name: 'Gusle', kind: 'model', voices: ['gusle'], names: ['gusle', 'gusla', 'lahuta', 'гусле', 'гусла'] },
  { id: 'nyckelharpa', program: 15, family: 'string', name: 'Nyckelharpa', kind: 'model', voices: ['nyckelharpa'], names: ['nyckelharpa', 'nyckel harpa', 'keyed fiddle', 'никелхарпа'] },
  // its own model (cores/gurdy.ts): a wheel, keys, drones on the same wheel, a bridge that buzzes
  {
    id: 'hurdy-gurdy',
    program: 16,
    family: 'string',
    name: 'Hurdy-gurdy',
    kind: 'model',
    voices: ['hurdy-gurdy'],
    names: ['hurdy-gurdy', 'hurdygurdy', 'vielle à roue', 'vielle', 'drehleier', 'ghironda', 'zanfona', 'tekerő', 'tekerőlant', 'lira korbowa', 'лайерна', 'колесная лира', 'колісна ліра'],
    ownDrones: true,
  },
];

export const FOLK_BANK: ProgramBank = { bank: 8, label: 'Folk', programs: PROGRAMS };
