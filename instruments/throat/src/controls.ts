// The controls of the throats (engine/src/controls.ts says how to read one). Two kinds: what the singer does, and what
// the body is. Both move while the voice sounds.

import { control, DYNAMIC, human, PRESSURE, ROOM, type ControlSpec } from '@dzhambore/engine';

export const CONTROLS: ControlSpec[] = [
  // ---- the mouth
  control('vowel', 'Vowel', 'place', 0, 5, 'u o a ъ e i', 'Where the jaw, the tongue and the lips are, moved continuously while the voice sounds: /u/ (0), /o/ (1), /a/ (2), /ɤ/, the Bulgarian ъ (3), /e/ (4), /i/ (5). On a high note a singer opens any vowel toward /a/.'),
  control('jaw', 'Jaw', 'brightness', -1, 1, '', 'The jaw and the lips, from where the vowel has them: nearer shut (−1) … wide open (1).', { curve: 'bipolar', center: 0 }),
  control('lips', 'Lips', 'lip', -1, 1, '', 'The lips spread (−1) … rounded and pushed forward (1).', { curve: 'bipolar', center: 0 }),
  control('tongueX', 'Tongue, back to front', 'tone', -1, 1, '', 'The tongue’s body drawn back (−1) … pushed forward (1), from where the vowel has it.', { curve: 'bipolar', center: 0 }),
  control('tongueY', 'Tongue, low to high', 'other', -1, 1, '', 'The tongue’s body let down (−1) … raised (1).', { curve: 'bipolar', center: 0 }),
  control('larynx', 'Larynx', 'other', -1, 1, '', 'The larynx let down, the throat longer and darker (−1) … raised (1).', { curve: 'bipolar', center: 0 }),
  control('nose', 'Nose', 'nose', 0, 1, '', 'The soft palate let down: the nose shut off (0) … open beside the mouth (1).'),
  control('twang', 'Twang', 'grind', 0, 1, '', 'The tube just over the folds: wide, a covered tone (0) … narrow, a ringing, calling one (1).'),
  control('overtone', 'Overtone', 'other', 0, 14, 'harmonic', 'The mouth set so that one harmonic of the note rings by itself, the 6th … the 14th: an overtone melody over a held note. Under 1 the vowel is sung. Clearest from about 1200 Hz up, on notes from B2 to F3.', { curve: 'step', step: 1 }),
  control('pace', 'Pace of the mouth', 'shape', 0.1, 2, '×', 'How fast the jaw, the tongue and the lips get where they are going, against speech (1).', { curve: 'log' }),
  // ---- the larynx
  control('register', 'Register', 'force', 0, 1, '', 'The muscle in the folds themselves: slack, thin edges beating, a head voice (0) … tight and thick, a chest voice, carried up into an open-throated call (1).'),
  control('press', 'Press', 'other', 0, 1, '', 'The folds drawn together: apart and soft (0) … pressed, closing hard (1).'),
  control('breath', 'Breath', 'noise', 0, 1, '', 'A gap left at the back of the folds, and the air’s noise through it: none (0) … a sigh (1).'),
  control('growl', 'False folds', 'other', 0, 1, '', 'The false folds drawn in over the vocal folds. Out of the way (under 0.3), then stirred (0.5), then beating once for every two, and the voice falls an octave (0.85): the deep throat singing. In a man it holds on notes from E2 to A3.'),
  control('whisper', 'Whisper', 'other', 0, 1, '', 'The folds drawn apart till they do not beat and only the air is heard (1).'),
  control('ear', 'Ear', 'other', 0, 1, '', 'The singer hears her pitch and mends it (1), or does not (0), and it goes where the body, the breath and the vowel take it.', { curve: 'step', step: 1 }),
  // ---- the body
  control('size', 'Size', 'body', 0.6, 1.7, '×', 'The whole mouth and throat, smaller … larger, at the same pitch.', { curve: 'log' }),
  control('neck', 'Neck', 'other', 0.6, 1.8, '×', 'The throat alone, from the folds to the soft palate: short … long.', { curve: 'log' }),
  control('folds', 'Folds', 'other', 0.7, 1.5, '×', 'The length of the vocal folds. The note is kept, by other muscles; what changes is how slack or how stretched it is sung.', { curve: 'log' }),
  control('weight', 'Weight', 'other', 0.6, 1.6, '×', 'How deep the soft cover of the folds is: thin … heavy and loose.', { curve: 'log' }),
  control('rough', 'Unlike sides', 'other', 0, 1, '', 'One fold stiffer than the other: alike (0) … a voice that cracks and beats against itself (1).'),
  control('sac', 'Throat sac', 'other', 0, 1, '', 'An air sac beside the throat, as howler monkeys have: none (0) … 60 cm³ (1). It takes the edge off the voice and darkens it.'),
  // ---- the note
  control('vibrato', 'Vibrato', 'vibrato', 0, 100, 'cents', 'How far the pitch swings to either side, by the muscle that stretches the folds.'),
  control('rate', 'Vibrato rate', 'other', 2, 9, 'Hz', 'How fast it swings.'),
  control('scoop', 'Scoop', 'onset', 0, 700, 'cents', 'The slide up into a note begun from silence.'),
  control('glide', 'Glide', 'other', 0.01, 0.4, 's', 'From note to note within a breath, and after a bend.', { curve: 'log' }),
  control('legato', 'One singer', 'other', 0, 1, '', 'A chord of singers, one to a key (0) … one singer, who goes from key to key in a breath (1).', { curve: 'step', step: 1 }),
  control('width', 'Width', 'other', 0, 1, '', 'The singers of a chord spread across the stereo field.'),
  PRESSURE,
  DYNAMIC,
  { id: 'slide', label: 'Slide', kind: 'native', native: 132, min: -1200, max: 1200, curve: 'bipolar', center: 0, unit: 'cents', live: true, role: 'gliss', doc: 'Every voice slid off its note, up (+) or down (−).' },
  { id: 'syllable', label: 'Syllable vowel', kind: 'native', native: 89, min: 0, max: 5, curve: 'linear', unit: 'u o a ъ e i', live: true, role: 'syllable', words: true, doc: 'The next note’s own vowel (the vowel knob is every note’s): /u/ (0) … /i/ (5).' },
  human('The singer: the slow unsteadiness of her breath and of her larynx’s muscles, and how unlike the singers of a chord are in pitch. 0 the body alone.'),
  ROOM,
];
