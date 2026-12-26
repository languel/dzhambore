// A MIDI keyboard into anything that takes MIDI messages, and its knobs into the mappings' inputs.
import type { Mappings } from './mappings.ts';

/** a message's controllers as inputs: midi.cc74, midi.note, midi.velocity, midi.bend, midi.pressure, each 0…1 */
export function readMidiInputs(maps: Pick<Mappings, 'input'>, d: ArrayLike<number>): void {
  switch (d[0] & 0xf0) {
    case 0xb0:
      return maps.input(`midi.cc${d[1]}`, d[2] / 127);
    case 0x90:
      if (!d[2]) return;
      maps.input('midi.note', d[1] / 127);
      return maps.input('midi.velocity', d[2] / 127);
    case 0xe0:
      return maps.input('midi.bend', (d[1] | (d[2] << 7)) / 16383);
    case 0xd0:
      return maps.input('midi.pressure', d[1] / 127);
  }
}

/** play from every MIDI input of the browser: messages go to `channel` (or their own). Returns the inputs' names and
 *  a stop */
export async function connectMidi(send: (bytes: number[]) => void, opts: { channel?: number | null; mappings?: Pick<Mappings, 'input'> } = {}): Promise<{ inputs: string[]; stop: () => void }> {
  if (!navigator.requestMIDIAccess) throw new Error('this browser has no Web MIDI');
  const access = await navigator.requestMIDIAccess();
  const heard = (e: MIDIMessageEvent) => {
    const d = e.data;
    if (!d || d.length < 2) return;
    if (opts.mappings) readMidiInputs(opts.mappings, d);
    const out = Array.from(d), st = d[0] & 0xf0;
    if (opts.channel != null && st >= 0x80 && st < 0xf0) out[0] = st | (opts.channel & 15);
    send(out);
  };
  const hook = (input: MIDIInput) => input.addEventListener('midimessage', heard);
  const changed = (e: Event) => {
    const port = (e as MIDIConnectionEvent).port;
    if (port?.type === 'input' && port.state === 'connected') hook(port as MIDIInput);
  };
  access.inputs.forEach(hook);
  access.addEventListener('statechange', changed);
  return {
    inputs: [...access.inputs.values()].map((i) => i.name ?? i.id),
    stop() {
      access.removeEventListener('statechange', changed);
      access.inputs.forEach((i) => i.removeEventListener('midimessage', heard));
    },
  };
}
