// The tubes of fdwind.ts played by notes: one player, who takes the last key pressed and goes back to one still held.

import type { CoreOptions, InstrumentEvent } from '@dzhambore/engine';
import { clamp } from '@dzhambore/engine/dsp/util';
import { WindInstrument, type PipeSpec, type WindSpec } from './fdwind.ts';
import { PlayedCore } from './player.ts';

/** the mouth's vowels by the number a control gives them (0: the mouth keeps out of it) */
const VOWEL_IDS = ['', 'a', 'e', 'i', 'o', 'u'];
/** how long the drones sound on after the last note, s: over a breath, not over a rest */
const DRONES_ON = 1.2;

/** what a page may tell it */
export type ToWind =
  /** another instrument, from `fromWindRecipe` */
  | { type: 'spec'; spec: WindSpec }
  /** tube i given another shape or other holes while it sounds (`retell` says what its notes then are) */
  | { type: 'reshape'; i: number; pipe: PipeSpec };

const own = (spec: WindSpec): WindSpec => ({ ...spec, pipes: [...spec.pipes] });

export class WindCore extends PlayedCore<WindInstrument> {
  private keys: { midi: number; velocity: number }[] = [];
  private now: { midi: number; velocity: number; pipe: number; n: number } | null = null;

  constructor(id: string, spec: WindSpec, o: CoreOptions) {
    super(id, new WindInstrument(o.sampleRate, own(spec)), { breath: 1, embouchure: 1, noise: 1, vibrato: 0, rate: 5.4, voice: 0, sing: 48, vowel: 0, flutter: 0, drones: 1 }, o);
    this.moved();
  }

  /** the fingering that sounds nearest a pitch; of two for one note the later, made because the recipe's own does not
   *  speak at every sample rate (tools/design-winds.ts) */
  private fingering(pitch: number): { pipe: number; n: number } {
    let best = { pipe: 0, n: 0 }, far = Infinity;
    this.solver.spec.pipes.forEach((p, pipe) => {
      if (!p.drone)
        p.notes.forEach((f, n) => {
          const d = Math.abs(f.midi - pitch);
          if (d <= far) [best, far] = [{ pipe, n }, d];
        });
    });
    return best;
  }

  /** 0.8, the breath every tube is tuned at, for a key of velocity 80, and a little to either side: farther off, a tube
   *  may leave its note. The rest of a key's strength is loudness; a player who wants more has the breath control */
  private breath = (velocity: number): number => clamp(clamp(0.8 + (0.1 * (velocity - 80)) / 47, 0.76, 0.9) * this.press, 0, 1.3);

  private sound(key: { midi: number; velocity: number }, attack: 'key' | 'slur'): void {
    const to = this.fingering(key.midi + this.bend), ve = this.strength(key.velocity);
    if (this.now && this.now.pipe !== to.pipe) this.solver.release(this.now.pipe);
    this.solver.loud = (ve / 80) ** 0.8;
    this.solver.hold(to.pipe, to.n, this.breath(ve), attack);
    this.now = { ...key, ...to };
  }

  protected play(ev: InstrumentEvent): void {
    if (ev.type === 'noteOn' && ev.velocity > 0) {
      const joined = this.keys.length > 0;
      const key = { midi: ev.midi, velocity: ev.velocity };
      this.keys = [...this.keys.filter((k) => k.midi !== ev.midi), key];
      if (this.num('drones') >= 0.5) this.solver.drone(true);
      this.sound(key, joined ? 'slur' : 'key');
    } else if (ev.type === 'noteOff' || ev.type === 'noteOn') {
      this.keys = this.keys.filter((k) => k.midi !== ev.midi);
      if (this.now?.midi !== ev.midi) return;
      const back = this.keys[this.keys.length - 1];
      if (back) this.sound(back, 'slur');
      else this.rest();
    } else if (ev.type === 'allNotesOff') {
      this.keys = [];
      this.rest();
    }
  }

  private rest(): void {
    if (this.now) this.solver.release(this.now.pipe);
    this.now = null;
    this.solver.drone(false, DRONES_ON);
  }

  protected moved(): void {
    const { solver, now } = this;
    Object.assign(solver.controls, {
      breath: this.num('breath'),
      embouchure: this.num('embouchure'),
      noise: this.num('noise'),
      vibrato: this.num('vibrato'),
      rate: this.num('rate'),
      voice: this.num('voice'),
      sing: this.num('sing'),
      vowel: VOWEL_IDS[clamp(Math.round(this.num('vowel')), 0, 5)],
      flutter: this.num('flutter'),
    });
    if (!now) return;
    const to = this.fingering(now.midi + this.bend);
    if (to.pipe !== now.pipe || to.n !== now.n) this.sound(now, 'slur');
    const ve = this.strength(now.velocity);
    solver.loud = (ve / 80) ** 0.8;
    solver.blow(this.now!.pipe, this.breath(ve));
  }

  receive(message: unknown): void {
    const m = message as ToWind;
    if (m.type === 'spec') {
      this.keys = [];
      this.now = null;
      this.solver.setSpec(own(m.spec));
    } else if (m.type === 'reshape') this.solver.reshape(m.i, m.pipe);
  }

  sounding = (): number[] => (this.now ? [this.now.midi] : []);

  override allSoundOff(): void {
    super.allSoundOff();
    this.keys = [];
    this.now = null;
  }
}
