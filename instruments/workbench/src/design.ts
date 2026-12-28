// Making instruments of your own, on the page or in a worker: a recipe, or an outline, turned into what a running
// instrument takes with `Instrument.tell({ type: 'spec', spec })`. `fromWindRecipe` places the holes and plays every note
// to tune it, which takes seconds: call it in a worker.

export { insideOutline, makeBody, OUTLINES, treeModes, treeShape, type Body, type Outline } from './cores/bodymodes.ts';
export { BODIES, fromRecipe, parseTuning, RECIPES, STRING_INSTRUMENTS, type Recipe } from './cores/fdinstruments.ts';
export { echoes, PLACES, type PlaceSpec } from './cores/places.ts';
export { fromStruckRecipe, MALLETS, MATERIALS, SHAPES, STRUCK_RECIPES, type StruckRecipe } from './cores/struckinstruments.ts';
export { lengthFor, resonances, retell } from './cores/winddesign.ts';
export { fromWindRecipe, WIND_RECIPES, type WindRecipe } from './cores/windinstruments.ts';
export type { ToStrings } from './cores/string.ts';
export type { ToStruck } from './cores/struck-things.ts';
export type { ToWind } from './cores/wind.ts';
