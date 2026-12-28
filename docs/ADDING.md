# Adding a category or a model

An instrument has two halves that meet by its id. The **description** is for the page: a label, a compass, controls,
programs. The **core** is for the audio thread: the model. Nothing in `packages/` names an instrument, so neither half
needs a change there.

## 1. The model

A model is an object that takes events and fills buffers (`InstrumentCore` in `packages/engine/src/contract.ts`). How it
makes the sound is its own business. `SimpleCore` keeps the events in order and on their sample:

```ts
import { SimpleCore, type CoreEntry, type CoreOptions, type InstrumentEvent } from '@dzhambore/engine';

class SineCore extends SimpleCore {
  readonly id = 'sine';
  private hz = 0;
  private phase = 0;
  constructor(o: CoreOptions) {
    super(o.sampleRate, { level: 0.2, ...o.params });
  }
  protected handle(ev: InstrumentEvent) {
    if (ev.type === 'noteOn') this.hz = 440 * 2 ** ((ev.midi - 69) / 12);
    if (ev.type === 'noteOff') this.hz = 0;
  }
  protected render(L: Float32Array, R: Float32Array, from: number, to: number) {
    for (let i = from; i < to; i++) {
      this.phase += this.hz / this.fs;
      L[i] = R[i] = this.hz ? (this.params.level as number) * Math.sin(2 * Math.PI * this.phase) : 0;
    }
  }
  sounding = () => (this.hz ? [Math.round(69 + 12 * Math.log2(this.hz / 440))] : []);
  allSoundOff = () => void (this.hz = 0);
}

export const testCores: CoreEntry[] = [{ id: 'sine', models: { plain: { create: (o) => new SineCore(o) } } }];
```

The rules a core keeps:

* The result does not depend on the block size.
* The same events give the same samples. Randomness is seeded, by `player` for a second player of the instrument.
* It never waits. Anything slow or fetched (samples, network weights, a WebAssembly module, filter designs) is an
  **asset**: the description's `assets()` makes it on the page, and the core gets it in `o.assets` or `addAssets`.
* With `dry` it adds no room and no limiter: the mixing desk follows.

A model that needs more than the audio thread can give, such as a large network, can render ahead in a worker and send
its audio in as assets or through `Instrument.tell`. The host does not mind what a core plays back.

## 2. The description

```ts
import { control, type InstrumentSet } from '@dzhambore/engine';

export const test: InstrumentSet = {
  id: 'test', label: 'Test tones', blurb: 'One sine.',
  instruments: [{
    id: 'sine', label: 'Sine', family: 'electronic', blurb: 'A pure tone.',
    lo: 24, hi: 108, centre: 60, poly: 1, maxPlayers: 4,
    controls: [/* control(…), see instruments/voice/src/controls.ts */],
  }],
  banks: [{ bank: 20, label: 'Test', programs: [{ program: 0, id: 'sine', name: 'Sine', kind: 'model', voices: ['sine'] }] }],
};
```

`banks` says how MIDI reaches it: by bank and program, by `id` (`lockProgram(0, 'sine')`) or by the name of a line of
music (`names`). Banks taken: 0 is General MIDI, 8 the Balkan bank, 9 the throats, 10 the workbench.

## 3. Put it in the build

Make a package in `instruments/`, with the two halves as two exports (`.` and `./cores`), then add one line for each
half in `bundle/src/index.ts` and `bundle/src/cores.ts`. The tests in `bundle/test` say if the halves disagree.

The player page's index and maps are made from the descriptions, so the instrument is there with nothing more to write:
found by its name, `names`, `family`, blurb and category, and with a map of its live `controls`.

A category can also stay outside this repository. Build its cores as a worklet module that calls `registerCores`, and
add it to a running synth: `await synth.use(test, '/test-worklet.js')`.

## Another model for an instrument that is there

```ts
registerCores([{ id: 'violin', models: { neural: { create: (o) => new NeuralViolin(o) } } }]);
```

The violin keeps its default model. A harness swaps it with `synth.setModel('violin', 'neural')`, or asks for it at the
start with `createSynth(ctx, { models: { violin: 'neural' } })`. List the models in the description (`models: [{ id, label
}]`) and the player page shows a menu. In Node, `pnpm render violin a.wav --model neural` gives a file to compare.
