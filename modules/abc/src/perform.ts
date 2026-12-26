/**
 * ABC to a standard MIDI file, played rather than read: abcjs gives the notes (`setUpAudio`: pitches, starts and
 * lengths in whole notes, velocities, repeats unrolled), this writes the file, so their timing, levels and tuning
 * are ours. Pure, no DOM: tested in Node.
 *
 * What it changes from a plain reading, each set in the tune by a comment line abcjs ignores (`%play …`; before
 * the first voice for the whole tune, after a voice's `V:` header for that voice alone):
 *
 *   %play graces 30        a grace note's length in ms (default 30). abcjs gives the graces half of the note they
 *                          lead to: at a slow tempo a third of a second, a note of its own, where a gaida's cut
 *                          lasts 15–40 ms. They stay on the beat; the note they lead to waits for them.
 *   %play lilt 1.4         an additive meter's (M:2+2+3/8) long beat against its short ones (default 1.4; 1.5 is
 *                          even): its players do not hold the 3 for exactly one and a half 2s, and the lilt is the
 *                          style. The bar keeps its length; every voice moves together.
 *   %play accent 8         in an additive meter, a group's first note this much louder, the others half as much
 *                          softer (default 8; 0 none).
 *   %play tuning F+25 C-15 cents from equal temperament for a pitch class (any octave): the gaida's and the
 *                          kaval's steps that lie between the piano's. Written as a pitch bend before each note,
 *                          so for one line at a time (a chord on the channel bends together).
 *   %play velocity 92      every note of the voice at this velocity, graces too: a bag has no dynamics.
 *   %play scene cloud       the mixing desk's scene it asks for (cinema, close, chamber, cloud, deep, tape), likewise
 *   %play room 0.08        the room the tune asks for (0 dry … 1 a large room): read by the page, not written here.
 *   %play swing 1.3 1/8    in a meter that is not additive, each pair of eighths (or the unit given) long-short,
 *                          the first this × the second (1 straight; 2 a triplet's swing). Every voice together.
 *   %play live 0.5         a player, not a sequencer (0 none, the default; 1 a lot): slow smooth noise, seeded, in
 *                          what a live performance moves. The whole band's time breathes (±60 ms at 1); each voice
 *                          sits a little ahead or behind (±12 ms) and wavers note to note (±4 ms), its level
 *                          swells and sinks (±8 velocity, ±4 note to note: not on a voice of fixed velocity), its
 *                          pitch drifts (±4 cents slow, ±2 quick; ×1.5 on a bag, whose pressure is its pitch), and
 *                          the model's own controls move as a player's would: breath or bow force (CC 71, ±8 round
 *                          the model's 64; ±12 on a bag) and brightness (CC 74, ±8); a drum's strokes land in
 *                          different places (CC 79, ±12). The engines' own players (`human`) vary each note's
 *                          attack already: this is the slower motion over phrases they do not have.
 *                          Time moves only as a smooth function of the written time, so nothing changes order,
 *                          a legato stays joined and voices that start together part by milliseconds.
 *   %play seed 7           the noise's seed (default: from the title): the same seed, the same performance.
 *   %play cc 82 127        a controller of the voice's model set as it begins (here the choir's singers a note:
 *                          its CC map, controls.ts); `%play cc 79 0>127` sweeps it from the voice's first note to
 *                          its last (the choir's vowel /u/ to /i/). Several lines, several controllers. On CC 71 and
 *                          74 a fixed value is the centre `live` moves them round.
 *
 * Words: a voice with lyrics (w: lines under it, a syllable to a note: `Зла-ти дъж-дец`, `zla-ti`; `_` holds a
 * syllable over the next note, a melisma) is sung on them by the choir: each syllable's vowel and its consonants
 * (instruments/voice/src/cores/phones.ts reads Bulgarian in Cyrillic or Latin letters, and English well enough) go to
 * the note as controllers (CC 89 its vowel, CC 87 each consonant before it, CC 88 each after it). A singer begins a
 * syllable's consonants ahead of the beat, its vowel on it: the note starts that much early (up to 0.2 s, the note
 * before it ending there) and its coda is sung before its end. A second verse (a second w: line) is sung on a
 * repeat's second time. Other instruments ignore the controllers; a voice with no lyrics is as it was.
 *
 * Marks: a controller moved at a note, written as a decoration before it (several may stand together):
 *   !bright=90!C           set at the note's start (it stays until moved again)
 *   !bright=20>90!C4       from 20 to 90 over the note's own length (a swell inside one note)
 *   !bright=20>!C D E !bright=90!F   from 20 at C, moving, to 90 at F (a line across notes)
 * The name is a role of the default CC map (packages/midi/src/map.ts), on every instrument that has it, or a
 * number: vibrato (CC 1), pressure (2), noise or breath (70), force or effort (71), damping (72), brightness,
 * bright or twang (74), body or spread (75), dynamic (76, 64 the note as struck), lip (78), place or vowel (79),
 * roll (80), gliss (81), section or singers (82), ending or yelp (83), onset or scoop (84), player or human (85),
 * tone (86), diction (90), room (91), or cc0 … cc119 (cc11 expression, cc7 volume: General MIDI's). Values are 0–127; a vowel
 * may be its letter (u o a ъ e i). Marks are blanked before abcjs reads the tune (`blankMarks`: the page's score
 * too), so they print nothing and warn of nothing; a mark of no name known is left, and abcjs warns of it.
 * A slide is in cents, not 0–127: `!slide=0>700!C4` slides the choir's voices up a fifth over the note, the
 * call's eeeiii (CC 81; −1200 … 1200, + up; `!slide=0!` back on the note). Under
 * `live`, marks on 71 and 74 are the centre the player's motion moves round; a mark on a controller that a
 * `%play cc` line sweeps stops the sweep.
 *
 * A voice's own time: every voice keeps the tune's tempo unless told otherwise, by marks on its notes or a line.
 *   %play tempo 97         (after a V: header) the voice at 97 % of the tune's tempo throughout: it drifts from
 *                          the others, a little more each bar (phasing)
 *   !tempo=120!C           from this note on, the voice at 120 % (per cent of the tune's; 10–400)
 *   !tempo=100>130!C4      gliding from 100 to 130 over the note; `!tempo=100>!C … !tempo=80!G` on to the next
 *   !meet!C                the voice is with the others again at this note: the time since it left them (its
 *                          first tempo mark since it last met them) is stretched or squeezed to arrive on the
 *                          beat, so a voice that pressed on gives the time back, keeping its rubato's shape. A
 *                          steady tempo has no shape to keep: met, it is the tune's; to lag and catch up, glide.
 *   !wait!C                if the voice is ahead, it holds the note it was on (or stays silent after a rest) until
 *                          the others reach this one; behind, it meets them.
 * After a meet or a wait the voice is a tempo (100) unless the same note sets its tempo. Its notes, words and marks
 * all move with it; the score's cursor follows the tune's tempo.
 *
 * Tempo is abcjs's own bar length (`millisecondsPerMeasure`), which is right for every meter (abcjs's MIDI writer
 * takes a sixteenth meter's tempo four times too fast). A tempo change inside the tune is not followed.
 */
import abcjs from 'abcjs';
import { CC_CODA, CC_ONSET, CC_VOWEL, codaLength, onsetLength, parseSyllable, PHONE_INDEX, type Syllable } from '@dzhambore/voice/cores/phones';

export interface Play {
  graces: number;
  lilt: number;
  accent: number;
  room: number | null;
  /** the mixing desk's scene the tune asks for (packages/studio/src/scenes.ts) */
  scene?: string;
  /** by voice index (abcjs's track order); -1: every voice */
  tuning: Map<number, number[]>;
  velocity: Map<number, number>;
  /** long-short pairs: the first `ratio` × the second, each `unit` whole notes long; null straight */
  swing: { ratio: number; unit: number } | null;
  /** by voice index; -1 every voice */
  live: Map<number, number>;
  seed: number;
  /** by voice index; -1 every voice: controllers set at the start (from = to) or swept over the voice */
  cc: Map<number, { cc: number; from: number; to: number }[]>;
  /** by voice index; -1 every voice: the voice's tempo, per cent of the tune's (100) */
  tempo: Map<number, number>;
}

const PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** a mark's name to its controller: the default map's roles (packages/midi/src/map.ts ROLE_CC) and the choir's
 *  names for them */
export const MARK_CC: Record<string, number> = {
  vibrato: 1, pressure: 2, noise: 70, breath: 70, force: 71, effort: 71, damping: 72, brightness: 74, bright: 74,
  twang: 74, body: 75, spread: 75, dynamic: 76, lip: 78, place: 79, vowel: 79, roll: 80, gliss: 81, slide: 81, section: 82,
  singers: 82, ending: 83, yelp: 83, onset: 84, scoop: 84, player: 85, human: 85, tone: 86, diction: 90, mouth: 79, overtone: 74, throat: 14, grind: 14, drift: 15, monks: 82, lips: 78, nose: 16, shaping: 17, room: 91,
};
const MARK_VOWELS = ['u', 'o', 'a', 'ъ', 'e', 'i'];

/** a controller moved at a note: set (`to` undefined), swept over the note (`to` a value) or to the next mark (`to`
 *  'next'); `pos` where the mark ends in the text */
export interface Mark { cc: number; from: number; to?: number | 'next'; pos: number }

const MARK_RE = /!([A-Za-z]+\d*)(?:=([^!>\s]+)(>([^!\s]*))?)?!/g;
/** not controllers: a voice's own tempo (per cent of the tune's), and where it comes back to the others' */
export const MARK_TEMPO = 1000, MARK_MEET = 1001, MARK_WAIT = 1002;

/** a slide in cents (−1200 … 1200, + up) as the controller that carries it (64 none; the control map's bipolar
 *  range, packages/midi/src/map.ts: ±1200 at 0 and 127) */
function slideValue(v: string): number | null {
  if (!/^[+-]?\d+(\.\d+)?$/.test(v)) return null;
  const c = Math.max(-1200, Math.min(1200, parseFloat(v)));
  return c >= 0 ? Math.round(64 + (c / 1200) * 63) : Math.round(64 + (c / 1200) * 64);
}

function tempoValue(v: string): number | null {
  if (!/^\d+(\.\d+)?%?$/.test(v)) return null;
  return Math.max(10, Math.min(400, parseFloat(v)));
}

function markValue(v: string): number | null {
  const k = MARK_VOWELS.indexOf(v.toLowerCase());
  if (k >= 0) return Math.round((k * 127) / 5);
  if (!/^\d+(\.\d+)?$/.test(v)) return null;
  return Math.max(0, Math.min(127, Math.round(+v)));
}

/** the marks in a tune's music lines, and the tune with each blanked (spaces: every other character where it was) */
export function readMarks(abc: string): { text: string; marks: Mark[] } {
  const marks: Mark[] = [];
  let at = 0;
  const out = abc.split(/(\r?\n)/).map((line, k) => {
    const start = at;
    at += line.length;
    // not a field (T:, w:, V: …), a comment or a line break
    if (k % 2 === 1 || /^\s*(%|[A-Za-z+]:)/.test(line)) return line;
    return line.replace(MARK_RE, (m: string, name: string, v: string | undefined, glide: string | undefined, to: string, off: number) => {
      const n = name.toLowerCase();
      if (v === undefined) {
        // !meet! and !wait!: nothing else without a value is ours (!trill!, !p! stay abcjs's)
        if (n !== 'meet' && n !== 'wait') return m;
        marks.push({ cc: n === 'meet' ? MARK_MEET : MARK_WAIT, from: 0, pos: start + off + m.length });
        return ' '.repeat(m.length);
      }
      const tempo = n === 'tempo';
      const cc = tempo ? MARK_TEMPO : /^cc\d+$/.test(n) ? +n.slice(2) : MARK_CC[n];
      const val = tempo ? tempoValue : n === 'slide' ? slideValue : markValue;
      const from = val(v);
      const end = glide ? (to ? val(to) : 'next') : undefined;
      if (cc === undefined || (cc > 119 && !tempo) || from === null || end === null) return m;
      marks.push({ cc, from, to: end, pos: start + off + m.length });
      return ' '.repeat(m.length);
    });
  });
  return { text: out.join(''), marks };
}

/** the tune as abcjs should read it: its marks blanked */
export const blankMarks = (abc: string): string => readMarks(abc).text;
const VOICE_HEAD = /^\s*V:\s*([^\s\]]+)/;

/** the `%play` lines of a tune: the whole tune's before its first voice, a voice's after its V: header */
export function readPlay(abc: string): Play {
  const play: Play = { graces: 30, lilt: 1.4, accent: 8, room: null, tuning: new Map(), velocity: new Map(), swing: null, live: new Map(), cc: new Map(), tempo: new Map(), seed: hash(/^T:(.*)$/m.exec(abc)?.[1]?.trim() ?? '') };
  const ids: string[] = [];
  let voice = -1;
  for (const line of abc.split(/\r?\n/)) {
    const head = VOICE_HEAD.exec(line);
    if (head) {
      if (!ids.includes(head[1])) ids.push(head[1]);
      voice = ids.indexOf(head[1]);
      continue;
    }
    const m = /^%play\s+(\w+)\s*(.*)$/.exec(line.trim());
    if (!m) continue;
    const [, key, rest] = m;
    const n = parseFloat(rest);
    if (key === 'graces' && n >= 0) play.graces = n;
    else if (key === 'lilt' && n > 0) play.lilt = n;
    else if (key === 'accent' && n >= 0) play.accent = n;
    else if (key === 'scene') play.scene = rest.trim() || undefined;
    else if (key === 'room' && n >= 0) play.room = Math.min(1, n);
    else if (key === 'live' && n >= 0) play.live.set(voice, Math.min(2, n));
    else if (key === 'seed' && rest.trim()) play.seed = hash(rest.trim());
    else if (key === 'swing' && n > 0) {
      const u = /(\d+)\/(\d+)/.exec(rest.split(/\s+/)[1] ?? '');
      play.swing = n === 1 ? null : { ratio: n, unit: u ? +u[1] / +u[2] : 1 / 8 };
    }
    else if (key === 'tempo' && n > 0) play.tempo.set(voice, Math.max(10, Math.min(400, n)));
    else if (key === 'velocity' && n > 0) play.velocity.set(voice, Math.min(127, Math.round(n)));
    else if (key === 'cc') {
      const c = /^(\d+)\s+(\d+)(?:\s*>\s*(\d+))?/.exec(rest.trim());
      const v = (x: string) => Math.max(0, Math.min(127, Math.round(+x)));
      if (c && +c[1] < 120) {
        const list = play.cc.get(voice) ?? [];
        list.push({ cc: +c[1], from: v(c[2]), to: v(c[3] ?? c[2]) });
        play.cc.set(voice, list);
      }
    }
    else if (key === 'tuning') {
      const cents = [...(play.tuning.get(voice) ?? play.tuning.get(-1) ?? new Array(12).fill(0))];
      for (const t of rest.split(/\s+/)) {
        const s = /^([A-Ga-g])([#b]?)([+-]\d+(?:\.\d+)?)$/.exec(t);
        if (!s) continue;
        cents[(PC[s[1].toLowerCase()] + (s[2] === '#' ? 1 : s[2] === 'b' ? 11 : 0)) % 12] = parseFloat(s[3]);
      }
      play.tuning.set(voice, cents);
    }
  }
  return play;
}

/** a word or number to a 32-bit seed (FNV-1a) */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Perlin's gradient noise in one dimension, seeded: smooth, about ±1 (|n| ≤ 1), 0 at every whole x, its
 *  features one unit wide; each `stream` an independent one */
export function noise(seed: number, stream: number, x: number): number {
  const grad = (i: number) => {
    let h = Math.imul(seed ^ Math.imul(stream + 1, 0x9e3779b1), 0x85ebca6b) ^ Math.imul(i, 0xc2b2ae35);
    h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f);
    h ^= h >>> 13;
    return ((h >>> 0) / 4294967296) * 2 - 1;
  };
  const i = Math.floor(x), f = x - i;
  const fade = f * f * f * (f * (f * 6 - 15) + 10);
  // each lattice point's gradient times the distance from it; ×2 brings the extremes near ±1
  return 2 * (grad(i) * f + fade * (grad(i + 1) * (f - 1) - grad(i) * f));
}

/** the swing: where a time falls when each pair of `unit`s is played long-short, `ratio` : 1 */
export function swingWarp(ratio: number, unit: number): (w: number) => number {
  const long = (2 * unit * ratio) / (1 + ratio);
  return (w: number) => {
    const k = Math.floor(w / (2 * unit) + 1e-9);
    const u = w - k * 2 * unit;
    return k * 2 * unit + (u <= unit ? (u / unit) * long : long + ((u - unit) / unit) * (2 * unit - long));
  };
}

/** a tempo of the voice's own: points in the tune's time (seconds) of its rate, per cent (`next`: gliding on to the
 *  next point), and where it comes back to the others ('meet': the time since it left them stretched or squeezed so
 *  that it arrives with them, its rubato's shape kept; 'wait': if it is ahead, it holds or rests until they come,
 *  and if behind, it meets) */
export interface VoiceTempo {
  rates: { t: number; v: number; next?: boolean }[];
  syncs: { t: number; kind: 'meet' | 'wait' }[];
}

/** a voice's clock: the tune's time to the voice's, and where it waited (the tune's time, the voice's before it) */
export function voiceClock({ rates, syncs }: VoiceTempo, end: number): { clock: (s: number) => number; waits: { t: number; from: number }[] } {
  const pts = [...rates].sort((a, b) => a.t - b.t);
  const rate = (t: number): number => {
    if (!pts.length) return 1;
    if (t < pts[0].t) return 1;
    let k = 0;
    while (k + 1 < pts.length && pts[k + 1].t <= t + 1e-9) k++;
    const p = pts[k], q = pts[k + 1];
    const v = !p.next || !q || q.t <= p.t ? p.v : p.v + ((q.v - p.v) * (t - p.t)) / (q.t - p.t);
    return v / 100;
  };
  // V: the voice's own time at its own tempo (each written second takes 1/rate of one), by the trapezoid every 5 ms
  const dt = 0.005, n = Math.ceil(Math.max(0, end) / dt) + 2;
  const V = new Float64Array(n + 1);
  let r0 = 1 / rate(0);
  for (let k = 1; k <= n; k++) { const r1 = 1 / rate(k * dt); V[k] = V[k - 1] + 0.5 * (r0 + r1) * dt; r0 = r1; }
  const Vat = (s: number) => {
    if (s <= 0) return s / rate(0);
    const x = s / dt, k = Math.floor(x);
    if (k >= n) return V[n] + (s - n * dt) / rate(s);
    return V[k] + (V[k + 1] - V[k]) * (x - k);
  };
  // the pieces: from each tune time `s0` the voice at `v0` + (V(s) − V(s0)) × `k`
  const pieces: { s0: number; v0: number; k: number }[] = [{ s0: 0, v0: 0, k: 1 }];
  const waits: { t: number; from: number }[] = [];
  let s0 = 0, v0 = 0;
  for (const sy of [...syncs].sort((a, b) => a.t - b.t)) {
    if (sy.t <= s0 + 1e-9) continue;
    const raw = v0 + Vat(sy.t) - Vat(s0);
    if (sy.kind === 'wait' && raw <= sy.t + 1e-6) {
      if (raw < sy.t - 1e-6) waits.push({ t: sy.t, from: raw });
    } else if (Math.abs(raw - sy.t) > 1e-6) {
      // rubato: from where it left the tune's tempo (its first rate point since it last met them), the voice's time
      // scaled to arrive on the beat
      const away = pts.find((p) => p.t > s0 + 1e-9 && p.t < sy.t)?.t ?? s0;
      const va = v0 + Vat(away) - Vat(s0);
      const span = Vat(sy.t) - Vat(away);
      if (span > 1e-6 && sy.t > va) {
        pieces.push({ s0: away, v0: va, k: (sy.t - va) / span });
      }
    }
    s0 = sy.t; v0 = sy.t;
    pieces.push({ s0, v0, k: 1 });
  }
  const clock = (s: number) => {
    let lo = 0, hi = pieces.length - 1;
    // the last piece that begins at or before s (right-continuous: at a sync, the voice is with the others)
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (pieces[mid].s0 <= s + 1e-9) lo = mid; else hi = mid - 1; }
    const p = pieces[lo];
    return p.v0 + (Vat(s) - Vat(p.s0)) * p.k;
  };
  return { clock, waits };
}

interface NoteCmd { cmd: 'note'; pitch: number; volume: number; start: number; duration: number; gap?: number; cents?: number; style?: string; startChar?: number }
type Cmd = NoteCmd | { cmd: 'program'; channel: number; instrument: number } | { cmd: 'text'; type: string; text: string };

/** an additive meter's groups ([2, 2, 3] for 2+2+3/8) and its denominator; null for any other */
function additive(tune: { lines?: { staff?: { meter?: { type: string; value?: { num: string; den: string }[] } }[] }[] }): { groups: number[]; den: number } | null {
  for (const l of tune.lines ?? []) for (const s of l.staff ?? []) {
    const v = s.meter?.type === 'specified' ? s.meter.value?.[0] : undefined;
    if (!v) continue;
    if (!v.num.includes('+')) return null;
    return { groups: v.num.split('+').map(Number), den: Number(v.den) };
  }
  return null;
}

/** the lilt: where a time inside a bar of additive meter falls when its long groups are held `lilt` × a 2 */
export function liltWarp(groups: number[], lilt: number): (x: number) => number {
  const total = groups.reduce((a, b) => a + b, 0);
  const weight = groups.map((g) => (g === 3 ? 2 * lilt : g));
  const scale = total / weight.reduce((a, b) => a + b, 0);
  const at: [number, number][] = [[0, 0]];
  let x = 0, y = 0;
  groups.forEach((g, i) => at.push([(x += g), (y += weight[i] * scale)]));
  // x and y in the meter's units (eighths of 2+2+3/8); linear inside each group
  return (u: number) => {
    for (let i = 1; i < at.length; i++) if (u <= at[i][0]) return at[i - 1][1] + ((u - at[i - 1][0]) / (at[i][0] - at[i - 1][0])) * (at[i][1] - at[i - 1][1]);
    return u;
  };
}

interface Ev { t: number; order: number; data: number[] }

/** how lively a tune asks to be played: its own `%play live`, or its liveliest voice's (0 none) */
export function liveOfTune(play: Play): number {
  return play.live.get(-1) ?? Math.max(0, ...[...play.live.values()]);
}

export interface PerformOptions {
  /** the whole tune this lively instead (a knob): every voice's own `live` scaled by it against the tune's,
   *  or, in a tune that asks for none, every voice at it */
  live?: number;
}

/** ABC to a standard MIDI file (format 1: a tempo track, then a track a voice, each on its own channel) */
export function performAbc(abc: string, opts: PerformOptions = {}): Uint8Array {
  const { text: blanked, marks } = readMarks(abc);
  const tune = abcjs.parseOnly(blanked)[0] as any;
  if (!tune) throw new Error('abcjs read no tune');
  const play = readPlay(abc);
  if (opts.live !== undefined && opts.live >= 0) {
    const base = liveOfTune(play), want = Math.min(2, opts.live);
    if (base > 0) for (const [v, l] of play.live) play.live.set(v, (l * want) / base);
    else { play.live.clear(); play.live.set(-1, want); }
  }
  const audio = tune.setUpAudio({}) as { tracks: Cmd[][] };
  const meter = tune.getMeterFraction() as { num: number; den: number };
  const msWhole = tune.millisecondsPerMeasure() / (meter.num / meter.den);
  const sec = (w: number) => (w * msWhole) / 1000;
  const add = additive(tune);
  const bar = meter.num / meter.den;
  const pickup = (tune.getPickupLength?.() as number | undefined) ?? 0;
  const warp = add ? liltWarp(add.groups, play.lilt) : null;
  // a time in whole notes, as played: in seconds, bent by the lilt inside its bar
  const swing = !add && play.swing ? swingWarp(play.swing.ratio, play.swing.unit) : null;
  const when = (w: number): number => {
    if (swing) return w < pickup ? sec(w) : sec(pickup + swing(w - pickup));
    if (!warp || !add || w < pickup) return sec(w);
    const k = Math.floor((w - pickup) / bar + 1e-9);
    const inBar = (w - pickup - k * bar) * add.den;
    return sec(pickup + k * bar + warp(inBar) / add.den);
  };
  const groupStart = (w: number): 0 | 1 | 2 => {
    if (!add || w < pickup) return 0;
    const u = Math.round(((w - pickup) % bar) * add.den * 1000) / 1000;
    if (u === 0) return 2;
    let x = 0;
    for (const g of add.groups) if (Math.abs((x += g) - u) < 1e-6) return 1;
    return 0;
  };

  const PPQ = 960, US = 500000; // a fixed 120 to the quarter: a tick is 0.52 ms; the times are the seconds above
  const tick = (s: number) => Math.max(0, Math.round((s * 1e6 * PPQ) / US));
  const tracks: { name: string; events: Ev[] }[] = [];
  const liveOf = (v: number) => play.live.get(v) ?? play.live.get(-1) ?? 0;
  const seed = play.seed;
  // the band's time breathing together: by the tune's own live, or its liveliest voice's
  const band = liveOfTune(play);
  const tempo0 = 0.06 * band * noise(seed, 0, 0);
  // the lyrics: each note's syllables (one a verse), by where the note is written
  const lyrics = new Map<number, string[]>();
  for (const l of tune.lines ?? []) for (const st of l.staff ?? []) for (const vo of st.voices ?? []) for (const el of vo) {
    if (el.el_type === 'note' && Array.isArray(el.lyric) && el.lyric.length) lyrics.set(el.startChar, el.lyric.map((x: { syllable: string }) => x.syllable ?? ''));
  }
  // the marks: each to the first note written after it (in the text, the next note is its voice's)
  const marksAt = new Map<number, Mark[]>();
  if (marks.length) {
    // (by where each note ends: its start takes in the space before it after a bar line, which may lie before the mark)
    const els: { start: number; end: number }[] = [];
    for (const l of tune.lines ?? []) for (const st of l.staff ?? []) for (const vo of st.voices ?? []) for (const el of vo) {
      if (el.el_type === 'note' && !el.rest && el.pitches?.length) els.push({ start: el.startChar, end: el.endChar });
    }
    els.sort((x, y) => x.end - y.end);
    for (const m of marks) {
      let lo = 0, hi = els.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (els[mid].end <= m.pos) lo = mid + 1; else hi = mid; }
      if (lo < els.length) marksAt.set(els[lo].start, [...(marksAt.get(els[lo].start) ?? []), m]);
    }
  }
  let voice = -1;
  for (const cmds of audio.tracks) {
    if (!cmds.some((c) => c.cmd === 'note')) continue;
    voice++;
    const prog = cmds.find((c) => c.cmd === 'program') as { channel: number; instrument: number } | undefined;
    const ch = prog?.instrument === 128 ? 9 : (prog?.channel ?? voice) & 15;
    const name = (cmds.find((c) => c.cmd === 'text' && c.type === 'name') as { text: string } | undefined)?.text ?? '';
    const tuning = play.tuning.get(voice) ?? play.tuning.get(-1);
    const fixed = play.velocity.get(voice) ?? play.velocity.get(-1);
    const events: Ev[] = [];
    if (prog && prog.instrument !== 128) events.push({ t: 0, order: 0, data: [0xc0 | ch, prog.instrument & 127] });
    const live = liveOf(voice);
    const drum = prog ? prog.instrument === 128 || prog.instrument === 47 || (prog.instrument >= 112 && prog.instrument <= 119) : false;
    const bag = fixed !== undefined;
    const st = 16 * (voice + 1); // this voice's noise streams
    // a written time in seconds to its time as played: the band's breath, this player's lean and waver (smooth, and
    // its slope a few per cent at most, so nothing changes order)
    const lively = (s: number) => (live || band
      ? Math.max(0, s + 0.06 * band * noise(seed, 0, s / 5) - tempo0 + live * (0.012 * noise(seed, st, s / 1.7) + 0.004 * noise(seed, st + 1, s / 0.15)))
      : s);
    const notes = cmds.filter((c): c is NoteCmd => c.cmd === 'note');
    // the voice's own tempo: its `%play tempo` and its tempo, meet and wait marks, on its notes as the tune times them
    const own = play.tempo.get(voice) ?? play.tempo.get(-1) ?? 100;
    const tempo: VoiceTempo = { rates: own !== 100 ? [{ t: 0, v: own }] : [], syncs: [] };
    let tuneEnd = 0;
    const seen = new Set<number>();
    for (const n of notes) {
      tuneEnd = Math.max(tuneEnd, when(n.start + n.duration));
      const ms = n.style !== 'grace' && n.startChar !== undefined ? marksAt.get(n.startChar) : undefined;
      if (!ms) continue;
      const t = when(n.start), e = when(n.start + n.duration);
      // (a chord's notes share the start: the marks once)
      if (seen.has(t)) continue;
      seen.add(t);
      const sync = ms.find((m) => m.cc === MARK_MEET || m.cc === MARK_WAIT);
      if (sync) tempo.syncs.push({ t, kind: sync.cc === MARK_MEET ? 'meet' : 'wait' });
      const tm = ms.find((m) => m.cc === MARK_TEMPO);
      if (tm) {
        if (typeof tm.to === 'number') tempo.rates.push({ t, v: tm.from, next: true }, { t: e, v: tm.to });
        else tempo.rates.push({ t, v: tm.from, next: tm.to === 'next' });
      } else if (sync) tempo.rates.push({ t, v: 100 }); // a tempo, with the others
    }
    const owned = tempo.rates.length > 0 || tempo.syncs.length > 0;
    const { clock, waits } = owned ? voiceClock(tempo, tuneEnd + 1) : { clock: (s: number) => s, waits: [] };
    const at = (s: number) => lively(clock(s));
    const notesOut: [number, number, number][] = []; // on, off, cents (as played)
    const stream = live > 0 && !drum; // the pitch and the controls written as they move, not note by note
    const bendOf = (c: number) => { const v = Math.max(0, Math.min(16383, Math.round(8192 + (c / 200) * 8192))); return [0xe0 | ch, v & 127, v >> 7]; };
    let bend = 0;
    let firstOn = Infinity, lastOff = 0;
    const ccs = [...(play.cc.get(-1) ?? []), ...(play.cc.get(voice) ?? [])];
    const centre = (n: number) => ccs.find((c) => c.cc === n && c.from === c.to)?.from ?? 64;
    // words: the syllable each note begins (the time its pass through a repeat says which verse), and the notes the
    // last syllable is sung on (its coda goes at their end)
    const sung = notes.some((n) => n.startChar !== undefined && lyrics.has(n.startChar));
    const passes = new Map<number, number>();
    const syllableOf = (n: NoteCmd): Syllable | null => {
      if (!sung || n.startChar === undefined || !lyrics.has(n.startChar)) return null;
      const k = passes.get(n.startChar) ?? 0;
      passes.set(n.startChar, k + 1);
      const verses = lyrics.get(n.startChar)!;
      const text = (verses[Math.min(k, verses.length - 1)] ?? '').trim();
      if (!text || text === '_' || text === '*') return null;
      return parseSyllable(text);
    };
    let last: { syl: Syllable; offs: { ev: Ev; on: number }[] } | null = null;
    /** each coda's controller and the note-off it goes just before (wherever a later onset moves it) */
    const codas: { e: Ev; off: Ev }[] = [];
    const endSyllable = () => {
      if (!last) return;
      const len = codaLength(last.syl.coda);
      for (const o of last.offs) {
        // (the coda inside the note: it ends on time)
        o.ev.t = Math.max(o.on + tick(0.05), o.ev.t - tick(0.7 * len));
        for (const c of last.syl.coda) {
          const e = { t: o.ev.t, order: -1, data: [0xb0 | ch, CC_CODA, PHONE_INDEX[c] + 1] };
          events.push(e);
          codas.push({ e, off: o.ev });
        }
      }
      last = null;
    };
    // the marks as played: per controller, its points in seconds; `next` glides on to the following point
    const auto = new Map<number, { t: number; v: number; next?: boolean }[]>();
    const point = (cc: number, t: number, v: number, next?: boolean) => {
      const list = auto.get(cc) ?? [];
      list.push({ t, v, next });
      auto.set(cc, list);
    };
    let prevOffs: { ev: Ev; on: number }[] = [];
    for (let i = 0; i < notes.length; i++) {
      // a run of graces and the note they lead to: the graces on its beat, each `graces` ms, the note after them
      let j = i;
      while (j < notes.length && notes[j].style === 'grace') j++;
      const main = notes[j];
      if (!main) break;
      const graces = notes.slice(i, j);
      const beat = when(graces.length ? graces[0].start : main.start);
      const end = when(main.start + main.duration) - (main.gap ?? 0);
      const g = Math.min(play.graces / 1000, (end - beat) / (2 * Math.max(1, graces.length)));
      const sounding: [NoteCmd, number, number][] = graces.map((n, k) => [n, beat + k * g, beat + (k + 1) * g]);
      sounding.push([main, beat + graces.length * g, end]);
      // a chord: abcjs lists its notes one after another at one start
      while (notes[j + 1] && notes[j + 1].style !== 'grace' && notes[j + 1].start === main.start) {
        const n = notes[++j];
        sounding.push([n, beat + graces.length * g, when(n.start + n.duration) - (n.gap ?? 0)]);
      }
      // a voice that waits for the others holds the note it was singing (one that ended in a rest stays ended)
      const wait = waits.find((w) => Math.abs(w.t - beat) < 1e-6);
      if (wait) for (const o of prevOffs) if (o.ev.t >= tick(lively(wait.from)) - tick(0.15)) o.ev.t = Math.max(o.ev.t, tick(at(beat)));
      const accent = fixed ? 0 : [-play.accent / 2, play.accent, play.accent * 1.5][groupStart(main.start)];
      const syl = syllableOf(main);
      if (syl) endSyllable();
      const offsHere: { ev: Ev; on: number }[] = [];
      for (const [n, on, off] of sounding) {
        const cents = (n.cents ?? 0) + (tuning?.[((n.pitch % 12) + 12) % 12] ?? 0);
        if (!stream && cents !== bend) {
          events.push({ t: tick(at(on)), order: 1, data: bendOf(cents) });
          bend = cents;
        }
        const swell = live && !bag ? live * (8 * noise(seed, st + 2, on / 3) + (drum ? 6 : 4) * noise(seed, st + 3, on / 0.21)) : 0;
        const vel = fixed ?? Math.max(1, Math.min(127, Math.round(n.volume + (n.style === 'grace' ? 0 : accent) + swell)));
        if (off <= on) continue;
        const a = at(on), b = at(off);
        firstOn = Math.min(firstOn, a);
        lastOff = Math.max(lastOff, b);
        if (stream) notesOut.push([a, b, cents]);
        if (live && drum) events.push({ t: tick(a), order: 1, data: [0xb0 | ch, 79, Math.max(0, Math.min(127, Math.round(64 + live * 12 * noise(seed, st + 8, on / 0.13))))] });
        let ta = tick(a);
        if (syl && n.style !== 'grace') {
          // the consonants ahead of the beat, the vowel on it; the note before let go where they begin
          const lead = Math.min(0.2, onsetLength(syl.onset));
          ta = Math.max(0, tick(a - lead));
          for (const o of prevOffs) if (o.ev.t > ta) o.ev.t = Math.max(o.on + tick(0.04), ta);
          events.push({ t: ta, order: 1, data: [0xb0 | ch, CC_VOWEL, Math.round(((syl.vowel ?? 3) * 127) / 5)] });
          syl.onset.forEach((c, k) => {
            const hum = syl.vowel === null && k === syl.onset.length - 1 ? 64 : 0;
            events.push({ t: ta, order: 1, data: [0xb0 | ch, CC_ONSET, PHONE_INDEX[c] + 1 + hum] });
          });
        }
        events.push({ t: ta, order: 2, data: [0x90 | ch, n.pitch & 127, vel] });
        const offEv = { t: tick(b), order: 0, data: [0x80 | ch, n.pitch & 127, 0] };
        events.push(offEv);
        if (n.style !== 'grace') offsHere.push({ ev: offEv, on: ta });
      }
      const here = main.startChar !== undefined ? marksAt.get(main.startChar) : undefined;
      if (here && offsHere.length) {
        const on = Math.min(...offsHere.map((o) => o.on)) * (US / 1e6 / PPQ);
        const offAt = Math.max(on, at(end));
        for (const m of here) {
          if (m.cc > 127) continue; // the voice's tempo: its clock, above
          if (typeof m.to === 'number') { point(m.cc, on, m.from); point(m.cc, offAt, m.to); auto.get(m.cc)!.at(-2)!.next = true; }
          else point(m.cc, on, m.from, m.to === 'next');
        }
      }
      if (offsHere.length) {
        prevOffs = offsHere;
        if (syl) last = { syl, offs: offsHere };
        else if (last) last.offs = offsHere;
      }
      i = j;
    }
    endSyllable();
    for (const c of codas) c.e.t = c.off.t;
    for (const list of auto.values()) list.sort((x, y) => x.t - y.t);
    /** a marked controller's value at a time as played: undefined before its first mark */
    const autoAt = (cc: number, t: number): number | undefined => {
      const list = auto.get(cc);
      if (!list?.length || t < list[0].t - 1e-9) return undefined;
      let k = 0;
      while (k + 1 < list.length && list[k + 1].t <= t + 1e-9) k++;
      const p = list[k], q = list[k + 1];
      if (!p.next || !q || q.t <= p.t) return p.v;
      return p.v + ((q.v - p.v) * (t - p.t)) / (q.t - p.t);
    };
    const livens = live > 0 && notesOut.length > 0; // the live stream writes 71 and 74 itself
    for (const [cc, list] of auto) {
      if (livens && (cc === 71 || cc === 74)) continue;
      let was = NaN;
      const put = (t: number, v: number) => {
        const r = Math.round(v);
        if (r !== was) events.push({ t: tick(t), order: 1, data: [0xb0 | ch, cc, r] });
        was = r;
      };
      list.forEach((p, k) => {
        const q = list[k + 1];
        put(p.t, p.v);
        if (!p.next || !q || q.t <= p.t) return;
        // a glide: every 20 ms, a step where the value moves
        for (let t = p.t + 0.02; t < q.t - 1e-6; t += 0.02) put(t, p.v + ((q.v - p.v) * (t - p.t)) / (q.t - p.t));
      });
    }
    if (live > 0 && notesOut.length) {
      // every 50 ms from the first note to the last note-off, and at each note-on: the pitch (the note's tuning and
      // the drift), the force and the brightness
      const first = notesOut[0][0], last = Math.max(...notesOut.map((x) => x[1]));
      const times = [...notesOut.map((x) => x[0])];
      for (let t = first; t < last; t += 0.05) times.push(t);
      times.sort((x, y) => x - y);
      let k = -1, lastBend = NaN, last71 = NaN, last74 = NaN;
      const pitchAmp = bag ? 1.5 : 1;
      for (const t of times) {
        while (k + 1 < notesOut.length && notesOut[k + 1][0] <= t + 1e-9) k++;
        if (k < 0) continue;
        const c = notesOut[k][2] + live * pitchAmp * (4 * noise(seed, st + 4, t / 2.3) + 2 * noise(seed, st + 5, t / 0.45));
        if (!(Math.abs(c - lastBend) < 0.5)) { events.push({ t: tick(t), order: 1, data: bendOf(c) }); lastBend = c; }
        const f = Math.round((autoAt(71, t) ?? centre(71)) + live * (bag ? 12 : 8) * noise(seed, st + 6, t / 2.6));
        const br = Math.round((autoAt(74, t) ?? centre(74)) + live * 8 * noise(seed, st + 7, t / 3.3));
        if (f !== last71) { events.push({ t: tick(t), order: 1, data: [0xb0 | ch, 71, Math.max(0, Math.min(127, f))] }); last71 = f; }
        if (br !== last74) { events.push({ t: tick(t), order: 1, data: [0xb0 | ch, 74, Math.max(0, Math.min(127, br))] }); last74 = br; }
      }
    }
    // the tune's own controllers: set at the start, or swept from the first note to the last every quarter second
    for (const c of ccs) {
      if (c.from === c.to || !(lastOff > firstOn) || auto.has(c.cc)) {
        events.push({ t: 0, order: 0, data: [0xb0 | ch, c.cc, c.from] });
        continue;
      }
      let was = -1;
      for (let t = 0; ; t += 0.25) {
        const x = Math.min(1, t / (lastOff - firstOn));
        const val = Math.round(c.from + (c.to - c.from) * x);
        if (val !== was) events.push({ t: tick(t === 0 ? 0 : firstOn + t), order: 0, data: [0xb0 | ch, c.cc, val] });
        was = val;
        if (x >= 1) break;
      }
    }
    // a pitch struck again before its last note-off is let go first: the note-off of the old one ends no new note
    events.sort((a, b) => a.t - b.t || a.order - b.order);
    tracks.push({ name, events });
  }
  return writeSmf(PPQ, US, meter, tune.metaText?.title ?? '', tracks);
}

function writeSmf(ppq: number, us: number, meter: { num: number; den: number }, title: string, tracks: { name: string; events: Ev[] }[]): Uint8Array {
  const out: number[] = [];
  const u32 = (n: number) => out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  const vlq = (n: number, into: number[]) => {
    const b = [n & 127];
    while ((n >>>= 7)) b.unshift((n & 127) | 128);
    into.push(...b);
  };
  const text = (s: string) => [...new TextEncoder().encode(s)];
  const chunk = (body: number[]) => { out.push(0x4d, 0x54, 0x72, 0x6b); u32(body.length); out.push(...body); };
  out.push(0x4d, 0x54, 0x68, 0x64); u32(6); out.push(0, 1, 0, tracks.length + 1, ppq >> 8, ppq & 255);
  const head: number[] = [];
  const meta = (into: number[], t: number, type: number, data: number[]) => { vlq(t, into); into.push(0xff, type); vlq(data.length, into); into.push(...data); };
  meta(head, 0, 0x03, text(title));
  meta(head, 0, 0x51, [(us >> 16) & 255, (us >> 8) & 255, us & 255]);
  const den = Math.round(Math.log2(meter.den));
  if (Number.isFinite(den) && meter.num > 0 && meter.num < 128) meta(head, 0, 0x58, [meter.num, den, 24, 8]);
  meta(head, 0, 0x2f, []);
  chunk(head);
  for (const tr of tracks) {
    const body: number[] = [];
    meta(body, 0, 0x03, text(tr.name));
    let last = 0;
    for (const e of tr.events) { vlq(e.t - last, body); last = e.t; body.push(...e.data); }
    meta(body, 0, 0x2f, []);
    chunk(body);
  }
  return new Uint8Array(out);
}
