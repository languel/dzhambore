// What the three models share when a keyboard or a sequencer plays them: the controllers a note answers while it is
// held, the landscape round it, the room and the limiter. Each model's own hands are in string.ts, struck-things.ts and
// wind.ts.

import { CC_DYNAMICS, DYN_TAU, SimpleCore, type CoreOptions, type InstrumentEvent } from '@dzhambore/engine';
import { clamp } from '@dzhambore/engine/dsp/util';
import type { Limiter } from '@dzhambore/engine/dsp/post';
import { PLACES } from './places.ts';

/** the landscapes by the number a control gives them */
export const PLACE_IDS = Object.keys(PLACES);

/** what each of the models (StringInstrument, StruckInstrument, WindInstrument) has */
export interface Solver {
  room: number;
  volume: number;
  dry: boolean;
  tick: (() => void) | null;
  readonly limiter: Limiter;
  setPlace(id: string): void;
  process(L: Float32Array | Float64Array, R: Float32Array | Float64Array, n: number): void;
  view(): unknown;
  silence(): void;
}

export abstract class PlayedCore<S extends Solver> extends SimpleCore {
  readonly limiter: { bus: number };
  /** the bow or the breath pressed harder than the note asked (× 0.3 … 1.5) */
  protected press = 1;
  /** the dynamic within a held note, in velocity steps */
  protected dyn = 0;
  private dynTo = 0;
  protected bend = 0;
  private placed = 0;

  constructor(readonly id: string, protected readonly solver: S, own: Record<string, unknown>, o: CoreOptions) {
    super(o.sampleRate, { place: 0, room: 0.3, volume: 1, ...own, ...o.params });
    this.limiter = solver.limiter;
    solver.dry = !!o.dry;
    solver.tick = () => {
      if (this.dyn === this.dynTo) return;
      this.dyn += (this.dynTo - this.dyn) * (1 - Math.exp(-64 / (DYN_TAU * this.fs)));
      if (Math.abs(this.dyn - this.dynTo) < 0.05) this.dyn = this.dynTo;
      this.moved();
    };
    this.common();
  }

  /** a number among the parameters */
  protected num = (key: string): number => Number(this.params[key]);

  /** the controllers have moved under a held note */
  protected abstract moved(): void;
  /** a note, or whatever else the shared part does not take */
  protected abstract play(ev: InstrumentEvent): void;

  private common(): void {
    this.solver.room = clamp(this.num('room'), 0, 1);
    this.solver.volume = this.num('volume');
    const place = clamp(Math.round(this.num('place')), 0, PLACE_IDS.length - 1);
    if (place !== this.placed) this.solver.setPlace(PLACE_IDS[(this.placed = place)]);
  }

  override setParams(p: Record<string, unknown>): void {
    super.setParams(p);
    this.common();
    this.moved();
  }

  protected handle(ev: InstrumentEvent): void {
    if (ev.type === 'control' && ev.cc === 2) {
      this.press = ev.value < 0 ? 1 : 0.3 + 1.2 * clamp(ev.value, 0, 1);
      this.moved();
    } else if (ev.type === 'control' && ev.cc === CC_DYNAMICS) this.dynTo = clamp(ev.value, -64, 64);
    else if (ev.type === 'bend') {
      this.bend = ev.value;
      this.moved();
    } else this.play(ev);
  }

  /** a note's strength with the dynamic over it */
  protected strength = (velocity: number): number => clamp(velocity + this.dyn, 1, 127);

  protected render(L: Float32Array | Float64Array, R: Float32Array | Float64Array, from: number, to: number): void {
    if (!from) this.solver.process(L, R, to);
    else this.solver.process(L.subarray(from, to), R.subarray(from, to), to - from);
  }

  /** the model's own picture of itself: its strings' motion, its standing waves, its air */
  getVisual = (): unknown => ({ workbench: this.solver.view() });

  allSoundOff(): void {
    this.queue.length = 0;
    this.solver.silence();
  }
}
