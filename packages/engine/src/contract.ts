// What an instrument is to the engine, on the audio side: the events it takes, the core it must be, and the entry a
// category registers it with. The engine names no instrument; a new one, or a new kind of model, needs only this file.

export type InstrumentId = string;

export type InstrumentEvent =
  | { type: 'noteOn'; midi: number; velocity: number; /** a string of a glissando, not a pitch (the harp) */ gliss?: boolean }
  | { type: 'noteOff'; midi: number }
  /** the three pedals, 0…1 */
  | { type: 'sustain'; value: number }
  | { type: 'soft'; value: number }
  | { type: 'sostenuto'; value: number }
  | { type: 'allNotesOff' }
  /** a continuous controller: MIDI's 0–127, or one of the engine's own above them (CC_* below) */
  | { type: 'control'; cc: number; value: number }
  /** pitch bend in semitones */
  | { type: 'bend'; value: number }
  /** a note to come, scheduled at the frame it will begin: its strength, its length in seconds, and the dynamics
   *  over it (CC_DYNAMICS steps, on average). Nothing sounds: a bow, a tongue or a breath is planned with it. Only
   *  models with the `foresees` trait are sent these */
  | { type: 'foresee'; midi: number; velocity: number; dur: number; dyn?: number };

// ---------------------------------------------------------------- the engine's own controllers, above MIDI's 0–127

/** dynamics within a held note: the player plays on as if it had been begun this many velocity steps harder
 *  (negative: softer). 0 is the note as begun; cores glide to a new value with DYN_TAU */
export const CC_DYNAMICS = 131;
/** the voice slid off its notes, in cents (+ up) */
export const CC_SLIDE = 132;
/** the tonic an instrument's own drones are tuned to (a MIDI note of any octave), below 0 none */
export const CC_DRONE = 135;
/** the glide of CC_DYNAMICS: a player's arm or breath, not a fader (seconds, a time constant) */
export const DYN_TAU = 0.06;
/** CC 1, 2 or 11 sent below 0: back to rest, as if the controller had never moved */
export const CC_REST = -1;

// ---------------------------------------------------------------- what a core may say about itself

/** a string, bar or pipe of the instrument, for a UI or a test */
export interface KeySummary {
  midi: number;
  f1: number;
  /** inharmonicity */
  B: number;
  nStrings: number;
  lengthM: number;
  hasDamper: boolean;
  preparation: string | null;
}

/** what drives the sound, as a trace (a bow's force, a jet, a reed) */
export interface ExciteTrace {
  title: string;
  unit: string;
  /** samples per second of the traces */
  rate: number;
  trace: Float32Array;
  trace2?: Float32Array;
  trace2Label?: string;
  caption: string;
  meta: string;
}

/**
 * Something made or fetched off the audio thread that a model needs: a filter design, a sample, a network's weights,
 * a compiled WebAssembly.Module. The main side prepares them (InstrumentDef.assets), the host keeps them by key and
 * hands them to the core. Anything structured clone can carry may be in one.
 */
export interface Asset {
  key: string;
  [field: string]: unknown;
}

// ---------------------------------------------------------------- the core

/**
 * A model of an instrument, running. It has no Web Audio in it: the same object plays in an AudioWorklet, in Node and
 * in a test. The first group is all a new model must have (SimpleCore gives most of it); the rest is used where present.
 */
export interface InstrumentCore {
  readonly id: InstrumentId;
  readonly fs: number;
  /** samples rendered since it was made; the host sets it when a core takes over from another */
  frame: number;
  readonly params: object;
  /** an event at an absolute frame (none: now) */
  schedule(ev: InstrumentEvent, frame?: number): void;
  /** render the next n samples, over what the buffers hold. The result may not depend on n */
  process(L: Float32Array | Float64Array, R: Float32Array | Float64Array, n: number): void;
  setParams(p: Record<string, unknown>): void;
  allSoundOff(): void;
  /** the notes sounding now, by the instrument's own allocation */
  sounding(): number[];

  // ---- load
  readonly activeVoiceCount?: number;
  readonly activeSympatheticCount?: number;
  /** the host lowers it when the audio thread runs hot */
  maxVoices?: number;
  sympatheticAllowed?: boolean;

  // ---- for a UI
  readonly modeFrequencies?: ArrayLike<number>;
  keySummary?(): KeySummary[];
  /** the parts of a visual frame: any fields structured clone can carry */
  getVisual?(points?: number): unknown;
  sustain?: number;
  soft?: number;
  sostenutoPedal?: number;

  // ---- hooks
  /** its output limiter, told the mix's gain after it (setBus) */
  limiter?: { bus: number };
  /** the frame of the next sample handed out, for a core that renders a little ahead (dsp/pump) */
  readonly outputFrame?: number;
  /** what is scheduled, in time order: lets the host drop what is to come */
  queue?: { frame: number; ev: { type?: string; velocity?: number } }[];
  readonly queueFrame?: number;
  /** drop what is scheduled, if `queue` is not how it is kept */
  clearScheduled?(): void;
  /** drop what `foresee` told it */
  forget?(): unknown;
  /** another core of the same instrument takes over (a change of preset): this one keeps its notes and rings out */
  handOver?(next: InstrumentCore): void;
  /** assets that arrived after it was made */
  addAssets?(assets: Asset[]): void;
  /** a message of the instrument's own from the main thread (Instrument.tell) */
  receive?(message: unknown): void;
}

export interface CoreOptions {
  sampleRate: number;
  /** which of the instrument's models (none: its default) */
  model?: string;
  preset?: string;
  params?: Record<string, unknown>;
  maxVoices?: number;
  /** the instrument alone: no room and no limiter of its own */
  dry?: boolean;
  /** another player of the same instrument, with its own random stream (0: the instrument as it is) */
  player?: number;
  /** the gain the mix puts on it after (setBus) */
  bus?: number;
  /** everything the main side has sent, by key */
  assets?: ReadonlyMap<string, Asset>;
  /** a message of the instrument's own to the main thread (Instrument.onMessage) */
  emit?: (message: unknown) => void;
}

/** how a model is made, and what the host should know of it */
export interface CoreModel {
  create(o: CoreOptions): InstrumentCore;
  /** it plans ahead: give it `foresee` events */
  foresees?: boolean;
  /** its polyphony is the host's to set (a piano's), not its own (a wind's one) */
  hostPolyphony?: boolean;
  /** its modes follow the note: send them with each visual frame */
  movingModes?: boolean;
  /** a parameter may change its strings: send the key summary after one */
  retunes?: boolean;
  /** a preset laid over the parameters as they are (null: no such preset). Without it `setPreset` does nothing */
  withPreset?(preset: string, params: Record<string, unknown>): Record<string, unknown> | null;
  /** the most assets the host keeps for it, oldest dropped first (default: all) */
  assetLimit?: number;
}

/** an instrument on the audio side: one model or several under names, so that they can be swapped and compared */
export interface CoreEntry {
  id: InstrumentId;
  /** the default model's name (default: the first) */
  model?: string;
  models: Record<string, CoreModel>;
}
