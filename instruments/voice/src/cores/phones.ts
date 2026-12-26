// The choir's consonants: each a gesture of the tube (choir.ts, tract.ts), as the Chimera vocal synth makes its
// consonants (jamesondh/chimera-vocal-synth, MIT): where along the tube it narrows or closes, how far, how long,
// whether the folds go on sounding through it, the turbulence at the narrowing, the burst as a closure opens, the
// breath at the glottis after it, and the velum let down to sound through the nose. Places along the tube follow
// the vocal tract's anatomy (a woman's 14.5 cm, glottis 0 … lips 1: Fant 1960; Story, Titze & Hoffman 1996's area
// functions); durations are a sung syllable's (Sundberg 1987 ch. 9: a singer's consonants are short and the vowel
// keeps the note: a stop's closure 50–80 ms, a fricative 70–110 ms, a nasal or liquid 50–70 ms). Bulgarian stops
// are unaspirated: voice follows a voiceless stop's release within 15 ms (Lisker & Abramson 1964's range for
// Slavic languages).
//
// And the reading of a sung syllable (an ABC lyric, w:) into them: Bulgarian in Cyrillic or in Latin letters, and
// most English spellings well enough to sing: the consonants before the vowel (its onset), the vowel (on VOWELS:
// u o a ъ e i), the consonants after it (its coda); a syllable with no vowel is hummed on its last m, n, ng, l or r
// for the whole note ("mm", "n"), or with none of them sung on ъ ("ст"). Pure: the engine and the ABC side read the same table.

export interface Phone {
  id: string;
  /** where it narrows: 0 the glottis (no narrowing) … 1 the lips (the lip sections themselves) */
  place: number;
  /** the narrowing's area (cm²): 0 closed */
  area: number;
  /** how long it lasts (s) */
  dur: number;
  /** the folds sounding through it: 0 voiceless … 1 voiced */
  voice: number;
  /** turbulence at the narrowing (0 none … 1 an /s/) */
  fric: number;
  /** a burst of noise as a closure opens (0 none … 1) */
  burst: number;
  /** breath at the glottis through it (/h/: 1) */
  asp: number;
  /** voiceless after its release (s): the voice-onset time */
  vot: number;
  /** the velum lowered: the port to the nose (cm²) */
  velum: number;
  /** a trill: closures this many, each 15 ms, opening between */
  taps?: number;
}

const LIPS = 1;
const LABIODENT = 0.985;
const DENTAL = 0.92;
const ALVEOLAR = 0.88;
const POSTALV = 0.83;
const PALATAL = 0.77;
const VELAR = 0.67;

const P = (id: string, place: number, area: number, dur: number, o: Partial<Phone> = {}): Phone => ({ id, place, area, dur, voice: 0, fric: 0, burst: 0, asp: 0, vot: 0, velum: 0, ...o });

/** every consonant; a CC carries its index + 1 (0: none) */
export const PHONES: readonly Phone[] = [
  P('p', LIPS, 0, 0.07, { burst: 0.5, vot: 0.015 }),
  P('b', LIPS, 0.008, 0.06, { voice: 0.6, burst: 0.25 }),
  P('t', ALVEOLAR, 0, 0.065, { burst: 0.8, vot: 0.015 }),
  P('d', ALVEOLAR, 0.008, 0.055, { voice: 0.6, burst: 0.35 }),
  P('k', VELAR, 0, 0.075, { burst: 0.9, vot: 0.02 }),
  P('g', VELAR, 0.008, 0.06, { voice: 0.6, burst: 0.4 }),
  P('f', LABIODENT, 0.1, 0.09, { fric: 0.35 }),
  P('v', LABIODENT, 0.12, 0.07, { voice: 0.8, fric: 0.18 }),
  P('s', ALVEOLAR, 0.06, 0.1, { fric: 1 }),
  P('z', ALVEOLAR, 0.07, 0.08, { voice: 0.75, fric: 0.5 }),
  P('sh', POSTALV, 0.12, 0.1, { fric: 0.9 }),
  P('zh', POSTALV, 0.13, 0.08, { voice: 0.75, fric: 0.45 }),
  P('x', VELAR, 0.14, 0.09, { fric: 0.6 }),
  P('h', 0, 99, 0.07, { asp: 1 }),
  P('th', DENTAL, 0.1, 0.09, { fric: 0.3 }),
  P('dh', DENTAL, 0.12, 0.07, { voice: 0.8, fric: 0.15 }),
  P('m', LIPS, 0, 0.07, { voice: 1, velum: 0.9 }),
  P('n', ALVEOLAR, 0, 0.065, { voice: 1, velum: 0.9 }),
  P('ng', VELAR, 0, 0.07, { voice: 1, velum: 0.9 }),
  P('l', ALVEOLAR, 0.3, 0.055, { voice: 1 }),
  P('r', ALVEOLAR, 0, 0.06, { voice: 1, taps: 2 }),
  P('j', PALATAL, 0.22, 0.05, { voice: 1 }),
  P('w', LIPS, 0.18, 0.05, { voice: 1 }),
  // an affricate's stop: short, its burst into the fricative that follows
  P('t_', ALVEOLAR, 0, 0.035, { burst: 0.3 }),
  P('d_', ALVEOLAR, 0.008, 0.03, { voice: 0.6, burst: 0.2 }),
];

export const PHONE_INDEX: Record<string, number> = Object.fromEntries(PHONES.map((p, i) => [p.id, i]));

/** the controllers that carry a syllable to the choir: each consonant of its onset (in order; + 64: held to the
 *  note's end, a hum), each of its coda (to the notes sounding, at their end), and the next note's vowel */
export const CC_ONSET = 87;
export const CC_CODA = 88;
export const CC_VOWEL = 89;

export interface Syllable {
  onset: string[];
  /** the vowel on VOWELS (0 u … 5 i); null: none (hummed on the onset's last consonant) */
  vowel: number | null;
  coda: string[];
}

const VOWEL_OF: Record<string, number> = { u: 0, o: 1, a: 2, 'ɤ': 3, e: 4, i: 5 };

// Cyrillic, as Bulgarian is spelt (near enough one letter, one sound)
const CYR: Record<string, string[]> = {
  а: ['a'], б: ['b'], в: ['v'], г: ['g'], д: ['d'], е: ['e'], ж: ['zh'], з: ['z'], и: ['i'], й: ['j'], к: ['k'],
  л: ['l'], м: ['m'], н: ['n'], о: ['o'], п: ['p'], р: ['r'], с: ['s'], т: ['t'], у: ['u'], ф: ['f'], х: ['x'],
  ц: ['t_', 's'], ч: ['t_', 'sh'], ш: ['sh'], щ: ['sh', 't'], ъ: ['ɤ'], ь: [], ю: ['j', 'u'], я: ['j', 'a'],
  ё: ['j', 'o'], ы: ['i'], э: ['e'], є: ['j', 'e'], ї: ['j', 'i'], і: ['i'], ђ: ['d_', 'zh'], ћ: ['t_', 'sh'],
  џ: ['d_', 'zh'], ј: ['j'], љ: ['l', 'j'], њ: ['n', 'j'], ѓ: ['g'], ќ: ['k'], ѕ: ['d_', 'z'],
};
// Latin: Bulgarian's own transliteration first (sht, zh, ch, ts, dzh), then English's commoner spellings
const LAT: [string, string[]][] = [
  ['sht', ['sh', 't']], ['dzh', ['d_', 'zh']], ['tch', ['t_', 'sh']],
  ['zh', ['zh']], ['sh', ['sh']], ['ch', ['t_', 'sh']], ['ts', ['t_', 's']], ['tz', ['t_', 's']], ['dz', ['d_', 'z']],
  ['kh', ['x']], ['th', ['th']], ['dh', ['dh']], ['ph', ['f']], ['ng', ['ng']], ['ck', ['k']], ['qu', ['k', 'w']],
  ['yu', ['j', 'u']], ['ya', ['j', 'a']], ['yo', ['j', 'o']], ['ye', ['j', 'e']],
  ['ee', ['i']], ['ea', ['i']], ['oo', ['u']], ['ou', ['u']], ['ai', ['a', 'i']], ['ay', ['e', 'i']], ['ei', ['e', 'i']],
  ['ey', ['e', 'i']], ['oi', ['o', 'i']], ['oy', ['o', 'i']], ['au', ['a', 'u']], ['aw', ['o']], ['ow', ['o', 'u']],
  ['ă', ['ɤ']], ['â', ['ɤ']], ['ǎ', ['ɤ']], ['ŭ', ['ɤ']], ['ə', ['ɤ']], ['ъ', ['ɤ']],
  ['š', ['sh']], ['ž', ['zh']], ['č', ['t_', 'sh']], ['ć', ['t_', 'sh']], ['đ', ['d_', 'zh']], ['ç', ['t_', 'sh']], ['ş', ['sh']],
  ['a', ['a']], ['b', ['b']], ['c', ['k']], ['d', ['d']], ['e', ['e']], ['f', ['f']], ['g', ['g']], ['h', ['h']],
  ['i', ['i']], ['j', ['j']], ['k', ['k']], ['l', ['l']], ['m', ['m']], ['n', ['n']], ['o', ['o']], ['p', ['p']],
  ['q', ['k']], ['r', ['r']], ['s', ['s']], ['t', ['t']], ['u', ['u']], ['v', ['v']], ['w', ['w']], ['x', ['k', 's']],
  ['y', ['y']], ['z', ['z']], ['é', ['e']], ['è', ['e']], ['ê', ['e']], ['á', ['a']], ['à', ['a']], ['í', ['i']],
  ['ó', ['o']], ['ò', ['o']], ['ú', ['u']], ['ü', ['i']], ['ö', ['e']], ['ı', ['ɤ']],
];

/** a sung syllable's sounds, in order: consonants by their id, vowels by their letter on VOWELS */
function sounds(text: string): string[] {
  const s = text.toLowerCase().normalize('NFC').replace(/[^\p{L}]/gu, '');
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (CYR[c]) {
      // дж and дз are one sound each
      if (c === 'д' && (s[i + 1] === 'ж' || s[i + 1] === 'з')) {
        out.push('d_', s[i + 1] === 'ж' ? 'zh' : 'z');
        i += 2;
        continue;
      }
      out.push(...CYR[c]);
      i++;
      continue;
    }
    const hit = LAT.find(([k]) => s.startsWith(k, i));
    if (hit) {
      out.push(...hit[1]);
      i += hit[0].length;
    } else i++;
  }
  // y: a vowel where it is the only one (my, sky), else j; a doubled letter one sound (mm, ss)
  const vowels = out.filter((x) => x in VOWEL_OF).length;
  return out.map((x) => (x === 'y' ? (vowels === 0 ? 'i' : 'j') : x)).filter((x, i, a) => i === 0 || x !== a[i - 1] || x in VOWEL_OF);
}

/** a sung syllable as the choir sings it */
export function parseSyllable(text: string): Syllable {
  const ss = sounds(text);
  const first = ss.findIndex((x) => x in VOWEL_OF);
  if (first < 0) {
    // no vowel: hummed on its last sonorant (mm, n), or with none to hum on (st, k) sung on ъ, the vowel a
    // Bulgarian singer puts between consonants
    const cons = ss.filter((x) => x in PHONE_INDEX);
    const k = cons.map((x) => ['m', 'n', 'ng', 'l', 'r'].includes(x)).lastIndexOf(true);
    if (k >= 0) return { onset: cons.slice(0, k + 1), vowel: null, coda: cons.slice(k + 1) };
    return { onset: cons, vowel: 3, coda: [] };
  }
  const onset = ss.slice(0, first).filter((x) => x in PHONE_INDEX);
  const coda: string[] = [];
  for (const x of ss.slice(first + 1)) {
    // a second vowel: the glide it ends on
    if (x in VOWEL_OF) {
      if (coda.length) continue;
      if (x === 'i' || x === 'e') coda.push('j');
      else if (x === 'u' || x === 'o') coda.push('w');
      continue;
    }
    if (x in PHONE_INDEX) coda.push(x);
  }
  return { onset, vowel: VOWEL_OF[ss[first]], coda };
}

/** how long an onset takes before its vowel (s): a singer begins it ahead of the beat, the vowel on it */
export function onsetLength(onset: string[]): number {
  let t = 0;
  for (const id of onset) {
    const p = PHONES[PHONE_INDEX[id]];
    if (p) t += p.dur + p.vot;
  }
  return t;
}

/** how long a coda takes (s): it is sung before the note's end */
export function codaLength(coda: string[]): number {
  return onsetLength(coda);
}
