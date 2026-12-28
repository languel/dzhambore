// The workbench's instruments: which recipe each plays, its compass, what it is called. Both halves are made from this
// list, the descriptions (index.ts) and the models (cores.ts).
//
// Where another category has an instrument of the same name, that one is fitted to recordings and keeps it; the one
// here takes a name of its own, so the two can be played side by side.
//
// The winds' compass ends where their tubes stop speaking surely (tools/design-winds.ts prints it). The arghul's top
// three notes may still jump to the twelfth, or choke at the hardest keys.

export interface Listed {
  id: string;
  /** its name in STRING_INSTRUMENTS, STRUCK_RECIPES or WIND_RECIPES */
  recipe: string;
  label: string;
  family: string;
  blurb: string;
  lo: number;
  hi: number;
  centre: number;
  /** notes at once, and how many players a channel may have of it */
  poly: number;
  players: number;
  /** names a line of music may carry */
  names: string[];
  /** what brings it level with the others on the desk, dB */
  trim?: number;
}
type Row = [id: string, recipe: string, label: string, family: string, lo: number, hi: number, centre: number, poly: number, players: number, names: string[], blurb: string];
const rows = (list: Row[]): Listed[] => list.map(([id, recipe, label, family, lo, hi, centre, poly, players, names, blurb]) => ({ id, recipe, label, family, lo, hi, centre, poly, players, names, blurb, trim: TRIM[id] }));

/** measured: eight notes of each at velocity 90, dry, brought to −22 dB RMS, where the fitted instruments are */
const TRIM: Record<string, number> = {
  'violin-grid': 10, 'cello-grid': 2.5, 'two-string-fiddle': 12, monochord: 12, erhu: 7.5, 'morin-khuur': 12,
  sitar: 2, guqin: -2.5, koto: 4, 'earth-harp': 5.5, 'tree-harp': 7, marimba: -6.5, xylophone: -3, vibraphone:
  -9.5, balafon: -1.5, saron: -7.5, mbira: -6.5, txalaparta: 4.5, tabla: 3.5, kettledrums: -4.5, bendir: 6,
  'tapan-modes': 0.5, 'snare-drum': -0.5, 'darbuka-modes': -0.5, 'gong-ageng': -1.5, 'opera-gong': -4.5, cymbal:
  -2, 'bell-plates': -3, 'chladni-plate': 2, cimbalom: -8, santur: -4.5, 'hammered-dulcimer': -6, yangqin: -6,
  ney: -8, 'kaval-grid': -8, shakuhachi: -7.5, 'simple-flute': -8, panpipes: -9, dvojnice: 1, 'clarinet-grid': -4,
  saxophone: -1, 'gaida-grid': -3, arghul: 1.5, duduk: 0.5, 'oboe-grid': -4.5, 'zurna-grid': 1, didgeridoo: -8, 'natural-horn': 0.5, alphorn: 2.5, 'slide-trumpet':
  -4.5,
};

export const STRINGS = rows([
  ['violin-grid', 'violin', 'Violin, on a grid', 'bowed', 55, 96, 72, 2, 3, ['grid violin'], 'Four gut strings computed point by point, a bow with weight on rosin that warms as it slips.'],
  ['cello-grid', 'cello', 'Cello, on a grid', 'bowed', 36, 81, 52, 2, 3, ['grid cello'], 'The same strings and bow at a cello’s size.'],
  ['two-string-fiddle', 'fiddle2', 'Two-string fiddle', 'bowed', 62, 93, 74, 2, 3, ['two string fiddle'], 'Two strings a fifth apart on a small box.'],
  ['monochord', 'monochord', 'Monochord', 'bowed', 48, 78, 60, 1, 3, ['monochord'], 'One string on a long box: the simplest thing a bow can sound.'],
  ['erhu', 'erhu', 'Erhu', 'bowed', 62, 91, 76, 1, 3, ['erhu', '二胡'], 'China’s two-string fiddle, steel strings over a small drum of snake skin.'],
  ['morin-khuur', 'morinkhuur', 'Morin khuur', 'bowed', 53, 82, 63, 2, 3, ['morin khuur', 'morinkhuur', 'horsehead fiddle', 'морин хуур'], 'Mongolia’s horse-head fiddle, two strings a fourth apart over a hide.'],
  ['sarangi', 'sarangi', 'Sarangi', 'bowed', 48, 84, 64, 2, 1, ['sarangi'], 'India’s short fiddle: three gut strings over a skin, and nine more that nobody touches, ringing under them.'],
  ['sitar', 'sitar', 'Sitar', 'plucked', 48, 89, 64, 4, 1, ['sitar'], 'Steel strings that graze a wide curved bridge and buzz, eight sympathetic strings under them, a gourd.'],
  ['guqin', 'guqin', 'Guqin', 'plucked', 36, 74, 50, 7, 1, ['guqin', 'qin', '古琴'], 'China’s seven-string zither: long silk strings on a long soundboard.'],
  ['koto', 'koto', 'Koto', 'plucked', 50, 96, 69, 13, 1, ['koto', '箏'], 'Japan’s thirteen silk strings over movable bridges.'],
  ['earth-harp', 'earthharp', 'Earth harp', 'stroked', 36, 72, 50, 6, 1, ['earth harp'], 'Brass wires metres long, stroked with rosined gloves: they sound along their length, so only length tunes them. The low C is 26.6 m.'],
  ['tree-harp', 'treeharp', 'Tree harp', 'stroked', 38, 74, 52, 6, 1, ['tree harp'], 'Steel wires stretched from a tree and stroked along their length. Invented.'],
]);

export const STRUCK_THINGS = rows([
  ['marimba', 'marimba', 'Marimba', 'mallet', 36, 96, 62, 16, 1, ['marimba'], 'Rosewood bars, an arch cut under each until its overtones stand two octaves and three octaves and a third up, over tuned tubes.'],
  ['xylophone', 'xylophone', 'Xylophone', 'mallet', 65, 108, 82, 16, 1, ['xylophone', 'xylophon', 'ксилофон'], 'Short rosewood bars and hard mallets, tuned a twelfth up.'],
  ['vibraphone', 'vibraphone', 'Vibraphone', 'mallet', 53, 89, 69, 16, 1, ['vibraphone', 'vibes', 'вибрафон'], 'Aluminium bars that ring for seconds, and fans turning in the tubes under them.'],
  ['balafon', 'balafon', 'Balafon', 'mallet', 48, 84, 65, 16, 1, ['balafon', 'balaphone'], 'West Africa’s xylophone: bars over gourds, a thin skin buzzing in each.'],
  ['saron', 'saron', 'Saron', 'mallet', 50, 86, 69, 16, 1, ['saron'], 'Java’s plain bronze bars, struck with a wooden stick. Here in the keyboard’s tuning.'],
  ['mbira', 'mbira', 'Mbira', 'mallet', 43, 84, 62, 16, 1, ['mbira', 'kalimba', 'thumb piano'], 'Steel tongues held at one end, in a gourd with shells that rattle. Struck here, not plucked.'],
  ['txalaparta', 'txalaparta', 'Txalaparta', 'mallet', 43, 76, 60, 16, 1, ['txalaparta'], 'The Basque planks, struck with sticks held upright.'],
  ['tabla', 'tabla', 'Tabla', 'percussion', 60, 74, 60, 1, 1, ['tabla', 'tablas'], 'Two drums whose heads carry a black patch, heavy enough to bring their overtones near whole numbers: drums that sing a note.'],
  ['kettledrums', 'timpani', 'Kettledrums', 'percussion', 38, 60, 46, 16, 1, ['kettledrums', 'kettledrum'], 'Heads over kettles of air, whose weight pulls the overtones towards a chord.'],
  ['bendir', 'bendir', 'Bendir', 'percussion', 60, 72, 60, 1, 1, ['bendir'], 'North Africa’s frame drum, with gut snares buzzing under the skin.'],
  ['tapan-modes', 'tapan', 'Tapan, from its modes', 'percussion', 60, 72, 60, 1, 1, ['tapan modes'], 'The big Balkan drum as two heads on a shell, each the sum of its standing waves.'],
  ['snare-drum', 'snare', 'Snare drum', 'percussion', 60, 72, 60, 1, 1, ['workbench snare'], 'A taut head thrown against loose snares.'],
  ['darbuka-modes', 'darbuka', 'Darbuka, from its modes', 'percussion', 60, 72, 60, 1, 1, ['darbuka modes'], 'A goblet drum’s head struck with the fingers.'],
  ['gong-ageng', 'gong', 'Gong ageng', 'percussion', 24, 48, 34, 16, 1, ['gong ageng', 'gong'], 'Java’s great bronze gong, struck on its boss with a padded beater: a hard stroke begins flat and rises.'],
  ['opera-gong', 'operagong', 'Opera gong', 'percussion', 50, 74, 60, 16, 1, ['opera gong'], 'China’s small gong, whose pitch slides as it settles.'],
  ['cymbal', 'cymbal', 'Cymbal', 'percussion', 60, 74, 60, 1, 1, ['workbench cymbal'], 'A bronze disc on a stand, ninety standing waves of it. A hard stroke does not crash as a real one does.'],
  ['bell-plates', 'bellplate', 'Bell plates', 'mallet', 48, 84, 65, 16, 1, ['bell plates', 'bell plate'], 'Hanging sheets of aluminium.'],
  ['chladni-plate', 'chladni', 'Chladni plate', 'mallet', 36, 72, 48, 16, 1, ['chladni plate', 'chladni'], 'A square steel plate, as the one sand draws its patterns on.'],
  ['cimbalom', 'cimbalom', 'Cimbalom', 'mallet', 36, 88, 62, 16, 1, ['cimbalom', 'tambal', 'țambal', 'цимбал'], 'Three steel strings to a note, struck with cotton-wound hammers over a big soundboard.'],
  ['santur', 'santur', 'Santur', 'mallet', 52, 88, 67, 16, 1, ['santur', 'santoor', 'santouri'], 'Iran’s brass strings and light wooden hammers.'],
  ['hammered-dulcimer', 'dulcimer', 'Hammered dulcimer', 'mallet', 50, 86, 66, 16, 1, ['hammered dulcimer', 'dulcimer'], 'Pairs of steel strings and wooden hammers.'],
  ['yangqin', 'yangqin', 'Yangqin', 'mallet', 43, 88, 67, 16, 1, ['yangqin', '揚琴'], 'China’s dulcimer, struck with rubber-tipped bamboo.'],
]);

export const WINDS = rows([
  ['ney', 'ney', 'Ney', 'wind', 62, 79, 70, 1, 3, ['ney', 'nay'], 'The Middle East’s end-blown reed flute.'],
  ['kaval-grid', 'kaval', 'Kaval, on a grid', 'wind', 62, 83, 72, 1, 3, ['grid kaval'], 'The Balkan shepherd’s flute as a computed tube, every hole a chimney of air.'],
  ['shakuhachi', 'shakuhachi', 'Shakuhachi', 'wind', 62, 74, 67, 1, 3, ['shakuhachi', '尺八'], 'Japan’s five-holed bamboo flute.'],
  ['simple-flute', 'flute', 'Simple flute', 'wind', 62, 79, 70, 1, 3, ['simple flute', 'whistle'], 'A cylinder, six holes and a jet.'],
  ['panpipes', 'panpipes', 'Pan pipes', 'wind', 62, 80, 71, 1, 3, ['panpipes', 'pan pipes', 'nai', 'panflute', 'най'], 'A stopped tube to each note.'],
  ['dvojnice', 'dvojnice', 'Dvojnice', 'wind', 69, 77, 72, 1, 1, ['dvojnice', 'double flute', 'двојнице'], 'The Balkan double flute: a tune on one tube, a drone (E) on the other.'],
  ['clarinet-grid', 'clarinet', 'Clarinet, on a grid', 'reed', 50, 71, 60, 1, 3, ['grid clarinet'], 'A single reed on a cylinder, its bore and holes computed.'],
  ['saxophone', 'saxophone', 'Saxophone', 'reed', 50, 71, 60, 1, 2, ['saxophone', 'sax'], 'A single reed on a wide cone. Half its notes will not speak from its holes and are given a tube each.'],
  ['gaida-grid', 'gaida', 'Gaida, on a grid', 'reed', 69, 81, 74, 1, 1, ['grid gaida'], 'The Balkan bagpipe’s chanter and its drone (A), computed together.'],
  ['arghul', 'arghul', 'Arghul', 'reed', 57, 64, 60, 1, 1, ['arghul', 'arghoul'], 'Egypt’s double clarinet: a short pipe for the tune, a long one for the drone (A).'],
  ['duduk', 'duduk', 'Duduk', 'reed', 57, 68, 63, 1, 3, ['duduk', 'դուդուկ', 'дудук'], 'Armenia’s apricot-wood pipe, a wide double reed on a cylinder.'],
  ['oboe-grid', 'oboe', 'Oboe, on a grid', 'reed', 60, 72, 66, 1, 3, ['grid oboe'], 'A double reed on a narrow cone.'],
  ['zurna-grid', 'zurna', 'Zurna, on a grid', 'reed', 62, 74, 68, 1, 2, ['grid zurna'], 'A double reed on a wide cone. Half its notes will not speak from its holes and are given a tube each.'],
  ['didgeridoo', 'didgeridoo', 'Didgeridoo', 'brass', 36, 56, 38, 1, 1, ['didgeridoo', 'yidaki', 'didge'], 'Lips on a long hollow branch: a drone, the player’s vowels and voice in it, and the toot above.'],
  ['natural-horn', 'horn', 'Natural horn', 'brass', 50, 69, 60, 1, 2, ['natural horn'], 'Lips on a long flaring tube with no valves. Between its own harmonics a length of tube is let out.'],
  ['alphorn', 'alphorn', 'Alphorn', 'brass', 53, 71, 61, 1, 2, ['alphorn', 'alpenhorn'], 'A wooden horn as long as two people. Between its own harmonics a length of tube is let out.'],
  ['slide-trumpet', 'slide', 'Slide trumpet', 'brass', 66, 71, 68, 1, 2, ['slide trumpet'], 'Lips, a cylinder and a bell, and a slide that lets out tube.'],
]);
