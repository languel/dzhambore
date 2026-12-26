// The part every model writes again: events kept in time order and met on their sample, whatever block the host asks
// for. A model extends this and says what an event does (`handle`) and what n samples are (`render`).

import type { InstrumentCore, InstrumentEvent } from './contract.ts';

export abstract class SimpleCore implements InstrumentCore {
  abstract readonly id: string;
  frame = 0;
  readonly queue: { frame: number; ev: InstrumentEvent }[] = [];
  readonly params: Record<string, unknown>;

  constructor(readonly fs: number, params: Record<string, unknown> = {}) {
    this.params = { ...params };
  }

  protected abstract handle(ev: InstrumentEvent): void;
  /** write samples from…to of the buffers; no event falls among them */
  protected abstract render(L: Float32Array | Float64Array, R: Float32Array | Float64Array, from: number, to: number): void;
  abstract sounding(): number[];
  abstract allSoundOff(): void;

  setParams(p: Record<string, unknown>): void {
    Object.assign(this.params, p);
  }

  schedule(ev: InstrumentEvent, frame = this.frame): void {
    const at = Math.max(this.frame, Math.round(frame));
    let i = this.queue.length;
    while (i > 0 && this.queue[i - 1].frame > at) i--;
    this.queue.splice(i, 0, { frame: at, ev });
  }

  process(L: Float32Array | Float64Array, R: Float32Array | Float64Array, n: number): void {
    for (let i = 0; i < n; ) {
      while (this.queue.length && this.queue[0].frame <= this.frame) this.handle(this.queue.shift()!.ev);
      const to = this.queue.length ? Math.min(n, i + this.queue[0].frame - this.frame) : n;
      this.render(L, R, i, to);
      this.frame += to - i;
      i = to;
    }
  }
}
