// The part of a visual frame (engine VisualFrame) that only the voices have: `voice`.

/** a singer as drawn */
export interface VoiceVisual {
  midi: number;
  on: boolean;
  level: number;
  /** the pitch meant now, and heard from the folds (Hz) */
  f: number;
  heard?: number;
  size: number;
  /** pressure in the lungs (Pa); the vocal folds brought together (0…1), the ventricular folds' grip (0…1), the octave
   *  the vocal folds stand over the note (1 chanted, 0 plain); the harmonic the mouth is set on */
  lungs?: number;
  shut?: number;
  grip?: number;
  over?: number;
  overtone?: number;
  /** jaw, tongue …: cores/anatomy.ts */
  parts?: Float32Array;
  /** about three periods, oldest first, `rate` a second: the vocal and the ventricular folds' gaps (mm), the flow through
   *  them, the pressure over them (Pa) */
  rate: number;
  flow: Float32Array;
  gap?: Float32Array;
  gapV?: Float32Array;
  pressure?: Float32Array;
}
