// The controls of the symphonic instruments: what each model's dials are, in their own units (engine/src/controls.ts says how to
// read one). The ranges are those over which each model stays a playable instrument.

import { control, DYNAMIC, human, PRESSURE, ROOM, type ControlSpec } from '@dzhambore/engine';

/** any bowed string (cores/bowed.ts) */
export const BOWED: ControlSpec[] = [
  control('bowPressure', 'Bow force', 'force', 0.05, 1.1, '× Schelleng max', 'The bow’s force as a fraction of Schelleng’s maximum for its speed and contact point: airy (surface sound) … raucous (the string no longer slips cleanly).', { curve: 'log' }),
  control('bowPosition', 'Contact point', 'brightness', 0.04, 0.25, 'β', 'Bow–bridge distance as a fraction of the string: sul ponticello (0.04, glassy, bright) … sul tasto (0.25, soft, flutey). Brightness rises towards the bridge: the default map inverts it, so CC 74 up is brighter.', { inverted: true }),
  control('vibrato', 'Vibrato', 'vibrato', 0, 40, 'cents', 'The left hand’s vibrato depth.'),
  control('bodyDamping', 'Body damping', 'body', 0.25, 4, '×', 'Loss of the body’s wood and air modes: ringing, resonant … dry, boxed.', { curve: 'log' }),
  PRESSURE,
  DYNAMIC,
  human('The left hand placing each stopped note by ear, a few cents either side: 0 every note on the model’s own pitch.'),
  ROOM,
];

/** any reed (cores/oboe.ts, clarinet.ts, bassoon.ts) */
export const reed = (breathMax: number, noiseMax: number, vibMax: number, lips: string): ControlSpec[] => [
  control('breath', 'Breath pressure', 'force', 0.6, breathMax, '× the dynamic’s', `Blowing pressure: harder, ${lips}.`),
  control('embouchure', 'Embouchure', 'brightness', 0.6, 1.5, '×', 'The lips on the reed: pinched (darker, softer) … open (brighter).'),
  control('noise', 'Breath noise', 'noise', 0, noiseMax, '', 'Turbulence in the reed’s channel.'),
  control('vibrato', 'Vibrato', 'vibrato', 0, vibMax, '× pressure', 'Breath vibrato: the blowing pressure’s swing, heard in the level (about 0.8 dB at its top) more than the pitch. With the player on (human > 0) it scales the player’s own vibrato, and the clarinettist plays without one: on the clarinet it acts only with human 0.'),
  PRESSURE,
  DYNAMIC,
  human('The player: each note’s own place, strength and tongue, a held note’s pitch and breath wandering. 0 the model alone.'),
  ROOM,
];

/** any lip-driven brass (cores/lipcone.ts, trumpet.ts, trombone.ts) */
export const lips = (vibMax: number, extra: ControlSpec[] = []): ControlSpec[] => [
  control('breath', 'Breath pressure', 'force', 0.6, 1.4, '× the dynamic’s', 'Blowing pressure: harder, the lips close sharper and the tone turns brassy.'),
  control('lip', 'Lip tension', 'lip', -3, 3, 'semitones', 'The lips tuned above (+) or below (−) the note; far enough, the next partial speaks (a lip slur, a crack). 0 is the note itself.', { curve: 'bipolar', center: 0 }),
  control('noise', 'Breath noise', 'noise', 0, 4, '', 'Turbulence in the lips’ slit.'),
  control('vibrato', 'Vibrato', 'vibrato', 0, vibMax, '× lip frequency', 'Lip vibrato depth.'),
  ...extra,
  PRESSURE,
  DYNAMIC,
  human('The player: breath, pitch wander, each note’s own attack. 0 the model alone.'),
  ROOM,
];

const pedal = (letter: string, i: number): ControlSpec => control(`pedal${letter}`, `${letter} pedal`, 'pedal', -1, 1, 'notch', `Every ${letter} string: −1 up (flat), 0 the middle (natural), 1 down (sharp). A note that needs another notch moves it.`, { curve: 'step', step: 1, cc: 102 + i });

export const CONTROLS = {
  piano: [
    control('hammerHardness', 'Hammer hardness', 'brightness', 0.25, 4, '×', 'Felt stiffness K in F = K·xᵖ: soft, round … hard, bright, percussive.', { curve: 'log' }),
    control('soundboardDamping', 'Soundboard damping', 'body', 0.25, 5, '×', 'Loss of the soundboard’s modes.', { curve: 'log' }),
    control('unisonDetune', 'Unison detune', 'other', 0, 30, 'cents', 'Spread of the two or three strings of a note: pure … a honky-tonk beat. Taken when a note is struck: a note sounding keeps its own.', { live: false }),
    control('stringStiffness', 'String stiffness', 'other', 0, 5, '×', 'Inharmonicity B (0: an ideal string). Rebuilds the filters: not for real time.', { live: false }),
    control('sustain', 'String decay', 'other', 0.3, 2.5, '×', 'The strings’ own losses. Rebuilds the filters: not for real time.', { curve: 'log', live: false }),
    ROOM,
  ],
  violin: BOWED,
  viola: BOWED,
  cello: BOWED,
  bass: BOWED,
  harp: [
    control('pluck', 'Pluck point', 'place', 0.08, 0.5, '× length', 'Where the finger takes the string, from the soundboard: by the board, thin (près de la table) … the middle, round.'),
    control('finger', 'Finger', 'brightness', 0.5, 2, '×', 'The brightness of the release: the soft pad of the finger … the nail.', { curve: 'log' }),
    control('damp', 'Damping', 'damping', 0, 1, '', 'A key let go: the string rings on (0, laissez vibrer) … the hand stops it (1, étouffé).'),
    control('resonance', 'Resonance', 'body', 0, 2, '×', 'How much the other strings answer a pluck (× the fitted sympathetic coupling).'),
    human('The hands: no two plucks alike, a chord rolled from the bottom string. 0 the voicing itself.'),
    ...['D', 'C', 'B', 'E', 'F', 'G', 'A'].map(pedal),
    ROOM,
  ],
  flute: [
    control('breath', 'Breath pressure', 'force', 0.4, 2.6, '× nominal', 'Blowing pressure; past about ×2 the tube overblows to the next register.'),
    control('embouchure', 'Lip–edge distance', 'brightness', 0.6, 1.5, '×', 'The jet’s length: shorter is brighter and sharper and overblows sooner. The default map inverts it, so CC 74 up is brighter.', { inverted: true }),
    control('noise', 'Breath noise', 'noise', 0, 3, '', 'Turbulence of the jet.'),
    control('vibrato', 'Vibrato', 'vibrato', 0, 0.2, '× pressure', 'Breath vibrato depth.'),
    PRESSURE,
    DYNAMIC,
    human('The flautist: vibrato on the notes long enough for one, each note its own place and strength. 0 the model alone.'),
    ROOM,
  ],
  oboe: reed(1.4, 4, 0.12, 'the blades beat and the tone brightens'),
  clarinet: reed(1.4, 4, 0.12, 'the reed beats harder and the odd harmonics fill in'),
  bassoon: reed(1.4, 4, 0.12, 'the blades beat and the tone brightens'),
  horn: lips(0.01),
  trumpet: lips(0.02),
  trombone: lips(0.01, [
    control('gliss', 'Slide', 'gliss', 0, 1, '', 'A slur that moves the slide: a soft legato tongue (0) … a glissando (1).', { curve: 'step', step: 1 }),
    control('size', 'Size', 'other', 0, 2, '', 'Alto (0), tenor (1), bass (2).', { curve: 'step', step: 1 }),
  ]),
  tuba: lips(0.01),
  timpani: [
    control('mallet', 'Mallet', 'brightness', 0.25, 4, '×', 'The felt’s hardness: soft and round (a cartwheel mallet) … hard, a short bright stroke (staccato).', { curve: 'log' }),
    control('spot', 'Strike point', 'place', 0.2, 0.9, '× radius', 'Out from the head’s centre: the middle thumps, near the rim rings thin. Players strike about 0.6–0.75.'),
    control('damp', 'Damping', 'damping', 0, 1, '', 'A released key: the drum rings on (0) … the fingers stop the head at once (1).'),
    control('roll', 'Roll', 'roll', 0, 1, '', 'A held key rolls: single strokes (0) … a fast roll (1).'),
    human('The timpanist’s two hands: where each stroke lands, how hard, the two mallets never a pair. 0 every stroke alike.'),
    ROOM,
  ],
  glockenspiel: [
    control('mallet', 'Mallets', 'brightness', 0, 1, '', 'The heads: hard rubber, round (0) … plastic (0.5) … brass (1), every bar’s upper partials and the knock brought out.'),
    control('damp', 'Damping', 'damping', 0, 1, '', 'A key let go: the bar rings on (0) … the hand stops it (1).'),
    control('roll', 'Roll', 'roll', 0, 1, '', 'A held key rolls, the two mallets in turn: single strokes (0) … a fast roll (1).'),
    human('The hands and the bars: no two strokes alike. 0 the voicing itself.'),
    ROOM,
  ],
} satisfies Record<string, ControlSpec[]>;
