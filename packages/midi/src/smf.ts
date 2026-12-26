// A Standard MIDI File as a synth hears it: every channel message of every track, in time order, in seconds through the
// file’s tempo map. Pure, no DOM.

export interface SmfEvent {
  /** seconds from the start */
  t: number;
  /** the channel message: status (with its channel) and one or two data bytes */
  data: [number, number, number] | [number, number];
}

export interface Smf {
  format: number;
  events: SmfEvent[];
  /** the last event's time, seconds */
  duration: number;
  /** each track's name (meta 3), '' for none */
  names: string[];
  /** each channel's name (16): the name of the first named track that plays a note on it, '' for none */
  channelNames: string[];
}

/** a name as written: UTF-8 (a Cyrillic "Гайда"), else Latin-1 (an older file's bytes) */
const text = (bytes: Uint8Array): string => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
  } catch {
    return new TextDecoder('latin1').decode(bytes).trim();
  }
};

/** what sorts first among events on one tick: controllers and programs, then note-offs, then note-ons */
const rank = (status: number, d2: number): number => {
  const k = status & 0xf0;
  if (k === 0x90 && d2 > 0) return 2;
  if (k === 0x80 || k === 0x90) return 1;
  return 0;
};

export function parseSmf(input: ArrayBuffer | Uint8Array): Smf {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  let p = 0;
  const u32 = () => ((b[p++] << 24) | (b[p++] << 16) | (b[p++] << 8) | b[p++]) >>> 0;
  const u16 = () => (b[p++] << 8) | b[p++];
  const vlq = () => {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const c = b[p++];
      v = (v << 7) | (c & 0x7f);
      if (!(c & 0x80)) break;
    }
    return v;
  };
  const tag = () => String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]);
  // (a RIFF-wrapped file, .rmi: its data chunk holds the SMF)
  if (tag() === 'RIFF') {
    p = 12;
    while (p + 8 <= b.length && tag() !== 'data') {
      p += 4;
      p += u32();
    }
    p += 8;
  }
  if (tag() !== 'MThd') throw new Error('not a Standard MIDI File');
  p += 4;
  const hlen = u32();
  const start = p;
  const format = u16();
  const ntracks = u16();
  const division = u16();
  p = start + hlen;
  if (division & 0x8000) throw new Error('SMPTE time division is not supported');

  type Raw = { tick: number; order: number; status: number; d1: number; d2: number; tempo?: number };
  const raw: Raw[] = [];
  const names: string[] = [];
  const channelNames: string[] = Array.from({ length: 16 }, () => '');
  let order = 0;
  for (let tr = 0; tr < ntracks && p + 8 <= b.length; tr++) {
    if (tag() !== 'MTrk') {
      // an unknown chunk: skip it
      p += 4;
      p += u32();
      tr--;
      continue;
    }
    p += 4;
    const len = u32();
    const end = Math.min(b.length, p + len);
    let tick = 0;
    let running = 0;
    names[tr] = '';
    const played = new Set<number>();
    while (p < end) {
      tick += vlq();
      let status = b[p];
      if (status < 0x80) status = running;
      else p++;
      if (status === 0xff) {
        const type = b[p++];
        const l = vlq();
        if (type === 0x51 && l === 3) raw.push({ tick, order: order++, status: 0xff, d1: 0, d2: 0, tempo: (b[p] << 16) | (b[p + 1] << 8) | b[p + 2] });
        else if (type === 0x03 && !names[tr]) names[tr] = text(b.subarray(p, p + l));
        p += l;
        if (type === 0x2f) break;
        continue;
      }
      if (status === 0xf0 || status === 0xf7) {
        p += vlq();
        continue;
      }
      if (status < 0x80) break; // running status with nothing to run: a broken track
      running = status;
      const k = status & 0xf0;
      const d1 = b[p++];
      const d2 = k === 0xc0 || k === 0xd0 ? -1 : b[p++];
      raw.push({ tick, order: order++, status, d1, d2 });
      if (k === 0x90 && d2 > 0) played.add(status & 15);
    }
    for (const ch of played) if (names[tr] && !channelNames[ch]) channelNames[ch] = names[tr];
    p = end;
  }
  raw.sort((x, y) => x.tick - y.tick || rank(x.status, x.d2) - rank(y.status, y.d2) || x.order - y.order);

  // ticks to seconds through the tempo changes (120 bpm until the first)
  const events: SmfEvent[] = [];
  let usPerQ = 500000;
  let lastTick = 0;
  let t = 0;
  for (const r of raw) {
    t += ((r.tick - lastTick) * usPerQ) / division / 1e6;
    lastTick = r.tick;
    if (r.status === 0xff) {
      usPerQ = r.tempo!;
      continue;
    }
    events.push({ t, data: r.d2 < 0 ? [r.status, r.d1] : [r.status, r.d1, r.d2] });
  }
  return { format, events, duration: events.length ? events[events.length - 1].t : 0, names, channelNames };
}
