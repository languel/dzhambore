import { describe, expect, it } from 'vitest';
import { Catalog, Router, SETS, type InstrumentSet } from '@dzhambore/bundle';
import { entriesOf, find } from '../src/find.ts';

const index = (sets: readonly InstrumentSet[]) => {
  const catalog = new Catalog(sets);
  return { catalog, entries: entriesOf(catalog, new Router(catalog)) };
};
const { catalog, entries } = index(SETS);
const names = (q: Parameters<typeof find>[1]) => find(entries, q).map((e) => e.route.name);

describe('the index', () => {
  it('leads to every instrument there is, as itself or as another’s drone', () => {
    const reached = new Set(find(entries, {}).flatMap((e) => [...e.route.voices, ...(e.route.drone ? [e.route.drone.voice] : [])]).map((v) => catalog.voice(v)!.instrument.id));
    expect(catalog.instruments.map((d) => d.id).filter((id) => !reached.has(id))).toEqual([]);
  });
  it('finds by name, by another alphabet, by family, by category and by a word of the description', () => {
    expect(names({ text: 'kav' })[0]).toBe('Kaval');
    expect(names({ text: 'гъдулка' })).toEqual(['Gadulka']);
    expect(names({ text: 'gǎdulka' })).toContain('Gadulka');
    expect(names({ text: 'balkan bowed' })).toContain('Gusle');
    expect(names({ text: 'forest' })).toContain('Leshy');
    expect(names({ text: 'theremin' })).toEqual([]);
  });
  it('puts an instrument before what only stands in for one', () => {
    const kinds = find(entries, { text: 'piano' }).map((e) => e.route.kind);
    expect(kinds[0]).toBe('model');
    expect(kinds).toContain('stand-in');
    expect(kinds.lastIndexOf('model')).toBeLessThan(kinds.indexOf('stand-in'));
  });
  it('shows stand-ins only when asked or searched for, and no instrument twice', () => {
    expect(names({})).not.toContain('Electric Piano 1');
    expect(names({ all: true })).toContain('Electric Piano 1');
    expect(names({}).filter((n) => n === 'Accordion')).toHaveLength(1);
  });
  it('has a category that is registered, with nothing written here', () => {
    const made: InstrumentSet = {
      id: 'bluegrass', label: 'Bluegrass', blurb: '',
      instruments: [{ id: 'banjo', label: 'Banjo', family: 'plucked', blurb: 'Five strings on a drum.', lo: 48, hi: 86, centre: 62, poly: 5, controls: [] }],
      banks: [{ bank: 40, label: 'Bluegrass', programs: [{ program: 0, id: 'banjo', name: 'Banjo', kind: 'model', voices: ['banjo'] }] }],
    };
    expect(find(index([...SETS, made]).entries, { set: 'bluegrass', family: 'plucked' }).map((e) => e.key)).toEqual(['40:0']);
  });
});
