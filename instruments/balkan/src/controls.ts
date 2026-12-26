// The controls of the Balkan instruments: what each model's dials are, in their own units (engine/src/controls.ts says how to
// read one). The ranges are those over which each model stays a playable instrument.

import { control, DYNAMIC, human, PRESSURE, ROOM, type ControlSpec } from '@dzhambore/engine';
import { BOWED, reed } from '@dzhambore/symphonic/controls';

export const CONTROLS = {
  kaval: [
    control('air', 'Air', 'noise', 0, 2, '', 'The breath over the bare rim, ringing in the tube: a flute’s clean tone (0) … a kaval’s halo (1) … mostly breath (2).'),
    control('breath', 'Breath pressure', 'force', 0.4, 2.6, '× nominal', 'Blowing pressure; past about ×2 the tube overblows to the next register.'),
    control('embouchure', 'Rim distance', 'brightness', 0.6, 1.5, '×', 'The jet’s length: shorter is brighter and overblows sooner.'),
    control('vibrato', 'Vibrato', 'vibrato', 0, 0.2, '× pressure', 'Breath vibrato depth: a kaval player’s is slight.'),
    control('wander', 'Wander', 'other', 0, 3, '×', 'How far the pitch strays inside a held note: still (0) … as the recorded players (1).'),
    PRESSURE,
    DYNAMIC,
    human('The player: each note its own place and strength, and the wander. 0 the model alone.'),
    ROOM,
  ],
  gaida: reed(1.4, 4, 0.12, 'the reed beats harder and the chanter brightens'),
  'gaida-drone': reed(1.4, 4, 0.12, 'the reed beats harder and the drone brightens'),
  zurna: reed(1.4, 4, 0.12, 'the reed beats harder and the bell brightens'),
  gadulka: BOWED,
  lyra: BOWED,
  kemenche: BOWED,
  gusle: BOWED,
  nyckelharpa: BOWED,
  'hurdy-gurdy': [
    control('crank', 'Crank', 'force', 0.4, 1.8, '×', 'How fast the wheel turns: slow and veiled … fast, loud and bright.', { curve: 'log' }),
    control('cotton', 'Cotton', 'brightness', 0.1, 0.9, '× Schelleng max', 'How hard the strings lie on the wheel, set by the cotton wound round them: light and airy … heavy and rough.', { curve: 'log' }),
    control('drones', 'Drones', 'body', 0, 1.5, '', 'The drones on the wheel: lifted off (0) … beside the tune (1) … over it (1.5).'),
    control('fifth', 'Drone fifth', 'shape', 0, 1, '', 'The drones a fourth under the tonic (the mouche and the big bourdon): off, the tonic alone (0) … as loud as it (1).'),
    control('coup', 'Wrist', 'onset', 0, 2, '×', 'The jerk of the wrist at a note, by how hard it is played: an even wheel (0) … every accent thrown (2).'),
    control('tirant', 'Buzz peg', 'grind', 0, 1, '', 'The peg that holds the loose bridge down: it buzzes at a touch (0) … hardly ever (1).'),
    control('octave', 'Low string', 'section', 0, 1, '', 'A third string an octave under the tune.'),
    control('course', 'Course', 'other', 0, 14, 'cents', 'How far apart the two melody strings are tuned: pure … shimmering.'),
    control('vibrato', 'Vibrato', 'vibrato', 0, 40, 'cents', 'The key pressed and eased.'),
    control('round', 'Wheel’s wobble', 'drift', 0, 2, '×', 'How far from round the wheel is: the tone breathes once a turn.'),
    DYNAMIC,
    human('The arm on the crank, never quite even, and no two jerks alike. 0 a machine’s.'),
    ROOM,
  ],
  tambura: [
    control('pluck', 'Pluck point', 'place', 0.05, 0.45, '× length', 'Where the plectrum crosses, from the bridge: thin and nasal … round.'),
    control('pick', 'Plectrum', 'brightness', 0.3, 2.5, '×', 'Soft horn, a dull stroke … hard and thin, bright and clicking.', { curve: 'log' }),
    control('ring', 'Ring', 'body', 0.2, 3, '×', 'How long the strings sound.', { curve: 'log' }),
    control('tremolo', 'Tremolo', 'roll', 0, 1, '', 'A held note picked over and over: single strokes (0) … a fast tremolo (1).'),
    control('course', 'Course', 'other', 0, 12, 'cents', 'How far apart each pair of strings is tuned: pure … shimmering.'),
    DYNAMIC,
    human('The hand: no two strokes in one place or as hard.'),
    ROOM,
  ],
  accordion: [
    control('register', 'Register', 'place', 0, 7, '', 'The reeds a key sounds: clarinet (8′), violin (8′ 8′+), musette (8′− 8′ 8′+), bandoneon (16′ 8′), oboe (8′ 4′), master (16′ 8′ 8′+ 4′), bassoon (16′), piccolo (4′).', { curve: 'step', step: 1 }),
    control('musette', 'Musette', 'body', 0, 40, 'cents', 'How far the musette reeds stand from the 8′: dry (0) … a Balkan light musette (10–20) … a French wet one (30–40). Their beating is the accordion’s shimmer.'),
    control('bellows', 'Bellows', 'force', 0, 1, '', 'The pressure the bellows are kept at: a key at velocity 100 asks this, a harder key more. Under it the reeds speak slowly and softly; over it they speak at once, louder, brighter and a few cents flat.'),
    control('cassotto', 'Cassotto', 'other', 0, 1, '', 'The tone chamber the reeds sound into: open and bright (0) … folded back, dark and round (1).'),
    control('shake', 'Bellows shake', 'vibrato', 0, 1, '', 'The bellows shaken in and out, the pressure swung either side: none (0) … a strong shake (1). The mod wheel shakes them too.'),
    control('width', 'Width', 'other', 0, 1, '', 'The keys spread across the stereo field, the treble to the right.'),
    PRESSURE,
    DYNAMIC,
    human('The reeds and the hand: each reed a few cents off the tuner, as an old accordion’s; each pallet a little early or late. 0 the model alone.'),
    ROOM,
  ],
  tapan: [
    control('tune', 'Tuning', 'other', -7, 7, 'semitones', 'Both heads tightened or slackened together.'),
    human('The hands: where each stroke lands and how hard, by a little. 0 the voicing itself.'),
    ROOM,
  ],
  tarabuka: [
    control('tune', 'Tuning', 'other', -7, 7, 'semitones', 'The head tightened or slackened: the doum and the head’s ring together.'),
    human('The hands: where each stroke lands and how hard, by a little. 0 every stroke as fitted.'),
    ROOM,
  ],
  daire: [
    control('tune', 'Tuning', 'other', -7, 7, 'semitones', 'The head tightened or slackened.'),
    human('The hands and the jingles: where each stroke lands and how hard, the knocks as they fall. 0 the voicing itself.'),
    ROOM,
  ],
} satisfies Record<string, ControlSpec[]>;
