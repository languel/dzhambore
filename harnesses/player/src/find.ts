// The index of what can play: every program of every category that is loaded, found by any word that describes it. It is
// made from the catalog, so a category or an instrument that is registered is in it.
import type { Catalog, InstrumentDef, Route, Router } from '@dzhambore/bundle';

export interface Entry {
  route: Route;
  /** its own among all: bank and program */
  key: string;
  set: { id: string; label: string };
  /** what plays it (a program's first voice) */
  def: InstrumentDef;
  /** words and how much a match in them counts, the best first */
  fields: [text: string, weight: number][];
}
export interface Query {
  text?: string;
  /** a category's id */
  set?: string;
  family?: string;
  /** General MIDI's near matches and stand-ins too; a search always looks among them */
  all?: boolean;
}

export const keyOf = (r: Route): string => `${r.bank}:${r.program}`;
/** lower case, no diacritics: "gǎdulka" is found by "gadulka" */
const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function entriesOf(catalog: Catalog, router: Router): Entry[] {
  const seen = new Set<string>();
  const out: Entry[] = [];
  // (a program with an id is the one kept where General MIDI has the same instrument by the same name)
  const routes = router.list().filter((r) => r.kind !== 'none' && r.voices.length);
  const twin = (r: Route) => `${r.name}|${r.voices[0]}|${r.preset ?? ''}`;
  const named = new Set(routes.filter((r) => r.id).map(twin));
  for (const route of routes) {
    if ((!route.id && named.has(twin(route))) || seen.has(keyOf(route))) continue;
    seen.add(keyOf(route));
    const def = router.voice(route.voices[0]).instrument, set = catalog.setOf(def.id)!;
    const others = [...route.voices.slice(1), ...(route.drone ? [route.drone.voice] : [])].map((v) => router.voice(v).label);
    out.push({
      route, def, key: keyOf(route), set: { id: set.id, label: set.label },
      fields: ([
        [route.name, 8],
        [[route.id, def.id, def.label, ...(route.names ?? [])].join(' '), 6],
        [[def.family, route.family, set.label, set.id].join(' '), 4],
        [[...others, ...(route.strokes ?? []).map((s) => s.name)].join(' '), 2],
        [[def.blurb, ...def.controls.map((c) => c.label)].join(' '), 1],
      ] as [string, number][]).map(([t, w]) => [plain(t), w]),
    });
  }
  // (as each category lists its instruments)
  const place = new Map(catalog.instruments.map((d, i) => [d, i]));
  return out.sort((a, b) => place.get(a.def)! - place.get(b.def)!);
}

const NEAR = { model: 0, near: 1, 'stand-in': 2, none: 3 };
/** how well an entry answers: every word must be somewhere in it (0: one is not). A word's start counts, not its middle */
function score(e: Entry, words: string[]): number {
  let sum = 0;
  for (const w of words) {
    const hit = e.fields.find(([t]) => t.startsWith(w) || t.split(/[^\p{L}\p{N}]+/u).some((x) => x.startsWith(w)));
    if (!hit) return 0;
    sum += hit[1] + (hit[0].startsWith(w) ? 1 : 0);
  }
  return sum;
}

/** what answers, best first; with no text, in the categories' own order */
export function find(entries: readonly Entry[], q: Query): Entry[] {
  const words = plain(q.text ?? '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const among = entries.filter((e) => (!q.set || e.set.id === q.set) && (!q.family || e.def.family === q.family) && (q.all || words.length || e.route.kind === 'model'));
  if (!words.length) return among;
  return among
    .map((e, i) => ({ e, i, s: score(e, words) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => NEAR[a.e.route.kind] - NEAR[b.e.route.kind] || b.s - a.s || a.i - b.i)
    .map((x) => x.e);
}
