/**
 * abcjs writes each voice as a track whose notes are on the voice's own channel, but a voice's `%%MIDI program`
 * (and the controllers it writes at the top: volume, pan, reverb) on channel 1 whatever the voice. Played as it
 * is, every voice would take the last voice's program. This puts each track's channel messages on the channel its
 * notes are on. A track with no notes is left as it is. Pure, no DOM: tested in Node.
 */
export function fixChannels(input: Uint8Array): Uint8Array {
  const b = new Uint8Array(input);
  const u32 = (p: number) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
  let p = 8 + u32(4);
  while (p + 8 <= b.length) {
    const len = u32(p + 4);
    const start = p + 8, end = Math.min(b.length, start + len);
    const statuses = walk(b, start, end);
    const note = statuses.find((s) => (b[s] & 0xe0) === 0x80);
    if (note !== undefined) {
      const ch = b[note] & 0x0f;
      for (const s of statuses) b[s] = (b[s] & 0xf0) | ch;
    }
    p = end;
  }
  return b;
}

/** the offsets of a track's channel-message status bytes (running status: the byte that set it) */
function walk(b: Uint8Array, p: number, end: number): number[] {
  const out: number[] = [];
  let running = -1;
  const vlq = () => {
    let v = 0, c: number;
    do {
      c = b[p++];
      v = (v << 7) | (c & 0x7f);
    } while (c & 0x80 && p < end);
    return v;
  };
  while (p < end) {
    vlq();
    let st = b[p];
    if (st === 0xff) {
      p += 2;
      { const n = vlq(); p += n; }
      continue;
    }
    if (st === 0xf0 || st === 0xf7) {
      p++;
      { const n = vlq(); p += n; }
      continue;
    }
    if (st & 0x80) {
      running = p;
      p++;
    } else if (running < 0) break;
    else st = b[running];
    if (st < 0xf0 && !out.includes(running)) out.push(running);
    p += (st & 0xf0) === 0xc0 || (st & 0xf0) === 0xd0 ? 1 : 2;
  }
  return out;
}
