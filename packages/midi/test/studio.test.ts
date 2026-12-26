// The synth and the desk: every channel's engines dry, a lead with two more either side, and the strips told who plays.
import { describe, expect, it } from 'vitest';
import type { Instrument } from '@dzhambore/engine';
import { SETS } from '@dzhambore/bundle';
import type { StudioPatch } from '@dzhambore/studio';
import { createSynth, type Side } from '../src/index.ts';

interface Made {
  instrument: string;
  channel: number;
  dry?: boolean;
  side?: Side;
  player?: number;
  on: [number, number, number | undefined][];
  gone: number;
}
async function gmWith(o: { studio?: boolean; sections?: boolean } = {}) {
  const made: Made[] = [], sent: StudioPatch[] = [];
  const node = () => ({ gain: { value: 1, setTargetAtTime() {} }, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect() {}, disconnect() {} });
  const ctx = { currentTime: 0, createGain: node, createDynamicsCompressor: node } as unknown as BaseAudioContext;
  const gm = await createSynth(ctx, {
    worklet: '', sets: SETS, ...o,
    makeStudio: (hear) => hear((p) => sent.push(p)),
    makeEngine: async (_c, def, e) => {
      const m: Made = { instrument: def.id, channel: e.channel, dry: e.dry, side: e.side, player: e.player, on: [], gone: 0 };
      made.push(m);
      const no = () => {};
      return { ready: Promise.resolve(), params: {}, output: { gain: { value: 1, setTargetAtTime() {} } }, connect: no, setParams: no, bend: no, sustain: no, control: no, softPedal: no, sostenuto: no, allNotesOff: no, clearScheduled: no, panic: no, noteOff: no, noteOn: (n: number, v: number, t?: number) => m.on.push([n, v, t]), dispose: () => m.gone++ } as unknown as Instrument;
    },
  });
  return { gm, made, sent };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('the synthesizer on the desk', () => {
  it('a kaval is a lead and two more, each its own player, either side, a little later and quieter', async () => {
    const { gm, made } = await gmWith();
    gm.name(0, 'Kaval');
    await gm.prepare(0, 'kaval');
    gm.noteOn(0, 74, 90, 1);
    await settle();
    expect(made.map((m) => [m.instrument, m.dry])).toEqual(Array(3).fill(['kaval', true]));
    expect(new Set(made.map((m) => m.player)).size).toBe(3);
    expect([made[0].side, Math.sign(made[1].side!.pan), Math.sign(made[2].side!.pan)]).toEqual([undefined, -1, 1]);
    const [a, b, c] = made.map((m) => m.on[0]);
    expect(a.slice(0, 2)).toEqual([74, 90]);
    for (const x of [b, c]) {
      expect(x[0]).toBe(74);
      expect(x[1]).toBeLessThan(90);
      expect(x[2]! - a[2]!).toBeGreaterThan(0.004);
      expect(x[2]! - a[2]!).toBeLessThan(0.04);
    }
    gm.dispose();
    expect(made.every((m) => m.gone === 1)).toBe(true);
  });
  it('tells the desk who is on each strip, and CC 10 and the room move it', async () => {
    const { gm } = await gmWith();
    gm.name(0, 'Kaval');
    await gm.prepare(0, 'kaval');
    const st = gm.studio!, level = st.state.hall.level;
    expect(st.state.strips[0].cut).toBe(150);
    gm.controlChange(0, 10, 0);
    expect(st.state.strips[0].pan).toBeLessThan(-0.7);
    gm.setRoom(1);
    expect(st.state.hall.level).toBeGreaterThan(level);
    st.setScene('cloud');
    expect([st.scene, st.players, st.state.strips[0].pan < -0.7]).toEqual(['cloud', 1, true]);
    expect(() => st.setScene('nowhere')).toThrow(/no scene/);
  });
  it('without sections one engine a player; without the studio no desk, and engines with their own room', async () => {
    const one = await gmWith({ sections: false });
    await one.gm.prepare(0, 'kaval');
    expect(one.made.length).toBe(1);
    const old = await gmWith({ studio: false });
    await old.gm.prepare(0, 'kaval');
    expect([old.made.length, old.made[0].dry, old.gm.studio]).toEqual([1, false, null]);
  });
});
