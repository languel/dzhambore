// Offline: a core rendered as fast as it goes, in Node, a test or a tool.

import type { CoreOptions, InstrumentCore, InstrumentEvent, InstrumentId } from './contract.ts';
import { createCore } from './registry.ts';

export interface TimedEvent {
  /** seconds from the start of the render */
  time: number;
  event: InstrumentEvent;
}

export interface RenderResult<C extends InstrumentCore = InstrumentCore> {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
  core: C;
  /** wall-clock milliseconds spent in process() */
  cpuMs: number;
}

/** render a core that is already made */
export function renderWith<C extends InstrumentCore>(core: C, o: { events: readonly TimedEvent[]; duration: number; quantum?: number }): RenderResult<C> {
  const fs = core.fs;
  const n = Math.ceil(o.duration * fs);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const base = core.frame;
  for (const e of o.events) core.schedule(e.event, base + Math.round(e.time * fs));
  const q = o.quantum ?? 128;
  const bl = new Float32Array(q);
  const br = new Float32Array(q);
  const t0 = performance.now();
  for (let i = 0; i < n; i += q) {
    const len = Math.min(q, n - i);
    core.process(bl, br, len);
    left.set(len === q ? bl : bl.subarray(0, len), i);
    right.set(len === q ? br : br.subarray(0, len), i);
  }
  return { left, right, sampleRate: fs, core, cpuMs: performance.now() - t0 };
}

/** render an instrument by id (its category's cores registered) */
export const renderInstrument = (o: CoreOptions & { instrument: InstrumentId; events: readonly TimedEvent[]; duration: number; quantum?: number }): RenderResult => renderWith(createCore(o), o);
