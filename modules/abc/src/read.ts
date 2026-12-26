// What a harness asks of a piece of ABC or a MIDI file: its voices, its title, and the file to play.
import abcjs from 'abcjs';
import { blankMarks, performAbc, type PerformOptions } from './perform.ts';

export interface Voice {
  /** the ABC voice's id (V:1), or the MIDI track's place */
  id: string;
  name: string;
  channel: number;
}

export interface Tune {
  kind: 'abc' | 'midi';
  title: string;
  /** the ABC text (empty for a MIDI file) */
  abc: string;
  voices: Voice[];
  /** the parser's warnings, as text */
  warnings: string[];
  midi: Uint8Array;
}

const ABC_VOICE = /^\s*(?:\[\s*)?V:\s*([^\s\]]+)([^\]\n]*)/gm;

/** the voices of an ABC tune in the order abcjs gives them tracks */
export function abcVoices(abc: string): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  for (const m of abc.matchAll(ABC_VOICE)) {
    const id = m[1];
    const named = /(?:name|nm)\s*=\s*"([^"]*)"/.exec(m[2])?.[1];
    const had = out.find((v) => v.id === id);
    if (had) {
      if (named && had.name === `Voice ${id}`) had.name = named;
      continue;
    }
    out.push({ id, name: named ?? `Voice ${id}` });
  }
  return out.length ? out : [{ id: '1', name: 'Melody' }];
}

/** ABC to a Standard MIDI File whose voices each keep their own channel and program, as played (`%play`) */
export function abcToMidi(abc: string, opts: PerformOptions = {}): { midi: Uint8Array; title: string; warnings: string[] } {
  const parsed = abcjs.parseOnly(blankMarks(abc))[0];
  return {
    midi: performAbc(abc, opts),
    title: (parsed?.metaText?.title as string | undefined) ?? 'Untitled',
    warnings: (parsed?.warnings ?? []).map((w: string) => w.replace(/<[^>]+>/g, '')),
  };
}

/** each track's first note channel, in track order, and its name */
export function trackChannels(b: Uint8Array): { name: string; channel: number }[] {
  const res: { name: string; channel: number }[] = [];
  const u32 = (p: number) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
  for (let p = 8 + u32(4); p + 8 <= b.length; ) {
    const end = p + 8 + u32(p + 4);
    let q = p + 8, run = 0, name = '', ch = -1;
    const vlq = () => {
      let v = 0, c: number;
      do {
        c = b[q++];
        v = (v << 7) | (c & 127);
      } while (c & 128 && q < end);
      return v;
    };
    while (q < end && ch < 0) {
      vlq();
      let st = b[q];
      if (st === 0xff) {
        const type = b[q + 1];
        q += 2;
        const n = vlq();
        if (type === 3) name = new TextDecoder().decode(b.slice(q, q + n));
        q += n;
        continue;
      }
      if (st === 0xf0 || st === 0xf7) {
        q++;
        const n = vlq();
        q += n;
        continue;
      }
      if (st & 0x80) {
        run = st;
        q++;
      } else st = run;
      if ((st & 0xf0) === 0x90) ch = st & 15;
      q += (st & 0xf0) === 0xc0 || (st & 0xf0) === 0xd0 ? 1 : 2;
    }
    if (ch >= 0) res.push({ name, channel: ch });
    p = end;
  }
  return res;
}

export function tuneFromAbc(abc: string, opts?: PerformOptions): Tune {
  const { midi, title, warnings } = abcToMidi(abc, opts);
  const tracks = trackChannels(midi);
  return { kind: 'abc', title, abc, voices: abcVoices(abc).map((v, i) => ({ ...v, channel: tracks[i]?.channel ?? i })), warnings, midi };
}

export function tuneFromMidi(bytes: ArrayBuffer | Uint8Array, title = 'MIDI file'): Tune {
  const midi = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return { kind: 'midi', title, abc: '', voices: trackChannels(midi).map((t, i) => ({ id: String(i + 1), name: t.name || `Track ${i + 1}`, channel: t.channel })), warnings: [], midi };
}

/** split a file of several tunes (each begins with X:) */
export function splitTunes(text: string): string[] {
  const parts = text.replace(/\r\n?/g, '\n').split(/\n(?=X:)/);
  return parts.map((p) => p.trim()).filter((p) => /^X:/m.test(p) || /^K:/m.test(p));
}
