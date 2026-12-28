# Building a harness

A harness is whatever holds the engine: a page, an editor, a game. It decides what is played and when, draws what it
likes, and talks to the engine only through the calls below. This page is the reference. [INTEGRATING.md](INTEGRATING.md) goes through each
environment step by step, [SCORE.md](SCORE.md) explains the score and the piano roll, and [`starters/`](../starters) has small
ones to copy. `harnesses/player/src/main.ts` is a complete one.

## Files

`pnpm build` writes these to `dist/`; they need no bundler and no install. They are also published beside the player page,
under `https://languel.github.io/dzhambore/engine/`.

| File | Loaded by | What it has |
|---|---|---|
| `dzhambore.js` | the page | `createSynth`, `createEngine`, the categories |
| `worklet.js` | the audio thread; pass its URL as `worklet` | the models, the mixing desk |
| `abc.js` | the page, if wanted | ABC notation to MIDI (`tuneFromAbc`), a score (`createScore`) |
| `roll.js` | the page, if wanted | a piano roll of any MIDI file (`createRoll`), its notes (`notesOf`) |
| `mapping.js` | the page, if wanted | `Mappings`, `connectMidi` |
| `instruments.json` | any tool | every instrument, program and control as data |

Keep `LICENSE` and `licenses/` with them.

## Playing

`synth.send(bytes, time)` takes any MIDI message; `time` is the AudioContext's clock in seconds, and leaving it out means
now. Send a little ahead (100 to 200 ms) for exact timing. That call is all a sequencer or an editor needs. A Standard
MIDI File can be given whole instead: `await synth.load(bytes); synth.play()`.

A channel's instrument is chosen by the first of these that applies:

1. `synth.lockProgram(channel, id or number)`, which the music cannot change
2. bank select (CC 0) and program change: bank 8 is the Balkan bank, 9 the throats, 10 the workbench
3. the name of the line, from the file or `synth.name(channel, 'Гайда')`
4. the plain General MIDI program

`await synth.prepare(channel, program)` makes the players before the first note, so that it does not come late.

## Control maps

Every model names its controls, with units, ranges and a sentence on each (`synth.controls(channel)`).

* In units: `synth.set(channel, 'bowPressure', 0.6)`. Along its curve, 0 to 1: `synth.setNormalized(…)`.
* By MIDI CC: one CC per role on every instrument (71 force, 74 brightness, 79 place, 1 vibrato, and so on:
  `ROLE_CC` in `packages/midi/src/map.ts`). Change it with `controlMap`, `synth.setControlMap` or `synth.learn`.
  A map made and saved on the player page has a `controlMap` that `createSynth` takes as it is.
* By anything that moves: `synth.modulate(channel, control, (time) => value)`, or an expression through
  `modules/mapping`:

```js
const maps = new Mappings();
maps.attach(synth);
maps.map({ channel: 0, control: 'vibrato', expr: 'mix(0.2, 0.9, energy)' });
maps.input('energy', player.speed);      // whenever it changes
```

## One instrument, without the synth

```js
const engine = createEngine(ctx, { worklet: './worklet.js', sets: [balkan] });
const kaval = await engine.create('kaval');
kaval.connect(ctx.destination);
kaval.noteOn(74, 96);
```

`onVisual` gives what the instrument is doing about 30 times a second, for drawing it.

## Offline

`renderInstrument` renders in Node with no browser (`tools/render.ts`), and `renderOffline` in an OfflineAudioContext.
