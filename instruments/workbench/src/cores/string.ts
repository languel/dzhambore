// The strings of fdstring.ts played by notes: which string takes a note, which player's bow is on it, and what a key's
// strength and the controllers do to the bow.

import type { CoreOptions, InstrumentEvent } from '@dzhambore/engine';
import { clamp } from '@dzhambore/engine/dsp/util';
import { MAX_PLAYERS, StringInstrument, type BodyModeSpec, type StringInstrumentSpec, type Stroke } from './fdstring.ts';
import { PlayedCore } from './player.ts';

const STROKES: Stroke[] = ['arco', 'spiccato', 'ricochet', 'pizz'];
/** a finger laid lightly this far over the stop: nothing, the octave, the twelfth, two octaves */
const TOUCH = [0, 12, 19, 24];
/** the farthest a string is stopped, semitones */
const REACH = 30;

/** what a page may tell it (Instrument.tell) */
export type ToStrings =
  /** other strings, from `fromRecipe` */
  | { type: 'spec'; spec: StringInstrumentSpec }
  /** another body under them, from `makeBody` */
  | { type: 'body'; modes: BodyModeSpec[]; hp: number }
  /** a knock on the body: each mode by as much as it moves where it is struck */
  | { type: 'tap'; weights: Float32Array };

interface Held {
  midi: number;
  velocity: number;
  s: number;
  /** the player whose bow is on it (−1: plucked) */
  who: number;
  v: number;
  force: number;
  touch: boolean;
}

export class StringsCore extends PlayedCore<StringInstrument> {
  private held: Held[] = [];
  private bent = 0;

  constructor(id: string, spec: StringInstrumentSpec, private readonly poly: number, o: CoreOptions) {
    const solver = new StringInstrument(o.sampleRate);
    solver.setSpec(spec);
    super(id, solver, { speed: 1, force: 0.3, contact: spec.play === 'pluck' ? 0.22 : 0.1, vibrato: 0, stroke: spec.play === 'pluck' ? 3 : 0, harmonic: 0 }, o);
  }

  /** the bow's speed for a key's strength, m/s: the page's own 0.2 at velocity 80 */
  private speed = (velocity: number): number => clamp((0.2 * velocity) / 80, 0.02, 0.4) * this.num('speed');

  protected play(ev: InstrumentEvent): void {
    if (ev.type === 'noteOn' && ev.velocity > 0) this.begin(ev.midi, ev.velocity);
    else if (ev.type === 'noteOn' || ev.type === 'noteOff') {
      const i = this.held.findIndex((h) => h.midi === ev.midi);
      if (i < 0) return;
      const [h] = this.held.splice(i, 1);
      if (h.who >= 0) this.solver.release(h.who);
    } else if (ev.type === 'allNotesOff') {
      for (const h of this.held) if (h.who >= 0) this.solver.release(h.who);
      this.held = [];
    }
  }

  /** the highest string the note can be stopped on that nobody is playing, else the highest there is */
  private stringFor(pitch: number): { s: number; n: number } {
    const strings = this.solver.spec.strings.flatMap((x, s) => (x.sym ? [] : [{ s, open: x.open }]));
    const lowest = Math.min(...strings.map((x) => x.open));
    while (pitch < lowest - 0.01) pitch += 12;
    const can = strings.filter((x) => x.open <= pitch + 0.01).sort((a, b) => b.open - a.open);
    const free = can.find((x) => pitch - x.open <= REACH && !this.held.some((h) => h.s === x.s));
    const { s, open } = free ?? can[0];
    return { s, n: Math.max(0, pitch - open) };
  }

  private begin(midi: number, velocity: number): void {
    const { solver } = this;
    const stroke = STROKES[clamp(Math.round(this.num('stroke')), 0, 3)];
    const { s, n } = this.stringFor(midi + this.bend);
    const under = this.held.findIndex((h) => h.s === s);
    const was = under >= 0 ? this.held.splice(under, 1)[0] : null;
    if (stroke === 'pizz') {
      if (was && was.who >= 0) solver.release(was.who);
      solver.pluck(s, n, clamp((velocity / 100) ** 1.5, 0.02, 1.5), this.num('contact'));
      this.held.push({ midi, velocity, s, who: -1, v: 0, force: 0, touch: false });
      return;
    }
    // (a note over a held one on its string is slurred under the same bow; past the players there are, the oldest's)
    let who = was ? was.who : -1;
    if (who < 0) {
      const players = Math.min(this.poly, MAX_PLAYERS);
      for (who = 0; who < players && this.held.some((h) => h.who === who); who++);
      if (who === players) {
        const old = this.held.splice(this.held.findIndex((h) => h.who >= 0), 1)[0];
        who = old.who;
      }
    }
    const v = this.speed(this.strength(velocity)), force = clamp(this.num('force') * this.press, 0.02, 1);
    const touch = TOUCH[clamp(Math.round(this.num('harmonic')), 0, 3)];
    solver.hold({ s, n, who, v, force, beta: this.num('contact'), vib: this.num('vibrato'), stroke, slur: !!was, ...(touch ? { touch } : {}), ...(stroke === 'spiccato' ? { dur: 0.15 } : {}) });
    this.held.push({ midi, velocity, s, who, v, force, touch: touch > 0 });
  }

  protected moved(): void {
    const { solver, held } = this;
    if (!held) return; // (the first parameters, before there are hands)
    const bent = this.bend !== this.bent;
    this.bent = this.bend;
    for (const h of held) {
      if (bent && !h.touch) {
        const { open } = solver.spec.strings[h.s];
        solver.bend(h.s, h.midi + this.bend - open);
      }
      if (h.who < 0) continue;
      const speed = this.speed(this.strength(h.velocity)) / h.v;
      solver.draw(h.who, speed, (speed * clamp(this.num('force') * this.press, 0.02, 1)) / h.force, this.num('contact'));
      solver.wave(h.who, this.num('vibrato'));
    }
  }

  receive(message: unknown): void {
    const m = message as ToStrings;
    if (m.type === 'spec') {
      this.held = [];
      this.solver.setSpec(m.spec);
    } else if (m.type === 'body') this.solver.setBody(m.modes, m.hp);
    else if (m.type === 'tap') this.solver.tap(m.weights);
  }

  sounding = (): number[] => this.held.filter((h) => h.who >= 0 || this.solver.swing(h.s) > 1e-6).map((h) => h.midi);

  override allSoundOff(): void {
    super.allSoundOff();
    this.held = [];
  }
}
