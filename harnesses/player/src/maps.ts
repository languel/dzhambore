// One map per instrument: which controllers move its controls, and which controls follow an expression. The CC half is
// laid over the synth's default map and holds only what was changed. Pure: no page, no sound.
import { type Binding, bindingOf, type Catalog, type ControlMap, type ControlSpec, defaultMap, mergeMaps, type Relative, RESERVED_CC, resolve } from '@dzhambore/bundle';
import { compile } from '@dzhambore/mapping';

/** a control that follows an expression; `range` is the part of its travel the expression's 0…1 covers */
export interface Follow {
  expr: string;
  range: [number, number];
  smooth: number;
}
export interface Wire {
  cc: number;
  spec: ControlSpec;
  invert: boolean;
  relative: Relative;
}
export interface Saved {
  controlMap: ControlMap;
  follow: Record<string, Record<string, Follow>>;
}
export type How = { invert?: boolean; relative?: Relative };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const RELATIVE: readonly Relative[] = ['absolute', 'around', 'above'];

export class InstrumentMaps {
  private readonly base: ControlMap;
  private over: ControlMap = {};
  private follows: Saved['follow'] = {};
  private readonly subs = new Set<() => void>();

  constructor(private readonly catalog: Catalog, saved?: unknown) {
    this.base = defaultMap(catalog.instruments);
    if (!saved) return;
    // (one instrument's map that cannot be read, or an instrument that is gone, does not take the others with it)
    for (const id of catalog.instruments.map((d) => d.id)) {
      try {
        this.take(id, saved);
      } catch (e) {
        console.warn(`the saved map of ${id} was left out:`, e);
      }
    }
  }

  onChange(cb: () => void): void {
    this.subs.add(cb);
  }
  private tell(): void {
    this.subs.forEach((f) => f());
  }

  /** the whole CC map, for synth.setControlMap(…, { replace: true }) */
  controlMap = (): ControlMap => mergeMaps(this.base, this.over);
  following = (id: string): Readonly<Record<string, Follow>> => this.follows[id] ?? {};
  changed = (id: string): boolean => !!this.over[id] || !!this.follows[id];
  saved = (): Saved => structuredClone({ controlMap: this.over, follow: this.follows });

  /** the CCs of an instrument, or of one of its controls */
  wires(id: string, control?: string): Wire[] {
    const def = this.catalog.get(id), map = this.controlMap(), out: Wire[] = [];
    for (let cc = 0; cc < 128; cc++) {
      const b = bindingOf(map, id, cc), r = b && resolve(def, b);
      if (r && (!control || r.spec.id === control)) out.push({ cc, ...r });
    }
    return out;
  }

  /** put a CC on a control; `how` is as the control's default binding unless said. Returns the control that had the CC */
  bind(id: string, cc: number, control: string, how?: How): ControlSpec | null {
    this.check(id, cc, control);
    const had = this.wires(id).find((w) => w.cc === cc && w.spec.id !== control)?.spec ?? null;
    const def = this.catalog.get(id);
    const usual = Object.values(this.base[id]).map((b) => (b ? resolve(def, b) : null)).find((r) => r?.spec.id === control);
    const { invert, relative } = { ...(usual ?? { invert: false, relative: 'absolute' as const }), ...how };
    this.put(id, cc, !invert && relative === 'absolute' ? control : { control, ...(invert ? { invert } : {}), ...(relative !== 'absolute' ? { relative } : {}) });
    this.tell();
    return had;
  }
  unbind(id: string, cc: number): void {
    this.put(id, cc, null);
    this.tell();
  }
  /** a control follows an expression (null: no longer). One that cannot be read is an error, and nothing changes */
  follow(id: string, control: string, f: Follow | null): void {
    if (f) this.checkFollow(id, control, f);
    const all = { ...this.follows[id] };
    if (f) all[control] = f;
    else delete all[control];
    if (Object.keys(all).length) this.follows[id] = all;
    else delete this.follows[id];
    this.tell();
  }
  reset(id: string): void {
    delete this.over[id];
    delete this.follows[id];
    this.tell();
  }

  /** one instrument's map as a file: `controlMap` is what createSynth and setControlMap take */
  export(id: string): Saved & { instrument: string } {
    return { instrument: id, controlMap: { [id]: this.controlMap()[id] }, follow: { [id]: { ...this.following(id) } } };
  }
  /** a map from a file, in place of the instrument's own. Read whole before anything changes */
  import(id: string, file: unknown): void {
    const of = (file as { instrument?: unknown } | null)?.instrument;
    if (typeof of !== 'string') throw new TypeError('this file is not an instrument’s map');
    if (of !== id) throw new RangeError(`this map is for ${of}, not ${id}`);
    this.take(id, file);
    this.tell();
  }

  private take(id: string, from: unknown): void {
    const { controlMap, follow } = (from ?? {}) as Partial<Saved>;
    const ccs = Object.entries(controlMap?.[id] ?? {}), follows = Object.entries(follow?.[id] ?? {});
    for (const [cc, b] of ccs) {
      const how = b as { control?: string; relative?: Relative } | string | null;
      this.check(id, +cc, how === null ? null : typeof how === 'string' ? how : String(how.control));
      if (how && typeof how === 'object' && how.relative !== undefined && !RELATIVE.includes(how.relative)) throw new RangeError(`CC ${cc}: "${how.relative}" is not one of ${RELATIVE.join(', ')}`);
    }
    for (const [control, f] of follows) this.checkFollow(id, control, f);
    delete this.over[id];
    delete this.follows[id];
    for (const [cc, b] of ccs) this.put(id, +cc, b);
    if (follows.length) this.follows[id] = structuredClone(Object.fromEntries(follows));
  }
  private put(id: string, cc: number, b: Binding | null): void {
    const own: Record<number, Binding | null> = { ...this.over[id] };
    if (same(b, this.base[id]?.[cc] ?? null)) delete own[cc];
    else own[cc] = b;
    if (Object.keys(own).length) this.over[id] = own;
    else delete this.over[id];
  }
  private check(id: string, cc: number, control: string | null): void {
    if (!Number.isInteger(cc) || cc < 0 || cc > 127) throw new RangeError('a CC is a whole number from 0 to 127');
    if (RESERVED_CC.has(cc)) throw new RangeError(`CC ${cc} keeps its MIDI meaning (volume, pan, pedals and the like): choose another`);
    if (control !== null) this.spec(id, control);
  }
  private spec(id: string, control: string): ControlSpec {
    const def = this.catalog.get(id), s = def.controls.find((c) => c.id === control);
    if (!s) throw new RangeError(`the ${id} has no control "${control}": ${def.controls.map((c) => c.id).join(', ')}`);
    return s;
  }
  private checkFollow(id: string, control: string, f: Follow): void {
    this.spec(id, control);
    compile(String(f.expr));
    if (!Array.isArray(f.range) || f.range.length !== 2 || !f.range.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)) throw new RangeError('the range is two numbers from 0 to 1');
    if (!Number.isFinite(f.smooth) || f.smooth < 0) throw new RangeError('smoothing is a time in seconds, 0 or more');
  }
}
