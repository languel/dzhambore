// The main thread's side: one instrument in one AudioWorkletNode.
//
//   const engine = createEngine(ctx, { worklet: '/engine/worklet.js', sets: [symphonic, balkan] });
//   const violin = await engine.create('violin');
//   violin.connect(ctx.destination);
//   violin.noteOn(67, 90);
//
// For sixteen MIDI channels on many instruments, see @dzhambore/midi, which is built on this.

import type { Asset, InstrumentEvent, InstrumentId, KeySummary } from './contract.ts';
import { Catalog, type InstrumentDef, type InstrumentSet } from './instrument.ts';
import { type FromProcessor, PROCESSOR, type Stats, type ToProcessor, type VisualFrame } from './messages.ts';

export interface InstrumentOptions {
  /** one of the instrument's models (default: its own first) */
  model?: string;
  preset?: string;
  params?: Record<string, unknown>;
  /** struck-note polyphony, where the instrument leaves it to the host (default 64) */
  maxVoices?: number;
  /** another player of the same instrument, with its own randomness (default 0) */
  player?: number;
  /** no room and no limiter of its own: a mixing desk follows */
  dry?: boolean;
  /** shed load when the audio thread runs hot (default true) */
  adaptive?: boolean;
  /** events already due (seconds from the start), for an offline render */
  events?: readonly { time: number; event: InstrumentEvent }[];
  /** assets made elsewhere (a shipped file): what is in here is not made again */
  assets?: Asset[];
  /**
   * Wait until the audio thread has built it (default true). With false it is returned as soon as the node exists:
   * input sent meanwhile queues, and a failure comes through onError. (Some WebKit embeddings run no processor until
   * the context renders, so a start that waits can stall where nothing is wrong.)
   */
  waitReady?: boolean;
  /** start-up progress, for diagnostics */
  onStep?: (step: string, detail?: unknown) => void;
}

export interface Instrument {
  readonly context: BaseAudioContext;
  readonly node: AudioWorkletNode;
  /** connect this to your graph (stereo) */
  readonly output: GainNode;
  readonly def: InstrumentDef;
  readonly instrument: InstrumentId;
  readonly model: string | undefined;
  readonly preset: string | undefined;
  readonly params: Record<string, unknown>;
  readonly keys: KeySummary[];
  readonly modeFrequencies: number[];
  /** ms the audio thread took to build it */
  readonly initMs: number;
  readonly ready: Promise<void>;
  /** times are the AudioContext's, in seconds (default: now) */
  noteOn(midi: number, velocity?: number, time?: number, gliss?: boolean): void;
  noteOff(midi: number, time?: number): void;
  /** a note that will begin at `time` and last `dur`, said ahead of its noteOn, so that a bow or a breath is planned
   *  with it. Instruments that plan nothing ignore it */
  foresee(midi: number, velocity: number, time: number, dur: number, dyn?: number): void;
  /** pedals, 0…1 */
  sustain(value: number | boolean, time?: number): void;
  softPedal(value: number | boolean, time?: number): void;
  sostenuto(value: number | boolean, time?: number): void;
  control(cc: number, value: number, time?: number): void;
  /** semitones */
  bend(semitones: number, time?: number): void;
  allNotesOff(time?: number): void;
  panic(): void;
  /** forget everything scheduled for the future */
  clearScheduled(): void;
  setParams(p: Record<string, unknown>): void;
  setPreset(id: string): Promise<void>;
  setMaxVoices(n: number): void;
  addAssets(assets: Asset[]): void;
  /** a message of the instrument's own to its model, and from it */
  tell(message: unknown): void;
  onMessage(cb: (message: unknown) => void): () => void;
  onStats(cb: (s: Stats) => void): () => void;
  /** visual frames, about 30 a second; asking for them turns them on */
  onVisual(cb: (v: VisualFrame) => void): () => void;
  onKeys(cb: (k: KeySummary[]) => void): () => void;
  onSounding(cb: (notes: number[]) => void): () => void;
  onError(cb: (message: string) => void): () => void;
  connect(dest: AudioNode): void;
  disconnect(): void;
  dispose(): void;
}

const loaded = new WeakMap<BaseAudioContext, Map<string, Promise<void>>>();

/**
 * Load a worklet module once per context. Where Blob URLs work the script is fetched here and handed over as a Blob: the
 * worklet's own loader then never touches the network (an embedded WebKit may route that differently from the page's
 * fetch). Anything that goes wrong falls back to the plain URL.
 */
export function loadWorklet(ctx: BaseAudioContext, url: string, step: (s: string, d?: string) => void = () => {}): Promise<void> {
  let mods = loaded.get(ctx);
  if (!mods) loaded.set(ctx, (mods = new Map()));
  let p = mods.get(url);
  if (p) return p;
  const load = async () => {
    let blob = '';
    try {
      if (typeof fetch !== 'function' || typeof Blob === 'undefined' || typeof URL.createObjectURL !== 'function') throw new Error('no Blob URLs here');
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      blob = URL.createObjectURL(new Blob([await res.text()], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(blob);
    } catch (err) {
      step('worklet: trying the plain URL', String((err as Error)?.message ?? err));
      await ctx.audioWorklet.addModule(url);
    } finally {
      if (blob) URL.revokeObjectURL(blob);
    }
  };
  // (a request that stalls must not wait for ever)
  let timer: ReturnType<typeof setTimeout>;
  p = Promise.race([load(), new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error('no answer within 8 s')), 8000)))])
    .finally(() => clearTimeout(timer))
    .catch((err) => {
      mods.delete(url);
      throw new Error(`the sound engine (${url.split('/').pop()}) did not load: ${String((err as Error)?.message ?? err)}`);
    });
  mods.set(url, p);
  return p;
}

/** a set of listeners */
function subject<T>(): { emit(v: T): void; on(cb: (v: T) => void): () => void; readonly size: number } {
  const subs = new Set<(v: T) => void>();
  return {
    emit: (v) => subs.forEach((cb) => cb(v)),
    on(cb) {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    get size() {
      return subs.size;
    },
  };
}

const level = (v: number | boolean): number => +v;

/** one instrument of a definition, its worklet module already loaded (loadWorklet) */
export async function createInstrument(ctx: BaseAudioContext, def: InstrumentDef, o: InstrumentOptions = {}): Promise<Instrument> {
  const step = o.onStep ?? (() => {});
  if (o.model && def.models && !def.models.some((m) => m.id === o.model)) throw new RangeError(`the ${def.id} has no model "${o.model}": ${def.models.map((m) => m.id).join(', ')}`);
  if (o.preset && !def.presets?.some((p) => p.id === o.preset)) throw new RangeError(`the ${def.id} has no preset "${o.preset}"${def.presets ? `: ${def.presets.map((p) => p.id).join(', ')}` : ''}`);
  const preset = o.preset ?? def.presets?.[0].id;
  const fs = ctx.sampleRate;
  const sent = new Set<string>();
  const missing = async (preset: string | undefined, params: Record<string, unknown>): Promise<Asset[]> => {
    const made = (await def.assets?.({ sampleRate: fs, model: o.model, preset, params, has: (k) => sent.has(k) })) ?? [];
    return made.filter((a) => !sent.has(a.key));
  };
  const mark = (as: Asset[]) => as.forEach((a) => sent.add(a.key));

  const first = o.assets ?? [];
  mark(first);
  if (def.assets) step('assets: preparing', def.id);
  const more = await missing(preset, { ...def.defaults?.(preset), ...o.params });
  mark(more);
  const node = new AudioWorkletNode(ctx, PROCESSOR, {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    processorOptions: { instrument: def.id, model: o.model, preset, params: o.params, maxVoices: o.maxVoices, player: o.player, dry: o.dry, adaptive: o.adaptive, assets: [...first, ...more], events: o.events?.map((e) => ({ frame: Math.round(e.time * fs), event: e.event })) },
  });
  const output = ctx.createGain();
  node.connect(output);

  const stats = subject<Stats>(), visual = subject<VisualFrame>(), keys = subject<KeySummary[]>(), sounding = subject<number[]>(), errors = subject<string>(), messages = subject<unknown>();
  const state = { preset, params: { ...def.defaults?.(preset), ...o.params } as Record<string, unknown>, keys: [] as KeySummary[], modes: [] as number[], initMs: 0 };
  let started = false;
  let presetDone: (() => void) | null = null;
  const send = (m: ToProcessor) => node.port.postMessage(m);
  const ev = (event: InstrumentEvent, time?: number) => send({ type: 'event', event, time });

  const built = new Promise<void>((resolve, reject) => {
    node.onprocessorerror = (e: Event) => {
      const why = (e as ErrorEvent).message ? `: ${(e as ErrorEvent).message}` : '';
      if (!started) reject(new Error(`the sound engine crashed while starting${why}`));
      else errors.emit(`the sound engine stopped${why}`);
    };
    node.port.onmessage = (e: MessageEvent<FromProcessor>) => {
      const m = e.data;
      switch (m.type) {
        case 'error':
          if (!started) reject(new Error(m.message));
          else errors.emit(m.message);
          presetDone?.();
          break;
        case 'ready':
        case 'preset':
          state.keys = m.keys;
          state.modes = m.modeFreqs;
          state.params = m.params;
          if (m.type === 'ready') {
            state.initMs = m.initMs;
            resolve();
          } else {
            state.preset = m.preset || undefined;
            presetDone?.();
          }
          keys.emit(m.keys);
          break;
        case 'keys':
          keys.emit((state.keys = m.keys));
          break;
        case 'visual':
          visual.emit(m);
          stats.emit(m);
          break;
        case 'stats':
          stats.emit(m);
          break;
        case 'sounding':
          sounding.emit(m.notes);
          break;
        case 'tell':
          messages.emit(m.message);
          break;
      }
    };
  });
  const ready = built.then(
    () => {
      started = true;
      step('instrument: ready', `${def.id}, ${Math.round(state.initMs)} ms`);
    },
    (err: Error) => {
      started = true;
      step('instrument: FAILED', err.message);
      if (o.waitReady === false) errors.emit(err.message);
      throw err;
    },
  );
  if (o.waitReady === false) ready.catch(() => {});
  else await ready;

  /** assets made for a change, sent ahead of it; a later change overtakes one still being made */
  let turn = 0;
  const withAssets = async (preset: string | undefined, params: Record<string, unknown>, then: () => void): Promise<boolean> => {
    const mine = ++turn;
    const made = await missing(preset, params);
    if (mine !== turn) return false;
    if (made.length) send({ type: 'assets', assets: made });
    mark(made);
    then();
    return true;
  };

  return {
    context: ctx,
    node,
    output,
    def,
    ready,
    instrument: def.id,
    model: o.model,
    get preset() {
      return state.preset;
    },
    get params() {
      return state.params;
    },
    get keys() {
      return state.keys;
    },
    get modeFrequencies() {
      return state.modes;
    },
    get initMs() {
      return state.initMs;
    },
    noteOn: (midi, velocity = 80, time, gliss) => ev(gliss ? { type: 'noteOn', midi, velocity, gliss } : { type: 'noteOn', midi, velocity }, time),
    noteOff: (midi, time) => ev({ type: 'noteOff', midi }, time),
    foresee: (midi, velocity, time, dur, dyn) => ev({ type: 'foresee', midi, velocity, dur, dyn }, time),
    sustain: (v, time) => ev({ type: 'sustain', value: level(v) }, time),
    softPedal: (v, time) => ev({ type: 'soft', value: level(v) }, time),
    sostenuto: (v, time) => ev({ type: 'sostenuto', value: level(v) }, time),
    control: (cc, value, time) => ev({ type: 'control', cc, value }, time),
    bend: (value, time) => ev({ type: 'bend', value }, time),
    allNotesOff: (time) => ev({ type: 'allNotesOff' }, time),
    panic: () => send({ type: 'panic' }),
    clearScheduled: () => send({ type: 'clearScheduled' }),
    setParams(p) {
      state.params = { ...state.params, ...p };
      const slow = def.redesign?.filter((k) => k in p) ?? [];
      if (!slow.length) return send({ type: 'params', params: p });
      // the cheap ones now, the rest once what they need is made
      const cheap = Object.fromEntries(Object.entries(p).filter(([k]) => !slow.includes(k)));
      if (Object.keys(cheap).length) send({ type: 'params', params: cheap });
      void withAssets(state.preset, { ...state.params }, () => send({ type: 'params', params: p }));
    },
    async setPreset(id) {
      if (!def.presets?.some((p) => p.id === id)) throw new RangeError(`the ${def.id} has no preset "${id}"`);
      let done = Promise.resolve();
      await withAssets(id, { ...state.params, ...def.defaults?.(id) }, () => {
        done = new Promise((r) => (presetDone = () => ((presetDone = null), r())));
        send({ type: 'preset', preset: id });
      });
      await done;
    },
    setMaxVoices: (value) => send({ type: 'maxVoices', value }),
    addAssets(assets) {
      const fresh = assets.filter((a) => !sent.has(a.key));
      if (fresh.length) send({ type: 'assets', assets: fresh });
      mark(fresh);
    },
    tell: (message) => send({ type: 'tell', message }),
    onMessage: messages.on,
    onStats: stats.on,
    onVisual(cb) {
      const off = visual.on(cb);
      send({ type: 'vis', enabled: true });
      return () => {
        off();
        if (!visual.size) send({ type: 'vis', enabled: false });
      };
    },
    onKeys: keys.on,
    onSounding: sounding.on,
    onError: errors.on,
    connect: (dest) => void output.connect(dest),
    disconnect: () => output.disconnect(),
    dispose() {
      send({ type: 'dispose' });
      node.port.onmessage = null;
      node.disconnect();
      output.disconnect();
    },
  };
}

export interface EngineOptions {
  /** the audio thread's script: the host and the cores of the sets */
  worklet: string | URL;
  sets: readonly InstrumentSet[];
}

/** the instruments of some sets, on an audio context */
export interface Engine {
  readonly context: BaseAudioContext;
  readonly catalog: Catalog;
  create(id: InstrumentId, o?: InstrumentOptions): Promise<Instrument>;
  /** add a category while running; `worklet`: the module that registers its cores, if the engine's does not */
  use(set: InstrumentSet, worklet?: string | URL): Promise<void>;
}

export function createEngine(ctx: BaseAudioContext, o: EngineOptions): Engine {
  const catalog = new Catalog(o.sets);
  return {
    context: ctx,
    catalog,
    async create(id, opts) {
      const def = catalog.get(id);
      await loadWorklet(ctx, String(o.worklet), opts?.onStep);
      return createInstrument(ctx, def, opts);
    },
    async use(set, worklet) {
      await loadWorklet(ctx, String(o.worklet));
      if (worklet) await loadWorklet(ctx, String(worklet));
      catalog.add(set);
    },
  };
}

/** render through the real AudioWorklet, offline (a browser) */
export async function renderOffline(o: EngineOptions & InstrumentOptions & { instrument: InstrumentId; duration: number; sampleRate?: number }): Promise<AudioBuffer> {
  const fs = o.sampleRate ?? 48000;
  const ctx = new OfflineAudioContext(2, Math.ceil(o.duration * fs), fs);
  const inst = await createEngine(ctx, o).create(o.instrument, { ...o, adaptive: false });
  inst.connect(ctx.destination);
  return ctx.startRendering();
}
