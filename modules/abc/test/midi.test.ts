import { describe, expect, it } from 'vitest';
import abcjs from 'abcjs';
import { blankMarks } from '../src/perform.ts';
import { fixChannels } from '../src/midi-fix.ts';
import { EXAMPLES } from '../src/examples.ts';

/** the program and note channels of a standard MIDI file */
function channels(b: Uint8Array) {
  const progs: string[] = [], notes = new Set<number>();
  let running = 0;
  for (let p = 14; p < b.length; ) {
    const end = p + 8 + ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]);
    let q = p + 8;
    const vlq = () => { let v = 0, c; do { c = b[q++]; v = (v << 7) | (c & 127); } while (c & 128); return v; };
    while (q < end) {
      vlq();
      let st = b[q];
      if (st === 0xff) { q += 2; { const n = vlq(); q += n; } continue; }
      if (st & 0x80) { running = st; q++; } else st = running;
      if ((st & 0xf0) === 0xc0) progs.push(`${st & 15}:${b[q]}`);
      if ((st & 0xf0) === 0x90) notes.add(st & 15);
      q += (st & 0xf0) === 0xc0 || (st & 0xf0) === 0xd0 ? 1 : 2;
    }
    p = end;
  }
  return { progs, notes: [...notes].sort() };
}

describe('abcjs MIDI', () => {
  it('each voice’s program on the channel its notes are on', () => {
    const ex = EXAMPLES.find((e) => e.id === 'ode-to-joy')!;
    const raw = abcjs.synth.getMidiFile(ex.abc, { midiOutputType: 'binary' })[0] as Uint8Array;
    expect(channels(raw).progs).toEqual(['0:56', '0:60', '0:58']);
    const fixed = channels(fixChannels(raw));
    expect(fixed.progs).toEqual(['0:56', '1:60', '2:58']);
    expect(fixed.notes).toEqual([0, 1, 2]);
  });
  it('every example parses with no warnings and makes notes', () => {
    for (const ex of EXAMPLES) {
      // as the page reads it: its marks blanked (perform.ts)
      const abc = blankMarks(ex.abc);
      const tune = abcjs.parseOnly(abc)[0];
      expect(tune.warnings ?? [], ex.id).toEqual([]);
      const midi = fixChannels(abcjs.synth.getMidiFile(abc, { midiOutputType: 'binary' })[0] as Uint8Array);
      expect(channels(midi).notes.length, ex.id).toBeGreaterThan(0);
    }
  });
});
