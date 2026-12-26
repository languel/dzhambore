// The parts of a visual frame (engine VisualFrame) that only these instruments have.

/** the trombone as drawn */
export interface TromboneVisual {
  size: 'alto' | 'tenor' | 'bass';
  slide: number;
  target: number;
  position: number;
  valves: number[];
  side: string;
  partial: number;
}

/** a drum of the timpani as drawn */
export interface TimpaniDrumVisual {
  /** the head's diameter (m) and its name in inches */
  d: number;
  inches: number;
  /** the pedal's range (MIDI) and the note it is tuned to */
  lo: number;
  hi: number;
  note: number;
  /** the pedal as it travels: 0 heel down (lo) … 1 toe down (hi) */
  pedal: number;
  /** how loud the head rings now (linear, the core's own scale; 0 silent) */
  level: number;
  /** seconds since it was last struck, and how hard (MIDI velocity) */
  ago: number;
  vel: number;
  /** the head's first modes, as triples (m, j, displacement in m): w(r, θ) = Σ y·J_m(j·r/a)·cos m(θ − θ₀),
   *  θ₀ the strike point (towards the player) */
  head: Float32Array;
}

/** a drum of the timpani as drawn */
export interface TimpaniDrumVisual {
  /** the head's diameter (m) and its name in inches */
  d: number;
  inches: number;
  /** the pedal's range (MIDI) and the note it is tuned to */
  lo: number;
  hi: number;
  note: number;
  /** the pedal as it travels: 0 heel down (lo) … 1 toe down (hi) */
  pedal: number;
  /** how loud the head rings now (linear, the core's own scale; 0 silent) */
  level: number;
  /** seconds since it was last struck, and how hard (MIDI velocity) */
  ago: number;
  vel: number;
  /** the head's first modes, as triples (m, j, displacement in m): w(r, θ) = Σ y·J_m(j·r/a)·cos m(θ − θ₀),
   *  θ₀ the strike point (towards the player) */
  head: Float32Array;
}
export interface TimpaniVisual {
  drums: TimpaniDrumVisual[];
  /** the left and the right mallet: the drum each last struck, seconds since, how hard, and whether it is on
   *  the head now */
  hands: { drum: number; ago: number; vel: number; on: boolean }[];
  /** the strike point (fraction of the radius from the centre) */
  spot: number;
  /** the drum struck last */
  last: number;
}

/** The glockenspiel's own part of a visual frame (cores/glockenspiel.ts getVisual). Bars are numbered 0 (G5) … 29 (C8). */
export interface GlockVisual {
  /** every bar's swing now: 0 at rest … 1 a hard stroke's (30 values) */
  amp: Float32Array;
  /** the bar struck last, how long ago (s; −1: it has died away) and how hard (velocity 1–127) */
  last: number;
  ago: number;
  vel: number;
  /** the last strokes, newest first (at most six): the bar, seconds ago, the velocity, the mallet (0 left, 1
   *  right), and where it landed: along the bar from its middle (a share of its length, ±0.14 at most) and
   *  across it (−1 … 1 of half its width's reach) */
  hits: { bar: number; ago: number; vel: number; hand: number; along?: number; across?: number }[];
  /** the bar each mallet is over (left, right) */
  hands: [number, number];
  /** the last bar is being rolled (a held key with `roll` or the wheel up) */
  rolling?: boolean;
}

/** The harp's own part of a visual frame (cores/harp.ts getVisual). Strings are numbered 0 (C1) … 46 (G7). */
export interface HarpVisual {
  /** where each pedal is now, in the order they stand at the harpist's feet (D C B | E F G A): −1 up (flat),
   *  0 the middle notch (natural), 1 down (sharp); between notches while it travels */
  pedals: number[];
  /** the notches the pedals are set to (−1, 0, 1), same order */
  set: number[];
  /** every string's swing now: 0 at rest … 1 a hard pluck's (47 values) */
  amp: Float32Array;
  /** the string plucked last, how long ago (s) and how hard (velocity 1–127) */
  last: number;
  ago: number;
  vel: number;
  /** every string: seconds since a finger plucked it (−1: not plucked, or died away since; a string only
   *  answering another has −1 and a swing) */
  plucked: number[];
  /** every string: where the finger took it at its last pluck, a share of its length from the soundboard */
  where?: number[];
  /** the loudest strings' shapes now (at most eight): displacement along the string, the soundboard at 0 and
   *  the neck at 1, in the units of `amp` */
  shapes: { string: number; shape: Float32Array }[];
}
