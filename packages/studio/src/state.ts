// What the desk is set to: plain numbers, so a scene is JSON, a page's sliders and a tune's directives write the same
// thing, and an offline render is the page's sound exactly.

/** one channel. Levels and tone in dB, everything else 0 … 1 */
export interface Strip {
  /** the instrument's own calibration (voicing.ts), dB: where a fader at 0 belongs */
  trim: number;
  /** the fader, dB */
  gain: number;
  /** −1 left … 1 right */
  pan: number;
  /** a high-pass, Hz */
  cut: number;
  /** a shelf under 130 Hz, a bell at 380 (mud), a bell at 2.8 kHz, a shelf over 8.5 kHz, dB */
  low: number;
  body: number;
  presence: number;
  air: number;
  /** harmonics made above what the instrument has (an exciter): a dull model given a top octave */
  shine: number;
  /** compression and tape */
  press: number;
  warmth: number;
  /** a mono instrument given two sides (a pair of copies a few cents either way) */
  width: number;
  /** how far back it stands: more early reflections, less direct top */
  depth: number;
  /** sends */
  hall: number;
  cloud: number;
  echo: number;
  mute: boolean;
  solo: boolean;
}

export interface Hall {
  /** seconds to −60 dB */
  decay: number;
  size: number;
  /** ms */
  predelay: number;
  /** how much of the top the walls keep */
  bright: number;
  /** the bass's decay against the middle's */
  bass: number;
  /** the tail's slow movement */
  motion: number;
  /** the tail sent up an octave and back in */
  shimmer: number;
  level: number;
}

export interface Cloud {
  /** grains a second */
  density: number;
  /** a grain's length, ms */
  size: number;
  /** how far back in the last seconds a grain may be taken from, s */
  reach: number;
  /** 0 every grain at its pitch … 1 many at the octaves and the fifth */
  pitch: number;
  /** semitones the whole cloud is moved by */
  shift: number;
  /** the share of grains played backwards */
  reverse: number;
  /** across the stereo field */
  spread: number;
  /** the cloud fed back to itself */
  feedback: number;
  /** how much of it goes on to the hall */
  hall: number;
  tone: number;
  freeze: boolean;
  level: number;
}

export interface Echo {
  /** ms */
  time: number;
  feedback: number;
  tone: number;
  /** tape's wow */
  wow: number;
  hall: number;
  level: number;
}

export interface Master {
  /** into the chain, dB */
  drive: number;
  low: number;
  mud: number;
  air: number;
  /** the exciter over the whole */
  shine: number;
  glue: number;
  tape: number;
  /** 0 mono, 0.5 as mixed, 1 wide; the bass always stays in the middle */
  width: number;
  /** the loudness it is brought to, LUFS, by a slow hand; at most `ride` dB either way */
  target: number;
  ride: number;
  /** dBTP */
  ceiling: number;
}

export interface StudioState {
  strips: Strip[];
  hall: Hall;
  cloud: Cloud;
  echo: Echo;
  master: Master;
}

export const STRIPS = 16;

export const STRIP: Strip = { trim: 0, gain: 0, pan: 0, cut: 30, low: 0, body: 0, presence: 0, air: 0, shine: 0, press: 0, warmth: 0, width: 0, depth: 0.2, hall: 0.25, cloud: 0, echo: 0, mute: false, solo: false };
export const HALL: Hall = { decay: 2.6, size: 0.7, predelay: 24, bright: 0.55, bass: 1.2, motion: 0.4, shimmer: 0, level: 1 };
export const CLOUD: Cloud = { density: 18, size: 220, reach: 2.5, pitch: 0.4, shift: 0, reverse: 0.25, spread: 0.9, feedback: 0.2, hall: 0.6, tone: 0.6, freeze: false, level: 1 };
export const ECHO: Echo = { time: 375, feedback: 0.35, tone: 0.45, wow: 0.3, hall: 0.35, level: 1 };
export const MASTER: Master = { drive: 0, low: 0, mud: 0, air: 0, shine: 0, glue: 0.3, tape: 0.25, width: 0.5, target: -16, ride: 10, ceiling: -1 };

export const defaults = (): StudioState => ({ strips: Array.from({ length: STRIPS }, () => ({ ...STRIP })), hall: { ...HALL }, cloud: { ...CLOUD }, echo: { ...ECHO }, master: { ...MASTER } });

/** a change: any part of the state; strips by channel */
export interface StudioPatch {
  strips?: Record<number, Partial<Strip>>;
  hall?: Partial<Hall>;
  cloud?: Partial<Cloud>;
  echo?: Partial<Echo>;
  master?: Partial<Master>;
}

/** write a patch into a state; numbers that are not numbers are not taken */
export function patch(s: StudioState, p: StudioPatch): void {
  const put = (to: object, from: object | undefined) => {
    if (!from) return;
    for (const [k, v] of Object.entries(from)) {
      const had = (to as Record<string, unknown>)[k];
      if (typeof v !== typeof had || (typeof v === 'number' && !Number.isFinite(v))) continue;
      (to as Record<string, unknown>)[k] = v;
    }
  };
  for (const [i, v] of Object.entries(p.strips ?? {})) if (s.strips[+i]) put(s.strips[+i], v);
  put(s.hall, p.hall);
  put(s.cloud, p.cloud);
  put(s.echo, p.echo);
  put(s.master, p.master);
}
