# Working in this repository

* Read `README.md` for the layout and `docs/ADDING.md` before adding an instrument, a category or a model.
* The borders between folders are tested (`bundle/test/bundle.test.ts`). If a change to `packages/` names an instrument,
  it belongs in a category.
* A change must not alter how a model sounds unless that is its purpose. `instruments/symphonic/test/golden` and the
  tests beside each category hold the sound; say so plainly when a change moves it.
* An unknown instrument, model or control is an error that says what there is. Never fall back to another instrument.
* The worklet must parse in Safari 14.1 (`tools/check-worklet-syntax.mjs`, run by the build).
* Reference recordings are for analysis only: never committed, never played as an instrument.
* Quick checks: `pnpm typecheck` and `pnpm exec vitest run packages modules bundle harnesses`. Run the tests of the category you
  touched; the whole suite takes about five minutes.
* `LICENSE`, `NOTICE.md` and the banner in `tools/build.ts` stay with every build.
* Four instrument tests came over failing, with the same numbers as in instruments-balkans (seen on Linux x64): the
  violin's top notes at half rate (`high-notes`), the low trumpet at 22.05 kHz (`tone`), a soft line of quavers on the
  bass (`bow-player`), the hurdy-gurdy's buzz (`fiddles`). They are open faults, not to be loosened.
* Comments in the models cite `scripts/…`, `apps/web/…` and `docs/…`: the measurements behind a number. Those files are
  in instruments-balkans.
