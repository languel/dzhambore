import { describe, expect, it } from 'vitest';
import { Catalog, defaultMap, SETS } from '@dzhambore/bundle';
import { InstrumentMaps } from '../src/maps.ts';

const catalog = new Catalog(SETS);
const make = (saved?: unknown) => new InstrumentMaps(catalog, saved);
const ccs = (m: InstrumentMaps, id: string, control: string) => m.wires(id, control).map((w) => w.cc);

describe('an instrument’s map', () => {
  it('is the synth’s default until it is changed', () => {
    expect(make().controlMap()).toEqual(defaultMap(catalog.instruments));
    expect(make().changed('kaval')).toBe(false);
  });
  it('moves for one instrument and leaves the others', () => {
    const m = make();
    m.bind('kaval', 21, 'breath');
    expect(ccs(m, 'kaval', 'breath')).toEqual([21, 71]);
    expect(ccs(m, 'gaida', 'breath')).toEqual([71]);
    // (as the control's own binding: around the model's value)
    expect(m.wires('kaval', 'breath')[0].relative).toBe('around');
    m.unbind('kaval', 71);
    expect(ccs(m, 'kaval', 'breath')).toEqual([21]);
  });
  it('says what a taken CC moved before, and forgets a change that is undone', () => {
    const m = make();
    expect(m.bind('kaval', 71, 'air')?.id).toBe('breath');
    m.bind('kaval', 71, 'breath');
    expect(m.saved().controlMap).toEqual({});
    m.bind('kaval', 71, 'breath', { invert: true });
    expect(m.wires('kaval', 'breath')[0].invert).toBe(true);
    m.reset('kaval');
    expect(m.changed('kaval')).toBe(false);
  });
  it('refuses what cannot be, and changes nothing', () => {
    const m = make();
    expect(() => m.bind('kaval', 7, 'breath')).toThrow(/CC 7/);
    expect(() => m.bind('kaval', 128, 'breath')).toThrow(/127/);
    expect(() => m.bind('kaval', 21, 'growl')).toThrow(/growl/);
    expect(() => m.follow('kaval', 'breath', { expr: 'alert(1)', range: [0, 1], smooth: 0 })).toThrow(/alert/);
    expect(() => m.follow('kaval', 'breath', { expr: 't', range: [0, 2], smooth: 0 })).toThrow(/range/);
    expect(m.changed('kaval')).toBe(false);
  });
  it('comes back from what was saved, and from a file, whole or not at all', () => {
    const m = make(), f = { expr: 'sine(0.2)', range: [0.2, 0.8] as [number, number], smooth: 0.1 };
    m.bind('kaval', 21, 'breath');
    m.unbind('kaval', 1);
    m.follow('kaval', 'air', f);
    const again = make(JSON.parse(JSON.stringify(m.saved())));
    expect(again.saved()).toEqual(m.saved());

    const file = JSON.parse(JSON.stringify(m.export('kaval'))), other = make();
    other.import('kaval', file);
    expect(other.following('kaval')).toEqual({ air: f });
    expect(ccs(other, 'kaval', 'breath')).toEqual([21, 71]);
    const before = other.saved();
    expect(() => other.import('gaida', file)).toThrow(/kaval/);
    expect(() => other.import('kaval', { ...file, follow: { kaval: { air: { ...f, expr: '(' } } } })).toThrow();
    expect(() => other.import('kaval', [])).toThrow(/not an instrument/);
    expect(other.saved()).toEqual(before);
  });
  it('one bad saved map does not lose the rest', () => {
    const m = make({ controlMap: { kaval: { 21: 'nothing' }, gaida: { 21: 'breath' }, lost: { 3: 'x' } } });
    expect(m.changed('kaval')).toBe(false);
    expect(ccs(m, 'gaida', 'breath')).toContain(21);
  });
});
