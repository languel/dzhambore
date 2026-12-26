// What a bank select, a program change, a key of a drum kit or a line's name plays, among the categories that are
// loaded. Pure: no audio.

import type { Catalog, Drum, Kind, Program, ProgramBank, Stroke, VoiceInfo } from '@dzhambore/engine';

/** a program with only what is loaded in it */
export interface Route extends Program {
  bank: number;
}

/** a key of a kit, as struck */
export interface Hit {
  name: string;
  kind: Kind;
  voice: string;
  midi: number;
  hold?: number;
}

const SILENT: Route = { bank: 0, program: 0, name: 'Nothing loaded', kind: 'none', voices: [] };

/** a name as compared: lower case, no diacritics, letters and digits as words */
const words = (name: string): string =>
  ` ${name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;

export class Router {
  readonly banks: readonly ProgramBank[];
  private readonly routes = new Map<number, Map<number, Route>>();
  private readonly ids = new Map<string, Route>();
  /** every name, the longest first (so "kaba gaida" is found before "gaida") */
  private readonly names: [string, Route][] = [];
  private readonly kits = new Map<number, Map<number, Hit>>();

  constructor(private readonly catalog: Catalog) {
    this.banks = catalog.sets.flatMap((s) => s.banks ?? []);
    for (const b of this.banks) {
      const bank = this.routes.get(b.bank) ?? new Map<number, Route>();
      this.routes.set(b.bank, bank);
      for (const p of b.programs) {
        // (two categories may share a bank: the first to name a program has it)
        if (bank.has(p.program)) continue;
        const r = this.resolve(p, b.bank);
        bank.set(p.program, r);
        if (!r.voices.length) continue;
        if (r.id && !this.ids.has(r.id)) this.ids.set(r.id, r);
        for (const n of r.names ?? []) this.names.push([words(n), r]);
      }
      const kit = this.kits.get(b.bank) ?? new Map<number, Hit>();
      for (const [key, d] of Object.entries(b.drums ?? {})) if (this.playable(d)) kit.set(+key, { ...d, voice: d.voice!, midi: d.midi! });
      if (!b.drums) for (const r of bank.values()) for (const s of r.strokes ?? []) for (const key of s.keys) if (!kit.has(key)) kit.set(key, { ...s, kind: r.kind });
      if (kit.size) this.kits.set(b.bank, kit);
    }
    this.names.sort((a, b) => b[0].length - a[0].length);
  }

  private playable = (d: Drum | Stroke): boolean => !!d.voice && !!this.catalog.voice(d.voice);

  private resolve(p: Program, bank: number): Route {
    const has = (v: string) => !!this.catalog.voice(v);
    let voices = p.voices.filter(has), kind = p.kind;
    if (!voices.length && p.fallback) {
      voices = p.fallback.filter(has);
      kind = 'stand-in';
    }
    return { ...p, bank, voices, kind: voices.length ? kind : 'none', strokes: p.strokes?.filter(this.playable), drone: p.drone && has(p.drone.voice) ? p.drone : undefined };
  }

  /** every program that is loaded, a bank after another */
  list(): Route[] {
    return [...this.routes.values()].flatMap((b) => [...b.values()]);
  }
  /** a bank's program (null: the bank has none there) */
  program(bank: number, program: number): Route | null {
    return this.routes.get(bank)?.get(program & 0x7f) ?? null;
  }
  /** what a channel with nothing else said plays: General MIDI's program, or without it the first loaded bank's */
  plain(program: number): Route {
    return this.program(0, program) ?? this.list().find((r) => r.voices.length) ?? SILENT;
  }
  byId(id: string): Route {
    const r = this.ids.get(id);
    if (!r) throw new RangeError(`no program "${id}": ${[...this.ids.keys()].join(', ')}`);
    return r;
  }
  /** the program a line's name asks for: an instrument's name as whole words anywhere in it ("Kaval 1", "Тъпан") */
  byName(name: string | null | undefined): Route | null {
    if (!name) return null;
    const w = words(name);
    return this.names.find(([n]) => w.includes(n))?.[1] ?? null;
  }

  /** the bank whose kit channel 10 plays: the one selected, if it has one, else General MIDI's */
  kitBank = (bank: number): number => (this.kits.has(bank) ? bank : 0);
  kit = (bank: number): ReadonlyMap<number, Hit> => this.kits.get(this.kitBank(bank)) ?? new Map();
  kitVoices = (bank: number): string[] => [...new Set([...this.kit(bank).values()].map((h) => h.voice))];
  label = (bank: number): string => this.banks.find((b) => b.bank === bank)?.label ?? `Bank ${bank}`;

  voice(id: string): VoiceInfo {
    const v = this.catalog.voice(id);
    if (!v) throw new RangeError(`no voice "${id}" is loaded`);
    return v;
  }

  /** the voice of a section that plays a note, and the pitch: the first whose compass holds it (`split`: the one that
   *  holds it nearest its compass's middle), else the nearest, brought in by octaves */
  voiceFor(voices: readonly string[], note: number, split = false): { voice: string; midi: number } | null {
    if (!voices.length) return null;
    const def = (v: string) => this.voice(v).instrument;
    const holds = voices.filter((v) => note >= def(v).lo && note <= def(v).hi);
    if (holds.length) return { voice: split ? holds.reduce((a, b) => (Math.abs(def(b).centre - note) < Math.abs(def(a).centre - note) ? b : a)) : holds[0], midi: note };
    const far = (v: string) => (note < def(v).lo ? def(v).lo - note : note - def(v).hi);
    const best = voices.reduce((a, b) => (far(b) < far(a) ? b : a));
    return { voice: best, midi: within(note, def(best).lo, def(best).hi) };
  }
}

/** a note brought into a compass by octaves */
export function within(note: number, lo: number, hi: number): number {
  let m = note;
  while (m < lo) m += 12;
  while (m > hi) m -= 12;
  return Math.max(lo, m);
}

/** a drum's stroke for a note on a channel of its own: the written note, or a kit key, else the low stroke for a note
 *  under F♯4 and the high one from it */
export function strokeOf(p: Program, note: number): Stroke | null {
  const st = p.strokes;
  if (!st?.length) return null;
  return st.find((x) => x.written === note) ?? st.find((x) => x.keys.includes(note)) ?? (note < 66 ? st[0] : (st[1] ?? st[0]));
}
