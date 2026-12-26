// The desk itself: sixteen stereo channels in, two out. The same code in the AudioWorklet and in Node.

import { Channel } from './strip.ts';
import { Cloud } from './cloud.ts';
import { Echo } from './echo.ts';
import { Hall } from './hall.ts';
import { Master } from './master.ts';
import { defaults, patch, STRIPS, type StudioPatch, type StudioState } from './state.ts';

/** the block everything runs in */
export const BLOCK = 128;

export interface Meters {
  strips: { peak: number; gr: number }[];
  master: ReturnType<Master['read']>;
  grains: number;
}

const pair = () => [new Float64Array(BLOCK), new Float64Array(BLOCK)];

export class Studio {
  readonly state: StudioState = defaults();
  private ch: Channel[];
  private hall: Hall;
  private cloud: Cloud;
  private echo: Echo;
  private master: Master;
  private mix = pair();
  private toHall = pair();
  private toCloud = pair();
  private toEcho = pair();
  private I = pair();
  constructor(readonly fs: number) {
    this.ch = Array.from({ length: STRIPS }, (_, i) => new Channel(fs, i));
    this.hall = new Hall(fs);
    this.cloud = new Cloud(fs);
    this.echo = new Echo(fs);
    this.master = new Master(fs);
    this.apply();
  }
  set(p: StudioPatch): void {
    patch(this.state, p);
    this.apply(p);
  }
  private apply(p?: StudioPatch): void {
    const s = this.state;
    s.strips.forEach((x, i) => (!p || p.strips?.[i]) && this.ch[i].set(x));
    if (!p || p.hall) this.hall.set(s.hall);
    if (!p || p.cloud) this.cloud.set(s.cloud);
    if (!p || p.echo) this.echo.set(s.echo);
    if (!p || p.master) this.master.set(s.master);
  }
  /** `ins[i]` a channel's two sides (one: mono; none: silent), at most BLOCK frames; `out` two sides, written */
  process(ins: ArrayLike<ArrayLike<Float32Array>>, out: Float32Array[], n: number): void {
    const { mix, toHall, toCloud, toEcho, I } = this;
    for (const b of [mix, toHall, toCloud, toEcho]) for (const c of b) c.fill(0, 0, n);
    const solo = this.state.strips.some((s) => s.solo);
    for (let i = 0; i < STRIPS; i++) {
      const x = ins[i], st = this.state.strips[i];
      let silent = true;
      if (x && x.length) {
        const l = x[0], r = x[1] ?? x[0];
        for (let t = 0; t < n; t++) {
          I[0][t] = l[t];
          I[1][t] = r[t];
          if (silent && (l[t] !== 0 || r[t] !== 0)) silent = false;
        }
      }
      this.ch[i].run(I[0], I[1], n, silent, !st.mute && (!solo || st.solo), mix, toHall, toCloud, toEcho);
    }
    this.echo.run(toEcho, mix, toHall, n);
    this.cloud.run(toCloud, mix, toHall, n);
    this.hall.run(toHall, mix, n);
    this.master.run(mix[0], mix[1], n);
    const R = out[1] ?? out[0];
    for (let t = 0; t < n; t++) {
      out[0][t] = mix[0][t];
      R[t] = mix[1][t];
    }
  }
  meters(): Meters {
    return { strips: this.ch.map((c) => c.read()), master: this.master.read(), grains: this.cloud.live };
  }
}
