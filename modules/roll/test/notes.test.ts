import { describe, expect, it } from 'vitest';
import { notesOf } from '../src/notes.ts';

/** a file of one track at 120 bpm, 480 ticks a quarter: [ticks since the last event, ...bytes] */
const file = (...events: number[][]): Uint8Array => {
  const body = [...events.flatMap(([dt, ...bytes]) => [0x80 | (dt >> 7), dt & 0x7f, ...bytes]), 0, 0xff, 0x2f, 0];
  const u32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 0, 0, 1, 480 >> 8, 480 & 255, 0x4d, 0x54, 0x72, 0x6b, ...u32(body.length), ...body]);
};

describe('the notes of a file', () => {
  it('have their beginnings and ends in seconds, by channel', () => {
    const { notes, duration, channels } = notesOf(file([0, 0x90, 60, 100], [240, 0x91, 40, 80], [240, 0x80, 60, 0], [480, 0x91, 40, 0]));
    expect(notes).toEqual([
      { channel: 0, midi: 60, velocity: 100, start: 0, end: 0.5 },
      { channel: 1, midi: 40, velocity: 80, start: 0.25, end: 1 },
    ]);
    expect(duration).toBe(1);
    expect(channels.map((c) => c.channel)).toEqual([0, 1]);
  });
  it('a note struck again ends there, and one never let go ends with the file', () => {
    const { notes } = notesOf(file([0, 0x90, 60, 100], [480, 0x90, 60, 90], [480, 0xb0, 7, 100]));
    expect(notes.map((n) => [n.start, n.end])).toEqual([[0, 0.5], [0.5, 1]]);
  });
  it('a file with no notes has none', () => {
    expect(notesOf(file([0, 0xc0, 5]))).toEqual({ notes: [], duration: 0, channels: [] });
  });
});
