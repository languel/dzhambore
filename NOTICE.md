# Notice

## Where this comes from

Dzhambore began on 2026-12-26. Its code was carried over from
[instruments-balkans](https://github.com/languel/instruments-balkans) (commit `bf6b92e`), which began as a clone of
**[instruments](https://github.com/wustep/instruments)** by Stephen Wu, released under the MIT License
(`Copyright (c) 2026 Stephen Wu`). The history before that date is in those repositories.

| Here | Comes from |
|---|---|
| `packages/engine` (the DSP, the analysis, the host), `instruments/symphonic` | Stephen Wu's engine, rearranged so that the host names no instrument |
| `instruments/balkan`, `instruments/voice` | written in instruments-balkans; a core derived from one of the engine's says so in its header |
| `instruments/throat` | written here: the folds and the air from the literature named in the source, the mouth from `instruments/voice` (Chimera). The idea of a voice steered by its muscles is that of [Glassvoice](https://github.com/nicholaslocascio/glassvoice) (Nicholas LoCascio, MIT); none of its code is used |
| `instruments/workbench` | the string, struck and wind models of instruments-balkans (commit `90c04ee`); the playing by MIDI, the list and the winds' extra fingerings were written here |
| `packages/midi`, `packages/studio` | written in instruments-balkans on top of the engine |
| `modules/abc`, `modules/mapping`, parts of `harnesses/player` | abcmidi, by way of instruments-balkans |

The upstream notice must stay with every copy and every substantial portion of the software:

* `LICENSE` keeps it word for word, with this project's notice under it;
* every built file begins with a comment that names it, and `dist/` carries `LICENSE` and `licenses/`
  (`tools/build.ts`).

## Third-party material

* The voices' tract anatomy: [instruments/voice/licenses/chimera-vocal-synth.txt](instruments/voice/licenses/chimera-vocal-synth.txt).
* [abcjs](https://github.com/paulrosen/abcjs) (MIT, Paul Rosen and Gregory Dyke) reads and draws ABC; `dist/abc.js`
  and the player page include it.
* The example tunes are traditional or written for the project; each says so in its credit.

## Reference recordings

As upstream requires, reference recordings are used for analysis only: never played as an instrument, never
committed. They were kept in a local `.cache/` in
[instruments-balkans](https://github.com/languel/instruments-balkans), where the instruments were fitted.

| Instrument | Set (in `.cache/`) | Source | Licence | Credit |
|---|---|---|---|---|
| Tarabuka | `vcsl-darbuka`: 20 strokes, 5 kinds × 2 dynamics × 2 takes | [VCSL](https://github.com/sgossner/VCSL), `Membranophones/Struck Membranophones/Darbuka` | CC0 1.0 | Versilian Studios (not required) |
| Tarabuka | `freepats-darbuka`: doom ×12, tak ×7, pa ×6 | [FreePats World Percussion](https://github.com/freepats/world-percussion) | CC0 1.0 | Xavimart, Gonzalo and Roberto, FreePats, 2019 (not required) |
| Tarabuka | `freesound-gregstull-doumbek`: doum, tek, tek high, mid, mute | [Freesound pack 16580](https://freesound.org/people/gregstullsoundlab/packs/16580/) | CC0 1.0 | gregstullsoundlab (not required) |
| Tarabuka | `freesound-pjcohen-doumbek`: doum ×3, tek ×3, ka ×3, slap ×2, snap ×2, mute ×2 (its loops left out) | [Freesound pack 23315](https://freesound.org/people/pjcohen/packs/23315/) | CC BY 4.0 | "Doumbek" by pjcohen, freesound.org |
| Tarabuka | `freesound-schalkalwis-darbuka`: a metal darbuka, two series of 5 strokes | [Freesound pack 2335](https://freesound.org/people/Schalkalwis/packs/2335/) | CC BY 4.0 | "Darbuka" by Schalkalwis, freesound.org |

The scripts that read them stay in instruments-balkans. The Freesound packs were downloaded by the user, logged in, on
2026-12-15; each pack's `_readme_and_license.txt` (kept beside its files) states the licence above.

### Read in the browser, never saved

These recordings were streamed into a page, read for their numbers (harmonic profiles, noise, brightness) and
let go: no copy is kept, in `.cache/` or anywhere. The numbers are in the fit scripts' `TARGETS`.

| Instrument | Recording | Source | Licence | Credit |
|---|---|---|---|---|
| Zurna | "zurna 4 shots" | [Freesound 18661](https://freesound.org/s/18661/) | CC BY 4.0 | "zurna 4 shots" by cdrk, freesound.org |
| Gaida, its drone | the kaba gaida contest at Gela, 2013 (a video's sound) | Wikimedia Commons | CC BY 3.0 | its uploader and performers, Wikimedia Commons |
| Gadulka | "Scale of Uşşak Makam", "ussak_cesni_kemence" (the kemençe) | [Freesound 194639](https://freesound.org/s/194639/), [194700](https://freesound.org/s/194700/) | CC BY 4.0 | by ajaysm, freesound.org (CompMusic) |
| Gadulka | "Cretan Lyra - Sample.mp3" | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Cretan_Lyra_-_Sample.mp3) | CC BY 3.0 | Αεράκης Κρητικό Μουσικό Εργαστήρι – Σείστρον, Wikimedia Commons |

The Gela recording's exact file name and authors are not kept in this repo; confirm them on Commons
(search "Gela gaida") before publishing anything built on it.
