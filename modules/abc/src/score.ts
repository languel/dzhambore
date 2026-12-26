/**
 * The score: abcjs draws the ABC as SVG, and the notes sounding are lit from the player's own clock (not abcjs's
 * timer), so what is lit is what is heard. A click on a note says where it is in the text and in time.
 */
import { blankMarks } from './perform.ts';
import abcjs, { type NoteTimingEvent, type TuneObject } from 'abcjs';

export interface ScoreView {
  render(abc: string): TuneObject | null;
  /** light what sounds at this time (seconds) */
  at(seconds: number): void;
  clear(): void;
  /** the time of the event nearest a character of the text */
  timeOfChar(char: number): number | null;
}

export function createScore(el: HTMLElement, opts: { onClickNote?: (info: { startChar: number; endChar: number; seconds: number | null }) => void } = {}): ScoreView {
  let timings: NoteTimingEvent[] = [];
  let lit: Element[] = [];
  let litAt = -1;
  const cursor = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  cursor.setAttribute('class', 'abc-cursor');

  function render(abc: string): TuneObject | null {
    clear();
    const [tune] = abcjs.renderAbc(el, blankMarks(abc), {
      add_classes: true,
      responsive: 'resize',
      paddingtop: 8,
      paddingbottom: 8,
      clickListener: (abcElem) => {
        const a = abcElem as unknown as { startChar: number; endChar: number };
        opts.onClickNote?.({ startChar: a.startChar, endChar: a.endChar, seconds: timeOfChar(a.startChar) });
      },
    });
    if (!tune) return null;
    widen(el.querySelector('svg'));
    try {
      timings = new abcjs.TimingCallbacks(tune, {}).noteTimings.filter((e) => e.type === 'event');
    } catch {
      timings = [];
    }
    litAt = -1;
    return tune;
  }

  /** abcjs leaves the voices' names out of its width, and cuts the ends of full lines: make room for them */
  function widen(svg: SVGSVGElement | null): void {
    const box = svg?.viewBox.baseVal, drawn = svg?.getBBox();
    if (!svg || !box || !drawn || drawn.x + drawn.width <= box.width) return;
    const width = Math.ceil(drawn.x + drawn.width) + 8;
    svg.setAttribute('viewBox', `0 0 ${width} ${box.height}`);
    if (svg.parentElement?.style.paddingBottom) svg.parentElement.style.paddingBottom = `${(100 * box.height) / width}%`;
  }

  function clear(): void {
    for (const e of lit) e.classList.remove('lit');
    lit = [];
    litAt = -1;
    cursor.remove();
  }

  function at(seconds: number): void {
    const ms = seconds * 1000;
    // the last event begun (binary search: timings are in time order)
    let lo = 0, hi = timings.length - 1, i = -1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (timings[m].milliseconds <= ms + 1) {
        i = m;
        lo = m + 1;
      } else hi = m - 1;
    }
    if (i === litAt) return;
    clear();
    litAt = i;
    if (i < 0) return;
    // every event at that instant (several voices begin together)
    const t = timings[i].milliseconds;
    let first = i;
    while (first > 0 && timings[first - 1].milliseconds === t) first--;
    for (let k = first; k <= i; k++) for (const group of timings[k].elements ?? []) for (const e of group) {
      e.classList.add('lit');
      lit.push(e);
    }
    const ev = timings[i];
    const svg = (lit[0] as SVGElement | undefined)?.ownerSVGElement;
    if (svg && ev.left !== undefined && ev.top !== undefined && ev.height !== undefined) {
      const x = String(ev.left - 2);
      cursor.setAttribute('x1', x);
      cursor.setAttribute('x2', x);
      cursor.setAttribute('y1', String(ev.top));
      cursor.setAttribute('y2', String(ev.top + ev.height));
      svg.appendChild(cursor);
      const box = (lit[0] as SVGGraphicsElement).getBoundingClientRect();
      const view = el.getBoundingClientRect();
      if (box.top < view.top || box.bottom > view.bottom) lit[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function timeOfChar(char: number): number | null {
    let best: NoteTimingEvent | null = null;
    for (const e of timings) {
      const starts = e.startCharArray ?? (e.startChar !== undefined ? [e.startChar] : []);
      const ends = e.endCharArray ?? (e.endChar !== undefined ? [e.endChar] : []);
      if (starts.some((s, k) => s <= char && char < (ends[k] ?? s + 1))) return e.milliseconds / 1000;
      if (starts.some((s) => s <= char)) best = e;
    }
    return best ? best.milliseconds / 1000 : null;
  }

  return { render, at, clear, timeOfChar };
}
