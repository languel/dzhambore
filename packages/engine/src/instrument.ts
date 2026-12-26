// What an instrument is to a page, a sequencer or a game: its description, with no DSP in it. A category is a set of
// these (and, on the audio side, of the cores with the same ids).

import type { Asset, InstrumentId } from './contract.ts';
import type { ControlSpec } from './controls.ts';

export interface InstrumentDef {
  id: InstrumentId;
  label: string;
  /** 'bowed', 'reed', 'voice', 'sampled' … a category may use its own */
  family: string;
  blurb: string;
  /** its compass (MIDI notes; an unpitched drum's are its strokes) and where it sings best */
  lo: number;
  hi: number;
  centre: number;
  /** notes it can hold at once */
  poly: number;
  controls: readonly ControlSpec[];

  /** models it can be played by, the first the default (as registered on the audio side). None listed: just the one */
  models?: readonly { id: string; label: string; blurb?: string }[];
  /** kinds of it (a grand, an upright), the first the default */
  presets?: readonly { id: string; label: string }[];
  /** its parameters before the audio side has said them */
  defaults?(preset?: string): Record<string, unknown>;
  /** what its model needs that must not be made on the audio thread: designs, samples, weights. Called when it is
   *  made and before a change of preset or of a parameter in `redesign`; `has` says what was already sent */
  assets?(o: { sampleRate: number; model?: string; preset?: string; params: Record<string, unknown>; has(key: string): boolean }): Promise<Asset[]>;
  /** the parameters that need new assets */
  redesign?: readonly string[];

  // ---- how a MIDI channel uses it
  /** names a MIDI program may use for it, each on a preset (default: its id) */
  voices?: readonly { id: string; label: string; preset?: string }[];
  /** the notes one engine is given at once (default: poly, a bowed string's at most 2) */
  capacity?: number;
  /** the most engines a channel makes of it (default 4: a section; 1 for one instrument however many notes) */
  maxPlayers?: number;
  /** it has the piano's pedals and keeps its own notes under them */
  pedals?: boolean;
  /** how far upstage it sits (m) */
  depth?: number;
  /** where it starts on the mixing desk */
  desk?: DeskVoicing;
}

export interface DeskVoicing {
  strip: Record<string, number>;
  /** a second and a third player either side: how loud (dB), how far out, how late (ms) */
  section?: { db: number; pan: number; late: [number, number] };
  /** it stays in the middle of the picture (a bass, a big drum) */
  middle?: boolean;
}

// ---------------------------------------------------------------- MIDI programs a category offers

/** how near the model is to what the program names */
export type Kind = 'model' | 'near' | 'stand-in' | 'none';

export interface Program {
  /** 0–127 in its bank */
  program: number;
  /** what it is called in the API, for a program chosen by name ('kaval') */
  id?: string;
  name: string;
  kind: Kind;
  /** the voices that play it, the first preferred (empty: silent). Voices that are not loaded are passed over */
  voices: readonly string[];
  /** played instead when none of `voices` is loaded */
  fallback?: readonly string[];
  preset?: string;
  /** a section split by register: a note goes to the voice that holds it nearest the middle of its compass */
  split?: boolean;
  family?: string;
  /** names a line of music may carry to be routed here: lower case, no diacritics, any alphabet */
  names?: readonly string[];
  /** played by stroke, not by pitch */
  strokes?: readonly Stroke[];
  /** a drone under the melody, two octaves below the tonic, on a voice of its own */
  drone?: { voice: string; velocity: number };
  /** its drones are its own strings: it is told the tonic (CC_DRONE) */
  ownDrones?: boolean;
}

/** one way a drum is struck */
export interface Stroke {
  id: string;
  name: string;
  /** the keys it answers on channel 10 when its bank is selected there */
  keys: readonly number[];
  /** the written note that asks for it on a channel of its own */
  written: number;
  voice: string;
  midi: number;
  /** let go after this long (s); else it rings as struck */
  hold?: number;
}

/** a key of a drum kit */
export interface Drum {
  name: string;
  kind: Kind;
  voice?: string;
  midi?: number;
  hold?: number;
}

/** programs chosen by bank select (CC 0) and a program change */
export interface ProgramBank {
  bank: number;
  label: string;
  programs: readonly Program[];
  /** its channel 10; without one, the kit is every program's strokes by their keys */
  drums?: Readonly<Record<number, Drum>>;
}

/** a category */
export interface InstrumentSet {
  id: string;
  label: string;
  blurb: string;
  instruments: readonly InstrumentDef[];
  banks?: readonly ProgramBank[];
}

// ---------------------------------------------------------------- the sets a harness has chosen

export interface VoiceInfo {
  id: string;
  label: string;
  instrument: InstrumentDef;
  preset?: string;
}

/** the instruments of the sets given, by id. A later set may not take an earlier one's ids */
export class Catalog {
  readonly sets: InstrumentSet[] = [];
  private readonly defs = new Map<InstrumentId, InstrumentDef>();
  private readonly byVoice = new Map<string, VoiceInfo>();

  constructor(sets: readonly InstrumentSet[] = []) {
    for (const s of sets) this.add(s);
  }
  add(set: InstrumentSet): void {
    if (this.sets.includes(set)) return;
    for (const d of set.instruments) if (this.defs.has(d.id)) throw new Error(`two instruments are called "${d.id}": ${set.id} and ${this.setOf(d.id)?.id}`);
    this.sets.push(set);
    for (const d of set.instruments) {
      this.defs.set(d.id, d);
      for (const v of d.voices ?? [{ id: d.id, label: d.label }]) this.byVoice.set(v.id, { ...v, instrument: d });
    }
  }
  get instruments(): InstrumentDef[] {
    return [...this.defs.values()];
  }
  has = (id: InstrumentId): boolean => this.defs.has(id);
  /** the instrument of an id. Unknown is an error, never another instrument */
  get(id: InstrumentId): InstrumentDef {
    const d = this.defs.get(id);
    if (!d) throw new RangeError(`no instrument "${id}" in ${this.sets.map((s) => s.id).join(', ') || 'no set'}: ${[...this.defs.keys()].join(', ')}`);
    return d;
  }
  setOf = (id: InstrumentId): InstrumentSet | undefined => this.sets.find((s) => s.instruments.some((d) => d.id === id));
  /** a voice a program names, or undefined when its set is not loaded */
  voice = (id: string): VoiceInfo | undefined => this.byVoice.get(id);
}
