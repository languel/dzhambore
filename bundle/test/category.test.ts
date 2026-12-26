// A category of another kind, added from outside: its model is no physics but a recording played back, it needs an asset
// from the page, and it comes while the synth is running. Nothing in packages/ knows of it.
import { describe, expect, it } from 'vitest';
import { type Asset, coreIds, type CoreOptions, type Instrument, type InstrumentSet, modelsOf, registerCores, renderInstrument, SimpleCore } from '@dzhambore/engine';
import { createSynth } from '@dzhambore/midi';
import { SETS } from '../src/index.ts';

const FS = 48000;
interface Take extends Asset {
  key: string;
  x: Float32Array;
}

/** plays a take back at the pitch asked for: any model may stand here, a network or a WebAssembly module as well */
class TakeCore extends SimpleCore {
  readonly id = 'test-sampler';
  private readonly take: Float32Array;
  private readonly voices = new Map<number, { at: number; step: number; gain: number }>();
  constructor(o: CoreOptions) {
    super(o.sampleRate, o.params);
    this.take = (o.assets?.get('take') as Take | undefined)?.x ?? new Float32Array(1);
  }
  protected handle(ev: Parameters<SimpleCore['schedule']>[0]): void {
    if (ev.type === 'noteOn') this.voices.set(ev.midi, { at: 0, step: 2 ** ((ev.midi - 60) / 12), gain: ev.velocity / 127 });
    else if (ev.type === 'noteOff') this.voices.delete(ev.midi);
  }
  protected render(L: Float32Array | Float64Array, R: Float32Array | Float64Array, from: number, to: number): void {
    L.fill(0, from, to);
    for (const v of this.voices.values()) for (let i = from; i < to; i++, v.at += v.step) L[i] += v.gain * this.take[Math.floor(v.at) % this.take.length];
    for (let i = from; i < to; i++) R[i] = L[i];
  }
  sounding = (): number[] => [...this.voices.keys()];
  allSoundOff = (): void => this.voices.clear();
}
const take: Take = { key: 'take', x: Float32Array.from({ length: FS / 100 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * i) / (FS / 100))) };
const samples: InstrumentSet = {
  id: 'test-samples',
  label: 'Samples',
  blurb: 'A category of another kind.',
  instruments: [{ id: 'test-sampler', label: 'Sampler', family: 'sampled', blurb: 'One take.', lo: 36, hi: 84, centre: 60, poly: 8, controls: [], assets: async () => [take] }],
  banks: [{ bank: 99, label: 'Samples', programs: [{ program: 0, id: 'test-sampler', name: 'Sampler', kind: 'model', voices: ['test-sampler'], names: ['sampler'] }] }],
};

describe('a category from outside', () => {
  it('registers its model and plays it, whatever the block', () => {
    registerCores([{ id: 'test-sampler', models: { sampled: { create: (o) => new TakeCore(o) } } }]);
    const play = (quantum: number) =>
      renderInstrument({ instrument: 'test-sampler', sampleRate: FS, assets: new Map([[take.key, take]]), quantum, duration: 0.1, events: [{ time: 0.0101, event: { type: 'noteOn', midi: 60, velocity: 127 } }, { time: 0.08, event: { type: 'noteOff', midi: 60 } }] }).left;
    const a = play(128);
    expect(Math.max(...a)).toBeCloseTo(0.5, 2);
    expect([a[400], a[Math.round(0.081 * FS)]]).toEqual([0, 0]);
    expect(play(37)).toEqual(a);
  });

  it('adds a model to an instrument that is there, and leaves its default', () => {
    const before = modelsOf('violin');
    registerCores([{ id: 'violin', models: { sampled: { create: (o) => new TakeCore(o) } } }]);
    expect(modelsOf('violin')).toEqual([...before, 'sampled']);
    const { core } = renderInstrument({ instrument: 'violin', sampleRate: FS, duration: 0.01, events: [] });
    expect(core).not.toBeInstanceOf(TakeCore);
    expect(renderInstrument({ instrument: 'violin', model: 'sampled', sampleRate: FS, duration: 0.01, events: [] }).core).toBeInstanceOf(TakeCore);
  });

  it('joins a synth that is running, by bank, by id and by a line’s name; a model is swapped under a channel', async () => {
    const made: [string, string | undefined][] = [], gone: string[] = [];
    const node = () => ({ gain: { value: 1 }, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect() {}, disconnect() {} });
    const synth = await createSynth({ currentTime: 0, createGain: node, createDynamicsCompressor: node } as unknown as BaseAudioContext, {
      worklet: '',
      sets: SETS,
      studio: false,
      makeEngine: async (_ctx, def, o) => {
        made.push([def.id, o.model]);
        const no = () => {};
        return { params: {}, output: node(), connect: no, setParams: no, noteOn: no, noteOff: no, dispose: () => gone.push(def.id) } as unknown as Instrument;
      },
    });
    await expect(synth.lockProgram(0, 'test-sampler')).rejects.toThrow(/test-sampler/);
    await synth.use(samples);
    await synth.lockProgram(0, 'test-sampler');
    synth.name(1, 'Sampler');
    synth.controlChange(2, 0, 99);
    synth.programChange(2, 0);
    expect(synth.channels.slice(0, 3).map((c) => c.id)).toEqual(Array(3).fill('test-sampler'));

    synth.programChange(3, 40);
    await synth.prepare(3, 40);
    made.length = 0;
    await synth.setModel('violin', 'sampled');
    expect([made, gone]).toEqual([[['violin', 'sampled']], ['violin']]);
    synth.dispose();
  });

  it('may not take an id that is taken', async () => {
    expect(coreIds()).toContain('test-sampler');
    const { Catalog } = await import('@dzhambore/engine');
    expect(() => new Catalog([...SETS, { ...samples, instruments: [{ ...samples.instruments[0], id: 'violin' }] }])).toThrow(/two instruments/);
  });
});
