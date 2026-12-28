// The controls of the workbench's instruments (engine/src/controls.ts says how to read one): one list for each of the
// three models.

import { control, DYNAMIC, PRESSURE, ROOM, type ControlSpec } from '@dzhambore/engine';

const step = { curve: 'step', step: 1 } as const;
const PLACE = control('place', 'Place', 'other', 0, 5, 'room hall cave canyon mountains forest', 'Where it is played: a small room, which sends nothing back (0), a concert hall (1), a cave (2), a canyon (3), between mountains (4), a forest (5). Echoes off a plan of walls, cliffs and trunks, before any room or hall of the desk’s.', step);
const MALLET = control('mallet', 'Mallet', 'brightness', 0, 8, 'yarn rubber hard stick felt hand finger wood-hammer felt-hammer', 'What strikes: soft yarn (0), rubber (1), hard (2), a stick (3), a felt beater (4), a hand (5), a finger (6), a wooden hammer (7), a felt hammer (8). Each is a weight on a spring of its own.', step);
const AROUND: ControlSpec[] = [PLACE, ROOM];

const HARMONIC = control('harmonic', 'Harmonic', 'other', 0, 3, '– octave twelfth two-octaves', 'A finger laid lightly on the bowed string: none (0), at the octave (1), the twelfth (2), two octaves (3).', step);
const CONTACT = (what: string) => control('contact', 'Contact point', 'place', 0.03, 0.45, 'of the length', `Where along the string ${what} it, from the bridge.`);

export const BOWED: ControlSpec[] = [
  control('speed', 'Bow speed', 'body', 0.3, 2.5, '×', 'How fast the bow is drawn, against what the key asks for (0.2 m/s at velocity 80).', { curve: 'log' }),
  control('force', 'Bow force', 'force', 0.05, 0.9, 'of Schelleng’s most', 'How hard the bow is pressed, as a share of the most the string takes before it crunches: a whisper, then the note, then a scrape.'),
  CONTACT('the bow crosses'),
  control('vibrato', 'Vibrato', 'vibrato', 0, 60, 'cents', 'How far the finger rocks, 5.6 times a second. An open string has none.'),
  control('stroke', 'Stroke', 'onset', 0, 3, 'bow spiccato ricochet pluck', 'The bow drawn (0), thrown and taken off (1), let fall to bounce until the key is let go (2), or the string plucked (3).', step),
  HARMONIC,
  PRESSURE,
  DYNAMIC,
  ...AROUND,
];
/** the harps stroked along their strings: the glove is a bow */
export const STROKED: ControlSpec[] = BOWED.filter((c) => c !== HARMONIC).map((c) => ({ ...c, label: c.label.replace('Bow ', 'Glove '), doc: c.doc.replace('the bow', 'the glove') }));
export const PLUCKED: ControlSpec[] = [CONTACT('the finger takes'), ...AROUND];

const LOOSE = control('buzz', 'Loose things', 'noise', 0, 1, '', 'What lies against it and is thrown off when it jumps, snares or shells or a buzzing skin: none (0) … all of it (1).');
const GLIDE = control('glide', 'Bend of a hard stroke', 'gliss', -4, 4, 'semitones', 'How far off its pitch a hard stroke begins, before it settles: a gong’s flat (below 0), a slack head’s or an opera gong’s sharp.', { curve: 'bipolar', center: 0 });
/** struck by pitch: bars, plates and strings */
export const STRUCK: ControlSpec[] = [
  control('where', 'Where it is struck', 'place', 0.02, 0.98, 'of the length', 'Along the bar or the string, or across the plate. A standing wave is not heard where it stands still.'),
  control('across', 'Struck across', 'other', 0.02, 0.98, 'of the width', 'The other way, on a plate. On a bar or a string it does nothing.'),
  MALLET,
  control('damp', 'Hand', 'damping', 0, 1, '', 'What letting the key go does: nothing, it rings (0) … a hand is laid on it (1).'),
  LOOSE,
  GLIDE,
  control('motor', 'Fans', 'vibrato', 0, 12, 'Hz', 'The fans turning in the tubes under the bars, as a vibraphone’s. Heard only where there are tubes.'),
  ...AROUND,
];
/** struck by stroke: the drums and the cymbal */
export const DRUM: ControlSpec[] = [MALLET, LOOSE, GLIDE, ...AROUND];

const BLOWN: ControlSpec[] = [
  control('breath', 'Breath', 'force', 0.4, 1.6, '×', 'How hard it is blown. The tubes are tuned at 1: softer or harder pulls the pitch, or takes it to another register, as it may.'),
  control('embouchure', 'Embouchure', 'lip', 0.6, 1.6, '×', 'The lips tighter, the reed bitten, the jet shorter.', { curve: 'log' }),
  control('noise', 'Breath noise', 'noise', 0, 4, '×', 'The unsteadiness of the air.'),
  control('vibrato', 'Vibrato', 'vibrato', 0, 0.6, '', 'How deep the breath wavers.'),
  control('rate', 'Vibrato rate', 'other', 2, 9, 'Hz', 'How fast the breath wavers.'),
  control('flutter', 'Flutter', 'grind', 0, 1, '', 'The tongue rolled in the breath.'),
];
const MOUTH: ControlSpec[] = [
  control('voice', 'Voice', 'other', 0, 1, '', 'The player sings into it while blowing.'),
  control('sing', 'Sung note', 'other', 24, 72, 'MIDI note', 'What is sung.'),
  control('vowel', 'Mouth', 'syllable', 0, 5, '– a e i o u', 'The vowel the player’s mouth is shaped to, which pushes back on the reed: none (0), a, e, i, o, u.', step),
];
const DRONES = control('drones', 'Drones', 'pedal', 0, 1, '', 'The drone pipe: stopped (0), or sounding while it is played (1).', step);
/** a jet has no reed for the mouth to push back on */
export const winds = (reed: boolean, drones: boolean): ControlSpec[] => [...BLOWN, ...(reed ? MOUTH : []), ...(drones ? [DRONES] : []), PRESSURE, DYNAMIC, ...AROUND];
