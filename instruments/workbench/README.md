# The workbench

51 instruments on three models, to try and to reshape. They are sketches: lengths, tensions, bodies and mallets are set
by hand, and none has been compared with a recording. Where a fitted instrument of the same name exists (violin, kaval,
tapan…), it keeps the name, and the one here has its own (`violin-grid`, `kaval-grid`, `tapan-modes`).

| Model | File | Instruments |
|---|---|---|
| Strings computed point by point, bowed, plucked or stroked | `src/cores/fdstring.ts` | 12 |
| Struck things as the sum of their standing waves | `src/cores/struck.ts` | 22 |
| The air in a tube computed point by point, blown by a jet, a reed or lips | `src/cores/fdwind.ts` | 17 |

`src/list.ts` lists them with their compass. They are in MIDI bank 10. Any of them can be put in a cave, a canyon or a
forest with the control `place`.

## Making one of your own

`src/design.ts` (`workbenchDesign` in the built `dzhambore.js`) turns a recipe into a `spec`, which a running instrument
takes with `tell({ type: 'spec', spec })`. A wind's recipe takes seconds to tune: do it in a worker.

The winds listed here are tuned ahead of time. After changing a wind's recipe or `fdwind.ts`, run
`npx tsx instruments/workbench/tools/design-winds.ts` (about ten minutes). It adds the semitones the recipe's scale
leaves out, and prints the notes that do not speak surely.

## Limits

* The arghul's top three notes may jump to the twelfth, or choke at the hardest keys.
* A hard stroke on the cymbal does not crash as a real one does.
* The didgeridoo, sarangi, natural horn, sitar and alphorn cost most: 0.4 to 0.7 of a cloud machine's core for each player.
