# Starters

Small working examples to copy. Each is plain files with no build step, written for this (CC0: take them without asking).

| Starter | What it shows | Try it |
|---|---|---|
| [`first-note`](first-note/index.html) | One page: load the engine at the first click, play an instrument, move its force | [open](https://languel.github.io/dzhambore/starters/first-note/) |
| [`score`](score) | A tune as a score or a piano roll that follows the playback: play, pause, seek, change the instruments | [open](https://languel.github.io/dzhambore/starters/score/) |
| [`game`](game) | A game loop: instruments at places in a world, music made as it runs and moved by what the player does | [open](https://languel.github.io/dzhambore/starters/game/) |
| [`threeditor`](threeditor/tune.editor.js) | A script for an object: a tune on the timeline, the object moving with its notes | paste it into threeditor |
| [`artistmodelstudio`](artistmodelstudio/dzhambore-output.js) | A sound output for scores that send MIDI bytes | import it |

To take one:

1. Copy its folder into your project.
2. Copy the engine beside it: run `pnpm build` here and take `dist/`, or save the files from
   `https://languel.github.io/dzhambore/engine/` (`dzhambore.js`, `worklet.js`, and `abc.js` and `roll.js` for a score).
   Keep `LICENSE` and `licenses/` with them.
3. Set `ENGINE` at the top of the starter to where you put them, ending in `/`.
4. Serve the folder, for example with `python3 -m http.server`. A page opened from the disk (`file://`) can't load modules.

For a first try, leave step 2 out and set `ENGINE` to `https://languel.github.io/dzhambore/engine/`. Those files change
whenever this repository does, so keep a copy for anything that has to last.

[docs/INTEGRATING.md](../docs/INTEGRATING.md) goes through each environment, and [docs/SCORE.md](../docs/SCORE.md) explains
the score. In this repository, `pnpm dev` serves the starters at `/starters/first-note/index.html` and so on.
