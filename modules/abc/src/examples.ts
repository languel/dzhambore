/**
 * The bundled tunes. Every melody is in the public domain (traditional, or a composer dead well over a century);
 * the arrangements and the transcriptions into ABC were written for this project and are given to the public
 * domain too (CC0 1.0). Each voice names its General MIDI program (`%%MIDI program`): the engine plays each one on
 * a model (its `Program`s say which).
 */
export interface Example {
  id: string;
  title: string;
  /** the mood it is for, as the examples' menu groups them */
  group: string;
  credit: string;
  abc: string;
}

/** the moods the examples' menu groups them under, in its order */
export const GROUPS = ['Laments and night', 'Many voices', 'Voice studies', 'Voices and the band', 'Work and the fields', 'Dances', 'Celebration', 'Classical and other'];

/** One slow piece sung by five parts, by five, ten or thirty voices: one singer to a note, two, or each part singing
 *  a second (two notes) with three singers on each (`%play cc 82`, the choir's singers a note: 0 one, 42 two, 85
 *  three, 127 four). Written for this project (CC0). */
function manyVoices(n: 5 | 10 | 30): Example {
  const lines =
    n === 30
      ? [
          'z4 | !p![AB]4- | [AB]2 [Bc]2 | [ce]4 | [Bc]2 [AB]2 | [GA]4 | [AB]4- | !fermata![AB]4 |]',
          'z4 | !p![EF]4- | [EF]2 [FG]2 | [GA]4 | [FG]2 [EF]2 | [DE]4 | [EF]4- | !fermata![EF]4 |]',
          '!p![DE]4- | [DE]4 | [CD]4 | [EF]4 | [DE]4- | [DE]2 [CD]2 | [DE]4- | !fermata![DE]4 |]',
          '!p![A,B,]4- | [A,B,]4 | [A,B,]4 | [G,A,]4 | [A,B,]4- | [A,B,]4 | [A,B,]4- | !fermata![A,B,]4 |]',
          '!mp![D,D]4- | [D,D]4- | [D,D]4- | [D,D]4- | [D,D]4- | [D,D]4- | [D,D]4- | !fermata![D,D]4 |]',
        ]
      : [
          'z4 | !p!A4- | A2 B2 | c4 | B2 A2 | G4 | A4- | !fermata!A4 |]',
          'z4 | !p!E4- | E2 F2 | G4 | F2 E2 | D4 | E4- | !fermata!E4 |]',
          '!p!D4- | D4 | C4 | E4 | D4- | D2 C2 | D4- | !fermata!D4 |]',
          '!p!A,4- | A,4 | A,4 | G,4 | A,4- | A,4 | A,4- | !fermata!A,4 |]',
          '!mp!D,4- | D,4- | D,4- | D,4- | D,4- | D,4- | D,4- | !fermata!D,4 |]',
        ];
  const singers = n === 5 ? 0 : n === 10 ? 42 : 85;
  const parts = ['high', 'second', 'middle', 'low', 'ison'];
  const vowels = [110, 70, 40, 20, 50];
  const word = { 5: 'Five', 10: 'Ten', 30: 'Thirty' }[n];
  // (a part's seconds a little narrow, as village singers' are: on the pitches it sings)
  const tuning = n === 30 ? ['E-12 B-10', 'E-12', 'E-12', 'B-10', ''] : ['B-10', 'E-12', 'E-12', '', ''];
  const head = parts
    .map((p, i) => `V:${i + 1} name="Choir (${p})" clef=${i < 3 ? 'treble' : 'bass'}\n${tuning[i] ? `%play tuning ${tuning[i]}\n` : ''}%play cc 82 ${singers}\n%play cc 79 ${vowels[i]}\n%%MIDI program 52`)
    .join('\n');
  return {
    id: `${word.toLowerCase()}-voices`,
    title: `${word} voices`,
    group: 'Many voices',
    credit: `written for this project: five parts in close seconds over an ison, ${n === 30 ? 'each part two notes a second apart, three singers to a note' : n === 10 ? 'two singers to a note' : 'one singer to a note'}`,
    abc: `X:${n === 5 ? 21 : n === 10 ? 22 : 23}
T:${word} voices
C:written for this project (CC0)
M:4/4
L:1/4
Q:1/4=54
%play room 0.8
%play live 0.3
K:Ddor
${head}
${lines.map((l, i) => `[V:${i + 1}] ${l}`).join('\n')}`,
  };
}

export const EXAMPLES: Example[] = [
  {
    id: 'ruchenitsa-study',
    title: 'Ruchenitsa study',
    group: 'Dances',
    // An original tune in the ruchenitsa's 7/8 (2+2+3), written for this project (CC0). Its voices are routed by
    // their names on a synth with the Balkan set; an engine without one plays the General MIDI
    // programs (flute, bagpipe, taiko, melodic tom). The tarabuka's notes are its strokes: C doum, c tek, ^c ka,
    // d slap, D mute, e snap; the tapan's C is the kukuda, c the prachka (each drum its own model).
    credit: 'written for this project in a ruchenitsa’s 7/8; kaval, gaida with its drone, tapan and tarabuka',
    abc: `X:6
T:Ruchenitsa study
C:written for this project (CC0)
M:2+2+3/8
L:1/8
Q:1/8=330
%play room 0.08
%play graces 24
%play live 0.4
K:Ddor
V:1 name="Kaval" clef=treble
%play tuning F+30 B-10
%%MIDI program 73
V:2 name="Gaida" clef=treble
%play tuning F+30 C+25 B-10
%play velocity 96
%%MIDI program 109
V:3 name="Tapan" clef=treble
%%MIDI program 116
V:4 name="Tarabuka" clef=treble
%%MIDI program 117
[V:1] |: !mf!a {c'}b c' {e'}d' e'2 {f'}e'/d'/ | c' {d'}b a {c'}b c'3 | d' {f'}e' f' {g'}e' d' {e'}c' b | {e'}d'2 {e'}d'2 {e'}d'3 :|
[V:2] |: {B}A {c}B {d}c {e}d {f}e2 {e}d | {d}c {c}B {B}A {c}B {d}c3 | {e}d {f}e {g}f {f}e {e}d {d}c {c}B | {e}d2 {c}d2 {e}d{c}d{e}d :|
[V:3] |: !f!C c c c C c c | C c c c C c c | C c c c C c c | C c C c C3 :|
[V:4] |: !mf!C2 c ^c C c c | C2 c ^c C2 c | C c ^c c C c ^c | C2 c ^c d D e :|`,
  },
  // ------------------------------------------------------------ the Balkan palette
  // Studies written for this project (CC0) in the manner of Bulgarian songs and dances: their meters, modes and
  // ornaments are tradition's, their notes are new. None is a transcription. A gaida's notes are parted by grace
  // notes, never by silence, and its drone is the line's last note two octaves down; a drum's notes are strokes.
  {
    id: 'rhodope-lament',
    title: 'Rhodope lament',
    group: 'Laments and night',
    // after "Izlel e Delyo haydutin" (central Rhodopes; sung with kaba gaidas): a voice in free time over a deep
    // bagpipe, which holds the tonic under each line and plays between them. The kaval sings the voice's part. On
    // the Rhodopes' pentatonic (G B♭ C D F, no semitone; Kirilov 2021 on the region's songs), its third and its
    // subtonic a little high: those cents are an estimate, not a measurement.
    credit: 'after the Rhodope song “Izlel e Delyo haydutin”, written for this project; kaval and kaba gaida',
    abc: `X:7
T:Rhodope lament
C:after Izlel e Delyo haydutin; written for this project (CC0)
M:none
L:1/8
Q:1/4=46
%play room 0.1
%play live 0.6
K:Gmin
V:1 name="Kaval" clef=treble
%play tuning Bb+20 F+10
%%MIDI program 73
V:2 name="Kaba gaida" clef=treble
%play tuning Bb+20 F+10
%play velocity 92
%%MIDI program 109
[V:1] !mp!!fermata!d'4 {f'd'}c'2 {c'}b g | {g}b2 {b}c' b {b}g4 | {g}f2 g {g}b {b}c'2 {c'}b2 | !fermata!g8 | z8 | z8 |
[V:2] {c}G8 | {B}G4 {c}G4 | {G}F4 {B}G4 | {f}d {d}c {c}B {c}G {B}G4 | {c}B2 {B}G {c}G {B}G2 {G}F2 | {B}G4 {F}G4 |
[V:1] !mf!!fermata!g'4 {b'g'}f'2 {f'}d'2 | {d'}c'2 d' {d'}c' {c'}b2 {b}g2 | {c'}b g {g}f g {g}b2 {b}g2 | !fermata!g8 | z8 | z8 |
[V:2] {f}d8 | {d}c4 {c}B4 | {c}B4 {B}G4 | {B}G4 {F}G4 | {f}d2 {f}d {d}c {c}B {d}c {f}d2 | {d}c {c}B {c}G {B}F {B}G4 |
[V:1] !mp!d'4 {d'}c' {c'}b {b}g {g}f | !fermata!g8 |]
[V:2] {c}G8 | !fermata!{c}G8 |]`,
  },
  {
    id: 'village-voices',
    title: 'Village voices',
    group: 'Laments and night',
    // Three women singing in the old two-part way of the Shopluk and Pirin (diaphony): the first voice leads, the
    // second holds near the tonic so the two grind a second apart, a low voice holds the ison under both. The
    // phrases end on the second, E over D, left to beat, and close to the unison only at the last. Written for this
    // project (CC0); sung by the choir model (instruments/voice cores/choir.ts), routed by the voices' names; General MIDI
    // plays Choir Aahs. Its seconds a little narrow, as village singers' are: an estimate, not a measurement.
    credit: 'written for this project in the manner of a Shope diaphony; the choir: first voice, second voice and ison',
    abc: `X:9
T:Village voices
C:written for this project (CC0)
M:none
L:1/8
Q:1/4=50
%play room 0.3
%play live 0.5
K:Ddor
V:1 name="Choir (first voice)" clef=treble
%play tuning E-15
%%MIDI program 52
V:2 name="Choir (second voice)" clef=treble
%%MIDI program 52
V:3 name="Choir (ison)" clef=bass
%play velocity 70
%%MIDI program 52
[V:1] !mp!A4 {B}A2 G2 | F2 G2 {A}E4 | F2 E2 D2 E2 | !fermata!E8 |
[V:2] !mp!D8 | D4 C4 | D8 | !fermata!D8 |
[V:3] D,8 | D,8 | D,8 | !fermata!D,8 |
[V:1] !mf!c4 B2 A2 | B2 c2 A4 | G2 F2 E2 F2 | !fermata!E8 |
[V:2] !mf!D4 E4 | F4 E4 | D4 C4 | !fermata!D8 |
[V:3] D,8 | D,8 | D,8 | !fermata!D,8 |
[V:1] !mp!A2 G2 F2 E2 | F2 E2 D4 | E4 F2 E2 | !fermata!D8 |]
[V:2] !mp!C4 D4 | D4 C4 | D4 D4 | !fermata!D8 |]
[V:3] D,8 | D,8 | D,8 | !fermata!D,8 |]`,
  },
  {
    id: 'oi-lele',
    title: 'Oi lele, quiet night',
    group: 'Laments and night',
    // A song with words, about four and a half minutes at one tempo: the choir sings them (perform.ts reads the w:
    // lines; instruments/voice cores/phones.ts makes each syllable's consonants as gestures of the tube, soft by default). Over
    // an ison whose vowel moves (marks, `!vowel=u>!`), a rondo on its refrain ("Oi lele, quiet night, the stars pour
    // silver; a girl sings by the river"). Between its returns one voice flies while the other hums the drone (the
    // moon and the river: "where are you going, quiet river?"), then the other way round ("why do you sit by the
    // river, girl?" "I wait for the wind, the dawn, a song"); a dialog whose exchanges shorten until they overlap,
    // each holding a note while the other speaks; both voices a second apart on a dance's syllables (ди-ри да-на,
    // crisper diction); a lullaby; the refrain with every section fuller; dawn. Words and music written for this
    // project (CC0).
    credit: 'words and music written for this project: two voices over an ison, one flying while the other holds the drone, then a dialog',
    abc: `X:24
T:Oi lele, quiet night
C:words and music written for this project (CC0)
M:4/4
L:1/8
Q:1/4=56
%play room 0.35
%play live 0.4
K:Ddor
V:1 name="Choir (first voice)" clef=treble
%play tuning E-15
%%MIDI program 52
V:2 name="Choir (second voice)" clef=treble
%play cc 82 42
%%MIDI program 52
V:3 name="Choir (ison)" clef=bass
%play cc 82 85
%play velocity 72
%%MIDI program 52
%
% I. The ison alone, then the second voice on the drone
[V:1] z8 | z8 | z8 | z8 |
[V:2] z8 | z8 | !dynamic=40>80!!mp!D8 | D4 E4 |
w: Ой ле-ле
[V:3] !vowel=u>!!p!D,8- | D,8 | !vowel=a>!D,8- | !vowel=o!D,8 |
%
% A. The refrain, the two voices a second apart
[V:1] !mp!A4 G2 A2 | F2 G2 !dynamic=56>76!E4 | !mf!c4 B2 A2 | G2 A2 !fermata!E4 |
w: Ой ле-ле, ти-ха нощ, звез-ди си-пят сре-бро.
[V:2] !mp!D4 D2 D2 | D2 D2 D4 | !mf!E4 E2 D2 | D2 C2 !fermata!D4 |
w: Ой ле-ле, ти-ха нощ, звез-ди си-пят сре-бро.
[V:3] D,8- | D,8 | D,8- | !fermata!D,8 |
[V:1] !mp!A2 A2 G2 F2 | E2 F2 G2 E2 | !p!F2 E2 D4 | !dynamic=70>50!E4 D4 |
w: Пе-е мо-ма на ре-ка-та, ле-ле, ой ле-ле.
[V:2] !mp!D2 D2 D2 D2 | C2 D2 D2 C2 | !p!D2 C2 D4 | D4 D4 |
w: Пе-е мо-ма на ре-ка-та, ле-ле, ой ле-ле.
[V:3] !vowel=o>!D,8- | D,8 | !vowel=u!D,8- | D,8 |
%
% B. The first voice flies; the second hums the drone with the ison
[V:1] !mf!d2 c B A2 G A | B c d e d2 c2 | (3dcB (3cBA G2 A2 | !twang=90!A8 |
w: Ме-сец гре-е над го-ра-та, ле-ле, ле-ле, вя-тър ше-пне из тръс-ти-ка-та.
[V:1] e2 d c d2 c B | A G A B c2 B A | G F G A (3BAG F2 | !dynamic=56>84!E8 |
w: Ой ре-ко, ти-ха ре-ко, къ-де си тръг-на-ла? Към си-ньо-то мо-ре, ле-ле, ой.
[V:2] !p!!dynamic=50>!D8 | D8 | E8 | !dynamic=70>!D8 | D8 | C8 | D8 | !dynamic=50!D8 |
w: ммм ммм ммм ммм а а а а
[V:3] !vowel=a>!D,8- | D,8 | C,8 | !vowel=o>!D,8- | D,8 | D,8 | C,8 | !vowel=a!D,8 |
%
% C. The second voice takes the tune; the first holds high over it
[V:2] !mf!A2 G F E2 D E | F G A G F2 E2 | (3FED (3EDC D2 E2 | D8 |
w: Ой мо-ме, мо-ме ху-ба-ва, ле-ле, ле-ле, що се-диш са-ма на ре-ка-та?
[V:2] A2 G A F2 E F | G A G F E2 D E | F E F G (3AGF E2 | !dynamic=60>80!D8 |
w: Ой, ча-кам ве-тър, ча-кам зо-ра, ча-кам пе-сен, да ми я до-не-се, ле-ле, ой.
[V:1] !p!!dynamic=50>!A8 | A8 | G8 | !dynamic=70>!A8 | A8 | B8 | A8 | !dynamic=50!A8 |
w: ммм ммм ммм ммм е е е е
[V:3] !vowel=u>!D,8- | D,8 | D,8- | !vowel=a>!D,8 | D,8- | D,8 | C,8 | !vowel=o!D,8 |
%
% D. A dialog: each asks, the other answers, while the one not singing words holds a note; the exchanges
%    shorten until they overlap
[V:1] !mf!A2 A2 G2 F2 | G2 E6 | !p!E8 | E8 | !mf!c2 c2 B2 A2 | !p!A8 | !mf!d2 c2 c4 | e2 d2 d4 | c2 B2 A4 | !fermata!A8 |
w: Ко-го ча-каш, мо-ме? е е Ко-го ви-каш? а Ре-ко, о, зо-ра, а, ой ле-ле. е
[V:2] !p!D8 | D8 | !mf!D2 E2 F2 E2 | D8 | !p!D8 | !mf!E2 F2 G F E2 | !p!D4 !mf!F2 E2 | !p!D4 !mf!G2 F2 | E4 E2 D2 | !fermata!D8 |
w: ммм ммм Ча-кам зо-ра-та. ммм Ви-кам ре-ка-та. ммм мо-ме, ммм ле-ле, ой ле-ле. е
[V:3] !vowel=o>!D,8- | D,8 | D,8- | D,8 | !vowel=u>!D,8- | D,8 | D,8- | D,8 | D,8- | !vowel=a!!fermata!D,8 |
%
% E. Both fly together, a second apart, on syllables of a dance
[V:1] !diction=60!!mf!A B c B A2 G A | B c d c B2 A2 | (3cBA (3BAG A2 B2 | A8 |
w: Ди-ри да-на ди-ри да-на ди-ри ди-ри да ди-ри ди-ри да-на да-на ой
[V:1] c B c d c2 B A | G A B c B2 A2 | (3BAG (3AGF G2 F2 | !diction=30!!dynamic=56>80!E8 |
w: Ди-ри да-на ди-ри да-на ди-ри ди-ри да ди-ри ди-ри да-на да-на ой
[V:2] !diction=60!!mf!G A B A G2 F G | A B c B A2 G2 | (3BAG (3AGF G2 A2 | G8 |
w: Ди-ри да-на ди-ри да-на ди-ри ди-ри да ди-ри ди-ри да-на да-на ой
[V:2] B A B c B2 A G | F G A B A2 G2 | (3AGF (3GFE F2 E2 | !diction=30!!dynamic=56>80!D8 |
w: Ди-ри да-на ди-ри да-на ди-ри ди-ри да ди-ри ди-ри да-на да-на ой
[V:3] !vowel=a!!mf!D,8- | D,8 | D,8- | D,8 | D,8- | D,8 | C,8 | D,8 |
%
% F. A lullaby: the first voice slow and high, the second rocking under it
[V:1] !tone=40!!p!F8 | E8 | F4 G4 | E8 | D4 E4 | F4 E4 | F4 E4 | !dynamic=64>44!D8 |
w: Спи, спи, мла-да ду-шо, звез-ди-те те па-зят.
[V:2] !p!D2 E2 F2 E2 | D4 C4 | D2 E2 F2 G2 | E4 D4 | D2 E2 F2 E2 | D4 C4 | D2 E2 D2 C2 | D4 D4 |
w: На-ни, на-ни, на-ни на, на-ни, на-ни, на. На-ни, на-ни, на-ни на, на-ни, на-ни, на.
[V:3] !vowel=u!!pp!D,8- | D,8 | D,8- | D,8 | C,8- | C,8 | D,8- | D,8 |
%
% A. The refrain, every voice fuller
[V:1] !tone=64!!singers=127!!mf!A4 G2 A2 | F2 G2 !dynamic=56>80!E4 | !f!c4 B2 A2 | G2 A2 !fermata!E4 |
w: Ой ле-ле, ти-ха нощ, звез-ди си-пят сре-бро.
[V:2] !singers=127!!mf!D4 D2 D2 | D2 D2 D4 | !f!E4 E2 D2 | D2 C2 !fermata!D4 |
w: Ой ле-ле, ти-ха нощ, звез-ди си-пят сре-бро.
[V:3] !singers=127!!vowel=a!!mf!D,8- | D,8 | D,8- | !fermata!D,8 |
[V:1] !mf!A2 A2 G2 F2 | E2 F2 G2 E2 | !mp!F2 E2 D4 | E4 D4 |
w: Пе-е мо-ма на ре-ка-та, ле-ле, ой ле-ле.
[V:2] !mf!D2 D2 D2 D2 | C2 D2 D2 C2 | !mp!D2 C2 D4 | D4 D4 |
w: Пе-е мо-ма на ре-ка-та, ле-ле, ой ле-ле.
[V:3] D,8- | D,8 | D,8- | D,8 |
%
% Dawn
[V:1] !singers=42!!p!A4 G2 F2 | E4 F4 | E4 E4 | !dynamic=64>40!!fermata!D8 |]
w: Зо-ра-та и-два, ой ле-ле.
[V:2] !singers=42!!p!D4 D2 D2 | C4 D4 | D4 C4 | !dynamic=64>40!!fermata!D8 |]
w: Зо-ра-та и-два, ой ле-ле.
[V:3] !vowel=u>!!pp!D,8- | D,8 | D,8- | !vowel=u!!fermata!D,8 |]`,
  },
  {
    id: 'dusk-field',
    title: 'Dusk field',
    group: 'Laments and night',
    // A sound field more than a song: four sections of the choir, three or four singers to a note and a wide spread,
    // coming in one by one onto long notes until they stand in a cluster of seconds over a low ison. Each section's
    // vowel turns slowly through the piece (`%play cc 79 a>b`, the vowel's controller: /u/ 0 … /a/ 64 … /i/ 127),
    // and the ison ends with a yelp. Written for this project (CC0); General MIDI plays Choir Aahs.
    credit: 'written for this project: four choir sections in a slow cluster, their vowels turning, over an ison',
    abc: `X:10
T:Dusk field
C:written for this project (CC0)
M:4/4
L:1/4
Q:1/4=60
%play room 0.9
%play live 0.3
%play cc 75 100
K:Ddor
V:1 name="Choir (high)" clef=treble
%play tuning B-10
%play cc 82 85
%play cc 79 30>127
%play cc 1 25
%%MIDI program 52
V:2 name="Choir (middle)" clef=treble
%play tuning E-12
%play cc 82 85
%play cc 79 0>90
%%MIDI program 52
V:3 name="Choir (upper)" clef=treble
%play tuning B-10
%play cc 82 85
%play cc 79 110>20
%play cc 1 15
%%MIDI program 52
V:4 name="Choir (ison)" clef=bass
%play cc 82 127
%play cc 79 40
%play cc 74 40
%play cc 83 110
%%MIDI program 52
[V:1] z4 | z4 | z4 | !p!A4- | A4- | A4 | !mp!B4 | A4- | A4 | G4 | A4- | !fermata!A4 |]
[V:2] z4 | !p!E4- | E4- | E4 | !mp!F4- | F4 | E4- | E4- | E4 | F4 | E4- | !fermata!E4 |]
[V:3] z4 | z4 | z4 | z4 | z4 | !pp!c4- | !p!c4- | c4 | B4 | c4 | d4- | !fermata!d4 |]
[V:4] !mp!D,4- | D,4- | D,4- | D,4- | D,4- | D,4- | D,4- | D,4- | D,4- | D,4- | D,4- | !fermata!D,4 |]`,
  },
  {
    id: 'dancing-seconds',
    title: 'Dancing seconds',
    group: 'Dances',
    // A singer calls and the chorus answers in a ruchenitsa's 7/8 (2+2+3): the chorus's two parts a second apart all
    // the way, as in the Shope songs, over an ison, the tarabuka keeping the dance. The caller scoops into her notes;
    // the end of each call is a separate line, "the cry", sung with the yelp (`%play cc 83`: the yelp is the model's
    // at a note's end). Written for this project (CC0); General MIDI plays Choir Aahs.
    credit: 'written for this project in a ruchenitsa’s 7/8: a caller, her cry, a chorus in seconds, an ison and the tarabuka',
    abc: `X:11
T:Dancing seconds
C:written for this project (CC0)
M:2+2+3/8
L:1/8
Q:1/8=300
%play room 0.25
%play live 0.4
K:Ddor
V:1 name="Choir (caller)" clef=treble
%play tuning E-12 B-10
%play cc 84 110
%play cc 74 110
%%MIDI program 52
V:2 name="Choir (cry)" clef=treble
%play tuning E-12
%play cc 83 115
%play cc 84 60
%play cc 74 110
%%MIDI program 52
V:3 name="Choir (chorus high)" clef=treble
%play tuning E-12 B-10
%play cc 82 85
%play cc 75 80
%%MIDI program 52
V:4 name="Choir (chorus low)" clef=treble
%play tuning E-12 B-10
%play cc 82 85
%play cc 75 80
%play cc 79 50
%%MIDI program 52
V:5 name="Choir (ison)" clef=bass
%play cc 82 127
%play cc 79 40
%play velocity 72
%%MIDI program 52
V:6 name="Tarabuka" clef=treble
%%MIDI program 117
[V:1] |: !f!A2 G2 F E D | E2 F2 z3 | z7 | z7 | c2 B2 A G F | G2 A2 z3 | z7 | z7 :|
[V:2] |: z7 | z4 !f!E3 | z7 | z7 | z7 | z4 G3 | z7 | z7 :|
[V:3] |: z7 | z7 | !mf!A2 G2 F E D | E2 F2 E3 | z7 | z7 | c2 B2 A G F | E2 F2 !fermata!E3 :|
[V:4] |: z7 | z7 | !mf!G2 F2 E D C | D2 E2 D3 | z7 | z7 | B2 A2 G F E | D2 E2 !fermata!D3 :|
[V:5] |: D,7- | D,7- | D,7- | D,7 | D,7- | D,7- | D,7- | D,7 :|
[V:6] |: !mf!C2 c ^c C c c | C2 c ^c C c c | C2 c ^c C c c | C2 c ^c C2 c | C2 c ^c C c c | C2 c ^c C c c | C2 c ^c C c c | C2 c ^c d D e :|`,
  },
  {
    id: 'far-kaval',
    title: 'Far kaval',
    group: 'Laments and night',
    // In the manner of the Bulgarian choral songs that call a kaval from the mountain: a solo voice over an ison,
    // two high parts coming in a second apart on long notes, then taking up a kaval's quick turning figures, first
    // in unison and then a second apart, while a far kaval plays them an octave up; the solo's cries end with the
    // yelp, the last on the cluster. An original piece written for this project (CC0): no line of any arrangement is
    // taken. General MIDI plays Choir Aahs and a flute.
    credit: 'written for this project in the manner of a Bulgarian choral song: a solo, two high parts in seconds, a middle part, an ison and a far kaval',
    abc: `X:14
T:Far kaval
C:written for this project (CC0)
M:2+2+3/8
L:1/8
Q:1/8=240
%play room 0.55
%play graces 30
%play live 0.4
K:Ddor
V:1 name="Choir (solo)" clef=treble
%play tuning E-12 B-10
%play cc 83 105
%play cc 84 90
%play cc 74 110
%%MIDI program 52
V:2 name="Choir (high)" clef=treble
%play tuning E-12 B-10
%play cc 82 85
%play cc 84 10
%play cc 74 100
%%MIDI program 52
V:3 name="Choir (high, second)" clef=treble
%play tuning E-12 B-10
%play cc 82 85
%play cc 84 10
%play cc 74 100
%play cc 79 90
%%MIDI program 52
V:4 name="Choir (middle)" clef=bass
%play cc 82 85
%play cc 79 30
%%MIDI program 52
V:5 name="Choir (ison)" clef=bass
%play cc 82 127
%play cc 79 40
%play velocity 70
%%MIDI program 52
V:6 name="Kaval" clef=treble
%play tuning E-12 B-10
%%MIDI program 73
[V:1] !mp!{c}A4- A3 | G F E D {F}E3 | F G A G {G}F E D | E4- E3 | A B c B A G A | G F E F G3 | A G F E D E F | E4- E3 | z7 | z7 | z4 !f!e3 | z7 | z7 | z7 | z4 e3 | d4- !fermata!d3 |]
[V:2] z7 | z7 | z7 | z7 | !p!A4- A3 | G4- G3 | A4- A3 | E4- E3 | !f!A/B/c/B/ A G F E2 | F/G/A/G/ F E D E2 | F G A G F E2 | D E F E D C2 | A/B/c/B/ A G F E2 | F/G/A/G/ F E D E2 | F G A G F E2 | E4- !fermata!E3 |]
[V:3] z7 | z7 | z7 | z7 | !p!G4- G3 | F4- F3 | G4- G3 | D4- D3 | !f!A/B/c/B/ A G F E2 | F/G/A/G/ F E D E2 | E F G F E D2 | C D E D C B,2 | G/A/B/A/ G F E D2 | E/F/G/F/ E D C D2 | E F G F E D2 | D4- !fermata!D3 |]
[V:4] z7 | z7 | z7 | z7 | !p!A,4- A,3 | A,4- A,3 | A,4- A,3 | A,4- A,3 | !mf!A,4- A,3 | A,4- A,3 | A,4- A,3 | A,4- A,3 | A,4- A,3 | A,4- A,3 | A,4- A,3 | D4- !fermata!D3 |]
[V:5] !mp!D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- !fermata!D,3 |]
[V:6] z7 | z7 | z7 | z7 | z7 | z7 | z7 | z7 | !p!{d'}a/b/c'/b/ a g f e2 | {g}f/g/a/g/ f e d e2 | {b}f g a g f e2 | {e}d e f e d c2 | {d'}a/b/c'/b/ a g f e2 | {g}f/g/a/g/ f e d e2 | {b}f g a g f e2 | {f}e4- !fermata!e3 |]`,
  },
  {
    id: 'kaval-gaida-voices',
    title: 'Kaval, gaida and voices',
    group: 'Dances',
    // A daychovo's 9/8 (2+2+2+3). The kaval states the tune over the ison; the gaida takes it, its grace notes
    // parting the notes, and two voices sing it with the gaida note for note, with no scoop, as singers who learned
    // it from the pipe; then everyone plays it together, a third voice a second under the others, the kaval an
    // octave up, the daire under them. The ison sings the gaida's drone. Written for this project (CC0); General
    // MIDI plays Choir Aahs, a flute, a bagpipe and a drum.
    credit: 'written for this project in a daychovo’s 9/8: kaval, gaida with its drone, three voices and an ison that mirror them, daire',
    abc: `X:15
T:Kaval, gaida and voices
C:written for this project (CC0)
M:2+2+2+3/8
L:1/8
Q:1/8=340
%play room 0.15
%play graces 22
%play live 0.4
K:Ddor
V:1 name="Kaval" clef=treble
%play tuning F+20 B-10
%%MIDI program 73
V:2 name="Gaida" clef=treble
%play tuning F+30 C+25 B-10
%play velocity 96
%%MIDI program 109
V:3 name="Choir (with the gaida)" clef=treble
%play tuning F+30 C+25 B-10
%play cc 82 42
%play cc 84 0
%play cc 74 110
%%MIDI program 52
V:4 name="Choir (a second under)" clef=treble
%play tuning F+30 C+25 B-10
%play cc 82 42
%play cc 84 0
%play cc 74 110
%play cc 79 90
%%MIDI program 52
V:5 name="Choir (ison)" clef=bass
%play cc 82 85
%play cc 79 40
%play velocity 70
%%MIDI program 52
V:6 name="Daire" clef=treble
%%MIDI program 117
[V:1] !mf!{e}d c B A G F E D2 | {F}E F G A B A {A}G3 | {B}A B c d c B {B}A3 | G F E D E F {E}D3 | z9 | z9 | z9 | z9 | !f!{e'}d' c' b a g f e d2 | {f}e f g a b a {a}g3 | {b}a b c' d' c' b {b}a3 | g f e d e f {e}d3 |]
[V:2] z9 | z9 | z9 | z6 z2 {g}A | {g}d {d}c {c}B {B}A {a}G F {f}E D2 | {f}E F {a}G A {c}B A {a}G3 | {b}A B {d}c d {e}c B {b}A3 | {a}G F {f}E D {f}E F {e}D3 | {g}d {d}c {c}B {B}A {a}G F {f}E D2 | {f}E F {a}G A {c}B A {a}G3 | {b}A B {d}c d {e}c B {b}A3 | {a}G F {f}E D {f}E F {e}D3 |]
[V:3] z9 | z9 | z9 | z9 | !mf!d c B A G F E D2 | E F G A B A G3 | A B c d c B A3 | G F E D E F D3 | !f!d c B A G F E D2 | E F G A B A G3 | A B c d c B A3 | G F E D E F D3 |]
[V:4] z9 | z9 | z9 | z9 | z9 | z9 | z9 | z9 | !f!c B A G F E D C2 | D E F G A G F3 | G A B c B A G3 | F E D C D E E3 |]
[V:5] !mp!D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3 |]
[V:6] z9 | z9 | z9 | z9 | !mf!C c C c c c C c ^c | C c C c c c C c ^c | C c C c c c C c ^c | C c C c C c C2 ^c | !f!C c C c c c C c ^c | C c C c c c C c ^c | C c C c c c C c ^c | C c C c C c C3 |]`,
  },
  {
    id: 'womens-horo',
    title: 'Women’s horo',
    group: 'Dances',
    // Quick: a ruchenitsa's 7/8 (2+2+3) at full speed. A leader sings a short phrase, two parts answer it a second
    // apart over an ison, the tapan's kukuda on the long beats and its prachka between; then everyone sings a
    // quick figure together, the two high parts in unison, the low one a second under. The fast lines are sung
    // with almost no scoop. Written for this project (CC0); General MIDI plays Choir Aahs and drums.
    credit: 'written for this project in a ruchenitsa’s 7/8: a leader, a chorus in seconds, an ison and the tapan',
    abc: `X:16
T:Women’s horo
C:written for this project (CC0)
M:2+2+3/8
L:1/8
Q:1/8=400
%play room 0.12
%play live 0.4
%play accent 10
K:Ddor
V:1 name="Choir (leader)" clef=treble
%play tuning E-12 B-10
%play cc 84 15
%play cc 74 115
%play cc 83 60
%%MIDI program 52
V:2 name="Choir (high)" clef=treble
%play tuning E-12 B-10
%play cc 82 85
%play cc 84 5
%play cc 74 105
%%MIDI program 52
V:3 name="Choir (low)" clef=treble
%play tuning E-12 B-10
%play cc 82 85
%play cc 84 5
%play cc 74 105
%play cc 79 90
%%MIDI program 52
V:4 name="Choir (ison)" clef=bass
%play cc 82 127
%play cc 79 40
%play velocity 72
%%MIDI program 52
V:5 name="Tapan" clef=treble
%%MIDI program 116
[V:1] |: !f!A A G F E D2 | E F G A G3 | z7 | z7 | c B A G F E2 | F G A G F3 | z7 | z7 :|
[V:2] |: z7 | z7 | !f!A A G F E D2 | E F E D E3 | z7 | z7 | c B A G F E2 | F G F E E3 :|
[V:3] |: z7 | z7 | !f!G G F E D C2 | D E D C D3 | z7 | z7 | B A G F E D2 | E F E D D3 :|
[V:4] |: D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3 | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3 :|
[V:5] |: !f!C c c c C c c | C c c c C c c | C c c c C c c | C c C c C3 | C c c c C c c | C c c c C c c | C c c c C c c | C c C c C3 :|
[V:1] |: !ff!d c B A G A2 | B A G F G3 | A G F E F G2 | E D E F E3 :|
[V:2] |: !ff!d c B A G A2 | B A G F G3 | A G F E F G2 | E D E F E3 :|
[V:3] |: !ff!c B A G F G2 | A G F E F3 | G F E D E F2 | D C D E D3 :|
[V:4] |: D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3 :|
[V:5] |: !ff!C c c c C c c | C c c c C c c | C c c c C c c | C c C c C3 :|`,
  },
  {
    id: 'night-kaval',
    title: 'Night on the mountain',
    group: 'Laments and night',
    // a shepherd's kaval alone, slow, in its middle register (its bottom octave is faint on the stand-in), on the scale with the augmented second (D E♭ F♯ G A B♭ C)
    credit: 'written for this project in the manner of a shepherd’s slow air; kaval alone',
    abc: `X:8
T:Night on the mountain
C:written for this project (CC0)
M:none
L:1/8
Q:1/4=40
%play room 0.12
%play live 0.6
K:Dphr
V:1 name="Kaval" clef=treble
%play tuning Eb+20 F#-15 Bb+10
%%MIDI program 73
[V:1] !mp!!fermata!d4 {e}^f2 {^f}g2 | {g}a4 {b}a2 {a}g^f | {a}g2 {g}^f e !fermata!d4 |
[V:1] {g}a2 b {b}c' !fermata!d'4 {d'}c' b | {g}a2 {b}a g {g}^f2 g {g}a | !fermata!a8 |
[V:1] !mf!d'2 {e'}d' {d'}c' {c'}b2 {b}a g | {g}^f2 g {g}a {g}^f2 {^f}e d | !p!!fermata!d8 |]`,
  },
  {
    id: 'harvest-song',
    title: 'Harvest song',
    group: 'Work and the fields',
    // a harvest song (zhetvarska) called across the fields in free time, as the Shopluk sing it in two voices: one
    // leads within a fourth or a fifth, the other holds the tonic in the same register and steps to the second under
    // it, so the two rub a second apart, and the song ends on the second (on A B C D E; the narrow second and the
    // high third are estimates)
    credit: 'written for this project in the manner of a harvest song (zhetvarska); kaval and gadulka',
    abc: `X:9
T:Harvest song
C:written for this project (CC0)
M:none
L:1/8
Q:1/4=56
%play room 0.06
%play live 0.6
K:Ador
V:1 name="Kaval" clef=treble
%play tuning B-10 C+15
%%MIDI program 73
V:2 name="Gadulka" clef=treble
%play tuning G-20
%%MIDI program 110
[V:1] !f!!fermata!e4 {e}d {d}c {c}B2 | {B}c2 d {d}c {c}B2 A B | {B}A2 B {B}c {c}B4 | !fermata!B8 |
[V:2] !mf!A8 | A8 | A4 G4 | !fermata!A8 |
[V:1] {d}e2 e {e}d {e}d2 {d}c B | {d}c B {B}A G {G}A4 | !fermata!A8 | {c}B2 {B}A2 !fermata!B4 |]
[V:2] A8 | A4 G4 | !fermata!G8 | A2 G2 !fermata!A4 |]`,
  },
  {
    id: 'pravo-horo',
    title: 'Pravo horo',
    group: 'Dances',
    // the plain chain dance of every village square, in 2/4: steady and glad, a gaida's quick fingers over the drums
    credit: 'written for this project in the manner of a pravo horo; gaida with its drone, tarabuka and tapan',
    abc: `X:10
T:Pravo horo
C:written for this project (CC0)
M:2/4
L:1/16
Q:1/4=132
%play room 0.08
%play graces 24
%play swing 1.12 1/16
%play live 0.4
K:Gmix
V:1 name="Gaida" clef=treble
%play tuning F+30 B-14 E-14
%play velocity 96
%%MIDI program 109
V:2 name="Tarabuka" clef=treble
%%MIDI program 117
V:3 name="Tapan" clef=treble
%%MIDI program 116
[V:1] |: {a}g2 {g}f{a}g {b}a2 {a}g2 | {g}f{g}e{f}dc {e}d2 {c}d2 | {f}e{g}f{a}g{b}a !trill!b2 {b}a{a}g | {b}a2 {g}f2 {a}g{f}g{a}g2 :|
[V:2] |: !mf!C2c^c C2c2 | C2c^c C2c2 | C2c^c C2c2 | C2c^c d2e2 :|
[V:3] |: !mf!C4 c2c2 | C4 c2c2 | C4 c2c2 | C4 C2c2 :|
[V:1] |: {e'}d'2 {d'}c'{c'}b {b}a2 {a}g2 | {d'}c'{c'}b{b}a{a}g {b}a2 {g}a2 | {a}g{g}f{f}e{e}d {f}e{g}f{a}g{b}a | {b}a2 {g}f2 {a}g{f}g{a}g2 :|
[V:2] |: !f!C2c^c C2c2 | C2c^c C2c2 | C2c^c Cc^cc | C2c^c d2e2 :|
[V:3] |: !f!C4 c2c2 | C4 c2c2 | C4 c2c2 | C4 C2C2 :|`,
  },
  {
    id: 'gankino-horo',
    title: 'Gankino horo',
    group: 'Dances',
    // fast and joyful: 11/16 (2+2+3+2+2), the long beat in the middle, a gaida running over two drums. On the
    // Aeolian–Phrygian polymode (Kirilov 2021: among the most widespread): its second E going up, E♭ coming down,
    // each pulled toward the neutral second it stands for
    credit: 'written for this project in the manner of a gankino horo (kopanitsa); gaida with its drone, tarabuka and tapan',
    abc: `X:11
T:Gankino horo
C:written for this project (CC0)
M:2+2+3+2+2/16
L:1/16
Q:1/16=700
%play room 0.08
%play graces 20
%play lilt 1.35
%play live 0.4
K:Dmin
V:1 name="Gaida" clef=treble
%play tuning Eb+25 E-15 F+10
%play velocity 96
%%MIDI program 109
V:2 name="Tarabuka" clef=treble
%%MIDI program 117
V:3 name="Tapan" clef=treble
%%MIDI program 116
[V:1] |: {e}d2 {g}f2 {b}a{a}g{g}f {f}_e2 {c}d2 | {f}e2 {a}g2 {c'}b{b}a{a}g {g}f2 {d}e2 | {g}f2 {b}a2 {e'}d'{d'}c'{c'}b {b}a2 {f}g2 | {g}f2 {f}_e2 !trill!f3 {f}_e2 {_e}d2 :|
[V:2] |: !mf!C2 c^c Cc^c C2 c2 | C2 c^c Cc^c C2 c2 | C2 c^c Cc^c C2 c2 | C2 c^c Cc^c d2 e2 :|
[V:3] |: !f!C2 c2 C3 c2 c2 | C2 c2 C3 c2 c2 | C2 c2 C3 c2 c2 | C2 c2 C3 C2 c2 :|
[V:1] |: {b}a2 {g}a2 {b}a{g}a{b}a {a}g2 {e}f2 | {a}g2 {f}g2 {a}g{f}g{a}g {g}f2 {d}e2 | {g}f2 {b}a2 {a}g{g}f{f}_e {_e}d2 {d}c2 | {g}f2 {f}_e2 {_e}d{c}d{_e}d {c}d4 :|
[V:2] |: C2 c^c Cc^c C2 c2 | C2 c^c Cc^c C2 c2 | C2 c^c Cc^c C2 c2 | C2 c^c Cc^c d2 e2 :|
[V:3] |: C2 c2 C3 c2 c2 | C2 c2 C3 c2 c2 | C2 c2 C3 c2 c2 | C2 c2 C3 C4 :|`,
  },
  {
    id: 'paydushko',
    title: 'Paydushko',
    group: 'Dances',
    // the limping dance, 5/8 (2+3): sly and light-footed, a kaval over a frame drum's doum, tek and jingles. On
    // the Aeolian–Phrygian polymode: B going up, B♭ coming down to the tonic
    credit: 'written for this project in the manner of a paydushko horo; kaval and daire',
    abc: `X:12
T:Paydushko
C:written for this project (CC0)
M:2+3/8
L:1/8
Q:1/8=380
%play room 0.08
%play graces 24
%play live 0.4
K:Amin
V:1 name="Kaval" clef=treble
%play tuning Bb+20 B-15 C+15
%%MIDI program 73
V:2 name="Daire" clef=treble
%%MIDI program 117
[V:1] |: !mf!{f}e2 {f}e{e}d{d}c | {e}d2 {e}d{d}c{c}B | {d}c2 {c}_B{_B}A{A}G | {_B}A2 {G}A2 z :|
[V:2] |: !mf!Cc Cc^c | Cc Cc^c | Cc Cc^c | C2 ^c3 :|
[V:1] |: {b}a2 {b}a{a}g{g}f | {a}g2 {a}g{g}f{f}e | {g}f2 {f}e{e}d{d}c | {c}_B2 {_B}A2 z :|
[V:2] |: Cc Cc^c | Cc Cc^c | Cc Cc^c | C2 ^c3 :|`,
  },
  {
    id: 'wedding-procession',
    title: 'Wedding procession',
    group: 'Celebration',
    // outdoors and loud: two zurnas, one on the tune and one on the drone, and the tapan, in 9/8 (2+2+2+3),
    // on the scale with the augmented second
    credit: 'written for this project in the manner of a wedding procession; two zurnas and tapan',
    abc: `X:13
T:Wedding procession
C:written for this project (CC0)
M:2+2+2+3/8
L:1/8
Q:1/8=420
%play room 0.04
%play graces 22
%play live 0.5
K:Dphr
V:1 name="Zurna" clef=treble
%play tuning Eb+20 F#-15 Bb+10
%play velocity 112
%%MIDI program 111
V:2 name="Zurna (drone)" clef=treble
%play velocity 100
%%MIDI program 111
V:3 name="Tapan" clef=treble
%%MIDI program 116
[V:1] |: {e}d2 {^f}e2 {g}^f2 {a}g2{b}a | {b}a2 {a}g2 {g}^f2 {^f}e2{e}d | {g}^f2 {a}g2 {b}a2 {c'}b2{b}a | {a}g2 {g}^f2 {^f}e2 {e}d{c}d{e}d :|
[V:2] |: D9- | D9- | D9- | D6 z3 :|
[V:3] |: !f!C2 c2 c2 C2c | C2 c2 c2 C2c | C2 c2 c2 C2c | C2 c2 C2 C3 :|
[V:1] |: {e'}d'2 {d'}c'2 {c'}b2 {b}a2{a}g | {b}a2 {c'}b2 {b}a2 {a}g2{g}^f | {a}g2 {b}a2 {a}g2 {g}^f2{^f}e | {g}^f2 {^f}e2 {f}e2 {e}d{c}d{e}d :|
[V:2] |: D9- | D9- | D9- | D6 z3 :|
[V:3] |: !ff!C2 c2 c2 C2c | C2 c2 c2 C2c | C2 c2 c2 C2c | C2 c2 C2 C3 :|`,
  },
  {
    id: 'accordion-lesnoto',
    title: 'Accordion lesnoto',
    group: 'Celebration',
    // A Macedonian lesnoto's 7/8 (3+2+2) as a wedding band plays it: the accordion's right hand on the tune in its
    // musette register (three reeds, two tuned a little either side of the third: their beating is the shimmer), its
    // left hand on the bass and the chords, the tapan and the daire under them. On the scale of D minor with its
    // augmented second (B♭ C♯) in the turn to the cadence. Written for this project (CC0); General MIDI plays
    // Accordion and drums.
    credit: 'written for this project in a lesnoto’s 7/8: the accordion’s two hands, tapan and daire',
    abc: `X:17
T:Accordion lesnoto
C:written for this project (CC0)
M:3+2+2/8
L:1/8
Q:1/8=360
%play room 0.15
%play graces 20
%play live 0.4
K:Dmin
V:1 name="Accordion" clef=treble
%play cc 79 36
%play velocity 92
%%MIDI program 21
V:2 name="Accordion (bass)" clef=bass
%play cc 79 0
%play velocity 80
%%MIDI program 21
V:3 name="Tapan" clef=treble
%%MIDI program 116
V:4 name="Daire" clef=treble
%%MIDI program 117
[V:1] |: !f!{e}d2 c B A G A | {c}B2 A G F E F | G2 A B c d e | {g}f2 e d2 d2 | f2 e d c B A | {c}B2 A G F E D | E2 F G F E ^C | D3 D2 z2 :|
[V:2] |: D,2 z [A,DF] z [A,DF] z | G,,2 z [G,B,D] z [G,B,D] z | C,2 z [G,CE] z [G,CE] z | D,2 z [A,DF] z [A,DF] z | D,2 z [A,DF] z [A,DF] z | G,,2 z [G,B,D] z [G,B,D] z | A,,2 z [A,^CE] z [A,^CE] z | D,2 z [A,DF] z z2 :|
[V:3] |: !f!C2 c c c C c | C2 c c c C c | C2 c c c C c | C2 c c c C c | C2 c c c C c | C2 c c c C c | C2 c c c C c | C2 C C2 z2 :|
[V:4] |: !mf!C2 c c ^c c ^c | C2 c c ^c c ^c | C2 c c ^c c ^c | C2 c c ^c c ^c | C2 c c ^c c ^c | C2 c c ^c c ^c | C2 c c ^c c ^c | C2 c ^c3 z2 :|`,
  },
  ...[manyVoices(5), manyVoices(10), manyVoices(30)],
  {
    id: 'hum-bloom',
    title: 'Hum and bloom',
    group: 'Voice studies',
    // A study: can a choir drone on closed hums? Four parts on m and n, the soft diction (`%play cc 90 0`), each
    // opening into vowels one at a time and closing again, the ison last. Written for this project (CC0); General MIDI
    // plays Choir Aahs.
    credit: 'written for this project: a study in hums, four parts on m and n opening into vowels',
    abc: `X:25
T:Hum and bloom
C:written for this project (CC0)
M:4/4
L:1/4
Q:1/4=50
%play room 0.7
%play live 0.3
%play cc 90 0
K:Ddor
V:1 name="Choir (high)" clef=treble
%play cc 82 42
%%MIDI program 52
V:2 name="Choir (second)" clef=treble
%play cc 82 42
%%MIDI program 52
V:3 name="Choir (low)" clef=treble
%play cc 82 42
%%MIDI program 52
V:4 name="Choir (ison)" clef=bass
%play cc 82 85
%play velocity 70
%%MIDI program 52
[V:1] z4 | z4 | z4 | !pp!A4 | A4 | !dynamic=50>80!B4 | c4 | !p!!dynamic=80>100!d4 | c4 | B4 | A4 | G4 | !dynamic=80>50!A4 | A4 | !pp!A4 | !fermata!A4 |]
w: ммм ммм ма а е и е а о а ммм ммм ммм
[V:2] z4 | z4 | !pp!E4 | E4 | F4 | G4 | !dynamic=50>80!A4 | G4 | F4 | E4 | D4 | E4 | E4 | E4 | !pp!E4 | !fermata!E4 |]
w: ннн ннн ннн на а о а е а о у ннн ннн ннн
[V:3] z4 | !pp!D4 | D4 | C4 | D4 | E4 | E4 | D4 | !dynamic=50>80!C4 | D4 | D4 | C4 | D4 | D4 | D4 | !fermata!D4 |]
w: ммм ммм ммм ммм ма о о у о у ммм ммм ммм ммм ммм
[V:4] !pp!D,4 | D,4 | D,4 | D,4 | D,4 | D,4 | D,4 | D,4 | D,4 | D,4 | D,4 | !p!D,4 | D,4 | D,4 | D,4 | !fermata!D,4 |]
w: ммм ммм ммм ммм ммм ммм ммм ммм ммм ммм ммм ммм мо у о ммм`,
  },
  {
    id: 'stone-breath',
    title: 'Stone and breath',
    group: 'Voice studies',
    // The chant alone (instruments/voice cores/chant.ts): one deep voice, its overtone led by the mouth (`!mouth=…!`), then four
    // to a note. No text and no melody of any tradition: the technique only, written for this project (CC0).
    credit: 'written for this project: a study for one throat voice, then four, after the sound of Tibetan low chant; no text, no traditional melody',
    abc: `X:40
T:Stone and breath
C:written for this project (CC0)
M:4/4
L:1/4
Q:1/4=48
%play room 0.8
%play live 0.2
%play scene cinema
K:Cmin
V:1 name="Chant (one)" clef=bass
%play cc 15 40
V:2 name="Monks" clef=bass
%play cc 82 127
%play cc 15 70
[V:1] !mp!C,,4- | C,,4 | !mouth=20>70!C,,4- | C,,2 B,,,2 | C,,4- | C,,4 | !mf!!mouth=70>20!E,,4 | D,,2 C,,2 | C,,4- | C,,4 | z4 | z4 | z4 | !mf!G,,4 | F,,2 E,,2 | !mouth=20>100!C,,4- | C,,4 | !p!C,,4- | C,,4- | !fermata!C,,4 |]
[V:2] z4 | z4 | z4 | z4 | z4 | z4 | z4 | z4 | !mp!C,,4- | C,,4- | C,,4- | C,,4- | C,,4 | B,,,4- | B,,,4 | C,,4- | C,,4- | C,,4- | C,,4- | !fermata!C,,4 |]`,
  },
  {
    id: 'mouth-of-the-cave',
    title: 'Mouth of the cave',
    group: 'Voice studies',
    // A study of what lies between the held notes: starts soft and hard, joined steps and leaps, breaths, one note
    // struck again and again, a hum opened by hand (`!lips=…!`, `!nose=…!`). One voice. Written for this project (CC0).
    credit: 'written for this project: a study in starts, stops and glides for one throat voice',
    abc: `X:42
T:Mouth of the cave
C:written for this project (CC0)
M:4/4
L:1/4
Q:1/4=60
%play room 0.5
%play live 0.2
K:Cmin
V:1 name="Chant" clef=bass
%play cc 15 50
[V:1] !p!C,,3 z | !p!C,,2 D,,2 | C,,3 z | !mf!C,, z C,, z | !f!C,,2 z2 | !mf!(C,,D,,E,,F,, | G,,3) z | (G,,2 C,,2) | !p!C,,4 | !lips=127>0!!nose=127>0!C,,4- | !lips=0!!nose=0!!mouth=10>110!C,,4 | !mf!C,,C,,C,,C,, | (E,,2 D,,2) | !p!(B,,,2 C,,2-) | !fermata!C,,4 |]`,
  },
  {
    id: 'under-mountain',
    title: 'Under the mountain',
    group: 'Laments and night',
    // The throat voices as the ground of a landscape: two groups a fifth and an octave apart, a drum far off, the
    // tambura's low strings and one kaval above. Written for this project (CC0).
    credit: 'written for this project: throat voices under a kaval, a tambura and a slow drum',
    abc: `X:41
T:Under the mountain
C:written for this project (CC0)
M:4/4
L:1/4
Q:1/4=52
%play room 0.9
%play live 0.4
%play scene deep
K:Dphr
V:1 name="Kaval" clef=treble
V:2 name="Tambura" clef=bass
V:3 name="Monks (upper)" clef=bass
%play cc 82 85
%play cc 15 80
V:4 name="Monks (low)" clef=bass
%play cc 82 127
%play cc 79 20>90
V:5 name="Tapan" clef=perc
[V:1] z4 | z4 | z4 | z4 | z4 | z4 | !p!A4- | A2 B/2A/2G | A4 | z4 | !mp!d3 c/2B/2 | A4- | A2 G F | E4 | z2 F G | A2 B/2A/2G | F2 E2 | !p!D4- | D4 | z4 |]
[V:2] z4 | z4 | !p!D,2 A,2 | D,4 | D,2 A,2 | D,4 | D,2 A,2 | D,4 | D,2 A,2 | C,4 | D,2 A,2 | D,4 | D,2 A,2 | C,4 | D,2 A,2 | D,2 A,2 | C,2 G,2 | D,4 | D,4 | z4 |]
[V:3] z4 | z4 | z4 | z4 | !p!G,,4- | G,,4 | F,,4- | F,,4 | F,,4 | G,,4 | !mf!G,,4- | G,,4 | F,,4 | G,,4 | G,,4 | F,,4 | G,,4 | F,,4- | !p!F,,4 | z4 |]
[V:4] !mp!D,,4- | D,,4- | D,,4- | D,,4 | D,,4- | D,,4 | D,,4- | D,,4 | D,,4 | C,,4 | !mf!D,,4- | D,,4- | D,,4 | C,,4 | D,,4- | D,,4 | C,,4 | D,,4- | D,,4- | !p!!fermata!D,,4 |]
[V:5] z4 | !p!C4 | z4 | C4 | z4 | C4 | z4 | C4 | z4 | C4 | !mp!C4 | z4 | C4 | z4 | C4 | z4 | C4 | !p!C4 | z4 | !pp!C4 |]`,
  },
  {
    id: 'the-wheel',
    title: 'The wheel',
    group: 'Dances',
    // a round dance for one hurdy-gurdy: the drones on D under it from the first note to the last, and the accents
    // thrown with the wrist, so that the loose bridge buzzes the beat
    credit: 'written for this project: hurdy-gurdy with its own drones and buzzing bridge, a daire from the second time',
    abc: `X:42
T:The wheel
C:written for this project (CC0)
M:2/4
L:1/8
Q:1/4=108
%play room 0.25
%play live 0.4
K:Ddor
V:1 name="Hurdy-gurdy" clef=treble
%%MIDI program 110
V:2 name="Daire" clef=treble
%%MIDI program 117
[V:1] !p!d4- | d4 | !mf!d2 ef | g2 fe | f2 ed | e2 cA | d2 ef | g2 fe | fe dc | d4 |
[V:2] z4 | z4 | z4 | z4 | z4 | z4 | z4 | z4 | z4 | z4 |
[V:1] !ff!d2 !mf!ef | !ff!g2 !mf!fe | !ff!f2 !mf!ed | !ff!e2 !mf!cA | !ff!d!mf!d !ff!e!mf!f | !ff!g!mf!g !ff!f!mf!e | !ff!f!mf!e !ff!d!mf!c | !ff!d4 |
[V:2] !mp!C2 cc | C2 cc | C2 cc | C2 cc | C2 cc | C2 cc | C2 cc | C2 c^c |
[V:1] !ff!a2 !mf!ag | !ff!f2 !mf!ga | !ff!g2 !mf!gf | !ff!e2 !mf!fg | !ff!a!mf!a !ff!a!mf!g | !ff!f!mf!g !ff!a!mf!b | !ff!c'!mf!b !ff!a!mf!g | !ff!a4 |
[V:2] !mf!C2 cc | Cc cc | C2 cc | Cc cc | C2 cc | Cc cc | C2 cc | C2 c^c |
[V:1] !fff!a!f!a !fff!a!f!g | !fff!f!f!g !fff!a!f!f | !fff!g!f!g !fff!f!f!e | !fff!f!f!e !fff!d!f!c | !fff!d!f!e !fff!f!f!e | !fff!d!f!c !fff!A!f!c | !fff!d4- | !p!d4 |]
[V:2] !f!Cc cc | Cc cc | Cc cc | Cc cc | Cc cc | Cc cc | C2 z2 | z4 |]`,
  },
  {
    id: 'island-syrtos',
    title: 'Island syrtos',
    group: 'Dances',
    // a syrtos in the manner of Crete: a lyra over a plucked ostinato, 2/4 counted 3+3+2, the tune turning round one note
    // and stepping up at the second part
    credit: 'written for this project in the manner of a syrtos; Cretan lyra, tambura and daire',
    abc: `X:43
T:Island syrtos
C:written for this project (CC0)
M:2/4
L:1/16
Q:1/4=116
%play room 0.14
%play graces 28
%play live 0.45
K:Aphr
V:1 name="Lyra" clef=treble
%play tuning Bb+15
%%MIDI program 110
V:2 name="Tambura" clef=bass
%%MIDI program 105
V:3 name="Daire" clef=treble
%%MIDI program 117
[V:1] z8 | z8 |: !mf!{B}A2AB {d}c2BA | {c}BcBA G2AB | c2{d}cB {c}B2AG | {B}A2AG A4 | {f}e2ed {d}cdcB | {d}c2cB {c}BABc | {e}dcBA {A}GABc | {B}A2AB A4 :|
[V:2] !mf!A,2A,E A,2E,2 | A,2A,E A,2E,2 |: A,2A,E A,2E,2 | G,2G,D G,2D,2 | F,2F,C F,2C2 | A,2A,E A,2E,2 | A,2A,E A,2E,2 | F,2F,C F,2C2 | G,2G,D G,2D,2 | A,2A,E A,2E,2 :|
[V:3] z8 | !mp!C3c c2c2 |: C3c c2c2 | C3c c2c2 | C3c c2c2 | C3c c2^c2 | C3c c2c2 | C3c c2c2 | C3c c2c2 | C3c c2^c2 :|
[V:1] |: !f!e2{f}ef {a}g2fe | {g}fgfe d2ef | {f}e2ed {d}cBcd | {f}e4 e2z2 | {a}gfed {e}dcBA | {d}cdcB A2Bc | {e}dcBA {A}G2Bc | {B}A2AB !fermata!A4 :|
[V:2] |: A,2A,E A,2E,2 | D,2D,A, D,2A,2 | A,2A,E A,2E,2 | A,2A,E A,2E,2 | G,2G,D G,2D,2 | F,2F,C F,2C2 | G,2G,D G,2D,2 | A,2A,E A,4 :|
[V:3] |: !mf!C3c c2c2 | C3c c2c2 | C3c c2c2 | C3c c2^c2 | C3c c2c2 | C3c c2c2 | C3c c2c2 | C3c C4 :|`,
  },
  {
    id: 'black-sea-horon',
    title: 'Black Sea horon',
    group: 'Dances',
    // a horon in the manner of the eastern Black Sea: a quick seven (2+2+3), the kemenche's two upper strings stopped by
    // one finger so that the whole tune runs in parallel fourths, and a drum
    credit: 'written for this project in the manner of a horon; Black Sea kemenche in parallel fourths, and a tapan for the davul',
    abc: `X:44
T:Black Sea horon
C:written for this project (CC0)
M:2+2+3/16
L:1/16
Q:1/16=520
%play room 0.1
%play live 0.35
K:Ador
V:1 name="Kemenche" clef=treble
%play velocity 100
%%MIDI program 110
V:2 name="Tapan" clef=perc
%%MIDI program 116
[V:1] |: [EA]2[EA]2[FB][EA][DG] | [EA]2[Gc]2[FB][EA][DG] | [FB]2[FB]2[Gc][FB][EA] | [FB][Gc][FB][EA][DG]2[EA] | [Ad]2[Ad]2[Gc][FB][EA] | [Gc]2[FB]2[EA][DG][EA] | [FB][Gc][FB][EA][DG][EA][FB] | [EA]2[EA]2[EA]3 :|
[V:2] |: !mf!C2c2C2c | C2c2C2c | C2c2C2c | C2c2C2c | C2c2C2c | C2c2C2c | C2c2C2c | C2c2C3 :|
[V:1] |: [Be]2[Be]2[Ad][Gc][FB] | [Ad]2[Ad]2[Gc][FB][EA] | [Gc][Ad][Gc][FB][EA][FB][Gc] | [FB]2[FB]2[FB]3 | [Be][Be][Ad][Gc][Ad]2[Gc] | [FB][Gc][FB][EA][DG]2[EA] | [Gc][FB][EA][DG][EA][FB][DG] | [EA]2[EA]2[EA]3 :|
[V:2] |: !f!C2c2C2c | C2c2Ccc | C2c2C2c | C2c2C3 | C2c2C2c | C2c2Ccc | C2c2C2c | C2c2C3 :|`,
  },
  {
    id: 'gusle-verse',
    title: 'Verse with gusle',
    group: 'Laments and night',
    // how a teller of long songs begins: the one string of horsehair, five notes, no metre
    credit: 'written for this project in the manner of a guslar’s opening; gusle alone',
    abc: `X:45
T:Verse with gusle
C:written for this project (CC0)
M:none
L:1/8
Q:1/4=66
%play room 0.1
%play live 0.8
K:Fmin
V:1 name="Gusle" clef=bass
%play tuning Ab-25 Bb-15
[V:1] !mf!!fermata!F,6 | {G,}F,2 G,A, {B,}A,G, F,2 | {A,}G,2 F,G, !fermata!F,4 | {B,}A,2 A,B, {C}B,A, G,2 | {A,}G,F, G,A, G,2 F,2 | !fermata!F,6 |
[V:1] !f!{C}B,2 B,C {C}B,A, G,A, | {C}B,A, {B,}A,G, {A,}G,F, G,2 | A,B, A,G, {A,}G,F, F,G, | {G,}F,2 F,2 !fermata!F,4 | !p!{A,}G,A, G,F, G,2 F,2 | !fermata!F,8 |]`,
  },
  {
    id: 'wheel-and-bow',
    title: 'The wheel and the bow',
    group: 'Celebration',
    // the new strings together: a nyckelharpa's tune, a gadulka and a lyra answering under it, the hurdy-gurdy's wheel as
    // the ground and then as a second voice, a tapan far back
    credit: 'written for this project: nyckelharpa, hurdy-gurdy, gadulka, Cretan lyra and tapan',
    abc: `X:46
T:The wheel and the bow
C:written for this project (CC0)
M:3/4
L:1/8
Q:1/4=84
%play room 0.5
%play live 0.45
%play scene cinema
K:Ddor
V:1 name="Nyckelharpa" clef=treble
%%MIDI program 110
V:2 name="Hurdy-gurdy" clef=treble
%%MIDI program 109
V:3 name="Gadulka" clef=treble
%%MIDI program 110
V:4 name="Lyra" clef=treble
%%MIDI program 40
V:5 name="Tapan" clef=perc
%%MIDI program 116
[V:1] z6 | z6 | !mf!d3 e f2 | e2 d2 c2 | d2 A2 G2 | A6 | d3 e f2 | g2 f2 e2 | f2 e2 c2 | d6 |
[V:2] !p!d6- | d6- | d6- | d6 | A6- | A6 | d6- | d6 | c6 | d6 |
[V:3] z6 | z6 | z6 | z6 | !mp!A6 | F4 G2 | A6 | B6 | A4 G2 | A6 |
[V:4] z6 | z6 | z6 | z6 | z6 | z6 | !mp!A6 | G6 | F4 E2 | D6 |
[V:5] z6 | z6 | !p!C6 | C6 | C6 | C4 c2 | C6 | C6 | C6 | C4 c2 |
[V:1] !f!a3 g f2 | g2 f2 e2 | f2 e2 d2 | e4 c2 | d3 e f2 | e2 d2 c2 | A2 c2 e2 | d6 |
[V:2] !mf!f3 e d2 | e2 d2 c2 | d2 c2 A2 | c4 G2 | A3 c d2 | c2 A2 G2 | A6 | !f!d2 d2 d2 |
[V:3] !mf!d6 | c6 | A6 | G6 | F4 A2 | G4 E2 | A2 A2 G2 | A6 |
[V:4] !mf!A6 | G6 | F6 | E4 G2 | D4 F2 | E4 C2 | C2 E2 C2 | D6 |
[V:5] !mf!C4 c2 | C4 c2 | C4 c2 | C4 cc | C4 c2 | C4 c2 | C4 c2 | C2 c2 cc |
[V:1] !f!a2 b2 c'2 | b2 a2 g2 | a2 g2 f2 | g4 e2 | f2 e2 d2 | e2 d2 c2 | d6- | !p!!fermata!d6 |]
[V:2] !ff!f!mf!f !ff!g!mf!g !ff!a!mf!a | !ff!g!mf!g !ff!f!mf!f !ff!e!mf!e | !ff!f!mf!f !ff!e!mf!e !ff!d!mf!d | !ff!e!mf!e !ff!c!mf!c !ff!c!mf!c | !ff!d!mf!d !ff!c!mf!c !ff!A!mf!A | !ff!c!mf!c !ff!A!mf!A !ff!G!mf!G | !ff!A!mf!A !ff!d!mf!d !ff!d!mf!d | !p!!fermata!d6 |]
[V:3] !f!d6 | d4 B2 | c4 A2 | B4 G2 | A4 F2 | G4 E2 | A6- | !p!!fermata!A6 |]
[V:4] !f!F4 A2 | G4 D2 | F4 D2 | E4 C2 | D4 D2 | C4 C2 | D6- | !p!!fermata!D6 |]
[V:5] !f!C2 c2 cc | C2 c2 cc | C2 c2 cc | C2 c2 cc | C2 c2 cc | C2 c2 cc | !mp!C6 | z6 |]`,
  },
  {
    id: 'scat-horo',
    title: 'Scat horo',
    group: 'Voice studies',
    // A study: the voices as the dance band, no instruments. A ruchenitsa’s 7/8 on scat syllables (ди-ри да-на),
    // crisper diction (`%play cc 90 90`); a low part sings the tapan (дум та-ка), and over a break of it alone the two
    // others cry out with the yelp. Written for this project (CC0); General MIDI plays Choir Aahs.
    credit: 'written for this project in a ruchenitsa’s 7/8: scat syllables, a sung drum and the yelp, voices only',
    abc: `X:26
T:Scat horo
C:written for this project (CC0)
M:2+2+3/8
L:1/8
Q:1/8=360
%play room 0.15
%play live 0.4
%play accent 10
K:Ddor
V:1 name="Choir (lead)" clef=treble
%play tuning E-12 B-10
%play cc 84 10
%play cc 90 90
%%MIDI program 52
V:2 name="Choir (second)" clef=treble
%play tuning E-12 B-10
%play cc 82 42
%play cc 84 5
%play cc 90 90
%%MIDI program 52
V:3 name="Choir (drum)" clef=bass
%play cc 82 85
%play cc 84 0
%play cc 90 110
%play cc 74 90
%%MIDI program 52
V:4 name="Choir (ison)" clef=bass
%play cc 82 85
%play cc 79 50
%play velocity 66
%%MIDI program 52
[V:1] |: !f!A A G F E D2 | E F G A G3 | A c B A G F2 | E F E D D3 | d c B A B c2 | d c B A B3 | A G F E F G2 | E D E F E3 :|
w: Да-ди-ри да-ди-да ди-ри ди-ри да ла-ди-ри ла-ди-ла ди-ри ди-ри да та-ка ди-ри та-ка ди-ри ди-ри да да-ди-ри да-ди-да ди-ри ди-ри ой
w: На-ни-на ни-на-ни на-ни на-ни на ла-ли-ла ли-ла-ли на-ни на-ни на та-ти-та ти-та-ти на-ни на-ни на на-ни-на ни-на-ни на-ни на-ни ой
[V:2] |: !f!G G F E D C2 | D E F G F3 | G B A G F E2 | D E D C C3 | c B A G A B2 | c B A G A3 | G F E D E F2 | D C D E D3 :|
w: Да-ди-ри да-ди-да ди-ри ди-ри да ла-ди-ри ла-ди-ла ди-ри ди-ри да та-ка ди-ри та-ка ди-ри ди-ри да да-ди-ри да-ди-да ди-ри ди-ри ой
w: На-ни-на ни-на-ни на-ни на-ни на ла-ли-ла ли-ла-ли на-ни на-ни на та-ти-та ти-та-ти на-ни на-ни на на-ни-на ни-на-ни на-ни на-ни ой
[V:3] |: !f!D, z A, A, D,2 z | D, z A, z D, A, A, | D, z A, A, D,2 z | D, z A, z D, A, A, | D, z A, A, D,2 z | D, z A, z D, A, A, | D, z A, A, D,2 z | D,2 z2 D,2 z :|
w: Дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум дум.
w: Дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум дум.
[V:4] |: !mf!D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3 | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3 :|
% The drum voice alone with the ison, the two others crying out over it
[V:1] z7 | z7 | !f!!yelp=100!A7 | z7 | z7 | z7 | !yelp=110!c7 | z7 |
w: Хей! Хоп!
[V:2] z7 | z7 | z7 | !f!!yelp=100!G7 | z7 | z7 | z7 | !yelp=110!A7 |
w: Хей! Хей!
[V:3] !f!D, A, A, D, A, A, A, | D, z A, A, D,2 z | D, A, A, D, A, A, A, | D, z A, A, D,2 z | D, A, A, D, A, A, A, | D, z A, A, D,2 z | D, A, A, D, A, A, A, | D,2 z2 D,2 z |
w: Дум ту-ку дум ту-ку-ку, дум та-ка дум, дум ту-ку дум ту-ку-ку, дум та-ка дум, дум ту-ку дум ту-ку-ку, дум та-ка дум, дум ту-ку дум ту-ку-ку, дум дум.
[V:4] D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3 | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3 |
% The dance again
[V:1] |: !yelp=0!!f!A A G F E D2 | E F G A G3 | A c B A G F2 | E F E D D3 | d c B A B c2 | d c B A B3 | A G F E F G2 | E D E F E3 :|
w: Да-ди-ри да-ди-да ди-ри ди-ри да ла-ди-ри ла-ди-ла ди-ри ди-ри да та-ка ди-ри та-ка ди-ри ди-ри да да-ди-ри да-ди-да ди-ри ди-ри ой
w: На-ни-на ни-на-ни на-ни на-ни на ла-ли-ла ли-ла-ли на-ни на-ни на та-ти-та ти-та-ти на-ни на-ни на на-ни-на ни-на-ни на-ни на-ни ой
[V:2] |: !yelp=0!!f!G G F E D C2 | D E F G F3 | G B A G F E2 | D E D C C3 | c B A G A B2 | c B A G A3 | G F E D E F2 | D C D E D3 :|
w: Да-ди-ри да-ди-да ди-ри ди-ри да ла-ди-ри ла-ди-ла ди-ри ди-ри да та-ка ди-ри та-ка ди-ри ди-ри да да-ди-ри да-ди-да ди-ри ди-ри ой
w: На-ни-на ни-на-ни на-ни на-ни на ла-ли-ла ли-ла-ли на-ни на-ни на та-ти-та ти-та-ти на-ни на-ни на на-ни-на ни-на-ни на-ни на-ни ой
[V:3] |: !f!D, z A, A, D,2 z | D, z A, z D, A, A, | D, z A, A, D,2 z | D, z A, z D, A, A, | D, z A, A, D,2 z | D, z A, z D, A, A, | D, z A, A, D,2 z | D,2 z2 D,2 z :|
w: Дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум дум.
w: Дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум дум.
[V:4] |: !mf!D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3 | D,4- D,3- | D,4- D,3- | D,4- D,3- | D,4- D,3 :|
[V:1] !ff!d c B A G A2 | B A G F G3 | A G F E F G2 | E D E F !fermata!E3 |]
w: Ой ле-ле ле-ле ле, ле-ле ле-ле ле, ой ле-ле ле-ле ле, ле-ле ле-ле ой.
[V:2] !ff!c B A G F G2 | A G F E F3 | G F E D E F2 | D C D E !fermata!D3 |]
w: Ой ле-ле ле-ле ле, ле-ле ле-ле ле, ой ле-ле ле-ле ле, ле-ле ле-ле ой.
[V:3] !ff!D, z A, A, D,2 z | D, z A, z D, A, A, | D, z A, A, D,2 z | D,2 z2 !fermata!D,2 z |]
w: Дум та-ка дум, дум та дум та-ка, дум та-ка дум, дум дум.
[V:4] D,4- D,3- | D,4- D,3- | D,4- D,3- | !fermata!D,7 |]`,
  },
  {
    id: 'echo-canon',
    title: 'Echo canon',
    group: 'Voice studies',
    // A study: one tune in canon over a moving ison, a nightingale singing till dawn, the voices going in and out of
    // phase. Two bars apart, then one, then half a bar; then all three in unison, and in the middle of the line
    // everyone stops dead together, the ison too; then they spread again, a beat apart, then two bars, and meet on one
    // chord. A voice waiting for the next round holds its last note. (The tied notes are generated: one tune, its
    // entries moved.) Written for this project (CC0); General MIDI plays Choir Aahs.
    credit: 'words and music written for this project: a canon that closes to unison, stops dead and spreads again',
    abc: `X:27
T:Echo canon
C:words and music written for this project (CC0)
M:4/4
L:1/8
Q:1/4=66
%play room 0.55
%play live 0.35
K:Ddor
V:1 name="Choir (first)" clef=treble
%play tuning E-12
%%MIDI program 52
V:2 name="Choir (second)" clef=treble
%play tuning E-12
%play cc 82 42
%%MIDI program 52
V:3 name="Choir (low)" clef=bass
%play cc 82 42
%%MIDI program 52
V:4 name="Choir (ison)" clef=bass
%play cc 82 85
%play velocity 66
%%MIDI program 52
[V:1] !mf!D2 E2 F2 G2 | A4 G2 F2 | E2 F2 G2 E2 | D8 |
w: Ой, сла-вей пе-е на зе-ле-на-та го-ра,
[V:2] z8 | z8 | !mf!D2 E2 F2 G2 | A4 G2 F2 |
w: Ой, сла-вей пе-е на зе-
[V:3] z8 | z8 | z8 | z8 |
[V:4] !vowel=o>!!p!D,8- | D,8- | D,8- | D,8- |
[V:1] A2 c2 B2 A2 | G4 F2 E2 | F2 E2 D2 E2 | D8- |
w: пе-е, пе-е, ле, ця-ла нощ до зо-ра-та.
[V:2] E2 F2 G2 E2 | D8 | A2 c2 B2 A2 | G4 F2 E2 |
w: ле-на-та го-ра, пе-е, пе-е, ле, ця-ла
[V:3] !mf!D,2 E,2 F,2 G,2 | A,4 G,2 F,2 | E,2 F,2 G,2 E,2 | D,8 |
w: Ой, сла-вей пе-е на зе-ле-на-та го-ра,
[V:4] D,8- | D,8- | D,8- | D,8- |
[V:1] D8- | D8- | D8- | D8 |
w: _ _ _ _
[V:2] F2 E2 D2 E2 | D8- | D8- | D8- |
w: нощ до зо-ра-та. _ _
[V:3] A,2 C2 B,2 A,2 | G,4 F,2 E,2 | F,2 E,2 D,2 E,2 | D,8- |
w: пе-е, пе-е, ле, ця-ла нощ до зо-ра-та.
[V:4] !vowel=a>!D,8- | D,8- | D,8- | D,8- |
[V:1] !mf!D2 E2 F2 G2 | A4 G2 F2 | E2 F2 G2 E2 | D8 |
w: Ой ле-ле, сла-вей ти-хо пе-е на ме-сец,
[V:2] D8 | !mf!D2 E2 F2 G2 | A4 G2 F2 | E2 F2 G2 E2 |
w: _ Ой ле-ле, сла-вей ти-хо пе-е на ме-
[V:3] D,8- | D,8 | !mf!D,2 E,2 F,2 G,2 | A,4 G,2 F,2 |
w: _ _ Ой ле-ле, сла-вей ти-хо
[V:4] D,8- | D,8- | D,8- | D,8- |
[V:1] A2 c2 B2 A2 | G4 F2 E2 | F2 E2 D2 E2 | D8- |
w: пе-е, пе-е, ле, ця-ла нощ до зо-ра-та.
[V:2] D8 | A2 c2 B2 A2 | G4 F2 E2 | F2 E2 D2 E2 |
w: сец, пе-е, пе-е, ле, ця-ла нощ до зо-ра-
[V:3] E,2 F,2 G,2 E,2 | D,8 | A,2 C2 B,2 A,2 | G,4 F,2 E,2 |
w: пе-е на ме-сец, пе-е, пе-е, ле, ця-ла
[V:4] !vowel=u>!D,8- | D,8- | D,8- | D,8- |
[V:1] D8 | !f!D2 E2 F2 G2 | A4 G2 F2 | E2 F2 G2 E2 |
w: _ Ой, сла-вей пе-е на зе-ле-на-та го-
[V:2] D8- | D4 !f!D2 E2 | F2 G2 A4 | G2 F2 E2 F2 |
w: та. _ Ой, сла-вей пе-е на зе-ле-на-
[V:3] F,2 E,2 D,2 E,2 | D,8 | !f!D,2 E,2 F,2 G,2 | A,4 G,2 F,2 |
w: нощ до зо-ра-та. Ой, сла-вей пе-е на зе-
[V:4] D,8- | D,8- | D,8- | D,8- |
[V:1] D8 | A2 c2 B2 A2 | G4 F2 E2 | F2 E2 D2 E2 |
w: ра, пе-е, пе-е, ле, ця-ла нощ до зо-ра-
[V:2] G2 E2 D4- | D4 A2 c2 | B2 A2 G4 | F2 E2 F2 E2 |
w: та го-ра, _ пе-е, пе-е, ле, ця-ла нощ до
[V:3] E,2 F,2 G,2 E,2 | D,8 | A,2 C2 B,2 A,2 | G,4 F,2 E,2 |
w: ле-на-та го-ра, пе-е, пе-е, ле, ця-ла
[V:4] !vowel=o>!D,8- | D,8- | D,8- | D,8- |
[V:1] D8- | D8- | D8 | !f!D2 E2 F2 G2 |
w: та. _ _ Ой ле-ле, сла-
[V:2] D2 E2 D4- | D8- | D8 | !f!D2 E2 F2 G2 |
w: зо-ра-та. _ _ Ой ле-ле, сла-
[V:3] F,2 E,2 D,2 E,2 | D,8- | D,8 | !f!D,2 E,2 F,2 G,2 |
w: нощ до зо-ра-та. _ Ой ле-ле, сла-
[V:4] D,8- | D,8- | D,8- | D,8- |
[V:1] A4 G2 F2 | E2 F2 G2 E2 | D4 z4 | z8 |
w: вей ти-хо пе-е на ме-сец,
[V:2] A4 G2 F2 | E2 F2 G2 E2 | D4 z4 | z8 |
w: вей ти-хо пе-е на ме-сец,
[V:3] A,4 G,2 F,2 | E,2 F,2 G,2 E,2 | D,4 z4 | z8 |
w: вей ти-хо пе-е на ме-сец,
[V:4] D,8- | D,8- | D,4 z4 | z8 |
[V:1] !mp!D2 E2 F2 G2 | A4 G2 F2 | E2 F2 G2 E2 | D8 |
w: Ой, сла-вей пе-е на зе-ле-на-та го-ра,
[V:2] z2 !mp!D2 E2 F2 | G2 A4 G2 | F2 E2 F2 G2 | E2 D6- |
w: Ой, сла-вей пе-е на зе-ле-на-та го-ра,
[V:3] z4 !mp!D,2 E,2 | F,2 G,2 A,4 | G,2 F,2 E,2 F,2 | G,2 E,2 D,4- |
w: Ой, сла-вей пе-е на зе-ле-на-та го-ра,
[V:4] !vowel=a>!!p!D,8- | D,8- | D,8- | D,8- |
[V:1] A2 c2 B2 A2 | G4 F2 E2 | F2 E2 D2 E2 | D8- |
w: пе-е, пе-е, ле, ця-ла нощ до зо-ра-та.
[V:2] D2 A2 c2 B2 | A2 G4 F2 | E2 F2 E2 D2 | E2 D6- |
w: _ пе-е, пе-е, ле, ця-ла нощ до зо-ра-та.
[V:3] D,4 A,2 C2 | B,2 A,2 G,4 | F,2 E,2 F,2 E,2 | D,2 E,2 D,4- |
w: _ пе-е, пе-е, ле, ця-ла нощ до зо-ра-та.
[V:4] D,8- | D,8- | D,8- | D,8- |
[V:1] D8 | !mf!D2 E2 F2 G2 | A4 G2 F2 | E2 F2 G2 E2 |
w: _ Ой ле, зо-ра-та и-зле-зе над го-ра-
[V:2] D8- | D8 | !mf!D2 E2 F2 G2 | A4 G2 F2 |
w: _ _ Ой ле, зо-ра-та и-зле-
[V:3] D,8- | D,8- | D,8 | !mf!D,2 E,2 F,2 G,2 |
w: _ _ _ Ой ле, зо-ра-
[V:4] !vowel=o>!D,8- | D,8- | D,8- | D,8- |
[V:1] D8 | A2 c2 B2 A2 | G4 F2 E2 | F2 E2 D2 E2 |
w: та, сла-вей-че-то за-мъл-ча, ле-ле, ой ле-
[V:2] E2 F2 G2 E2 | D8 | A2 c2 B2 A2 | G4 F2 E2 |
w: зе над го-ра-та, сла-вей-че-то за-мъл-ча,
[V:3] A,4 G,2 F,2 | E,2 F,2 G,2 E,2 | D,8 | A,2 C2 B,2 A,2 |
w: та и-зле-зе над го-ра-та, сла-вей-че-то
[V:4] D,8- | D,8- | D,8- | D,8- |
[V:1] D8- | D8- | D8- | D8 |
w: ле. _ _ _
[V:2] F2 E2 D2 E2 | D8- | D8- | D8 |
w: ле-ле, ой ле-ле. _ _
[V:3] G,4 F,2 E,2 | F,2 E,2 D,2 E,2 | D,8- | D,8 |
w: за-мъл-ча, ле-ле, ой ле-ле. _
[V:4] !vowel=u>!D,8- | D,8- | D,8- | D,8- |
[V:1] !p!A8 | !fermata!D8 |]
w: ой ле.
[V:2] !p!F8 | !fermata!E8 |]
w: ой ле.
[V:3] !p!D,8 | !fermata!D,8 |]
w: ой ле.
[V:4] !vowel=u!D,8- | !fermata!D,8 |]`,
  },
  {
    id: 'valley-calls',
    title: 'Calls across the valley',
    group: 'Voice studies',
    // A study: three singers far apart calling across a valley that hums. Each call slides as it is held
    // (`!slide=0>500!`, cents) while its vowel is drawn from е to и (`!vowel=e>i!`) and ends thrown up and cut (the
    // izvik, `!yelp=…!`); a fall on оу, laughter on ле-ле, a girl’s whoops (и-ху), and at the end all three sliding up
    // at once. Written for this project (CC0); General MIDI plays Choir Aahs.
    credit: 'words and music written for this project: sliding calls, cries and whoops with the izvik, over a hummed valley',
    abc: `X:28
T:Calls across the valley
C:words and music written for this project (CC0)
M:4/4
L:1/8
Q:1/4=66
%play room 0.95
%play live 0.4
K:Ddor
V:1 name="Choir (one hill)" clef=treble
%play tuning B-10
%play cc 84 90
%play cc 74 120
%%MIDI program 52
V:2 name="Choir (the other)" clef=treble
%play tuning E-15
%play cc 84 90
%play cc 74 110
%%MIDI program 52
V:3 name="Choir (a girl, higher)" clef=treble
%play cc 84 60
%play cc 74 127
%%MIDI program 52
V:4 name="Choir (the valley)" clef=bass
%play cc 82 85
%play cc 90 0
%play velocity 60
%%MIDI program 52
[V:1] !f!!vowel=e>i!!slide=0>500!!yelp=110!c8 | z8 | z8 | z8 | !slide=0!!yelp=0!!mf!A2 B2 c2 d2 | !vowel=a>i!!slide=0>700!!yelp=120!e8 | z8 | z8 |
w: Ей, мо-ме ху-ба-ва!
[V:1] !slide=0!!yelp=0!!f!d c B A G A B c | !vowel=o>u!!slide=0>-700!A8 | z8 | z8 | !slide=0!!yelp=110!A4 z4 | z4 c4 | z8 | z8 |
w: Ле-ле-ле-ле-ле-ле-ле-ле, Оу! Хей! Хоп!
[V:1] !yelp=0!!vowel=e>i!!slide=0>400!d8 | !slide=0!c2 B2 !yelp=100!A4 | !yelp=0!!vowel=e>i!!slide=0>500!c8 | z8 | !ff!!vowel=e>i!!slide=0>700!!yelp=127!A8 | z8 | z8 | z8 |]
w: Ей, ле-ле-ле! Ей! Ееей!
[V:2] z8 | z8 | !f!!vowel=e>i!!slide=0>500!!yelp=110!G8 | !slide=0!!yelp=0!!mf!E2 F2 G2 A2 | !vowel=a>i!!slide=0>700!!yelp=120!B8 | z8 | !slide=0!!yelp=0!!f!A G F E D E F G | !vowel=o>u!!slide=0>-700!E8 |
w: Ей, мом-че ху-ба-ви! Ле-ле-ле-ле-ле-ле-ле-ле, Оу!
[V:2] z8 | z8 | !slide=0!!yelp=110!G4 z4 | z4 B4 | z8 | z8 | !yelp=0!!vowel=e>i!!slide=0>400!A8 | !slide=0!G2 F2 !yelp=100!E4 |
w: Хей! Хоп! Ей, ле-ле-ле!
[V:2] z8 | !yelp=0!!vowel=e>i!!slide=0>500!G8 | z8 | z8 | !ff!!vowel=e>i!!slide=0>700!!yelp=127!E8 | z8 | z8 | z8 |]
w: Ей! Ееей!
[V:3] z8 | z8 | z8 | z8 | z8 | z8 | z8 | z8 |
[V:3] z4 !f!e2 !yelp=120!g2 | z8 | z8 | z4 !yelp=0!e2 !yelp=120!g2 | z8 | z8 | z8 | z8 |
w: И-ху! И-ху!
[V:3] !slide=0>300!!yelp=127!a8 | z8 | z4 !slide=0!!yelp=0!e2 !yelp=120!g2 | z8 | !ff!!slide=0>700!!yelp=127!e8 | z8 | z8 | z8 |]
w: Иии! И-ху! Иии!
[V:4] !pp!D,8 | D,8 | D,8 | D,8 | C,8 | D,8 | D,8 | D,8 |
w: ммм ммм ммм ммм ммм ммм ммм ммм
[V:4] D,8 | D,8 | C,8 | D,8 | D,8 | D,8 | C,8 | D,8 |
w: ммм ммм ммм ммм ммм ммм ммм ммм
[V:4] D,8 | D,8 | D,8 | C,8 | !p!D,8 | !dynamic=50>80!D,8 | D,8 | !dynamic=80>40!!fermata!D,8 |]
w: ммм ммм ммм ммм ммм а а а`,
  },
  {
    id: 'voices-drums',
    title: 'Voices and drums',
    group: 'Voices and the band',
    // Two voices a second apart over an ison, with the tapan and the tarabuka, in a daychovo’s 9/8 (2+2+2+3): two
    // verses, a break for the drums alone with the voices crying out over it, the verses again louder. The tarabuka’s
    // notes are its strokes (C doum, c tek, ^c ka, d slap, D mute, e snap); the tapan’s C is the kukuda, c the
    // prachka. Written for this project (CC0).
    credit: 'words and music written for this project in a daychovo’s 9/8: two voices, an ison, tapan and tarabuka',
    abc: `X:29
T:Voices and drums
C:words and music written for this project (CC0)
M:2+2+2+3/8
L:1/8
Q:1/8=380
%play room 0.12
%play live 0.4
%play accent 10
K:Ddor
V:1 name="Choir (lead)" clef=treble
%play tuning E-12 B-10
%play cc 84 10
%play cc 74 115
%%MIDI program 52
V:2 name="Choir (second)" clef=treble
%play tuning E-12 B-10
%play cc 82 42
%play cc 84 5
%play cc 74 105
%%MIDI program 52
V:3 name="Choir (ison)" clef=bass
%play cc 82 85
%play cc 79 50
%play velocity 66
%%MIDI program 52
V:4 name="Tapan" clef=treble
%%MIDI program 116
V:5 name="Tarabuka" clef=treble
%%MIDI program 117
% The drums alone
[V:1] z6 z3 | z6 z3 |
[V:2] z6 z3 | z6 z3 |
[V:3] z6 z3 | z6 z3 |
[V:4] !f!C2 c C c c C c c | C2 c C c c C c c |
[V:5] !mf!C c ^c c C c ^c C2 | C c ^c c C c ^c C2 |
% Two verses, the voices a second apart
[V:1] |: !f!A2 A G F G A3 | B2 A G A2 G3 | A2 c B A G F3 | G F E F E2 D3 | d2 c B c d A3 | B A G A B2 G3 | A G F G F E2 D2 | E2 D2 D2 D3 :|
w: Хай-де, мо-ми, хо-ро, ра-но да иг-рат, тъ-пан би-е, ле-ле, та-ра-бу-ка пе-е. Ей, мом-че-та, ле-ле, хай-де да иг-ра-ем до зо-ри-ца бя-ла, ой ле-ле, ле-ле.
w: Сла-вей пе-е, ле-ле, ме-сец си гре-е, хо-ро-то се ви-е ка-то ре-ка бър-за. Ей, мо-ми-че, ле-ле, да-ли ще ме ча-каш до зо-ри-ца бя-ла, ой ле-ле, ле-ле.
[V:2] |: !f!G2 G F E F G3 | A2 G F G2 F3 | G2 B A G F E3 | F E D E D2 C3 | c2 B A B c G3 | A G F G A2 F3 | G F E F E D2 C2 | D2 C2 C2 D3 :|
w: Хай-де, мо-ми, хо-ро, ра-но да иг-рат, тъ-пан би-е, ле-ле, та-ра-бу-ка пе-е. Ей, мом-че-та, ле-ле, хай-де да иг-ра-ем до зо-ри-ца бя-ла, ой ле-ле, ле-ле.
w: Сла-вей пе-е, ле-ле, ме-сец си гре-е, хо-ро-то се ви-е ка-то ре-ка бър-за. Ей, мо-ми-че, ле-ле, да-ли ще ме ча-каш до зо-ри-ца бя-ла, ой ле-ле, ле-ле.
[V:3] |: !mf!D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3 | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3 :|
[V:4] |: C2 c C c c C c c | C2 c C c c C c c | C2 c C c c C c c | C2 c C c c C2 c | C2 c C c c C c c | C2 c C c c C c c | C2 c C c c C c c | C2 C2 c c C3 :|
[V:5] |: C c ^c c C c ^c C2 | C c ^c c C c ^c C2 | C c ^c c C c ^c C2 | C2 C2 d D e3 | C c ^c c C c ^c C2 | C c ^c c C c ^c C2 | C c ^c c C c ^c C2 | C2 C2 d D e3 :|
% The drums break; the voices cry out over them
[V:1] z6 z3 | z6 !yelp=110!A3 | z6 z3 | z6 !yelp=120!c3 |
w: Хоп! Хей!
[V:2] z6 z3 | z6 z3 | z6 z3 | z6 !yelp=120!A3 |
w: Хей!
[V:3] z6 z3 | z6 z3 | z6 z3 | z6 z3 |
[V:4] !ff!C2 c2 C2 c c c | C2 c2 C2 c c c | C2 c2 C2 c c c | C2 C2 C2 C3 |
[V:5] !f!C ^c c ^c C ^c c ^c d | C ^c c ^c C ^c c ^c d | C ^c c ^c C ^c c ^c d | C2 C2 d D e3 |
% The verses again, louder, and the end
[V:1] |: !yelp=0!!ff!A2 A G F G A3 | B2 A G A2 G3 | A2 c B A G F3 | G F E F E2 D3 | d2 c B c d A3 | B A G A B2 G3 | A G F G F E2 D2 | E2 D2 D2 D3 :|
w: Хай-де, мо-ми, хо-ро, ра-но да иг-рат, тъ-пан би-е, ле-ле, та-ра-бу-ка пе-е. Ей, мом-че-та, ле-ле, хай-де да иг-ра-ем до зо-ри-ца бя-ла, ой ле-ле, ле-ле.
w: Сла-вей пе-е, ле-ле, ме-сец си гре-е, хо-ро-то се ви-е ка-то ре-ка бър-за. Ей, мо-ми-че, ле-ле, да-ли ще ме ча-каш до зо-ри-ца бя-ла, ой ле-ле, ле-ле.
[V:2] |: !yelp=0!!ff!G2 G F E F G3 | A2 G F G2 F3 | G2 B A G F E3 | F E D E D2 C3 | c2 B A B c G3 | A G F G A2 F3 | G F E F E D2 C2 | D2 C2 C2 D3 :|
w: Хай-де, мо-ми, хо-ро, ра-но да иг-рат, тъ-пан би-е, ле-ле, та-ра-бу-ка пе-е. Ей, мом-че-та, ле-ле, хай-де да иг-ра-ем до зо-ри-ца бя-ла, ой ле-ле, ле-ле.
w: Сла-вей пе-е, ле-ле, ме-сец си гре-е, хо-ро-то се ви-е ка-то ре-ка бър-за. Ей, мо-ми-че, ле-ле, да-ли ще ме ча-каш до зо-ри-ца бя-ла, ой ле-ле, ле-ле.
[V:3] |: !f!D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3 | D,6- D,3- | D,6- D,3- | D,6- D,3- | D,6- D,3 :|
[V:4] |: C2 c C c c C c c | C2 c C c c C c c | C2 c C c c C c c | C2 c C c c C2 c | C2 c C c c C c c | C2 c C c c C c c | C2 c C c c C c c | C2 C2 c c C3 :|
[V:5] |: C c ^c c C c ^c C2 | C c ^c c C c ^c C2 | C c ^c c C c ^c C2 | C2 C2 d D e3 | C c ^c c C c ^c C2 | C c ^c c C c ^c C2 | C c ^c c C c ^c C2 | C2 C2 d D e3 :|
[V:1] !yelp=120!d6 z3 |]
w: Хей!
[V:2] !yelp=120!c6 z3 |]
w: Хей!
[V:3] D,6 z3 |]
[V:4] !ff!C3 C3 C3 |]
[V:5] C3 C3 C3 |]`,
  },
  {
    id: 'voice-gaida',
    title: 'Voice and gaida',
    group: 'Voices and the band',
    // A dialog in a pravo horo’s 2/4: the gaida plays a line and a singer answers it while the gaida holds a note over
    // its drone; then both lines together, the gaida with its grace notes, the voice plain, the tapan under them. Both
    // are tuned alike (F and C high, B low), as a singer tunes to her gaida. Written for this project (CC0).
    credit: 'words and music written for this project: a singer answering a gaida, then both together, with tapan',
    abc: `X:30
T:Voice and gaida
C:words and music written for this project (CC0)
M:2/4
L:1/8
Q:1/4=104
%play room 0.15
%play graces 26
%play live 0.4
K:Ddor
V:1 name="Choir (singer)" clef=treble
%play tuning F+30 C+25 B-10
%play cc 84 40
%play cc 74 115
%%MIDI program 52
V:2 name="Gaida" clef=treble
%play tuning F+30 C+25 B-10
%play velocity 96
%%MIDI program 109
V:3 name="Tapan" clef=treble
%%MIDI program 116
% The gaida alone
[V:1] z4 | z4 | z4 | z4 | z4 | z4 | z4 | z4 |
[V:2] !f!{e}d {d}c {c}B {B}A | {c}B {B}A {A}G {G}F | {A}G {G}A {c}B {A}G | {B}A4 | {f}e {e}d {d}c {c}B | {d}c {c}B {B}A {A}G | {B}A {A}G {G}F {F}E | {E}D4 |
[V:3] !mf!C c C c | C c C c | C c C c | C c c c | C c C c | C c C c | C c C c | C c C2 |
% She answers each line; the gaida holds a note over its drone while she sings
[V:1] |: z4 | z4 | z4 | z4 | !mf!d c B A | B A G F | G A B G | A4 | z4 | z4 | z4 | z4 | e d c B | c B A G | A G F E | D4 :|
w: Ой, Ра-до, Ра-до-ле, хай-де, хай-де на хо-ро. Ой, Ра-до, Ра-до-ле, ти-ха, ти-ха ве-чер е.
w: Ой, Ра-до, Ра-до-ле, ча-кам те на хо-ро-то. Ой, Ра-до, Ра-до-ле, сви-ри, сви-ри гай-да-та.
[V:2] |: {e}d {d}c {c}B {B}A | {c}B {B}A {A}G {G}F | {A}G {G}A {c}B {A}G | {B}A4- | !mp!A4- | A4- | A4- | A4 | !f!{f}e {e}d {d}c {c}B | {d}c {c}B {B}A {A}G | {B}A {A}G {G}F {F}E | {E}D4- | !mp!D4- | D4- | D4- | D4 :|
[V:3] |: C c C c | C c C c | C c C c | C c c c | C c C c | C c C c | C c C c | C c c c | C c C c | C c C c | C c C c | C c c c | C c C c | C c C c | C c C c | C c C2 :|
% Together, both lines
[V:1] |: !f!d c B A | B A G F | G A B G | A4 | e d c B | c B A G | A G F E | D4 :|
w: Ой, Ра-до, Ра-до-ле, хай-де, хай-де на хо-ро. Ой, Ра-до, Ра-до-ле, ти-ха, ти-ха ве-чер е.
w: Ой, Ра-до, Ра-до-ле, ча-кам те на хо-ро-то. Ой, Ра-до, Ра-до-ле, сви-ри, сви-ри гай-да-та.
[V:2] |: !f!{e}d {d}c {c}B {B}A | {c}B {B}A {A}G {G}F | {A}G {G}A {c}B {A}G | {B}A4 | {f}e {e}d {d}c {c}B | {d}c {c}B {B}A {A}G | {B}A {A}G {G}F {F}E | {E}D4 :|
[V:3] |: !f!C c C c | C c C c | C c C c | C c c c | C c C c | C c C c | C c C c | C c C2 :|
[V:1] !yelp=110!A4 | !fermata!D4 |]
w: Ей, ой!
[V:2] {B}A4 | !fermata!D4 |]
[V:3] C c C c | !fermata!C4 |]`,
  },
  {
    id: 'accordion-voices',
    title: 'Accordion and voices',
    group: 'Voices and the band',
    // A slow song in D minor: a voice sings a line and the accordion answers it over its own bass and chords; the
    // accordion takes a verse alone; two voices return in thirds (a Macedonian and Serbian habit more than a Bulgarian
    // one: here to hear how it sits on the choir). Written for this project (CC0).
    credit: 'words and music written for this project: a slow song, a voice and the accordion answering, then two voices in thirds',
    abc: `X:31
T:Accordion and voices
C:words and music written for this project (CC0)
M:4/4
L:1/8
Q:1/4=72
%play room 0.4
%play live 0.35
K:Dmin
V:1 name="Choir (first)" clef=treble
%play cc 84 50
%%MIDI program 52
V:2 name="Choir (second)" clef=treble
%play cc 84 40
%%MIDI program 52
V:3 name="Accordion" clef=treble
%play cc 79 36
%play velocity 80
%%MIDI program 21
V:4 name="Accordion (bass)" clef=bass
%play cc 79 0
%play velocity 66
%%MIDI program 21
% A verse: she sings a line, the accordion answers it
[V:1] !mp!A4 G2 F2 | E2 F2 D4 | z8 | z8 | c4 B2 A2 | G2 F2 E4 | z8 | z8 |
w: Тъж-на ве-чер, ле-ле, мо-ма пе-е тъж-но,
[V:1] d4 c2 B2 | A2 G2 F4 | z8 | z8 | E2 F2 G2 A2 | ^C2 E2 D4 | z8 | z8 |
w: кой ще ме по-ми-ли ко-га-то си о-ти-да.
[V:2] z8 | z8 | z8 | z8 | z8 | z8 | z8 | z8 |
[V:2] z8 | z8 | z8 | z8 | z8 | z8 | z8 | z8 |
[V:3] z8 | z8 | !mf!d c B A G F E D | ^C D E F E2 D2 | z8 | z8 | e d ^c d e f e d | ^c2 e2 A4 |
[V:3] z8 | z8 | f e d c d c B A | G F E F E2 ^C2 | z8 | z8 | F E D ^C D E F G | A4 D4 |
[V:4] D,2 [A,DF]2 A,,2 [A,DF]2 | A,,2 [A,^CE]2 D,2 [A,DF]2 | D,2 [A,DF]2 A,,2 [A,DF]2 | A,,2 [A,^CE]2 D,2 [A,DF]2 | F,2 [A,CF]2 C,2 [A,CF]2 | G,,2 [G,B,D]2 A,,2 [A,^CE]2 | A,,2 [A,^CE]2 E,2 [A,^CE]2 | A,,2 [A,^CE]2 E,2 [A,^CE]2 |
[V:4] G,,2 [G,B,D]2 D,2 [G,B,D]2 | D,2 [A,DF]2 A,,2 [A,DF]2 | D,2 [A,DF]2 A,,2 [A,DF]2 | A,,2 [A,^CE]2 E,2 [A,^CE]2 | C,2 [G,CE]2 F,2 [A,CF]2 | A,,2 [A,^CE]2 D,2 [A,DF]2 | D,2 [A,DF]2 A,,2 [A,DF]2 | D,2 [A,DF]2 A,,2 [A,DF]2 |
% The accordion sings the verse alone
[V:1] z8 | z8 | z8 | z8 | z8 | z8 | z8 | z8 |
[V:2] z8 | z8 | z8 | z8 | z8 | z8 | z8 | z8 |
[V:3] !f!a4 {a}g2 f2 | e2 f2 d4 | c'4 {c'}b2 a2 | g2 f2 e4 | d'4 {d'}c'2 b2 | a2 g2 f4 | e2 f2 g2 a2 | ^c2 e2 d4 |
[V:4] D,2 [A,DF]2 A,,2 [A,DF]2 | A,,2 [A,^CE]2 D,2 [A,DF]2 | F,2 [A,CF]2 C,2 [A,CF]2 | G,,2 [G,B,D]2 A,,2 [A,^CE]2 | G,,2 [G,B,D]2 D,2 [G,B,D]2 | D,2 [A,DF]2 A,,2 [A,DF]2 | C,2 [G,CE]2 F,2 [A,CF]2 | A,,2 [A,^CE]2 D,2 [A,DF]2 |
% Two voices in thirds, the accordion answering
[V:1] !mf!A4 G2 F2 | E2 F2 D4 | z8 | z8 | c4 B2 A2 | G2 F2 E4 | z8 | z8 |
w: Слън-це за-лез-на-ло, мо-ма пе-е тъж-но,
[V:1] d4 c2 B2 | A2 G2 F4 | z8 | z8 | E2 F2 G2 A2 | ^C2 E2 D4 | z8 | z8 |
w: кой ли ще я чу-е ко-га-то си о-ти-де.
[V:2] !mf!F4 E2 D2 | C2 D2 A,4 | z8 | z8 | A4 G2 F2 | E2 D2 ^C4 | z8 | z8 |
w: Слън-це за-лез-на-ло, мо-ма пе-е тъж-но,
[V:2] B4 A2 G2 | F2 E2 D4 | z8 | z8 | ^C2 D2 E2 C2 | A,2 ^C2 A,4 | z8 | z8 |
w: кой ли ще я чу-е ко-га-то си о-ти-де.
[V:3] z8 | z8 | !mf!d c B A G F E D | ^C D E F E2 D2 | z8 | z8 | e d ^c d e f e d | ^c2 e2 A4 |
[V:3] z8 | z8 | f e d c d c B A | G F E F E2 ^C2 | z8 | z8 | F E D ^C D E F G | A4 D4 |
[V:4] D,2 [A,DF]2 A,,2 [A,DF]2 | A,,2 [A,^CE]2 D,2 [A,DF]2 | D,2 [A,DF]2 A,,2 [A,DF]2 | A,,2 [A,^CE]2 D,2 [A,DF]2 | F,2 [A,CF]2 C,2 [A,CF]2 | G,,2 [G,B,D]2 A,,2 [A,^CE]2 | A,,2 [A,^CE]2 E,2 [A,^CE]2 | A,,2 [A,^CE]2 E,2 [A,^CE]2 |
[V:4] G,,2 [G,B,D]2 D,2 [G,B,D]2 | D,2 [A,DF]2 A,,2 [A,DF]2 | D,2 [A,DF]2 A,,2 [A,DF]2 | A,,2 [A,^CE]2 E,2 [A,^CE]2 | C,2 [G,CE]2 F,2 [A,CF]2 | A,,2 [A,^CE]2 D,2 [A,DF]2 | D,2 [A,DF]2 A,,2 [A,DF]2 | D,2 [A,DF]2 A,,2 [A,DF]2 |
% Together at the end
[V:1] !p!F4 E4 | !fermata!D8 |]
w: Ой ле-ле.
[V:2] !p!D4 ^C4 | !fermata!A,8 |]
w: Ой ле-ле.
[V:3] z8 | !fermata!z8 |]
[V:4] D,2 [A,DF]2 A,,2 [A,^CE]2 | !fermata![D,A,DF]8 |]`,
  },
  {
    id: 'minuet-in-g',
    title: 'Minuet in G',
    group: 'Classical and other',
    credit: 'Christian Petzold (1677–1733), from the Notebook for Anna Magdalena Bach; violin and cello',
    abc: `X:1
T:Minuet in G
C:Christian Petzold
M:3/4
L:1/8
Q:1/4=112
K:G
V:1 name="Violin" clef=treble
%%MIDI program 40
V:2 name="Cello" clef=bass
%%MIDI program 42
[V:1] |: !mf!d2 G A B c | d2 G2 G2 | e2 c d e f | g2 G2 G2 | c2 d c B A | B2 c B A G | F2 G A B G | A6 |
[V:2] |: [G,4B,4] A,2 | B,6 | C6 | B,6 | A,6 | G,6 | D2 B,2 G,2 | D2 D,2 C2 |
[V:1] d2 G A B c | d2 G2 G2 | e2 c d e f | g2 G2 G2 | c2 d c B A | B2 c B A G | A2 B A G F | !p!G6 :|
[V:2] B,6 | B,2 G,2 B,2 | C6 | B,2 A,2 G,2 | A,6 | G,6 | C2 D2 D,2 | G,4 G,,2 :|`,
  },
  {
    id: 'greensleeves',
    title: 'Greensleeves',
    group: 'Classical and other',
    credit: 'English, 16th century; flute and harp',
    abc: `X:2
T:Greensleeves
C:Traditional
M:6/8
L:1/8
Q:3/8=60
K:Ador
V:1 name="Flute"
%%MIDI program 73
V:2 name="Harp" clef=bass
%%MIDI program 46
[V:1] A | c2 d e>fe | d2 B G>AB | c2 A A>^GA | B2 ^G E2 A |
[V:2] z | A,E A c3 | G,D G B3 | F,C F A3 | E,B, E ^G3 |
[V:1] c2 d e>fe | d2 B G>AB | c>BA ^G>FG | A3 A2 z |
[V:2] A,E A c3 | G,D G B3 | F,C D E,B, E | A,E A A,3 |
[V:1] !f!g3 g>fe | d2 B G>AB | c2 A A>^GA | B2 ^G E3 |
[V:2] C,G, C E3 | G,D G B3 | F,C F A3 | E,B, E ^G3 |
[V:1] g3 g>fe | d2 B G>AB | c>BA ^G>FG | !p!A3 A3 |]
[V:2] C,G, C E3 | G,D G B3 | F,C D E,B, E | [A,,6E,6A,6] |]`,
  },
  {
    id: 'irish-washerwoman',
    title: 'The Irish Washerwoman',
    group: 'Classical and other',
    credit: 'Irish jig, traditional; solo fiddle',
    abc: `X:3
T:The Irish Washerwoman
C:Traditional
R:jig
M:6/8
L:1/8
Q:3/8=112
K:G
%%MIDI program 40
|: dc | BGG DGG | BGB dcB | cAA EAA | cAc edc | BGG DGG | BGB dcB | cBc Adc | BGG G :|
|: ga | bgg dgg | bgb dgb | aff dff | afa d'ba | bgg dgg | bgb dgb | c'ba gfg | agf g :|`,
  },
  {
    id: 'ode-to-joy',
    title: 'Ode to Joy',
    group: 'Classical and other',
    credit: 'Ludwig van Beethoven (1770–1827), from the Ninth Symphony; brass trio',
    abc: `X:4
T:Ode to Joy
C:Ludwig van Beethoven
M:4/4
L:1/4
Q:1/4=104
K:D
V:1 name="Trumpet"
%%MIDI program 56
V:2 name="Horn"
%%MIDI program 60
V:3 name="Tuba" clef=bass
%%MIDI program 58
[V:1] !mf!F F G A | A G F E | D D E F | F>E E2 | F F G A | A G F E | D D E F | E>D D2 |
[V:2] D D E F | F E D C | A, A, C D | D>C C2 | D D E F | F E D C | A, A, C D | C>A, A,2 |
[V:3] D,2 D,2 | A,,2 A,,2 | D,2 D,2 | A,,2 A,,2 | D,2 D,2 | A,,2 A,,2 | D,2 D,2 | A,,2 D,2 |
[V:1] E E F D | E F/G/ F D | E F/G/ F E | D E A,2 | !f!F F G A | A G F E | D D E F | !>!E>D D2 |]
[V:2] C C D A, | C D/E/ D A, | C D/E/ D C | A, C E,2 | D D E F | F E D C | A, A, C D | C>A, F,2 |]
[V:3] A,,2 D,2 | A,,2 D,2 | A,,2 A,,2 | F,, G,, A,,2 | D,2 D,2 | A,,2 A,,2 | D,2 G,,2 | A,,2 D,,2 |]`,
  },
  {
    id: 'twinkle',
    title: 'Ah! vous dirai-je, maman',
    group: 'Classical and other',
    credit: 'French, 18th century (the tune Mozart varied, K. 265); glockenspiel, harp and timpani',
    abc: `X:5
T:Ah! vous dirai-je, maman
C:Traditional
M:2/4
L:1/8
Q:1/4=88
K:C
V:1 name="Glockenspiel"
%%MIDI program 9
V:2 name="Harp" clef=bass
%%MIDI program 46
V:3 name="Timpani" clef=bass
%%MIDI program 47
[V:1] c'2 c'2 | g'2 g'2 | a'2 a'2 | g'4 | f'2 f'2 | e'2 e'2 | d'2 d'2 | c'4 |
[V:2] C,G,EG | C,G,EG | F,CFA | C,G,EG | D,A,DF | C,G,CE | G,,D,G,B, | C,G,C2 |
[V:3] C,4 | z4 | z4 | G,,4 | z4 | z4 | G,,4 | C,4 |
[V:1] g'2 g'2 | f'2 f'2 | e'2 e'2 | d'4 | g'2 g'2 | f'2 f'2 | e'2 e'2 | d'4 |
[V:2] C,G,CE | D,A,DF | C,G,CE | G,,D,G,B, | C,G,CE | D,A,DF | C,G,CE | G,,D,G,B, |
[V:3] C,4 | z4 | z4 | G,,4 | C,4 | z4 | z4 | G,,4 |
[V:1] c'2 c'2 | g'2 g'2 | a'2 a'2 | g'4 | f'2 f'2 | e'2 e'2 | d'2 d'2 | c'4 |]
[V:2] C,G,EG | C,G,EG | F,CFA | C,G,EG | D,A,DF | C,G,CE | G,,D,G,B, | [C,G,C]4 |]
[V:3] C,4 | z4 | z4 | G,,4 | z4 | z4 | G,,2 G,,2 | !trill!C,4 |]`,
  },
];
