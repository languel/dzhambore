// The map of the instrument that is chosen: each of its controls, where it stands, and what moves it. A control's
// sources open under it to be changed.
import { type ControlSpec, fromNormal, type InstrumentDef, midiName, type Relative } from '@dzhambore/bundle';
import type { Follow, InstrumentMaps, Wire } from './maps.ts';

export interface MapHost {
  maps: InstrumentMaps;
  /** where a control stands, 0…1, or null when that is not known yet */
  standing(def: InstrumentDef, c: ControlSpec): number | null;
  set(def: InstrumentDef, c: ControlSpec, x: number): void;
  /** give the next knob that moves to `heard`, until it returns true or the returned stop is called */
  learn(heard: (cc: number) => boolean): Promise<() => void>;
  say(text: string): void;
}

/** what a hand or a clock can give an expression, for the menu */
const GESTURES: [label: string, expr: string][] = [
  ['Pointer, left to right', 'pointer.x'],
  ['Pointer, bottom to top', 'pointer.y'],
  ['How hard the last key was struck', 'midi.velocity'],
  ['How high the last key was', 'midi.note'],
  ['Pressure on the keys', 'midi.pressure'],
  ['Pitch wheel', 'midi.bend'],
  ['A slow swell', 'sine(0.2)'],
  ['Wandering', 'noise(0.4)'],
  ['A new value twice a second', 'random(2)'],
];
const TRAVEL: [Relative, string][] = [
  ['absolute', 'over the whole range'],
  ['around', 'either side of the model’s own value'],
  ['above', 'up from the model’s own value'],
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { f?: string } = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const { f, ...rest } = props, e = Object.assign(document.createElement(tag), rest);
  if (f) e.dataset.f = f;
  e.append(...children);
  return e;
}
const labelled = (text: string, input: HTMLElement) => el('label', {}, text, input);
export const shown = (v: number): string => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2));

export function createMapPanel(box: HTMLElement, host: MapHost) {
  const { maps } = host;
  let def: InstrumentDef | null = null;
  let open: string | null = null;
  let stopLearning: (() => void) | null = null;
  /** the control waiting for a knob */
  let waiting: string | null = null;
  const moves = new Map<string, { x: number; cc?: number }>();

  const controls = () => def!.controls.filter((c) => c.live && !c.words);
  const rowOf = (id: string) => box.querySelector<HTMLElement>(`.wire[data-control="${CSS.escape(id)}"]`);

  function quit(): void {
    stopLearning?.();
    stopLearning = null;
    waiting = null;
  }
  /** do what may be refused, and say why beside the control */
  function attempt(id: string, f: () => void): void {
    try {
      f();
    } catch (e) {
      const p = rowOf(id)?.querySelector('.wrong');
      if (p) p.textContent = e instanceof Error ? e.message : String(e);
    }
  }
  function bind(c: ControlSpec, cc: number, how?: Parameters<InstrumentMaps['bind']>[3]): void {
    const had = maps.bind(def!.id, cc, c.id, how);
    if (had) host.say(`CC ${cc} now moves ${c.label}, not ${had.label}.`);
  }
  async function learn(c: ControlSpec): Promise<void> {
    if (waiting) {
      quit();
      return draw();
    }
    const id = def!.id;
    waiting = c.id;
    draw();
    try {
      const stop = await host.learn((cc) => {
        if (def?.id !== id || waiting !== c.id) return true;
        let taken = false;
        attempt(c.id, () => {
          maps.bind(id, cc, c.id); // (draws the panel: the knob is known by then)
          taken = true;
        });
        if (!taken) return false;
        quit();
        draw();
        host.say(`CC ${cc} moves ${c.label}.`);
        return true;
      });
      if (waiting === c.id && def?.id === id) stopLearning = stop;
      else stop();
    } catch (e) {
      quit();
      draw();
      attempt(c.id, () => {
        throw e;
      });
    }
  }

  function wireLine(c: ControlSpec, w: Wire): HTMLElement {
    const cc = el('input', { type: 'number', min: '0', max: '127', value: String(w.cc), f: `cc${w.cc}` });
    cc.addEventListener('change', () =>
      attempt(c.id, () => {
        const to = cc.value === '' ? NaN : +cc.value;
        if (to === w.cc) return;
        bind(c, to, { invert: w.invert, relative: w.relative });
        maps.unbind(def!.id, w.cc);
      }),
    );
    const line = el('div', { className: 'row' }, labelled('CC', cc));
    if (c.kind === 'param') {
      const travel = el('select', { ariaLabel: `How CC ${w.cc} moves it`, f: `travel${w.cc}` }, ...TRAVEL.map(([v, t]) => new Option(t, v)));
      travel.value = w.relative;
      travel.addEventListener('change', () => attempt(c.id, () => bind(c, w.cc, { invert: w.invert, relative: travel.value as Relative })));
      line.append(travel);
    }
    const turned = el('input', { type: 'checkbox', checked: w.invert, f: `invert${w.cc}` });
    turned.addEventListener('change', () => attempt(c.id, () => bind(c, w.cc, { invert: turned.checked, relative: w.relative })));
    const off = el('button', { textContent: 'Remove', ariaLabel: `Remove CC ${w.cc}` });
    off.addEventListener('click', () => maps.unbind(def!.id, w.cc));
    line.append(el('label', {}, turned, 'reversed'), off);
    return line;
  }

  function editor(c: ControlSpec, wires: Wire[], f: Follow | undefined): HTMLElement {
    const add = el('input', { type: 'number', min: '0', max: '127', placeholder: '0–127', f: 'add' });
    const put = () => attempt(c.id, () => bind(c, add.value === '' ? NaN : +add.value));
    const addButton = el('button', { textContent: 'Add', f: 'put' }), knob = el('button', { textContent: waiting === c.id ? 'Turn a knob… (cancel)' : 'Learn from a knob', f: 'learn' });
    addButton.addEventListener('click', put);
    add.addEventListener('keydown', (e) => e.key === 'Enter' && put());
    knob.addEventListener('click', () => void learn(c));

    const expr = el('input', { className: 'expr', value: f?.expr ?? '', placeholder: 'sine(0.2)', ariaLabel: 'Expression', spellcheck: false, autocomplete: 'off', f: 'expr' });
    const gesture = el('select', { ariaLabel: 'A gesture or a movement', f: 'gesture' }, new Option('Choose or write one', ''), ...GESTURES.map(([t, v]) => new Option(t, v)));
    gesture.value = GESTURES.some(([, v]) => v === f?.expr) ? f!.expr : '';
    const number = (value: number, max: string, step: string, key: string) => el('input', { type: 'number', min: '0', max, step, value: String(value), f: key });
    const lo = number(f?.range[0] ?? 0, '1', '0.05', 'lo'), hi = number(f?.range[1] ?? 1, '1', '0.05', 'hi'), smooth = number(f?.smooth ?? 0.05, '', '0.05', 'smooth');
    const follow = () => attempt(c.id, () => maps.follow(def!.id, c.id, { expr: expr.value.trim(), range: [+lo.value, +hi.value], smooth: +smooth.value }));
    gesture.addEventListener('change', () => {
      if (!gesture.value) return;
      expr.value = gesture.value;
      follow();
    });
    expr.addEventListener('keydown', (e) => e.key === 'Enter' && follow());
    const apply = el('button', { textContent: f ? 'Change' : 'Follow', f: 'follow' });
    apply.addEventListener('click', follow);
    const line = el('div', { className: 'row' }, labelled('from', lo), labelled('to', hi), labelled('smoothed over', smooth), 's', apply);
    if (f) {
      const stop = el('button', { textContent: 'Stop following' });
      stop.addEventListener('click', () => maps.follow(def!.id, c.id, null));
      line.append(stop);
    }
    return el(
      'div', { className: 'editor', id: `wire-${c.id}` },
      el('p', { textContent: c.doc }),
      el('strong', { textContent: 'MIDI controllers' }),
      ...wires.map((w) => wireLine(c, w)),
      el('div', { className: 'row' }, labelled('Add CC', add), addButton, knob),
      el('strong', { textContent: 'Follows a gesture or an expression' }),
      el('div', { className: 'row' }, gesture, expr),
      line,
      el('p', { className: 'wrong', role: 'alert' }),
    );
  }

  function row(c: ControlSpec): HTMLElement {
    const id = def!.id, wires = maps.wires(id, c.id), f = maps.following(id)[c.id];
    const slider = el('input', { type: 'range', min: '0', max: '1000', disabled: !!f, ariaLabel: c.label, f: `at-${c.id}` }), out = el('output');
    const x = host.standing(def!, c);
    slider.value = String((x ?? 0) * 1000);
    out.textContent = x === null ? '–' : shown(fromNormal(c, x));
    slider.addEventListener('input', () => {
      out.textContent = shown(fromNormal(c, +slider.value / 1000));
      host.set(def!, c, +slider.value / 1000);
    });
    const parts = [...wires.map((w) => `CC ${w.cc}${w.invert ? ' reversed' : ''}`), ...(f ? [`follows ${f.expr}`] : [])];
    const source = el('button', { className: `source${parts.length ? '' : ' none'}`, textContent: parts.join(' · ') || 'Nothing yet', ariaExpanded: String(open === c.id), f: `source-${c.id}` });
    source.setAttribute('aria-label', `${c.label}: ${source.textContent}. Change what moves it`);
    source.addEventListener('click', () => {
      quit();
      open = open === c.id ? null : c.id;
      draw();
    });
    const line = el('div', { className: 'wire' }, el('div', { className: 'wire-row', title: c.unit ? `${c.doc} (${c.unit})` : c.doc }, el('span', { className: 'name', textContent: c.label }), slider, out, source));
    line.dataset.control = c.id;
    if (open === c.id) line.append(editor(c, wires, f));
    return line;
  }

  function draw(): void {
    if (!def) return;
    const d = def, focus = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.f : undefined;
    const save = el('button', { textContent: 'Save map' }), reset = el('button', { textContent: 'Reset map', disabled: !maps.changed(d.id), f: 'reset' });
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true }), load = el('button', { textContent: 'Open map' });
    save.addEventListener('click', () => {
      const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(maps.export(d.id), null, 1)], { type: 'application/json' })), download: `${d.id}-map.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    load.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      try {
        maps.import(d.id, JSON.parse(await file.files![0].text()));
        host.say(`The ${d.label} map is open.`);
      } catch (e) {
        host.say(`That map could not be opened: ${e instanceof Error ? e.message : e}`);
      }
    });
    reset.addEventListener('click', () => maps.reset(d.id));
    const list = controls();
    box.replaceChildren(
      el('div', { className: 'head' }, el('h3', { textContent: `${d.label} map` }), save, load, file, reset),
      el('p', { className: 'hint', textContent: `What moves each control, wherever this instrument plays. Press a source to change it. Compass ${midiName(d.lo)} to ${midiName(d.hi)}.` }),
      ...(list.length ? list.map(row) : [el('p', { className: 'about', textContent: 'This instrument has no controls to map.' })]),
    );
    if (focus) box.querySelector<HTMLElement>(`[data-f="${CSS.escape(focus)}"]`)?.focus();
  }
  maps.onChange(draw);

  return {
    show(d: InstrumentDef): void {
      if (def !== d) {
        quit();
        open = null;
        moves.clear();
      }
      def = d;
      draw();
    },
    /** the sliders where the model has them, without drawing the rest again */
    settle(): void {
      if (def) for (const c of controls()) {
        const x = host.standing(def, c);
        if (x !== null) moves.set(c.id, { x });
      }
      this.frame();
    },
    /** a controller, a file or an expression moved a control: drawn with the next frame */
    moved: (control: string, x: number, cc?: number): void => void moves.set(control, { x, cc: cc ?? moves.get(control)?.cc }),
    frame(): void {
      for (const [id, { x, cc }] of moves) {
        const line = rowOf(id), slider = line?.querySelector<HTMLInputElement>('input[type=range]'), c = def?.controls.find((s) => s.id === id);
        if (!line || !slider || !c || slider.matches(':active')) continue;
        slider.value = String(x * 1000);
        line.querySelector('output')!.textContent = shown(fromNormal(c, x));
        if (cc === undefined) continue;
        const source = line.querySelector<HTMLElement>('.source')!;
        source.classList.add('lit');
        clearTimeout(+(source.dataset.lit ?? 0));
        source.dataset.lit = String(window.setTimeout(() => source.classList.remove('lit'), 180));
      }
      moves.clear();
    },
  };
}
