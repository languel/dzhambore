# Using the engine in your project

Pick the environment nearest to yours. Every one of them does the same four things:

1. Make an `AudioContext` in a click. Browsers give no sound before one.
2. Make the synth from the built files, and connect its `output`.
3. Send MIDI messages, each with the time it should sound.
4. Read the synth's clock to draw.

| Environment | Start from | Has it been run? |
|---|---|---|
| [A web page](#a-web-page) | `starters/first-note`, `starters/score` | Yes, in Chromium, on every change |
| [A game on the web](#a-game-on-the-web) | `starters/game` | Yes, in Chromium, on every change |
| [threeditor](#threeditor) | `starters/threeditor` | Yes, in threeditor's `Player`; not by hand in its editor |
| [artistmodelstudio](#artistmodelstudio) | `starters/artistmodelstudio` | Yes, with its score runner; not in the whole app |
| [Unity or Godot, exported to the web](#unity-and-godot) | the bridge below | **No** |
| [A native game (Unity, Unreal, Godot)](#native-games) | rendered WAV files | The rendering, yes; the import into an engine, **no** |

[HARNESS.md](HARNESS.md) is the reference for the calls used here.

## A web page

```html
<button id="play">Play</button>
<script type="module">
  const ENGINE = 'https://languel.github.io/dzhambore/engine/'; // or your own copy
  document.getElementById('play').onclick = async () => {
    const ctx = new AudioContext();
    const { createSynth } = await import(ENGINE + 'dzhambore.js');
    const synth = await createSynth(ctx, { worklet: ENGINE + 'worklet.js' });
    synth.output.connect(ctx.destination);
    await synth.lockProgram(0, 'kaval');
    synth.send([0x90, 74, 96]);                       // now
    synth.send([0x80, 74, 0], ctx.currentTime + 1);   // in a second
  };
</script>
```

What usually goes wrong:

* **Silence.** The context was made outside a click, or is `suspended`: call `ctx.resume()` in the click, before any `await`.
* **The worklet does not load.** Audio worklets need HTTPS or `localhost`. Files on another site need the header
  `Access-Control-Allow-Origin`; GitHub Pages sends it.
* **A content security policy.** The worklet is loaded from a `blob:` address, and from its own address if that is refused.
  Allow one of the two in `script-src`.
* **A bundler.** Leave the engine's files out of it: put them in the folder that is copied as it is (`public/` in Vite) and
  import them by their address. `worklet.js` has to stay a file of its own.
* **Two of everything.** Make one context and one synth for the page, and call `synth.dispose()` when it goes.

The files have no TypeScript declarations yet. The interfaces are in `packages/midi/src/synth.ts` and
`packages/engine/src/engine.ts`.

## A game on the web

`starters/game/game.js` uses no library. The `Band` class is the part to take, and it works the same in three.js or any
other loop.

* **Instruments in space.** `createEngine` gives instruments one at a time, each with its own `output`, so each can go through
  a `PannerNode` where it stands. Move `ctx.listener` with the camera or the player.
* **Send ahead.** Once a frame, send the notes of the next 150 ms with their times on `ctx.currentTime`. A slow frame then
  does not make a late note.
* **Draw at the time, not at the sending.** Keep what was sent with its time, and show it when the clock gets there.
* **Let the game move the music.** The starter turns speed into velocity. A model's own controls move while a note sounds:
  `instrument.setParams({ breath: 1.6 })`, or `synth.modulate(channel, 'breath', () => game.danger)` with the synth. The
  names for each instrument are in `instruments.json`.
* **A hidden tab** draws no frames. Suspend the context with it and resume it after.
* **Cost.** Every instrument is computed as it plays. Begin with a few, and test on the slowest device you care about.

For a tune that only has to play in the background, use the synth: `await synth.load(midiFile); synth.play()`.

## threeditor

[threeditor](https://github.com/languel/threeditor) runs a script on an object.

1. Select an object, then **Add Component → Add Script**.
2. Paste [`starters/threeditor/tune.editor.js`](../starters/threeditor/tune.editor.js).
3. Press Play. The tune is on the timeline, and **Controls** has the instrument, the force and the bounce.

How it fits:

* `player.setTransport({ time, duration, playing, play, pause, seek, still })` makes the tune the scene's clock, so play,
  scrubbing and keyed animation follow it.
* Each note goes out as the event `dzhambore.note` when it is heard, for Logic Nodes and other scripts
  (`player.streams.on('dzhambore.note', …)`).
* `stop()` disposes of the synth. A script that leaves its context open adds one with every Play.
* For a published piece, put the engine's files with the project and change **Engine files** to their address.

The tune is the `ABC` text in the script. To play from the scene instead, take the tune out and call
`synth.noteOn(channel, note, velocity)` from `update()` or from a stream.

## artistmodelstudio

[artistmodelstudio](https://github.com/languel/artistmodelstudio)'s scores send MIDI bytes with `performance.now()` times to
their outputs. [`dzhambore-output.js`](../starters/artistmodelstudio/dzhambore-output.js) is such an output, with the same
calls as the built-in sound (`src/score/outputs/gm.js`).

Copy the file into `src/score/outputs/`. Then, where the app makes its `ScorePlayer`:

```js
import { createDzhamboreOutput } from '../score/outputs/dzhambore-output.js';

const out = createDzhamboreOutput({ programs: { 1: 'kaval', 2: 'gadulka' } }); // channels from 1
this.score.extra.add(out);              // beside the built-in sound
this.score.setSound({ gm: false });     // or in its place
playButton.addEventListener('click', () => out.resume());
```

An output in `extra` gets the score's messages before the scene's mixer, so mutes and channel instruments set there do not
reach it. To have them, send to it from `this.mix.send` in `scorePlayer.js`, where the built-in sound is sent to.

**When the studio is embedded in your page**, it sends no MIDI to the host. Start it with
`{ clock: 'host', transport: false, sound: false }` and turn its score events into notes yourself:

```js
editor.subscribeScore({ hz: 25 }, () => {}, (event) => {
  if (event.phase !== 'entry') return;
  const note = 62 + Math.round(12 * (1 - event.y)); // y is 0 at the top
  const when = ctx.currentTime + Math.max(0, event.t - clock.time);
  synth.noteOn(0, note, 96, when);
  synth.noteOff(0, note, when + 0.4);
});
```

This follows the studio's `src/demo/host-owned.js`, which plays plain oscillators, and has not been run with this engine.

## Unity and Godot

**Not tried.** A game exported to the web runs in a page, so the page can hold the synth and the game can call it. In the
page, after a click:

```js
window.dzhambore = await createSynth(ctx, { worklet: ENGINE + 'worklet.js' });
window.dzhambore.output.connect(ctx.destination);
```

Unity, in `Assets/Plugins/dzhambore.jslib` ([Unity's guide](https://docs.unity.com/en-us/engine/6000.6/manual/platform-specific/webgl/develop/interactingwithbrowserscripting/web-interacting-browser-js-to-unity.md)):

```js
mergeInto(LibraryManager.library, {
  DzhamboreSend: function (status, a, b) { if (window.dzhambore) window.dzhambore.send([status, a, b]); },
});
```

```csharp
[DllImport("__Internal")] static extern void DzhamboreSend(int status, int a, int b);
DzhamboreSend(0x90, 74, 96);
```

Godot ([its JavaScriptBridge](https://docs.godotengine.org/en/4.4/classes/class_javascriptbridge.html)):

```gdscript
JavaScriptBridge.eval("window.dzhambore && window.dzhambore.send([144, 74, 96])")
```

The sound then comes from the page and not from the game's own mixer: its volume, pause and 3D position are yours to send.

## Native games

The engine is JavaScript, with no native library or plug-in. What works today is to render ahead and import the WAV:

```sh
pnpm render kaval kaval.wav --notes 74,77,81 --velocity 100 --param breath=1.4
```

`renderInstrument` in `packages/engine` does the same from a script in Node, for a whole set of notes. A rendered note no
longer listens to the game. Playing the models live in a native game would need them compiled for it, which nobody has done.

## Another harness

If your environment is none of these, it needs one of two things: something that sends MIDI bytes with a time
(`synth.send(bytes, time)`, as in the artistmodelstudio starter), or a loop that can call the engine a little ahead
(as in the game). When you have it running, a starter for it is welcome here.
