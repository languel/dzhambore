// The struck things of struck.ts played by notes: a key to each object, or on the drums and the cymbal a key to each way
// of striking them.

import type { CoreOptions, InstrumentEvent } from '@dzhambore/engine';
import { clamp } from '@dzhambore/engine/dsp/util';
import { PlayedCore } from './player.ts';
import { StruckInstrument } from './struck.ts';
import { MALLETS, type Mallet, type PieceSpec, type StruckSpec } from './struckinstruments.ts';

export const MALLET_IDS = Object.keys(MALLETS) as Mallet[];

/** a way of striking a drum, by key */
export interface Blow {
  midi: number;
  /** which of its objects, and where */
  p: number;
  x: number;
  y: number;
  /** against a plain stroke's strength */
  v?: number;
  mallet?: Mallet;
  /** a hand rests on it for so long, s */
  muted?: number;
}

/** a recipe made up, with the objects a keyboard asks for beside its own */
export type Made = StruckSpec & { extra?: PieceSpec[] };
/** what a page may tell it: another instrument, from `fromStruckRecipe` */
export type ToStruck = { type: 'spec'; spec: Made };

export class StruckCore extends PlayedCore<StruckInstrument> {
  /** each object's note */
  private notes: number[] = [];
  private spec!: Made;

  constructor(id: string, spec: Made, private readonly blows: readonly Blow[] | null, spot: { x: number; y: number }, o: CoreOptions) {
    super(id, new StruckInstrument(o.sampleRate, { ...spec }), { where: spot.x, across: spot.y, mallet: MALLET_IDS.indexOf(spec.mallet), damp: 0, buzz: spec.buzz, glide: spec.glide, motor: spec.motor }, o);
    this.take(spec, false);
  }

  private take(spec: Made, make: boolean): void {
    this.spec = { ...spec };
    if (make) {
      this.solver.setSpec(this.spec);
      Object.assign(this.params, { mallet: MALLET_IDS.indexOf(spec.mallet), buzz: spec.buzz, glide: spec.glide, motor: spec.motor });
    }
    this.solver.addPieces(spec.extra ?? []);
    this.notes = [...spec.pieces, ...(spec.extra ?? [])].map((p) => p.note);
    this.moved();
  }

  private nearest = (midi: number): number => this.notes.reduce((best, n, i) => (Math.abs(n - midi) < Math.abs(this.notes[best] - midi) ? i : best), 0);

  protected play(ev: InstrumentEvent): void {
    if (ev.type === 'noteOn' && ev.velocity > 0) {
      const v = clamp(this.strength(ev.velocity) / 127, 0, 1);
      const mallet = MALLET_IDS[clamp(Math.round(this.num('mallet')), 0, MALLET_IDS.length - 1)];
      const off = { x: 0.5, y: 0.5, k: 0, dur: 0 };
      if (this.blows) {
        const b = this.blows.reduce((a, c) => (Math.abs(c.midi - ev.midi) < Math.abs(a.midi - ev.midi) ? c : a));
        this.solver.strike({ p: b.p, x: b.x, y: b.y, v: v * (b.v ?? 1), mallet: b.mallet ?? mallet, damp: b.muted ? { x: 0.62, y: 0.55, k: 1, dur: b.muted } : off });
      } else this.solver.strike({ p: this.nearest(ev.midi), x: this.num('where'), y: this.num('across'), v, mallet, damp: off });
    } else if (ev.type === 'noteOff' || ev.type === 'noteOn') {
      if (!this.blows && this.num('damp') > 0) this.solver.damp(this.nearest(ev.midi), 0.45, 0.5, this.num('damp'), 0.4);
    }
  }

  protected moved(): void {
    const s = this.solver.spec;
    if (s) Object.assign(s, { buzz: clamp(this.num('buzz'), 0, 1), glide: this.num('glide'), motor: this.num('motor') });
  }

  receive(message: unknown): void {
    const m = message as ToStruck;
    if (m.type === 'spec') this.take(m.spec, true);
  }

  sounding = (): number[] => this.solver.ringing().map((i) => this.notes[i]);
}
