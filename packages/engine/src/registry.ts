// The cores there are. A category registers its own; nothing here knows them. The registry is on the global scope, so a
// category built as a worklet module of its own, loaded later with addModule, joins the ones already there.

import type { CoreEntry, CoreModel, CoreOptions, InstrumentCore, InstrumentId } from './contract.ts';

const KEY = Symbol.for('dzhambore.cores');
const store = globalThis as unknown as Record<symbol, Map<InstrumentId, CoreEntry> | undefined>;
const cores: Map<InstrumentId, CoreEntry> = (store[KEY] ??= new Map());

/**
 * Register instruments. An id already there gains the models it did not have (an experiment on someone else's violin)
 * and keeps its default; registering a model again replaces it.
 */
export function registerCores(entries: readonly CoreEntry[]): void {
  for (const e of entries) {
    const names = Object.keys(e.models);
    if (!names.length) throw new Error(`the ${e.id} has no model`);
    if (e.model && !e.models[e.model]) throw new Error(`the ${e.id}'s default model "${e.model}" is not among ${names.join(', ')}`);
    const had = cores.get(e.id);
    cores.set(e.id, { id: e.id, model: had?.model ?? e.model ?? names[0], models: { ...had?.models, ...e.models } });
  }
}

export const coreIds = (): InstrumentId[] => [...cores.keys()];
export const modelsOf = (id: InstrumentId): string[] => Object.keys(cores.get(id)?.models ?? {});

/** an instrument's model by name (none: its default). Unknown is an error, never another instrument */
export function modelOf(id: InstrumentId, model?: string): CoreModel {
  const e = cores.get(id);
  if (!e) throw new Error(`no instrument "${id}" is loaded: ${coreIds().join(', ') || 'none are'}`);
  const m = e.models[model ?? e.model!];
  if (!m) throw new Error(`the ${id} has no model "${model}": ${Object.keys(e.models).join(', ')}`);
  return m;
}

export function createCore(o: CoreOptions & { instrument: InstrumentId }): InstrumentCore {
  const core = modelOf(o.instrument, o.model).create(o);
  if (o.bus !== undefined) setBus(core, o.bus);
  return core;
}

/** The gain the mix puts on an instrument after it (its share of a bus, 0…1): its own limiter works on the level that
 *  is heard. */
export function setBus(core: InstrumentCore, g: number): void {
  if (core.limiter && Number.isFinite(g)) core.limiter.bus = Math.min(1, Math.max(1e-3, g));
}
