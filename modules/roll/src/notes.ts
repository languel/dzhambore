// The notes of a MIDI file, each with its beginning and its end. Pure, no DOM.
import { parseSmf } from '@dzhambore/midi/smf';

export interface RollNote {
  /** 0…15 */
  channel: number;
  midi: number;
  velocity: number;
  /** seconds */
  start: number;
  end: number;
}

export interface RollTune {
  /** in order of their beginnings */
  notes: RollNote[];
  duration: number;
  /** the channels that play, and their names as the file gives them ('' for none) */
  channels: { channel: number; name: string }[];
}

export function notesOf(file: ArrayBuffer | Uint8Array): RollTune {
  const { events, duration, channelNames } = parseSmf(file);
  const notes: RollNote[] = [];
  const open = new Map<number, RollNote>();
  for (const { t, data } of events) {
    const kind = data[0] & 0xf0, channel = data[0] & 15, id = channel * 128 + data[1];
    if (kind !== 0x90 && kind !== 0x80) continue;
    // (a note struck again before its end ends there)
    const before = open.get(id);
    if (before) before.end = t;
    open.delete(id);
    if (kind === 0x80 || !data[2]) continue;
    const note: RollNote = { channel, midi: data[1], velocity: data[2], start: t, end: duration };
    notes.push(note);
    open.set(id, note);
  }
  const channels = [...new Set(notes.map((n) => n.channel))].sort((a, b) => a - b).map((channel) => ({ channel, name: channelNames[channel] }));
  return { notes, duration, channels };
}
