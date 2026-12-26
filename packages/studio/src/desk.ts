// The desk as a page (or an offline render) holds it: which instrument is on each channel, the scene, and what a hand
// has moved, in that order. It sends what changed; it touches no audio itself.

import type { DeskVoicing } from '@dzhambore/engine';
import { clamp } from './dsp.ts';
import { defaults, patch, STRIP, STRIPS, type Strip, type StudioPatch, type StudioState } from './state.ts';
import { SCENES, type Scene } from './scenes.ts';

export interface Saved {
  scene: string;
  strips?: Partial<Strip>[];
  over: Omit<StudioPatch, 'strips'>;
  amounts: Partial<Amounts>;
}

/** what every channel's own sends are multiplied by */
export interface Amounts {
  hall: number;
  cloud: number;
  echo: number;
}

export class Desk {
  /** what the audio thread has */
  readonly state: StudioState = defaults();
  scene: Scene = SCENES[0];
  /** the size of the room a tune or a knob asks for, 0 … 1 (0.32: the scene's own) */
  private space = 0.32;
  private on: (string | null)[] = Array(STRIPS).fill(null);
  private pans: number[] = Array(STRIPS).fill(0);
  /** channels sharing an instrument are spread when nothing says where they sit */
  private hand: Partial<Strip>[] = Array.from({ length: STRIPS }, () => ({}));
  private over: Omit<StudioPatch, 'strips'> = {};
  /** how much every channel sends, by hand (none: the scene's) */
  private amounts: Partial<Amounts> = {};
  /** `voicing`: where an instrument starts (InstrumentDef.desk) */
  constructor(private send: (p: StudioPatch) => void, private voicing: (instrument: string) => DeskVoicing | undefined = () => undefined) {
    this.all();
  }

  /** the instrument on a channel (null: none). A different one takes the hand's changes off its strip */
  voice(ch: number, instrument: string | null): void {
    if (this.on[ch] === instrument) return;
    if (this.on[ch] !== null) this.hand[ch] = {};
    this.on[ch] = instrument;
    // (where each stands depends on who else is there)
    this.strips();
  }
  /** MIDI's pan, −1 … 1; the hand's own pan is over it */
  pan(ch: number, x: number): void {
    this.pans[ch] = x;
    this.strips();
  }
  setSpace(x: number): void {
    this.space = clamp(x, 0, 1);
    this.whole();
  }
  setScene(id: string): Scene {
    const s = SCENES.find((x) => x.id === id);
    if (!s) throw new RangeError(`no scene "${id}": ${SCENES.map((x) => x.id).join(', ')}`);
    this.scene = s;
    this.over = {};
    this.amounts = {};
    // (a scene is a new balance of the effects: the faders, the pans and what is muted stay)
    this.hand = this.hand.map(({ gain, pan, mute, solo }) => Object.fromEntries(Object.entries({ gain, pan, mute, solo }).filter(([, v]) => v !== undefined)) as Partial<Strip>);
    this.all();
    return s;
  }
  /** how much of everything goes to the hall, the cloud or the echo: 0 none, 1 as voiced, 2 */
  setAmounts(a: Partial<Amounts>): void {
    for (const k of ['hall', 'cloud', 'echo'] as const) if (Number.isFinite(a[k])) this.amounts[k] = clamp(a[k]!, 0, 2);
    this.strips();
  }
  get amount(): Amounts {
    const { hall, cloud, echo } = { ...this.scene.scale, ...this.amounts };
    return { hall, cloud, echo };
  }
  /** a hand on the desk */
  set(p: StudioPatch): void {
    for (const [i, v] of Object.entries(p.strips ?? {})) if (this.hand[+i]) Object.assign(this.hand[+i], v);
    for (const k of ['hall', 'cloud', 'echo', 'master'] as const) if (p[k]) this.over[k] = { ...this.over[k], ...p[k] } as never;
    this.apply(p);
  }
  /** what the hand has moved, to keep (with the scene's id it is the whole desk) */
  save(): Saved {
    return { scene: this.scene.id, strips: this.hand.map((h) => ({ ...h })), over: JSON.parse(JSON.stringify(this.over)), amounts: { ...this.amounts } };
  }
  restore(s: Partial<Saved>): void {
    if (s.scene && SCENES.some((x) => x.id === s.scene)) this.setScene(s.scene);
    if (s.amounts) this.setAmounts(s.amounts);
    this.set({ ...s.over, strips: s.strips ? Object.fromEntries(s.strips.map((v, i) => [i, v])) : {} });
  }

  sectionOf(instrument: string): DeskVoicing['section'] | null {
    return this.voicing(instrument)?.section ?? null;
  }

  private apply(p: StudioPatch): void {
    patch(this.state, p);
    this.send(p);
  }
  private all(): void {
    this.whole();
    this.strips();
  }
  private whole(): void {
    const { scene: s, over: o } = this;
    // (the room's knob: how much of the hall is heard, and a little of how long it lasts)
    const hall = { ...s.hall, level: s.hall.level * (0.75 + 0.78 * this.space), decay: s.hall.decay * (0.8 + 0.62 * this.space), ...o.hall };
    this.apply({ hall, cloud: { ...s.cloud, ...o.cloud }, echo: { ...s.echo, ...o.echo }, master: { ...s.master, ...o.master } });
  }
  private strips(): void {
    const k = { ...this.scene.scale, ...this.amounts };
    const strips: Record<number, Strip> = {};
    // the lead stays in the middle and the bass and the big drum with it; the rest open out either side in turn
    const seated = this.on.map((v, ch) => ({ v, ch })).filter((x) => x.v && !this.voicing(x.v)?.middle);
    const SEATS = [0, 0.38, -0.38, 0.62, -0.62, 0.2, -0.2, 0.8, -0.8];
    for (let ch = 0; ch < STRIPS; ch++) {
      const v = this.on[ch], b: Strip = { ...STRIP, ...(v ? this.voicing(v)?.strip : {}) };
      const at = seated.findIndex((x) => x.ch === ch);
      b.pan = this.pans[ch] !== 0 ? this.pans[ch] * 0.85 : at >= 0 ? (SEATS[at] ?? 0) : 0;
      b.hall = clamp(b.hall * k.hall, 0, 1);
      b.cloud = clamp(b.cloud * k.cloud, 0, 1);
      b.echo = clamp(b.echo * k.echo, 0, 1);
      b.width = clamp(b.width * k.width, 0, 1);
      b.depth = clamp(b.depth * k.depth, 0, 1);
      b.warmth = clamp(b.warmth * k.warmth, 0, 1);
      b.shine = clamp(b.shine * k.shine, 0, 1);
      b.press = clamp(b.press * k.press, 0, 1);
      strips[ch] = { ...b, ...this.hand[ch] };
    }
    this.apply({ strips });
  }
}
