// The index on the page: a search, the categories and the families there are, and what answers. It draws what find.ts
// gives and says what was chosen; it knows no instrument.
import { type Entry, find } from './find.ts';

export function createIndexPanel(entries: readonly Entry[], pick: (e: Entry) => void) {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const text = $<HTMLInputElement>('find'), family = $<HTMLSelectElement>('family'), all = $<HTMLInputElement>('all'), list = $('index');
  const sets = [...new Map(entries.map((e) => [e.set.id, e.set])).values()];
  let set = '', chosen = '';

  const own = entries.filter((e) => e.route.kind === 'model');
  $('sets').replaceChildren(
    ...[{ id: '', label: 'All' }, ...sets].map((s) => {
      const b = document.createElement('button'), n = document.createElement('small');
      b.className = 'chip';
      b.dataset.set = s.id;
      n.textContent = String(own.filter((e) => !s.id || e.set.id === s.id).length);
      b.append(`${s.label} `, n);
      b.addEventListener('click', () => {
        set = s.id;
        draw();
      });
      return b;
    }),
  );
  const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  function families(): void {
    const had = family.value, there = [...new Set(entries.filter((e) => !set || e.set.id === set).map((e) => e.def.family))].sort();
    family.replaceChildren(new Option('Any', ''), ...there.map((f) => new Option(title(f), f)));
    family.value = there.includes(had) ? had : '';
  }

  function item(e: Entry): HTMLElement {
    const b = document.createElement('button'), name = document.createElement('strong'), kind = document.createElement('small'), blurb = document.createElement('small');
    b.className = 'entry';
    b.dataset.key = e.key;
    b.title = e.def.blurb;
    b.setAttribute('aria-pressed', String(e.key === chosen));
    name.textContent = e.route.name;
    kind.textContent = e.route.kind === 'model' ? e.def.family : `${e.route.kind === 'near' ? 'close' : 'stand-in'}: ${e.def.label}`;
    blurb.className = 'blurb';
    blurb.textContent = e.def.blurb;
    b.append(name, kind, blurb);
    b.addEventListener('click', () => pick(e));
    return b;
  }
  function draw(): void {
    families();
    for (const b of $('sets').children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.set === set));
    const found = find(entries, { text: text.value, set, family: family.value, all: all.checked });
    $('found').textContent = found.length ? `${found.length} ${found.length === 1 ? 'instrument' : 'instruments'}` : 'Nothing answers to that. Try another word, or another category.';
    const nodes: HTMLElement[] = [];
    // (a search is in the order of its answers; browsing goes by category)
    for (const s of text.value.trim() ? [null] : sets) {
      const of = s ? found.filter((e) => e.set.id === s.id) : found;
      if (s && of.length) nodes.push(Object.assign(document.createElement('h3'), { textContent: s.label }));
      nodes.push(...of.map(item));
    }
    list.replaceChildren(...nodes);
    list.scrollTop = 0;
  }

  const items = () => [...list.querySelectorAll<HTMLElement>('.entry')];
  text.addEventListener('input', draw);
  for (const e of [family, all]) e.addEventListener('change', draw);
  text.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') items()[0]?.focus();
    else if (e.key === 'Enter' && text.value.trim()) items()[0]?.click();
    else return;
    e.preventDefault();
  });
  list.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const l = items(), to = l.indexOf(document.activeElement as HTMLElement) + step;
    (to < 0 ? text : l[to])?.focus();
  });
  draw();

  return {
    /** what plays now: marked where it is in the list */
    mark(key: string): void {
      chosen = key;
      for (const b of items()) b.setAttribute('aria-pressed', String(b.dataset.key === key));
    },
  };
}
