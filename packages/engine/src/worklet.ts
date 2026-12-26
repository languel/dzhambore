// The host: any registered core, in an AudioWorklet. A build imports this beside the categories it wants
// (`registerCores`). All synthesis happens here; the main thread only sends messages.

import type { Asset, CoreModel, InstrumentCore, InstrumentEvent, InstrumentId } from './contract.ts';
import { Limiter } from './dsp/post.ts';
import { type Built, type FromProcessor, PROCESSOR, type ToProcessor } from './messages.ts';
import { createCore, modelOf, setBus } from './registry.ts';

declare const sampleRate: number;
declare const currentFrame: number;
declare const currentTime: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: unknown);
}

// (Chrome's AudioWorkletGlobalScope has no performance.now())
const perf = (globalThis as { performance?: Performance }).performance;
const clock: () => number = typeof perf?.now === 'function' ? () => perf.now() : () => Date.now();

export interface ProcOptions {
  instrument: InstrumentId;
  model?: string;
  preset?: string;
  params?: Record<string, unknown>;
  maxVoices?: number;
  assets?: Asset[];
  player?: number;
  dry?: boolean;
  adaptive?: boolean;
  /** events already due (frames from the start), for an offline render */
  events?: { frame: number; event: InstrumentEvent }[];
}

/** a core that has handed over to another (a change of preset), still ringing. `quiet`: frames its output has been
 *  silent; `left`: frames it may still ring; `fade`: frames of its fade left (−1: not fading) */
interface Tail {
  core: InstrumentCore;
  quiet: number;
  left: number;
  fade: number;
}
/** a tail is done when its output has stayed under this (−100 dBFS) for TAIL_QUIET_S */
const TAIL_SILENT = 1e-5;
const TAIL_QUIET_S = 0.25;
/** a key held on the old one does not keep it for ever */
const TAIL_MAX_S = 30;
const TAIL_FADE_S = 0.03;
/** how many still ring at once (a preset changed back and forth: the oldest is faded off) */
const TAILS_MAX = 2;

/** the events that let go: never forgotten once they are due */
const LETS_GO = new Set(['noteOff', 'sustain', 'sostenuto', 'soft', 'allNotesOff']);

class InstrumentProcessor extends AudioWorkletProcessor {
  /** null: the instrument could not be built, stopped with an error, or was disposed of */
  private core: InstrumentCore | null = null;
  private model!: CoreModel;
  private modelName: string | undefined;
  private preset: string | undefined;
  private readonly player: number;
  private readonly dry: boolean;
  private readonly adaptive: boolean;
  /** the polyphony asked for, whatever the first instrument's own limit is */
  private askedVoices: number;
  /** the ceiling the load may bring this core back up to */
  private coreMaxVoices = 0;
  private bus = 1;
  private readonly assets = new Map<string, Asset>();
  /** disposed of: process() says so, so that the browser stops calling it and can collect it. A node that is only
   *  disconnected is rendered for ever */
  private gone = false;

  private vis = false;
  private readonly visInterval = Math.max(1, Math.round(sampleRate / 128 / 30));
  private visCount = 0;
  private lastSounding: number[] = [];
  private lastStrike = 0;
  private loadAcc = 0;
  private loadN = 0;
  private load = 0;
  private frameOffset = 0;

  private tails: Tail[] = [];
  private tailL = new Float32Array(128);
  private tailR = new Float32Array(128);
  /** over the sum while a tail rings (each core's own limiter knows nothing of the other's level) */
  private sumLimiter: Limiter | null = null;
  private sumLimiting = false;

  constructor(options: { processorOptions?: ProcOptions }) {
    super();
    const o = options.processorOptions ?? ({} as ProcOptions);
    const t0 = clock();
    this.port.onmessage = (e: MessageEvent<ToProcessor>) => this.onMessage(e.data);
    this.player = o.player ?? 0;
    this.dry = !!o.dry;
    this.adaptive = o.adaptive !== false;
    this.askedVoices = o.maxVoices ?? 64;
    if (!this.build(o.instrument, o)) return;
    const initMs = clock() - t0;
    for (const e of o.events ?? []) this.take(e.event, e.frame);
    this.post({ type: 'ready', sampleRate, initMs, ...this.built() });
  }

  private post(m: FromProcessor): void {
    this.port.postMessage(m);
  }

  private keep(entries: Asset[] | undefined): void {
    for (const e of entries ?? []) {
      this.assets.delete(e.key);
      this.assets.set(e.key, e);
    }
    const limit = this.model?.assetLimit ?? Infinity;
    for (const k of this.assets.keys()) {
      if (this.assets.size <= limit) break;
      this.assets.delete(k);
    }
  }

  private make(id: InstrumentId, o: { model?: string; preset?: string; params?: Record<string, unknown> }): InstrumentCore {
    return createCore({ sampleRate, instrument: id, model: o.model, preset: o.preset, params: o.params, maxVoices: this.askedVoices, player: this.player, dry: this.dry, bus: this.bus === 1 ? undefined : this.bus, assets: this.assets, emit: (message) => this.post({ type: 'tell', message }) });
  }

  /** the instrument built and put in place, or the reason it was not said (never silently, never another instrument) */
  private build(id: InstrumentId, o: { model?: string; preset?: string; params?: Record<string, unknown>; assets?: Asset[] }): boolean {
    try {
      const model = modelOf(id, o.model);
      this.model = model;
      this.keep(o.assets);
      const core = this.make(id, o);
      this.core = core;
      this.modelName = o.model;
      this.preset = o.preset;
      this.coreMaxVoices = core.maxVoices ?? this.askedVoices;
      return true;
    } catch (err) {
      this.post({ type: 'error', message: `the ${id} could not be built at ${sampleRate} Hz: ${String((err as Error)?.message ?? err)}` });
      return false;
    }
  }

  private built(): Built {
    const c = this.core!;
    return { instrument: c.id, model: this.modelName, params: { ...c.params } as Record<string, unknown>, modeFreqs: Array.from(c.modeFrequencies ?? []), keys: c.keySummary?.() ?? [] };
  }

  private take(ev: InstrumentEvent, frame?: number): void {
    if (ev.type !== 'foresee' || this.model.foresees) this.core!.schedule(ev, frame);
  }

  private onMessage(m: ToProcessor): void {
    if (this.gone) return;
    if (m.type === 'dispose') {
      this.gone = true;
      this.tails.length = 0;
      this.assets.clear();
      this.core = null;
      return;
    }
    const core = this.core;
    if (!core) return;
    switch (m.type) {
      case 'event': {
        const frame = m.time === undefined ? undefined : Math.round(m.time * sampleRate) - this.frameOffset;
        this.take(m.event, frame);
        // (one still ringing after a change of preset: its keys' releases and the pedals are its too)
        for (const t of this.tails) t.core.schedule(m.event, frame);
        break;
      }
      case 'params': {
        // (the bus's share is the limiter's, not a parameter of the instrument)
        const { bus, ...rest } = m.params;
        if (typeof bus === 'number') {
          setBus(core, (this.bus = bus));
          for (const t of this.tails) setBus(t.core, bus);
          if (this.sumLimiter) this.sumLimiter.bus = Math.min(1, Math.max(1e-3, bus));
        }
        core.setParams(rest);
        if (this.model.retunes) this.post({ type: 'keys', keys: core.keySummary?.() ?? [] });
        break;
      }
      case 'preset':
        this.changePreset(m.preset);
        this.post({ type: 'preset', preset: this.preset ?? m.preset, ...this.built() });
        break;
      case 'instrument': {
        const was = this.model;
        const frame = core.frame;
        if (this.build(m.instrument, m)) {
          core.allSoundOff();
          this.tails.length = 0;
          this.core!.frame = frame;
          this.post({ type: 'preset', preset: m.preset ?? '', ...this.built() });
        } else this.model = was;
        break;
      }
      case 'assets':
        this.keep(m.assets);
        core.addAssets?.(m.assets);
        break;
      case 'tell':
        core.receive?.(m.message);
        break;
      case 'vis':
        this.vis = m.enabled;
        break;
      case 'maxVoices':
        this.askedVoices = m.value;
        if (this.model.hostPolyphony) core.maxVoices = this.coreMaxVoices = m.value;
        break;
      case 'panic':
        core.allSoundOff();
        this.tails.length = 0;
        break;
      case 'clearScheduled':
        // What is to come is forgotten; a key let go now is not. (A file stopped is paused, then stopped: two of
        // these, with the held notes' ends between them, due on the instant and not yet played.)
        for (const c of [core, ...this.tails.map((t) => t.core)]) {
          if (c.clearScheduled) c.clearScheduled();
          else if (c.queue) {
            const q = c.queue;
            const now = c.queueFrame ?? c.frame;
            let kept = 0;
            for (const e of q) if (e.frame <= now && (LETS_GO.has(e.ev.type ?? '') || (e.ev.type === 'noteOn' && !((e.ev.velocity ?? 0) > 0)))) q[kept++] = e;
            q.length = kept;
          }
        }
        core.forget?.();
        break;
    }
  }

  /**
   * Another preset without a silence: a second core is built and takes over from this sample on (handOver: every note
   * to come, the pedals as they stand); the one playing keeps the notes it has, lets each go where its key is let go,
   * and rings out, added to the output until it has died away.
   */
  private changePreset(preset: string): void {
    const old = this.core!;
    const params = this.model.withPreset?.(preset, { ...old.params } as Record<string, unknown>);
    if (!params) return;
    let next: InstrumentCore;
    try {
      next = this.make(old.id, { model: this.modelName, preset, params });
    } catch (err) {
      this.post({ type: 'error', message: `the ${old.id} (${preset}) could not be built at ${sampleRate} Hz: ${String((err as Error)?.message ?? err)}` });
      return;
    }
    this.preset = preset;
    this.core = next;
    if (!old.handOver) {
      next.frame = old.frame;
      return;
    }
    old.handOver(next);
    // (the polyphony the load has it at: the new one starts no heavier)
    if (next.maxVoices !== undefined) next.maxVoices = old.maxVoices;
    this.coreMaxVoices = this.model.hostPolyphony ? this.askedVoices : (next.maxVoices ?? this.askedVoices);
    this.tails.push({ core: old, quiet: 0, left: Math.round(TAIL_MAX_S * sampleRate), fade: -1 });
    const fade = Math.round(TAIL_FADE_S * sampleRate);
    for (let i = 0; i < this.tails.length - TAILS_MAX; i++) if (this.tails[i].fade < 0) this.tails[i].fade = fade;
    this.sumLimiter ??= new Limiter(sampleRate);
    this.sumLimiter.bus = this.bus;
  }

  /** the cores still ringing after a change of preset, added to the output; each is dropped when it has died away */
  private mixTails(L: Float32Array, R: Float32Array): void {
    const n = L.length;
    if (this.tailL.length < n) {
      // (a host whose blocks are longer than 128: once)
      this.tailL = new Float32Array(n);
      this.tailR = new Float32Array(n);
    }
    const { tailL: tl, tailR: tr, tails } = this;
    const fadeLen = Math.round(TAIL_FADE_S * sampleRate);
    for (let i = tails.length - 1; i >= 0; i--) {
      const t = tails[i];
      t.core.process(tl, tr, n);
      let pk = 0;
      for (let k = 0; k < n; k++) pk = Math.max(pk, Math.abs(tl[k]), Math.abs(tr[k]));
      t.quiet = pk < TAIL_SILENT ? t.quiet + n : 0;
      t.left -= n;
      if (t.left <= 0 && t.fade < 0) t.fade = fadeLen;
      // (one channel out: the right, as the core itself gives it)
      const mono = R === L;
      for (let k = 0; k < n; k++) {
        const g = t.fade < 0 ? 1 : Math.max(0, t.fade - k) / fadeLen;
        if (mono) L[k] += g * tr[k];
        else {
          L[k] += g * tl[k];
          R[k] += g * tr[k];
        }
      }
      if (t.fade >= 0) t.fade = Math.max(0, t.fade - n);
      if (t.fade === 0 || t.quiet >= TAIL_QUIET_S * sampleRate) tails.splice(i, 1);
    }
    this.sumLimiting = true;
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    const core = this.core;
    if (!core) {
      for (const c of out ?? []) c.fill(0);
      return !this.gone;
    }
    if (!out?.length) return true;
    const L = out[0];
    const R = out[1] ?? out[0];
    // the core may have rendered a little ahead of what it hands out (dsp/pump)
    this.frameOffset = currentFrame - (core.outputFrame ?? core.frame);
    const t0 = clock();
    try {
      core.process(L, R, L.length);
      if (this.tails.length) this.mixTails(L, R);
      if (this.sumLimiting && this.sumLimiter) {
        this.sumLimiter.process(L as unknown as Float64Array, R as unknown as Float64Array, L.length);
        if (!this.tails.length && this.sumLimiter.reduction > 0.9999) {
          this.sumLimiter.reset();
          this.sumLimiting = false;
        }
      }
    } catch (err) {
      // one message saying why, then silence (a process() that throws would otherwise go quiet with nothing said)
      this.core = null;
      for (const c of out) c.fill(0);
      this.post({ type: 'error', message: `the sound engine stopped: ${String((err as Error)?.message ?? err)}` });
      return true;
    }
    for (let c = 2; c < out.length; c++) out[c].fill(0);
    this.loadAcc += clock() - t0;
    // (Date.now() has 1 ms resolution: averaged over ~0.34 s for a usable meter)
    if (++this.loadN >= 128) {
      this.load = this.loadAcc / ((this.loadN * 1000 * L.length) / sampleRate);
      this.loadAcc = this.loadN = 0;
      this.adapt(core);
    }
    this.postSounding(core);
    if (++this.visCount >= this.visInterval) {
      this.visCount = 0;
      this.postStats(core);
    }
    return true;
  }

  private postSounding(core: InstrumentCore): void {
    const now = core.sounding();
    for (const t of this.tails) for (const m of t.core.sounding()) if (!now.includes(m)) now.push(m);
    if (now.length === this.lastSounding.length && now.every((m, i) => m === this.lastSounding[i])) return;
    this.lastSounding = now;
    this.post({ type: 'sounding', notes: now });
  }

  /** what is heard least goes first when the audio thread runs hot: a tail, sympathetic strings, then polyphony */
  private adapt(core: InstrumentCore): void {
    if (!this.adaptive) return;
    if (this.load > 0.7) {
      const t = this.tails.find((x) => x.fade < 0);
      if (t) t.fade = Math.round(TAIL_FADE_S * sampleRate);
      else if (core.sympatheticAllowed) core.sympatheticAllowed = false;
      else if ((core.maxVoices ?? 0) > 12) core.maxVoices = Math.max(12, Math.floor(core.maxVoices! * 0.8));
    } else if (this.load < 0.35) {
      if (core.maxVoices !== undefined && core.maxVoices < this.coreMaxVoices) core.maxVoices = Math.min(this.coreMaxVoices, core.maxVoices + 2);
      else if (core.sympatheticAllowed === false) core.sympatheticAllowed = true;
    }
  }

  private postStats(core: InstrumentCore): void {
    const base = {
      instrument: core.id,
      load: this.load,
      voices: this.tails.reduce((s, t) => s + (t.core.activeVoiceCount ?? 0), core.activeVoiceCount ?? this.lastSounding.length),
      sympathetic: this.tails.reduce((s, t) => s + (t.core.activeSympatheticCount ?? 0), core.activeSympatheticCount ?? 0),
      maxVoices: core.maxVoices ?? this.askedVoices,
      sustain: core.sustain ?? 0,
      soft: core.soft ?? 0,
      middle: core.sostenutoPedal ?? 0,
    };
    if (!this.vis || !core.getVisual) return this.post({ type: 'stats', ...base });
    const v = core.getVisual(192) as Record<string, unknown> & { strike?: { serial: number } | null };
    // (a strike's curve is sent once)
    const strike = v.strike && v.strike.serial !== this.lastStrike ? v.strike : null;
    if (strike) this.lastStrike = strike.serial;
    this.post({ ...v, ...base, type: 'visual', strike, at: currentTime, modeFreqs: this.model.movingModes ? Array.from(core.modeFrequencies ?? []) : undefined });
  }
}

// (a second worklet module may bring this file with it: the first host stands)
try {
  registerProcessor(PROCESSOR, InstrumentProcessor);
} catch (err) {
  if (!/regist/i.test(String(err))) throw err;
}
