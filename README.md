# Dzhambore

A music engine of steerable instruments. Each instrument is a model that listens to notes and controllers and makes
sound, in a browser's audio thread or in Node. Instruments come in categories, and a category can use any kind of model:
the ones here are physical models, with no samples, and a sampler or a neural voice fits the same place.

**[Play it](https://languel.github.io/dzhambore/)**

| Category | Instruments |
|---|---|
| [`symphonic`](instruments/symphonic) | piano, violin, viola, cello, double bass, harp, flute, oboe, clarinet, bassoon, horn, trumpet, trombone, tuba, timpani, glockenspiel |
| [`balkan`](instruments/balkan) | kaval, gaida and its drone, zurna, gadulka, tambura, accordion, tapan, tarabuka, daire, Cretan lyra, kemenche, gusle, nyckelharpa, hurdy-gurdy |
| [`voice`](instruments/voice) | choir, chant |
| [`throat`](instruments/throat) | a low and a high voice, an overtone singer, a rusalka, a kikimora and a leshy, on simulated throats whose anatomy can be changed |
| [`workbench`](instruments/workbench) | 51 sketches from many places, not fitted to recordings: 12 strings (erhu, sitar, koto, earth harp…), 22 struck things (marimba, mbira, tabla, gongs, cimbalom…), 17 winds (ney, shakuhachi, duduk, didgeridoo, alphorn…) |

## Layout

| Folder | What it is | What it may know |
|---|---|---|
| `packages/engine` | The contract a model meets, the registry, the audio-thread host, offline rendering, DSP and analysis | nothing else here |
| `packages/studio` | The mixing desk: strips, hall, granular cloud, echo, master | the engine |
| `packages/midi` | A sixteen-channel synth over any categories: banks, programs, drum kits, controller maps, MIDI files | the engine, the desk |
| `instruments/*` | The categories: descriptions for the page, models for the audio thread | the engine (and a category it varies) |
| `modules/abc` | ABC notation to a performed MIDI file, and to a score that follows the clock | no engine |
| `modules/roll` | A piano roll of any MIDI file that follows the clock | no engine, only how a MIDI file is read |
| `modules/mapping` | Expressions and MIDI keyboards that move an instrument's controls | no engine |
| `bundle` | The one place that lists every category | everything above |
| `harnesses/player` | The demo page | everything above |
| `starters` | Small examples to copy: a first note, a score, a game, threeditor, artistmodelstudio | the built files |

A test holds these borders (`bundle/test/bundle.test.ts`).

## Use it in a project

`pnpm build` writes plain ES modules to `dist/`. Copy the folder, or load it from the published page.

```js
import { createSynth } from './dist/dzhambore.js';

const ctx = new AudioContext();                                    // from a click: browsers ask for one
const synth = await createSynth(ctx, { worklet: './dist/worklet.js' });
synth.output.connect(ctx.destination);

await synth.lockProgram(0, 'kaval');                               // or MIDI bank and program numbers
synth.send([0x90, 74, 96]);                                        // a MIDI message, now
synth.send([0x80, 74, 0], ctx.currentTime + 1);                    // or at a time on the audio clock
synth.set(0, 'vibrato', 0.1);                                      // a model's control, in its own units
```

* [starters](starters): small examples to copy, with a [score that plays](https://languel.github.io/dzhambore/starters/score/)
* [docs/INTEGRATING.md](docs/INTEGRATING.md): web pages, games, threeditor, artistmodelstudio, step by step
* [docs/SCORE.md](docs/SCORE.md): how the score, the piano roll and the playback work
* [docs/HARNESS.md](docs/HARNESS.md): the reference: files, controls, mappings, one instrument without the synth

## Extend it

A new category, or another model for an instrument that is there, needs no change to the engine:
[docs/ADDING.md](docs/ADDING.md).

## Work on it

```sh
pnpm install
pnpm dev                                   # the player page
pnpm test                                  # everything, about five minutes
pnpm exec vitest run packages modules bundle harnesses   # the quick part
pnpm render kaval kaval.wav                # one instrument to a file
```

## Origin and licence

MIT. The engine and the symphonic instruments come from [instruments](https://github.com/wustep/instruments) by
Stephen Wu, by way of [instruments-balkans](https://github.com/languel/instruments-balkans), where the Balkan instruments
and the voices were made. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
