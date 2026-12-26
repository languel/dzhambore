// Between the main thread and the audio thread.

import type { Asset, ExciteTrace, InstrumentEvent, InstrumentId, KeySummary } from './contract.ts';

export type ToProcessor =
  | { type: 'event'; event: InstrumentEvent; time?: number }
  | { type: 'params'; params: Record<string, unknown> }
  | { type: 'preset'; preset: string }
  | { type: 'instrument'; instrument: InstrumentId; model?: string; preset?: string; params?: Record<string, unknown>; assets?: Asset[] }
  | { type: 'assets'; assets: Asset[] }
  | { type: 'vis'; enabled: boolean }
  | { type: 'maxVoices'; value: number }
  /** a message of the instrument's own (InstrumentCore.receive) */
  | { type: 'tell'; message: unknown }
  | { type: 'panic' }
  /** the engine is done with: nothing more is rendered, and the browser may collect it */
  | { type: 'dispose' }
  | { type: 'clearScheduled' };

export interface Stats {
  instrument: InstrumentId;
  /** fraction of the real-time budget spent (0…1+) */
  load: number;
  voices: number;
  sympathetic: number;
  maxVoices: number;
  sustain: number;
  soft: number;
  middle?: number;
}

/** what an instrument looks like now, about 30 times a second: the engine's own fields, then whatever its core gave
 *  (a category types its own: `VisualFrame & { harp: HarpVisual }`) */
export interface VisualFrame extends Stats {
  /** the audio clock when it was made (s) */
  at: number;
  excite?: ExciteTrace | null;
  strike?: { serial: number } | null;
  modes?: Float32Array;
  modeFreqs?: number[];
  gainReduction?: number;
  [part: string]: unknown;
}

export interface Built {
  instrument: InstrumentId;
  model?: string;
  params: Record<string, unknown>;
  modeFreqs: number[];
  keys: KeySummary[];
}

export type FromProcessor =
  | { type: 'error'; message: string }
  | { type: 'sounding'; notes: number[] }
  | ({ type: 'ready'; sampleRate: number; initMs: number } & Built)
  | ({ type: 'preset'; preset: string } & Built)
  | { type: 'keys'; keys: KeySummary[] }
  | { type: 'tell'; message: unknown }
  | ({ type: 'stats' } & Stats)
  | ({ type: 'visual' } & VisualFrame);

/** the name the host registers itself under */
export const PROCESSOR = 'dzhambore-instrument';
