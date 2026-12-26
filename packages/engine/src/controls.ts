// The control surface of a model: what its dials are, in their own units, and how a controller's travel meets them. Pure
// data and functions; each category describes its own instruments' controls with these.
//
//   param   one of the model's physical parameters, set on the engine as it plays
//   native  a controller the core itself reads, on the audio clock and smoothed
//   mix     not the instrument's: the hall it is heard in
//
// Values are in the control's units; normalised values (0…1) go through its curve.

import { CC_DYNAMICS } from './contract.ts';

export type Curve = 'linear' | 'log' | 'step' | 'bipolar';

/** what a control does, across instruments: the MIDI map gives each role one CC. A category may add roles of its own,
 *  which have no CC until a map gives them one */
export type Role = 'vibrato' | 'pressure' | 'noise' | 'force' | 'damping' | 'brightness' | 'body' | 'dynamic' | 'lip' | 'place' | 'roll' | 'gliss' | 'player' | 'room' | 'pedal' | 'section' | 'ending' | 'onset' | 'tone' | 'consonant' | 'coda' | 'syllable' | 'diction' | 'grind' | 'drift' | 'nose' | 'shape' | 'other' | (string & {});

export interface ControlSpec {
  /** what it is called in the API ('bowPressure', 'breath') */
  id: string;
  label: string;
  kind: 'param' | 'native' | 'mix';
  /** for a param, the engine parameter it sets (its id unless said); for a native, the controller number */
  param?: string;
  native?: number;
  min: number;
  max: number;
  curve: Curve;
  /** a bipolar control's middle value (no change) */
  center?: number;
  /** a stepped control's step */
  step?: number;
  unit: string;
  /** false: changing it rebuilds the instrument (slow; not for a controller moving in real time) */
  live: boolean;
  role: Role;
  doc: string;
  /** a CC it takes by default besides its role's (the harp's seven pedals, which share a role) */
  cc?: number;
  /** the default map turns it round: its low end is the bright one */
  inverted?: boolean;
  /** carried by a file (a syllable's sounds), not turned by a hand: a page draws no knob for it */
  words?: boolean;
}

/** a parameter as a control */
export const control = (id: string, label: string, role: Role, min: number, max: number, unit: string, doc: string, more: Partial<ControlSpec> = {}): ControlSpec => ({ id, label, kind: 'param', param: id, min, max, curve: 'linear', unit, live: true, role, doc, ...more });

/** How a controller's travel meets a parameter's range:
 *    absolute  0…127 is min…max through the curve
 *    around    64 is the model's own value, 0 the control's min, 127 its max (General MIDI 2's sound controllers)
 *    above     0 is the model's own value, 127 the control's max (the mod wheel) */
export type Relative = 'absolute' | 'around' | 'above';

/** a normalised value (0…1) in the control's units, through its curve */
export function fromNormal(s: ControlSpec, x: number): number {
  const u = Math.min(1, Math.max(0, x));
  switch (s.curve) {
    case 'log':
      return s.min > 0 ? s.min * (s.max / s.min) ** u : s.min + u * (s.max - s.min);
    case 'step': {
      const step = s.step ?? 1;
      return Math.min(s.max, s.min + Math.round((u * (s.max - s.min)) / step) * step);
    }
    case 'bipolar': {
      const mid = s.center ?? (s.min + s.max) / 2;
      return u < 0.5 ? s.min + (u / 0.5) * (mid - s.min) : mid + ((u - 0.5) / 0.5) * (s.max - mid);
    }
    default:
      return s.min + u * (s.max - s.min);
  }
}

/** a relative controller's value (0…1) in the control's units, from the model's own value `base` */
export function fromRelative(s: ControlSpec, x: number, base: number, how: Relative): number {
  const u = Math.min(1, Math.max(0, x));
  const b = Math.min(s.max, Math.max(s.min, base));
  if (how === 'above') return b + u * (s.max - b);
  if (how === 'around') return u < 0.5 ? s.min + (u / 0.5) * (b - s.min) : b + ((u - 0.5) / 0.5) * (s.max - b);
  return fromNormal(s, u);
}

/** a value in the control's units as 0…1 */
export function toNormal(s: ControlSpec, v: number): number {
  const x = Math.min(s.max, Math.max(s.min, v));
  switch (s.curve) {
    case 'log':
      return s.min > 0 ? Math.log(x / s.min) / Math.log(s.max / s.min) : (x - s.min) / (s.max - s.min);
    case 'bipolar': {
      const mid = s.center ?? (s.min + s.max) / 2;
      return x < mid ? (0.5 * (x - s.min)) / (mid - s.min) : 0.5 + (0.5 * (x - mid)) / (s.max - mid);
    }
    default:
      return (x - s.min) / (s.max - s.min);
  }
}

// ---------------------------------------------------------------- controls many instruments share

/** the bow pressed or the breath blown harder within a held note: MIDI CC 2 */
export const PRESSURE: ControlSpec = { id: 'pressure', label: 'Pressure', kind: 'native', native: 2, min: 0, max: 1, curve: 'linear', unit: '× the note’s (0.3–1.5)', live: true, role: 'pressure', doc: 'The bow pressed into the string, or the breath into the tube, within a held note, on the audio clock and smoothed: 0 is 0.3× the force the note asked for, 1 is 1.5× (capped at Schelleng’s maximum); about 0.58 is the note as asked. On the brass 0 starves the lips and the note stops: a breath controller’s whole travel.' };
export const DYNAMIC: ControlSpec = { id: 'dynamic', label: 'Dynamic', kind: 'native', native: CC_DYNAMICS, min: -64, max: 64, curve: 'bipolar', center: 0, unit: 'velocity steps', live: true, role: 'dynamic', doc: 'The note played on as if begun this many velocity steps harder (negative: softer): bow speed, force and contact point move together as a player’s arm does, or the breath. A crescendo inside a held note. Glides with a 60 ms time constant.' };
export const ROOM: ControlSpec = { id: 'room', label: 'Room', kind: 'mix', param: 'room', min: 0, max: 1, curve: 'linear', unit: '', live: true, role: 'room', doc: 'The hall: 0 dry … 1 a large room.' };
/** the player: 0 is the model alone, exactly repeatable */
export const human = (doc: string): ControlSpec => control('human', 'Player', 'player', 0, 1, '', doc);
