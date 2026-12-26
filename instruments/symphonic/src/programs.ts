// The 128 General MIDI programs, and channel 10's drum keys, on the symphonic instruments (and an accordion and a
// choir from the other categories, where they are loaded).
//
// Each program is a section: one or more voices, the first preferred. A note goes to the first voice whose
// compass holds it (a string ensemble's low notes to the cello and the bass, a brass section's to the
// trombone and the tuba); a note no voice holds goes to the nearest one, brought in by octaves.
//
// `kind` says how near the model is to what the program names, and is said wherever the map is shown:
//   model     the instrument itself (GM 40 violin on the violin)
//   near      a close relative played by one that is modelled (GM 72 piccolo on the flute, GM 69 English horn
//             on the oboe and the bassoon, GM 65 alto sax on the clarinet: a single reed on a conical bore is
//             not a clarinet's cylinder, but nearer than anything else here)
//   stand-in  nothing here is like it: the voice that plays the same part in the music (an organ's or a
//             pad's held chords on woodwinds or strings, a guitar on the harp, a lead synth on a reed)
//   none      silent: a sound effect, or a drum with nothing to play it

import type { Drum, Kind, Program, ProgramBank } from '@dzhambore/engine';

const STRINGS: string[] = ['violin', 'viola', 'cello', 'bass'];
const BRASS: string[] = ['trumpet', 'horn', 'trombone', 'tuba'];
const WINDS: string[] = ['flute', 'clarinet', 'bassoon'];
const REEDS: string[] = ['oboe', 'clarinet', 'bassoon'];

const SECTIONS = new Set<string[]>([STRINGS, BRASS, WINDS, REEDS]);
const p = (name: string, kind: Kind, voices: string[], more: Partial<Program> = {}): Omit<Program, 'program'> => ({ name, kind, voices, ...(SECTIONS.has(voices) || /Choir|Voice|Pad 2|Pad 4|Church/.test(name) ? { split: true } : {}), ...more });

const PROGRAMS = [
  // 0–7 piano
  p('Acoustic Grand Piano', 'model', ['grand']),
  p('Bright Acoustic Piano', 'near', ['grand']),
  p('Electric Grand Piano', 'near', ['grand']),
  p('Honky-tonk Piano', 'model', ['grand'], { preset: 'honky-tonk' }),
  p('Electric Piano 1', 'stand-in', ['upright']),
  p('Electric Piano 2', 'stand-in', ['upright']),
  p('Harpsichord', 'stand-in', ['harp']),
  p('Clavinet', 'stand-in', ['harp']),
  // 8–15 chromatic percussion
  p('Celesta', 'near', ['glockenspiel']),
  p('Glockenspiel', 'model', ['glockenspiel']),
  p('Music Box', 'near', ['glockenspiel']),
  p('Vibraphone', 'stand-in', ['glockenspiel']),
  p('Marimba', 'stand-in', ['harp']),
  p('Xylophone', 'near', ['glockenspiel']),
  p('Tubular Bells', 'stand-in', ['glockenspiel']),
  p('Dulcimer', 'near', ['upright']),
  // 16–23 organ
  p('Drawbar Organ', 'stand-in', WINDS),
  p('Percussive Organ', 'stand-in', WINDS),
  p('Rock Organ', 'stand-in', REEDS),
  p('Church Organ', 'stand-in', ['flute', 'clarinet', 'bassoon', 'tuba']),
  p('Reed Organ', 'stand-in', REEDS),
  p('Accordion', 'model', ['accordion'], { fallback: REEDS }),
  p('Harmonica', 'near', ['accordion'], { fallback: REEDS }),
  p('Tango Accordion', 'model', ['accordion'], { fallback: REEDS }),
  // 24–31 guitar
  p('Acoustic Guitar (nylon)', 'near', ['harp']),
  p('Acoustic Guitar (steel)', 'near', ['harp']),
  p('Electric Guitar (jazz)', 'stand-in', ['harp']),
  p('Electric Guitar (clean)', 'stand-in', ['harp']),
  p('Electric Guitar (muted)', 'stand-in', ['harp']),
  p('Overdriven Guitar', 'stand-in', ['cello', 'viola']),
  p('Distortion Guitar', 'stand-in', ['cello', 'viola']),
  p('Guitar Harmonics', 'stand-in', ['glockenspiel']),
  // 32–39 bass
  p('Acoustic Bass', 'near', ['bass']),
  p('Electric Bass (finger)', 'stand-in', ['bass']),
  p('Electric Bass (pick)', 'stand-in', ['bass']),
  p('Fretless Bass', 'stand-in', ['bass']),
  p('Slap Bass 1', 'stand-in', ['bass']),
  p('Slap Bass 2', 'stand-in', ['bass']),
  p('Synth Bass 1', 'stand-in', ['bass', 'tuba']),
  p('Synth Bass 2', 'stand-in', ['bass', 'tuba']),
  // 40–47 strings
  p('Violin', 'model', ['violin', 'viola', 'cello']),
  p('Viola', 'model', ['viola', 'cello', 'violin']),
  p('Cello', 'model', ['cello', 'bass', 'viola']),
  p('Contrabass', 'model', ['bass', 'cello']),
  p('Tremolo Strings', 'near', STRINGS),
  p('Pizzicato Strings', 'stand-in', ['harp']),
  p('Orchestral Harp', 'model', ['harp']),
  p('Timpani', 'model', ['timpani']),
  // 48–55 ensemble
  p('String Ensemble 1', 'model', STRINGS),
  p('String Ensemble 2', 'model', STRINGS),
  p('Synth Strings 1', 'stand-in', STRINGS),
  p('Synth Strings 2', 'stand-in', STRINGS),
  p('Choir Aahs', 'model', ['choir'], { fallback: STRINGS }),
  p('Voice Oohs', 'near', ['choir'], { fallback: STRINGS }),
  p('Synth Voice', 'stand-in', ['choir'], { fallback: STRINGS }),
  p('Orchestra Hit', 'stand-in', STRINGS),
  // 56–63 brass
  p('Trumpet', 'model', ['trumpet', 'horn', 'trombone']),
  p('Trombone', 'model', ['trombone', 'tuba']),
  p('Tuba', 'model', ['tuba', 'trombone']),
  p('Muted Trumpet', 'near', ['trumpet', 'horn']),
  p('French Horn', 'model', ['horn', 'trombone']),
  p('Brass Section', 'model', BRASS),
  p('Synth Brass 1', 'stand-in', BRASS),
  p('Synth Brass 2', 'stand-in', BRASS),
  // 64–71 reed
  p('Soprano Sax', 'near', ['clarinet', 'oboe']),
  p('Alto Sax', 'near', ['clarinet', 'bassoon']),
  p('Tenor Sax', 'near', ['clarinet', 'bassoon']),
  p('Baritone Sax', 'near', ['bassoon', 'clarinet']),
  p('Oboe', 'model', ['oboe', 'clarinet', 'bassoon']),
  p('English Horn', 'near', ['oboe', 'bassoon']),
  p('Bassoon', 'model', ['bassoon', 'clarinet']),
  p('Clarinet', 'model', ['clarinet', 'bassoon']),
  // 72–79 pipe
  p('Piccolo', 'near', ['flute']),
  p('Flute', 'model', ['flute', 'clarinet']),
  p('Recorder', 'near', ['flute']),
  p('Pan Flute', 'near', ['flute']),
  p('Blown Bottle', 'near', ['flute']),
  p('Shakuhachi', 'near', ['flute']),
  p('Whistle', 'near', ['flute']),
  p('Ocarina', 'near', ['flute']),
  // 80–87 synth lead
  p('Lead 1 (square)', 'stand-in', ['clarinet', 'bassoon']),
  p('Lead 2 (sawtooth)', 'stand-in', ['trumpet', 'trombone']),
  p('Lead 3 (calliope)', 'stand-in', ['flute']),
  p('Lead 4 (chiff)', 'stand-in', ['flute']),
  p('Lead 5 (charang)', 'stand-in', ['violin', 'viola', 'cello']),
  p('Lead 6 (voice)', 'stand-in', ['clarinet', 'horn']),
  p('Lead 7 (fifths)', 'stand-in', ['horn', 'trombone']),
  p('Lead 8 (bass + lead)', 'stand-in', ['bassoon', 'clarinet']),
  // 88–95 synth pad
  p('Pad 1 (new age)', 'stand-in', STRINGS),
  p('Pad 2 (warm)', 'stand-in', ['horn', 'trombone', 'tuba']),
  p('Pad 3 (polysynth)', 'stand-in', STRINGS),
  p('Pad 4 (choir)', 'stand-in', ['clarinet', 'horn', 'bassoon']),
  p('Pad 5 (bowed)', 'stand-in', STRINGS),
  p('Pad 6 (metallic)', 'stand-in', ['glockenspiel', 'harp']),
  p('Pad 7 (halo)', 'stand-in', STRINGS),
  p('Pad 8 (sweep)', 'stand-in', STRINGS),
  // 96–103 synth effects
  p('FX 1 (rain)', 'stand-in', ['harp']),
  p('FX 2 (soundtrack)', 'stand-in', STRINGS),
  p('FX 3 (crystal)', 'stand-in', ['glockenspiel']),
  p('FX 4 (atmosphere)', 'stand-in', ['harp']),
  p('FX 5 (brightness)', 'stand-in', ['glockenspiel', 'harp']),
  p('FX 6 (goblins)', 'stand-in', STRINGS),
  p('FX 7 (echoes)', 'stand-in', ['harp']),
  p('FX 8 (sci-fi)', 'stand-in', STRINGS),
  // 104–111 ethnic
  p('Sitar', 'stand-in', ['harp']),
  p('Banjo', 'stand-in', ['harp']),
  p('Shamisen', 'stand-in', ['harp']),
  p('Koto', 'near', ['harp']),
  p('Kalimba', 'stand-in', ['glockenspiel']),
  p('Bagpipe', 'stand-in', ['oboe']),
  p('Fiddle', 'model', ['violin', 'viola']),
  p('Shanai', 'near', ['oboe']),
  // 112–119 percussive
  p('Tinkle Bell', 'near', ['glockenspiel']),
  p('Agogo', 'stand-in', ['glockenspiel']),
  p('Steel Drums', 'stand-in', ['glockenspiel']),
  p('Woodblock', 'none', []),
  p('Taiko Drum', 'near', ['timpani']),
  p('Melodic Tom', 'near', ['timpani']),
  p('Synth Drum', 'stand-in', ['timpani']),
  p('Reverse Cymbal', 'none', []),
  // 120–127 sound effects
  p('Guitar Fret Noise', 'none', []),
  p('Breath Noise', 'none', []),
  p('Seashore', 'none', []),
  p('Bird Tweet', 'none', []),
  p('Telephone Ring', 'none', []),
  p('Helicopter', 'none', []),
  p('Applause', 'none', []),
  p('Gunshot', 'none', []),
];

const DRUM_NAMES: Record<number, string> = {
  35: 'Acoustic Bass Drum', 36: 'Bass Drum 1', 37: 'Side Stick', 38: 'Acoustic Snare', 39: 'Hand Clap', 40: 'Electric Snare',
  41: 'Low Floor Tom', 42: 'Closed Hi-Hat', 43: 'High Floor Tom', 44: 'Pedal Hi-Hat', 45: 'Low Tom', 46: 'Open Hi-Hat',
  47: 'Low-Mid Tom', 48: 'Hi-Mid Tom', 49: 'Crash Cymbal 1', 50: 'High Tom', 51: 'Ride Cymbal 1', 52: 'Chinese Cymbal',
  53: 'Ride Bell', 54: 'Tambourine', 55: 'Splash Cymbal', 56: 'Cowbell', 57: 'Crash Cymbal 2', 58: 'Vibraslap',
  59: 'Ride Cymbal 2', 60: 'Hi Bongo', 61: 'Low Bongo', 62: 'Mute Hi Conga', 63: 'Open Hi Conga', 64: 'Low Conga',
  65: 'High Timbale', 66: 'Low Timbale', 67: 'High Agogo', 68: 'Low Agogo', 69: 'Cabasa', 70: 'Maracas',
  71: 'Short Whistle', 72: 'Long Whistle', 73: 'Short Guiro', 74: 'Long Guiro', 75: 'Claves', 76: 'Hi Wood Block',
  77: 'Low Wood Block', 78: 'Mute Cuica', 79: 'Open Cuica', 80: 'Mute Triangle', 81: 'Open Triangle',
};

/** what of a drum kit the timpani and the glockenspiel can play: the bass drum and the toms on the timpani's
 *  heads (36–57, so the toms keep their order), bells and the triangle on the bars. Snares, hi-hats, cymbals,
 *  shakers and wood have nothing here to play them: silent. */
const DRUM_PLAYED: Record<number, Omit<Drum, 'name'>> = {
  35: { kind: 'stand-in', voice: 'timpani', midi: 36 },
  36: { kind: 'stand-in', voice: 'timpani', midi: 38 },
  41: { kind: 'near', voice: 'timpani', midi: 41 },
  43: { kind: 'near', voice: 'timpani', midi: 43 },
  45: { kind: 'near', voice: 'timpani', midi: 45 },
  47: { kind: 'near', voice: 'timpani', midi: 48 },
  48: { kind: 'near', voice: 'timpani', midi: 50 },
  50: { kind: 'near', voice: 'timpani', midi: 53 },
  53: { kind: 'stand-in', voice: 'glockenspiel', midi: 96 },
  56: { kind: 'stand-in', voice: 'glockenspiel', midi: 91, hold: 0.08 },
  67: { kind: 'stand-in', voice: 'glockenspiel', midi: 98, hold: 0.25 },
  68: { kind: 'stand-in', voice: 'glockenspiel', midi: 93, hold: 0.25 },
  80: { kind: 'stand-in', voice: 'glockenspiel', midi: 105, hold: 0.06 },
  81: { kind: 'stand-in', voice: 'glockenspiel', midi: 105 },
};

export const GENERAL_MIDI: ProgramBank = {
  bank: 0,
  label: 'General MIDI',
  programs: PROGRAMS.map((x, program) => ({ ...x, program })),
  drums: Object.fromEntries(Object.entries(DRUM_NAMES).map(([k, name]) => [k, { name, ...(DRUM_PLAYED[+k] ?? { kind: 'none' }) } as Drum])),
};
