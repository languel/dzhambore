// A struck instrument's objects, one to every key of its compass. Finding their standing waves takes a tenth of a second
// or two, so a page makes them before it plays (`assets` in index.ts) and hands them over; in Node, where nothing waits,
// the model makes its own.

import { fromStruckRecipe, STRUCK_RECIPES, type StruckSpec } from './cores/struckinstruments.ts';
import type { Made } from './cores/struck-things.ts';
import { DRUMS } from './drums.ts';
import type { Listed } from './list.ts';

export const assetKey = (id: string): string => `struck:${id}`;

const made = new Map<string, Made>();
export function thingsOf(d: Listed): Made {
  let spec = made.get(d.id);
  if (!spec) {
    const every = DRUMS[d.id] ? [] : Array.from({ length: d.hi - d.lo + 1 }, (_, i) => d.lo + i);
    made.set(d.id, (spec = fromStruckRecipe(STRUCK_RECIPES[d.recipe], {}, every)));
  }
  return spec;
}

/** where a player would strike this kind of thing */
export function sweetSpot(spec: StruckSpec, recipe = ''): { x: number; y: number } {
  if (spec.object === 'bar') return { x: 0.45, y: 0.5 };
  if (spec.object === 'string') return { x: 0.12, y: 0.5 };
  if (recipe === 'gong') return { x: 0.5, y: 0.5 };
  return spec.object === 'membrane' ? { x: 0.36, y: 0.4 } : { x: 0.78, y: 0.42 };
}
