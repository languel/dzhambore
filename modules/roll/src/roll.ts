/**
 * The piano roll: time from left to right, pitch from low to high, a colour for each line. It is told the time by
 * whoever plays (`at(seconds)`, as the score of modules/abc is), so the two can stand in for each other. While the time
 * moves the roll slides under a still line; a click says which time was clicked, and a drag looks ahead or back.
 */
import { notesOf, type RollNote, type RollTune } from './notes.ts';

export interface RollOptions {
  /** a click, at this time in the tune */
  onSeek?: (seconds: number) => void;
  /** how many seconds are seen at once (default 8; a shorter tune fills the width) */
  seconds?: number;
  /** a colour for each line, in turn (default ROLL_COLORS) */
  colors?: readonly string[];
  /** the lines' names and colours above the roll (default true) */
  legend?: boolean;
}

export interface RollView {
  /** show a MIDI file, or notes already read */
  render(tune: ArrayBuffer | Uint8Array | RollTune): RollTune;
  /** move to this time (seconds) and light what sounds */
  at(seconds: number): void;
  /** back to the beginning, nothing lit */
  clear(): void;
  /** a channel's colour, for a list of the lines beside it */
  colorOf(channel: number): string;
  dispose(): void;
}

/** told apart on a light and on a dark page */
export const ROLL_COLORS: readonly string[] = ['#2f8f9d', '#d0762b', '#8a6fc9', '#5c9a3c', '#c9507a', '#b08a1e', '#4b7fd1', '#a3654a'];

/** the line of now stands this far from the left */
const NOW = 0.3;
const GUTTER = 34;
const FOOT = 18;

export function createRoll(el: HTMLElement, opts: RollOptions = {}): RollView {
  const colors = opts.colors ?? ROLL_COLORS;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.style.cssText = 'display:block;width:100%;height:var(--roll-height,18rem);touch-action:pan-y;cursor:pointer';
  const legend = document.createElement('div');
  legend.className = 'roll-legend';
  legend.style.cssText = 'display:flex;flex-wrap:wrap;gap:.2rem 1rem;padding:.4rem .6rem;font-size:.85em';
  el.replaceChildren(...(opts.legend === false ? [canvas] : [legend, canvas]));
  const g = canvas.getContext('2d')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  let tune: RollTune = { notes: [], duration: 0, channels: [] };
  let longest = 0;
  let low = 60, high = 72;
  let now: number | null = null;
  /** where the left edge was dragged to; null: it follows */
  let dragged: number | null = null;
  let asked = 0;

  const colorOf = (channel: number): string => colors[Math.max(0, tune.channels.findIndex((c) => c.channel === channel)) % colors.length];
  const span = () => Math.min(opts.seconds ?? 8, Math.max(1, tune.duration));
  const clamp = (left: number) => Math.max(0, Math.min(tune.duration - span(), left));
  /** the time at the left edge */
  function left(): number {
    if (dragged !== null) return dragged;
    const t = now ?? 0, s = span();
    // (a viewer who asked for less motion gets pages that turn)
    return clamp(still.matches ? Math.floor(t / s) * s : t - s * NOW);
  }

  function draw(): void {
    asked = 0;
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = devicePixelRatio || 1;
    if (!w || !h) return; // hidden
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const ink = getComputedStyle(el).color;
    const from = left(), s = span(), to = from + s;
    const row = (h - FOOT) / (high - low + 1);
    const x = (t: number) => GUTTER + ((t - from) / s) * (w - GUTTER);
    const y = (midi: number) => (high - midi) * row;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    g.font = '11px system-ui, sans-serif';
    g.fillStyle = ink;

    // the black keys' rows, the C's, the seconds
    for (let m = low; m <= high; m++) {
      if ([1, 3, 6, 8, 10].includes(m % 12)) {
        g.globalAlpha = 0.05;
        g.fillRect(GUTTER, y(m), w - GUTTER, row);
      }
      if (m % 12 === 0) {
        g.globalAlpha = 0.25;
        g.fillRect(GUTTER, Math.round(y(m) + row), w - GUTTER, 1);
        g.globalAlpha = 0.75;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.fillText(`C${m / 12 - 1}`, GUTTER - 6, y(m) + row / 2);
      }
    }
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    for (let t = Math.ceil(from); t < to; t++) {
      g.globalAlpha = 0.1;
      g.fillRect(Math.round(x(t)), 0, 1, h - FOOT);
      g.globalAlpha = 0.75;
      const text = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      if (x(t) + g.measureText(text).width < w) g.fillText(text, x(t), h - 5);
    }

    g.save();
    g.beginPath();
    g.rect(GUTTER, 0, w - GUTTER, h - FOOT);
    g.clip();
    const lit: RollNote[] = [];
    // the first that can still be seen: none before it is long enough to reach in
    let i = firstFrom(from - longest);
    for (; i < tune.notes.length && tune.notes[i].start < to; i++) {
      const n = tune.notes[i];
      if (n.end < from) continue;
      if (now !== null && n.start <= now && now < n.end) lit.push(n);
      else box(n, 0.35 + 0.35 * (n.velocity / 127), 0);
    }
    for (const n of lit) box(n, 1, 1.5);
    if (now !== null) {
      g.globalAlpha = 0.8;
      g.fillStyle = ink;
      g.fillRect(Math.round(x(now)) - 1, 0, 2, h - FOOT);
    }
    g.restore();
    g.globalAlpha = 1;

    function box(n: RollNote, alpha: number, grow: number): void {
      g.globalAlpha = alpha;
      g.fillStyle = colorOf(n.channel);
      g.beginPath();
      g.roundRect(x(n.start), y(n.midi) + 0.5 - grow, Math.max(2, x(n.end) - x(n.start) - 1), Math.max(2, row - 1) + 2 * grow, Math.min(3, row / 3));
      g.fill();
    }
  }
  /** the first note that begins at or after a time (they are in order) */
  function firstFrom(t: number): number {
    let lo = 0, hi = tune.notes.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (tune.notes[m].start < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  }
  const redraw = () => (asked ||= requestAnimationFrame(draw));

  // a click, or a drag along the time
  let grip: { id: number; x: number; from: number; moved: boolean } | null = null;
  const perPixel = () => span() / Math.max(1, canvas.clientWidth - GUTTER);
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    grip = { id: e.pointerId, x: e.clientX, from: left(), moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (grip?.id !== e.pointerId) return;
    if (!grip.moved && Math.abs(e.clientX - grip.x) < 6) return;
    grip.moved = true;
    dragged = clamp(grip.from - (e.clientX - grip.x) * perPixel());
    redraw();
  });
  canvas.addEventListener('pointerup', (e) => {
    if (grip?.id !== e.pointerId) return;
    const { moved } = grip;
    grip = null;
    if (moved || !tune.notes.length) return;
    const px = e.clientX - canvas.getBoundingClientRect().left - GUTTER;
    if (px >= 0) opts.onSeek?.(Math.min(tune.duration, left() + px * perPixel()));
  });
  canvas.addEventListener('pointercancel', () => (grip = null));

  const sized = new ResizeObserver(redraw);
  sized.observe(canvas);
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  scheme.addEventListener('change', redraw);

  return {
    render(next) {
      tune = 'notes' in next ? next : notesOf(next);
      longest = tune.notes.reduce((most, n) => Math.max(most, n.end - n.start), 0);
      const pitches = tune.notes.map((n) => n.midi);
      low = pitches.length ? pitches.reduce((a, b) => Math.min(a, b)) : 60;
      high = pitches.length ? pitches.reduce((a, b) => Math.max(a, b)) : 72;
      // (at least an octave and a half, or the rows of a small tune would be slabs)
      for (let up = false; high - low < 18; up = !up) up ? high++ : low--;
      low = Math.max(0, low - 1);
      high = Math.min(127, high + 1);
      now = dragged = null;
      legend.replaceChildren(
        ...tune.channels.map(({ channel, name }) => {
          const line = document.createElement('span'), dot = document.createElement('span');
          dot.style.cssText = `display:inline-block;width:.75em;height:.75em;margin-right:.4em;border-radius:3px;background:${colorOf(channel)}`;
          line.append(dot, name || `Channel ${channel + 1}`);
          return line;
        }),
      );
      canvas.setAttribute('aria-label', `Piano roll: ${tune.notes.length} notes, ${tune.channels.map((c) => c.name || `channel ${c.channel + 1}`).join(', ')}`);
      redraw();
      return tune;
    },
    at(seconds) {
      if (seconds === now) return;
      now = seconds;
      if (!grip) dragged = null;
      redraw();
    },
    clear() {
      now = dragged = null;
      redraw();
    },
    colorOf,
    dispose() {
      cancelAnimationFrame(asked);
      sized.disconnect();
      scheme.removeEventListener('change', redraw);
      legend.remove();
      canvas.remove();
    },
  };
}
