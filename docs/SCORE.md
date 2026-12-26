# How the score and its playback work

A tune is shown as a score or as a piano roll, and what sounds is lit in either. [`starters/score`](../starters/score) is the
working example to copy: `score-player.js` holds everything here in one file, and `index.html` is a page round it.

```
                    ┌─ createScore ── the score (SVG) ──┐
ABC text ───────────┤                                   ├── at(seconds) ← synth.position, every frame
                    └─ tuneFromAbc ─ MIDI file ─┬─ createRoll ─ the piano roll (canvas)
                                                └─ synth.load ─ the instruments ─ synth.position
```

There is one clock, and it is the sound's. Both views are told the time, and neither keeps any.

## The parts

| Part | From | Does |
|---|---|---|
| `tuneFromAbc(text)` | `abc.js` | Reads [ABC notation](https://abcnotation.com) and performs it: `{ title, midi, voices, warnings }`. `midi` is a Standard MIDI File; `voices` are the lines, each `{ id, name, channel }` |
| `createScore(element, { onClickNote })` | `abc.js` | Draws the ABC with [abcjs](https://github.com/paulrosen/abcjs) |
| `createRoll(element, { onSeek, seconds, colors, legend })` | `roll.js` | Draws any MIDI file, also one that never was ABC |
| `synth.load(midi)`, `play(from)`, `pause()`, `stop()`, `position`, `duration` | `dzhambore.js` | Plays the file |

The first three make no sound and don't need the engine, so they work with another synth as well.

## The least that works

```js
const { createScore, tuneFromAbc } = await import(ENGINE + 'abc.js');
const { createRoll } = await import(ENGINE + 'roll.js');

const tune = tuneFromAbc(text);
const score = createScore(scoreElement, { onClickNote: ({ seconds }) => seconds !== null && seek(seconds) });
const roll = createRoll(rollElement, { onSeek: seek });
score.render(tune.abc);
roll.render(tune.midi);
let view = score;                       // or roll

// after a click, with a synth made as in INTEGRATING.md
for (const v of tune.voices) synth.name(v.channel, v.name);   // a line named "Kaval" is played on a kaval
await synth.load(tune.midi);
synth.play();

function seek(seconds) {
  synth.pause();                        // play() does nothing while it is already playing
  synth.play(seconds);
}
requestAnimationFrame(function follow() {
  if (synth.playing) view.at(synth.position);
  requestAnimationFrame(follow);
});
```

## Two views, one place in the tune

Both views have `render`, `at(seconds)` and `clear()`, and give the seconds of a click. To switch, hide one element, show the
other and call `at(synth.position)` on it. Nothing in the playback changes, so the place is kept.

* Draw the score while it can be seen. abcjs measures as it draws, and in a hidden element it measures nothing.
* Give `createScore` an element of its own inside the one you hide. abcjs sets that element's `display`, which would undo
  `hidden`.
* A MIDI file has no score to draw. Offer the roll alone: `tuneFromMidi(bytes)` gives `abc: ''`.

The roll slides under a line that stands still, 8 seconds at a time (`seconds`). Dragging it looks ahead or back until the
time moves again. For viewers who ask their system for less motion it turns pages instead.

## How it looks

The score is SVG in the text's colour. The notes that sound have the class `lit`, and the line beside them is `abc-cursor`:

```css
#score .lit { fill: #b0480a; }
#score .abc-cursor { stroke: #b0480a; stroke-width: 1.5; }
```

The roll takes its lines and letters from the element's `color`, its height from `--roll-height` (18rem) and the notes'
colours from `colors`. `roll.colorOf(channel)` gives a line's colour for a list of your own.

## Why the light and the sound agree

* The file's notes are sent to the audio thread up to 0.2 s ahead with exact times, and `synth.position` is read from the
  same audio clock. A slow frame makes a late picture, never a late note, and the next frame is right again.
* The roll draws the very file that is played.
* The score is timed by the written tempo, and the performance moves round it (grace notes, a lilt in 7/8, a player's
  looseness; the next section). In the 39 example tunes the light and the note were a median of 1 to 62 ms apart, most of
  them under 15 ms. The widest were the tunes played most freely. A line given a tempo of its own (`!tempo=…!`) leaves the
  score's cursor, which keeps the tune's. The roll follows both exactly.
* A tempo change in the middle of a tune (`[Q:…]`) is not followed, in the sound or in the score.

## What the notation can say

Plain ABC plays as it is. The lines that change the performance are comments or decorations that other ABC programs pass over:

| Write | For |
|---|---|
| `V:1 name="Гайда"` | the line's instrument, by its name in English or Bulgarian |
| `%%MIDI program 40` | the same by General MIDI number |
| `%play live 0.4` | a player's looseness, 0 to 1 |
| `%play lilt 1.4`, `%play swing 1.3 1/8` | uneven beats |
| `%play graces 30` | the length of a grace note, in ms |
| `%play tuning F+30 B-10` | steps between the piano's, in cents |
| `!bright=20>90!C4` | a control moved over a note |

The whole list is at the top of [`modules/abc/src/perform.ts`](../modules/abc/src/perform.ts).

## Changing a part

* **Another notation** (MusicXML, a drawing, your own): make a MIDI file for the sound, and an object with `at(seconds)` and
  `clear()` for the picture. Nothing else has to know.
* **Another synth**: give it `tune.midi`, and call `view.at()` with its position in seconds.
* **Another picture** (lights, puppets, a game): `synth.onNote((n) => …)` tells each note as it is *sent*, up to 0.2 s early.
  Keep it, and use it when `ctx.currentTime` reaches `n.time`, as `starters/threeditor` does. `notesOf(midi)` from `roll.js`
  gives every note with its beginning and end, before anything plays.
