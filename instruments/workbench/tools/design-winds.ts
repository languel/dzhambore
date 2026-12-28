// The winds' tubes, made ahead of time: placing an instrument's holes and playing every note to correct it takes seconds
// (winddesign.ts), too long for the audio thread or for a page about to play. Writes src/cores/winds.json:
//   npx tsx instruments/workbench/tools/design-winds.ts
// Some minutes; each instrument is a process of its own.
//
// Each tube keeps the fingerings its recipe has, in their places. After them come the semitones a keyboard asks for and
// the recipe's scale leaves out, or does not speak surely: the note with more wind, the next hole half open, or a little
// tube let out (the model's own slide), each played and corrected by ear. Where none is sure, the note may have a tube of
// its own: the same one made a little larger or smaller. "Surely" is at 44.1 and 48 kHz, softer and harder, and with
// other noise in the breath: a tube near the edge of a register goes over it at the least of these. What is printed at
// the end is not sure at all of them.
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { WindInstrument, type Fingering, type PipeSpec, type WindSpec } from '../src/cores/fdwind.ts';
import { hz, midiOf, pitchNear } from '../src/cores/winddesign.ts';
import { fromWindRecipe, WIND_RECIPES } from '../src/cores/windinstruments.ts';

const CLOSE = 25;
/** the grid follows the page's sample rate, and a note may speak at one and not at the other */
const RATES = [44100, 48000];
/** cents from its note that a fingering sounds, played as a key plays it (null: it does not speak) */
function heard(pipe: PipeSpec, f: Fingering, fs: number, breath = 0.8, seed = 0): number | null {
  // (a tube's place among the others seeds its noise)
  const inst = new WindInstrument(fs, { name: '', gain: 0.02, pipes: Array.from({ length: seed + 1 }, () => ({ ...pipe, drone: false, notes: [f] })) });
  inst.room = 0;
  inst.hold(seed, 0, breath);
  const L = new Float32Array(Math.round(0.4 * fs));
  inst.process(L, new Float32Array(L.length), L.length);
  const [got, periodic] = pitchNear(L.subarray(Math.round(0.15 * fs)), fs, hz(f.midi), true);
  return got && periodic > 0.8 ? 100 * (midiOf(got) - f.midi) : null;
}
/** cents from `midi` a fingering sounds, midway between the two rates (null: at one of them it does not speak, or the
 *  two are far apart) */
function off(pipe: PipeSpec, f: Fingering): number | null {
  const cents: number[] = [];
  for (const fs of RATES) {
    const c = heard(pipe, f, fs);
    if (c === null) return null;
    cents.push(c);
  }
  return Math.abs(cents[0] - cents[1]) < 40 ? (cents[0] + cents[1]) / 2 : null;
}
/** how surely a fingering speaks: the share of both rates, three breaths and three seeds of the noise at which it is on
 *  its note and not in another register. 0 where it is out of tune even at the breath it is tuned at */
function sure(pipe: PipeSpec, f: Fingering): number {
  if (Math.abs(off(pipe, f) ?? 99) > 35) return 0;
  let on = 0;
  for (const fs of RATES) for (const breath of [0.76, 0.8, 0.9]) for (const seed of [0, 1, 2]) if (Math.abs(heard(pipe, f, fs, breath, seed) ?? 999) < 60) on++;
  return on / 18;
}
/** the surest found so far, and whether to stop looking */
class Best<T> {
  value: T | null = null;
  sure = 0;
  offer(value: T | null, sure: number): boolean {
    if (value && sure > this.sure) [this.value, this.sure] = [value, sure];
    return this.sure === 1;
  }
}
/** more wind, in the note's own fingering: near the edge of a register it is what keeps a reed on its note */
const WIND = [1, 1.15, 1.3, 1.45];

/** the value of x in [a, b] at which the fingering is in tune, its pitch falling (or rising) with x */
function settle(pipe: PipeSpec, make: (x: number) => Fingering, a: number, b: number, rising: boolean): { f: Fingering; cents: number } | null {
  let best: { f: Fingering; cents: number } | null = null;
  for (let i = 0; i < 9; i++) {
    const f = make((a + b) / 2), c = off(pipe, f);
    if (c !== null && (!best || Math.abs(c) < Math.abs(best.cents))) best = { f, cents: c };
    if (c !== null && Math.abs(c) < 4) break;
    // (one that does not speak says nothing: try nearer the end that is known to)
    if (c === null) b = (a + b) / 2;
    else if (c > 0 === rising) b = (a + b) / 2;
    else a = (a + b) / 2;
  }
  return best && Math.abs(best.cents) < CLOSE ? best : null;
}

function semitone(pipe: PipeSpec, from: Fingering[], midi: number, best: Best<Fingering>): void {
  const below = from.filter((f) => f.midi < midi).sort((a, b) => b.midi - a.midi)[0];
  const above = from.filter((f) => f.midi > midi).sort((a, b) => a.midi - b.midi);
  const lips = pipe.exciter === 'lips';
  const offer = (got: { f: Fingering } | null) => best.offer(got?.f ?? null, got ? sure(pipe, got.f) : 0);
  for (const wind of lips ? [1] : WIND) {
    const blown = (f: Fingering): Fingering => (wind === 1 ? f : { ...f, push: (f.push ?? 1) * wind });
    if (!lips && below && above[0] && !below.reg === !above[0].reg) {
      const lo = blown(below), hi = above[0];
      if (offer(settle(pipe, (x) => ({ ...lo, midi, lip: hz(midi), holes: lo.holes.map((h, i) => h + x ** 2 * (hi.holes[i] - h)) }), 0, 1, true))) return;
    }
    for (const hi of above.slice(0, 3).map(blown)) {
      const longer = 2 ** ((hi.midi - midi) / 12), length = pipe.length + (hi.slide ?? 0);
      const lip = lips ? hi.lip! / longer : hz(midi);
      if (offer(settle(pipe, (x) => ({ ...hi, midi, lip, slide: (hi.slide ?? 0) + x }), 0, 2 * length * (longer - 1), false))) return;
    }
  }
}

/** the same tube in another size, on one note: every length and width by the same ratio, the reed with them */
function resized(pipe: PipeSpec, from: Fingering[], midi: number, best: Best<PipeSpec>): void {
  for (const wind of pipe.exciter === 'lips' ? [1] : WIND)
    for (const f of [...from].sort((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi)).slice(0, 5)) {
      let k = 2 ** ((f.midi - midi) / 12);
      for (let pass = 0; pass < 5; pass++) {
        const hole = (h: { x: number; r: number }) => ({ x: h.x * k, r: h.r * k });
        const note: Fingering = { ...f, midi, lip: f.lip && (pipe.exciter === 'lips' ? f.lip / k : hz(midi)), slide: f.slide && f.slide * k, ...(wind === 1 ? {} : { push: (f.push ?? 1) * wind }) };
        const made: PipeSpec = { ...pipe, length: pipe.length * k, radii: pipe.radii.map((r) => r * k), holes: pipe.holes.map(hole), ...(pipe.register ? { register: hole(pipe.register) } : {}), volume: pipe.volume * k ** 3, reed: { ...pipe.reed, hz: pipe.reed.hz / k }, jet: { ...pipe.jet, r: pipe.jet.r * k }, notes: [note] };
        const c = off(made, note);
        if (c === null) break;
        if (Math.abs(c) < 8) {
          if (best.offer(made, sure(made, note))) return;
          break;
        }
        k *= 2 ** (c / 1200);
      }
    }
}

const whole = (m: number) => Math.abs(m - Math.round(m)) < 0.12;
function design(id: string): WindSpec {
  const recipe = WIND_RECIPES[id];
  const spec = fromWindRecipe(recipe);
  const missing: string[] = [];
  const pipe = spec.pipes[0];
  // (pan pipes: a tube to a note, so each note's neighbours are other tubes)
  const tubes = recipe.kind === 'pipes' ? [...spec.pipes] : null;
  const known = [...pipe.notes];
  // (the didgeridoo's lips, set where the recipe looks for them, find only its first toot: its drone is under it)
  if (id === 'didgeridoo') known.push({ midi: 44.74, holes: [], lip: 99, slide: 0 });
  const all = tubes ? tubes.map((p) => p.notes[0].midi) : known.map((f) => f.midi);
  const lo = id === 'didgeridoo' ? 36 : Math.ceil(Math.min(...all) - 0.12), hi = Math.floor(Math.max(...all) + 0.12);
  for (let m = lo; m <= hi; m++) {
    // (what is there already, then its semitone, then a tube: the later must be the surer to be taken)
    const there = new Best<Fingering>();
    for (const p of tubes ?? [pipe]) for (const f of p.notes) if (whole(f.midi) && Math.round(f.midi) === m) there.offer(f, sure(p, f));
    if (there.sure === 1) continue;
    const more = new Best<Fingering>(), other = new Best<PipeSpec>();
    more.sure = there.sure;
    if (!tubes) {
      if (there.value) for (const wind of pipe.exciter === 'lips' ? [] : WIND.slice(1)) {
        const f = { ...there.value, push: (there.value.push ?? 1) * wind };
        if (more.offer(f, sure(pipe, f))) break;
      }
      if (more.sure < 1) semitone(pipe, known.filter((k) => Math.round(k.midi) !== m || !whole(k.midi)), m, more);
    }
    other.sure = more.sure;
    if (more.sure < 1) {
      if (tubes) [...tubes].sort((a, b) => Math.abs(a.notes[0].midi - m) - Math.abs(b.notes[0].midi - m)).slice(0, 5).some((p) => (resized(p, p.notes, m, other), other.sure === 1));
      else resized(pipe, known, m, other);
    }
    if (other.value) spec.pipes.push(other.value);
    else if (more.value) pipe.notes.push(more.value);
    if (other.sure === 0) missing.push(`${m}`);
    else if (other.sure < 1) missing.push(`${m} (${Math.round(100 * other.sure)}%)`);
  }
  const own = spec.pipes.filter((p) => !p.drone).flatMap((p) => p.notes.map((f) => +f.midi.toFixed(2))).sort((a, b) => a - b);
  const count = spec.pipes.filter((p) => !p.drone).length;
  console.error(id.padEnd(12), own.join(' '), count > 1 ? `· ${count} tubes` : '', missing.length ? `· not sure of: ${missing.join(' ')}` : '');
  return spec;
}

if (process.argv[2]) process.stdout.write(JSON.stringify(design(process.argv[2])));
else {
  const out: Record<string, WindSpec> = {};
  const ids = Object.keys(WIND_RECIPES);
  const left = [...ids];
  const work = async () => {
    for (let id = left.pop(); id; id = left.pop()) {
      const { stdout, stderr } = await promisify(execFile)(process.execPath, [...process.execArgv, import.meta.filename, id], { maxBuffer: 1 << 26 });
      out[id] = JSON.parse(stdout) as WindSpec;
      process.stderr.write(stderr);
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, work));
  writeFileSync(join(import.meta.dirname, '../src/cores/winds.json'), JSON.stringify(Object.fromEntries(ids.map((id) => [id, out[id]]))) + '\n');
}
