// MIDI controllers onto the models' controls. The default map gives each role one controller number on every instrument
// that has it, after General MIDI 2's sound controllers where one fits:
//
//    CC 1  vibrato depth (the mod wheel)             CC 2  pressure: bow or breath
//    CC 14 throat (grind)  15 drift  16 nose         CC 17 how much each note is shaped
//    CC 70 breath noise                              CC 71 force: bow force, breath pressure
//    CC 72 damping: a key let go                     CC 74 brightness: contact point, embouchure, mallet, hammer
//    CC 75 body                                      CC 76 dynamic (within a held note)
//    CC 77 vibrato depth (GM2)                       CC 78 lip tension
//    CC 79 where it is struck or plucked             CC 80 roll
//    CC 81 slide                                     CC 82 a section: singers a note
//    CC 83 an ornament at a note's end               CC 84 one at its start
//    CC 85 the player (0: the model alone)           CC 86 tone
//    CC 87–89 a sung syllable: onset, coda, vowel    CC 90 diction
//    CC 91 room                                      CC 102–108 the harp's pedals, D C B E F G A
//
// CC 7, 10, 11, 64, 66, 67, pitch bend and the RPNs keep their General MIDI meanings. Any of it may be overridden, per
// instrument or for all ('*'); a CC bound to null is unbound; a binding may name a control or describe one of its own.

import type { Catalog, ControlSpec, InstrumentDef, Relative, Role } from '@dzhambore/engine';

/** a CC's binding: a control's id, the same with how its travel is taken, or a control of its own (any engine parameter
 *  or native controller, its range and curve); `invert` turns the controller round */
export type Binding = string | { control: string; invert?: boolean; relative?: Relative } | (Partial<ControlSpec> & { min: number; max: number; invert?: boolean; relative?: Relative });
/** per instrument (or '*', every instrument), each CC's binding; null unbinds one */
export type ControlMap = Record<string, Record<number, Binding | null>>;

/** one CC per role */
export const ROLE_CC: Readonly<Partial<Record<Role, number>>> = { vibrato: 1, pressure: 2, grind: 14, drift: 15, nose: 16, shape: 17, noise: 70, force: 71, damping: 72, brightness: 74, body: 75, dynamic: 76, lip: 78, place: 79, roll: 80, gliss: 81, section: 82, ending: 83, onset: 84, player: 85, tone: 86, consonant: 87, coda: 88, syllable: 89, diction: 90, room: 91 };

/** controllers General MIDI gives a meaning the synth keeps: a map may not take them */
export const RESERVED_CC: ReadonlySet<number> = new Set([0, 6, 7, 10, 11, 32, 38, 64, 66, 67, 98, 99, 100, 101, 120, 121, 122, 123, 124, 125, 126, 127]);

export function defaultMap(instruments: readonly InstrumentDef[]): ControlMap {
  return Object.fromEntries(
    instruments.map((def) => {
      const m: Record<number, Binding> = {};
      for (const s of def.controls) {
        if (!s.live) continue;
        const cc = ROLE_CC[s.role];
        // (GM2's sound controllers, 70–79: 64 is the model's own value; the mod wheel adds to it)
        const relative: Relative = s.kind !== 'param' || s.curve === 'step' ? 'absolute' : s.role === 'vibrato' ? 'above' : cc !== undefined && cc >= 70 && cc <= 79 ? 'around' : 'absolute';
        const plain = !s.inverted && relative === 'absolute';
        if (cc !== undefined && !(cc in m)) m[cc] = plain ? s.id : { control: s.id, ...(s.inverted ? { invert: true } : {}), ...(relative !== 'absolute' ? { relative } : {}) };
        if (s.role === 'vibrato') m[77] = { control: s.id, relative: 'around' };
        if (s.cc !== undefined) m[s.cc] = s.id;
      }
      return [def.id, m];
    }),
  );
}

/** a map laid over another: per instrument, each CC's binding replaced (null: unbound) */
export function mergeMaps(base: ControlMap, over: ControlMap | undefined): ControlMap {
  const out: ControlMap = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(over ?? {})])) out[k] = { ...base[k], ...over?.[k] };
  return out;
}

/** a binding made whole: the control it drives, the instrument's own or the one it describes */
export function resolve(def: InstrumentDef, b: Binding): { spec: ControlSpec; invert: boolean; relative: Relative } | null {
  if (typeof b === 'string' || ('control' in b && !('min' in b))) {
    const o = typeof b === 'string' ? { control: b } : (b as { control: string; invert?: boolean; relative?: Relative });
    const spec = def.controls.find((s) => s.id === o.control);
    return spec ? { spec, invert: !!o.invert, relative: spec.kind === 'native' ? 'absolute' : (o.relative ?? 'absolute') } : null;
  }
  const own = b as Partial<ControlSpec> & { min: number; max: number; invert?: boolean; relative?: Relative };
  const native = own.native !== undefined;
  const id = own.id ?? own.param ?? (native ? `cc${own.native}` : 'custom');
  const spec: ControlSpec = { id, label: own.label ?? id, kind: native ? 'native' : 'param', param: own.param ?? (native ? undefined : id), native: own.native, min: own.min, max: own.max, curve: own.curve ?? 'linear', center: own.center, step: own.step, unit: own.unit ?? '', live: own.live ?? true, role: own.role ?? 'other', doc: own.doc ?? 'A binding of the page’s own.' };
  return { spec, invert: !!own.invert, relative: native ? 'absolute' : (own.relative ?? 'absolute') };
}

/** the binding for a CC on an instrument: its own, else every instrument's ('*'), else none */
export function bindingOf(map: ControlMap, inst: string, cc: number): Binding | null {
  for (const k of [inst, '*']) if (map[k] && cc in map[k]) return map[k][cc] ?? null;
  return null;
}

/** the CCs that move a control */
export function ccsOf(map: ControlMap, def: InstrumentDef, control: string): number[] {
  const out: number[] = [];
  for (let cc = 0; cc < 128; cc++) {
    const b = bindingOf(map, def.id, cc);
    if (b && resolve(def, b)?.spec.id === control) out.push(cc);
  }
  return out;
}

/** a 7-bit controller value (0…127) as 0…1; 64 is exactly the middle (a bipolar control's centre) */
export const ccNormal = (v: number): number => (v <= 64 ? v / 128 : 0.5 + (v - 64) / 126);

/** the whole surface as JSON: every instrument's controls and the map in force (for an agent, a UI, a doc) */
export function describeControls(catalog: Catalog, map: ControlMap = defaultMap(catalog.instruments)) {
  return {
    instruments: Object.fromEntries(catalog.instruments.map((d) => [d.id, d.controls.map((s) => ({ ...s, cc: ccsOf(map, d, s.id) }))])),
    map,
    reserved: [...RESERVED_CC],
  };
}
