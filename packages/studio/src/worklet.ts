// The desk on the audio thread.
import { BLOCK, Studio } from './studio.ts';
import type { StudioPatch } from './state.ts';

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: unknown);
}

class StudioProcessor extends AudioWorkletProcessor {
  private studio: Studio | null = null;
  private count = 0;
  private gone = false;
  constructor(o: { processorOptions?: { state?: StudioPatch } }) {
    super();
    this.port.onmessage = (e: MessageEvent<{ type: string; patch?: StudioPatch }>) => {
      if (e.data.type === 'set' && e.data.patch) this.studio?.set(e.data.patch);
      else if (e.data.type === 'dispose') this.gone = true;
    };
    try {
      this.studio = new Studio(sampleRate);
      if (o.processorOptions?.state) this.studio.set(o.processorOptions.state);
    } catch (err) {
      this.fail(err);
    }
  }
  private fail(err: unknown): void {
    this.studio = null;
    this.port.postMessage({ type: 'error', message: `the studio stopped: ${String((err as Error)?.message ?? err)}` });
  }
  process(ins: Float32Array[][], outs: Float32Array[][]): boolean {
    const out = outs[0];
    if (this.gone) return false;
    if (!this.studio || !out?.length) return true;
    const n = out[0].length;
    try {
      if (n <= BLOCK) this.studio.process(ins, out, n);
      else
        for (let a = 0; a < n; a += BLOCK) {
          const b = Math.min(n, a + BLOCK);
          this.studio.process(ins.map((x) => x.map((c) => c.subarray(a, b))), out.map((c) => c.subarray(a, b)), b - a);
        }
    } catch (err) {
      for (const c of out) c.fill(0);
      this.fail(err);
      return true;
    }
    this.count += n;
    if (this.count >= sampleRate / 24) {
      this.count = 0;
      this.port.postMessage({ type: 'meters', meters: this.studio.meters() });
    }
    return true;
  }
}

registerProcessor('dzhambore-studio', StudioProcessor);
