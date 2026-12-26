# The studio

A mixing desk for the modelled instruments, in one AudioWorklet: sixteen stereo strips, a hall, a granular cloud, an
echo and a master. It has no Web Audio in its core (`src/studio.ts`), so an offline render in Node runs the same code.

    engine (dry) ─ strip: trim, EQ, compressor, tape, exciter, width, early reflections, pan ─┬─ mix ─ master ─ out
                                                                    sends ─ echo ─┬─ cloud ─┴─ hall ─┘

| File | What it is |
|---|---|
| `strip.ts` | One channel |
| `hall.ts` | A sixteen-line feedback network with moving taps, two-band decay and an octave-up shimmer |
| `cloud.ts` | The last 8 s taken up again as grains: size, density, reach, scatter, shift, reverse, feedback, freeze |
| `echo.ts` | Ping-pong, with a tape's wow |
| `master.ts` | EQ, compressor, tape, width (bass stays in the middle), a slow loudness rider, a true-peak limiter |
| `voicing.ts` | Each instrument's own strip, and the six scenes |
| `desk.ts` | Instrument, then scene, then hand: what the strips are set to |

`packages/gm` makes one unless `studio: false`, and exposes it as `gm.studio`:

    gm.studio.setScene('cloud');                       // cinema, close, chamber, cloud, deep, tape
    gm.studio.setAmounts({ cloud: 1.5 });              // every strip's send, 0 … 2
    gm.studio.set({ cloud: { size: 900, freeze: true }, strips: { 0: { gain: -3 } } });
