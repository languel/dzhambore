// The two halves of the bundle agree, and the layers stay apart.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Catalog, coreIds, createCore, modelsOf, renderInstrument } from '@dzhambore/engine';
import { Router } from '@dzhambore/midi';
import { SETS } from '../src/index.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const files = (dir: string): string[] => readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name.endsWith('.ts') && !f.parentPath.includes('node_modules')).map((f) => join(f.parentPath, f.name));
const imports = (dir: string): string[] => files(dir).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:from|import\(|import) ?'([^']+)'/g)].map((m) => `${f.slice(ROOT.length + 1)}: ${m[1]}`));
const catalog = new Catalog(SETS);

describe('the bundle', () => {
  it('has a model for every instrument it describes, and describes every model', () => {
    expect(coreIds().sort()).toEqual(catalog.instruments.map((d) => d.id).sort());
    for (const d of catalog.instruments) for (const m of d.models ?? []) expect(modelsOf(d.id), d.id).toContain(m.id);
  });
  it('names in its programs only voices there are, and no line’s name twice', () => {
    const router = new Router(catalog), names = new Map<string, string>();
    for (const s of SETS)
      for (const b of s.banks ?? [])
        for (const p of b.programs) {
          for (const v of [...p.voices, ...(p.fallback ?? []), ...(p.drone ? [p.drone.voice] : []), ...(p.strokes ?? []).map((x) => x.voice)]) expect(router.voice(v), `${s.id} ${p.name}`).toBeTruthy();
          for (const n of p.names ?? []) {
            expect(names.get(n), `"${n}" in ${p.name}`).toBeUndefined();
            names.set(n, p.name);
          }
        }
  });
  it('sends what each instrument looks like as data: a frame can be cloned to the page', () => {
    for (const d of catalog.instruments) {
      const { core } = renderInstrument({ instrument: d.id, sampleRate: 22050, events: [{ time: 0, event: { type: 'noteOn', midi: d.centre, velocity: 90 } }], duration: 0.1 });
      expect(() => structuredClone(core.getVisual?.(64)), d.id).not.toThrow();
    }
  });
  it('an instrument or a model that is not there is an error, never another', () => {
    expect(() => createCore({ instrument: 'theremin', sampleRate: 48000 })).toThrow(/theremin/);
    expect(() => createCore({ instrument: 'violin', model: 'neural', sampleRate: 48000 })).toThrow(/neural/);
    expect(() => catalog.get('theremin')).toThrow(/theremin/);
  });
});

describe('the layers', () => {
  it('the engine imports nothing outside itself', () => {
    expect(imports('packages/engine/src').filter((i) => !/: \.\.?\//.test(i))).toEqual([]);
  });
  it('the desk and the synth know no category, module or harness', () => {
    for (const p of ['studio', 'midi']) expect(imports(`packages/${p}/src`).filter((i) => !/: (\.\.?\/|@dzhambore\/(engine|studio)(\/|$))/.test(i))).toEqual([]);
  });
  it('a category knows the engine, and at most another category whose models it varies', () => {
    for (const c of readdirSync(join(ROOT, 'instruments'))) expect(imports(`instruments/${c}/src`).filter((i) => !/: (\.\.?\/|@dzhambore\/(engine|symphonic|voice)(\/|$))/.test(i))).toEqual([]);
  });
  it('a module knows no engine: only the words the voices sing and how a MIDI file is read', () => {
    for (const m of readdirSync(join(ROOT, 'modules'))) expect(imports(`modules/${m}/src`).filter((i) => !/: (\.\.?\/|abcjs$|@dzhambore\/voice\/cores\/phones$|@dzhambore\/midi\/smf$)/.test(i))).toEqual([]);
  });
});
