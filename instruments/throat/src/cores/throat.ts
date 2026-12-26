// The throats as an instrument: keys to singers, each a whole body of her own (singer.ts). Several keys are several
// singers, a chord of throats; with `legato` one singer goes from key to key within a breath.

import { CC_DYNAMICS, CC_SLIDE, DYN_TAU, SimpleCore, type CoreOptions, type InstrumentEvent } from '@dzhambore/engine';
import type { Body } from './body.ts';
import { DEFAULTS, type Params, Singer, STEP } from './singer.ts';

const CC_VOWEL = 89;
/** where the singers of a chord stand, left −1 … right 1 */
const PLACES = [0, 0.7, -0.7, 0.35];
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

export class ThroatCore extends SimpleCore {
  private readonly singers: Singer[];
  private readonly p: Params;
  /** the keys down, oldest first, and those the pedal keeps */
  private keys: number[] = [];
  private pedal = new Set<number>();
  private down = false;
  private bend = 0;
  private slide = 0;
  private slideTo = 0;
  private expr = 1;
  private exprTo = 1;
  private dyn = 0;
  private dynTo = 0;
  private syllable = NaN;
  private left = 0;
  private turn = 0;
  private readonly began: number[];

  constructor(readonly id: string, body: Body, own: Partial<Params>, poly: number, gain: number, o: CoreOptions) {
    super(o.sampleRate, { ...DEFAULTS, ...own, ...o.params });
    this.p = this.params as Params;
    this.singers = Array.from({ length: poly }, (_, i) => new Singer(this.fs, body, gain, i + poly * (o.player ?? 0)));
    this.began = this.singers.map(() => 0);
  }

  protected handle(ev: InstrumentEvent): void {
    switch (ev.type) {
      case 'noteOn':
        if (ev.velocity <= 0) return this.lift(ev.midi);
        this.keys = this.keys.filter((k) => k !== ev.midi);
        this.keys.push(ev.midi);
        this.pedal.delete(ev.midi);
        this.begin(ev.midi, ev.velocity);
        this.syllable = NaN;
        break;
      case 'noteOff':
        this.lift(ev.midi);
        break;
      case 'sustain':
        this.down = ev.value >= 0.5;
        if (!this.down) {
          for (const k of this.pedal) this.release(k);
          this.pedal.clear();
        }
        break;
      case 'bend':
        this.bend = ev.value;
        break;
      case 'allNotesOff':
        this.keys = [];
        this.pedal.clear();
        for (const s of this.singers) s.on = false;
        break;
      case 'control':
        if (ev.cc === 2 || ev.cc === 11) this.exprTo = ev.value < 0 ? 1 : 0.35 + 1.15 * clamp(ev.value, 0, 1);
        else if (ev.cc === CC_DYNAMICS) this.dynTo = clamp(ev.value, -64, 64);
        else if (ev.cc === CC_SLIDE) this.slideTo = clamp(ev.value, -2400, 2400);
        else if (ev.cc === CC_VOWEL) this.syllable = ev.value < 0 ? NaN : clamp(ev.value, 0, 5);
        break;
      default:
    }
  }
  private begin(midi: number, velocity: number): void {
    const { singers, began } = this;
    let i = this.p.legato >= 0.5 ? 0 : singers.findIndex((s) => s.on && s.midi === midi);
    if (i < 0) i = singers.findIndex((s) => s.asleep);
    // (none free: whoever is already letting go, and then who has sung longest)
    if (i < 0) for (let j = i = 0; j < singers.length; j++) if (+singers[j].on < +singers[i].on || (singers[j].on === singers[i].on && began[j] < began[i])) i = j;
    began[i] = ++this.turn;
    singers[i].start(midi, velocity, this.syllable, this.goal(midi), this.p);
  }
  private lift(midi: number): void {
    this.keys = this.keys.filter((k) => k !== midi);
    if (this.down) this.pedal.add(midi);
    else this.release(midi);
  }
  private release(midi: number): void {
    const back = this.keys[this.keys.length - 1];
    for (const s of this.singers)
      if (s.on && s.midi === midi) {
        if (this.p.legato >= 0.5 && back !== undefined) s.start(back, s.velocity, s.sung, this.goal(back), this.p);
        else s.on = false;
      }
  }
  private goal = (midi: number): number => Math.log2(440) + (midi - 69 + this.bend) / 12 + this.slide / 1200;

  protected render(L: Float32Array | Float64Array, R: Float32Array | Float64Array, from: number, to: number): void {
    L.fill(0, from, to);
    R.fill(0, from, to);
    const { singers, p } = this, near = 1 - Math.exp(-STEP / (DYN_TAU * this.fs));
    for (let i = from; i < to; ) {
      if (!this.left) {
        this.expr += (this.exprTo - this.expr) * near;
        this.dyn += (this.dynTo - this.dyn) * near;
        this.slide += (this.slideTo - this.slide) * near;
        this.left = STEP;
      }
      const n = Math.min(this.left, to - i);
      for (let j = 0; j < singers.length; j++) {
        const s = singers[j];
        if (s.asleep) continue;
        const pan = singers.length < 2 || p.legato >= 0.5 ? 0 : p.width * PLACES[j % PLACES.length];
        s.sing(L, R, i, n, p, this.goal(s.midi), this.expr, clamp(s.velocity + this.dyn, 1, 127) / 127, pan);
      }
      this.left -= n;
      i += n;
    }
  }

  sounding = (): number[] => this.singers.filter((s) => !s.asleep && (s.on || s.level > 0.003)).map((s) => s.midi);
  get activeVoiceCount(): number {
    return this.singers.reduce((n, s) => n + +!s.asleep, 0);
  }
  allSoundOff(): void {
    this.queue.length = 0;
    this.keys = [];
    this.pedal.clear();
    this.slide = this.slideTo = 0;
    for (const s of this.singers) s.hush();
  }
}
