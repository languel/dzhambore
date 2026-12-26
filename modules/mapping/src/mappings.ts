// Procedural mappings: a control of a channel follows an expression over time and named inputs.
//
//   const maps = new Mappings();
//   maps.attach(synth);                                  // anything with `modulate`
//   maps.map({ channel: 0, control: 'vibrato', expr: 'sine(0.2)' });
//   maps.input('energy', 0.8);                            // a value of the harness's own, for expressions to read
import { compile, type Compiled } from './expr.ts';

/** what a mapping drives: @dzhambore/midi's Synth, or anything with this method. It throws when the channel has no
 *  such control */
export interface MappingTarget {
  modulate(channel: number, control: string, source: (time: number, elapsed: number) => number | null | undefined, opts?: { rate?: number; units?: boolean }): () => void;
}

export interface Mapping {
  id: string;
  channel: number;
  control: string;
  /** e.g. 'sine(0.2)', 'pointer.x', 'mix(0.3, 1, energy)' */
  expr: string;
  /** what the expression gives is mapped from 0…1 onto this part of the control's range (default [0, 1]) */
  range?: [number, number];
  /** the expression gives the control's own units, not 0…1 */
  units?: boolean;
  /** smoothing time constant, seconds (default 0.05) */
  smooth?: number;
  /** updates a second (default 60) */
  rate?: number;
}

type Entry = Mapping & { stop?: () => void; fn: Compiled };

export class Mappings {
  private target: MappingTarget | null = null;
  private readonly entries = new Map<string, Entry>();
  private readonly values = new Map<string, number>();
  private readonly subs = new Set<(m: (Mapping & { active: boolean })[]) => void>();
  private seq = 0;

  /** drive this target from now on (null: nothing) */
  attach(target: MappingTarget | null): void {
    this.target = target;
    this.refresh();
  }
  /** try every mapping again: a channel may have other controls after a program change */
  refresh(): void {
    this.entries.forEach((m) => this.start(m));
    this.tell();
  }

  input(name: string, value: number): void {
    if (!/^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/.test(name)) throw new RangeError(`an input's name is a word, or words joined by dots: "${name}"`);
    this.values.set(name, Number(value) || 0);
  }
  inputs = (): Record<string, number> => Object.fromEntries(this.values);

  /** drive a control from an expression; returns the mapping's id. It waits while the channel has no such control */
  map(m: Omit<Mapping, 'id'> & { id?: string }): string {
    const fn = compile(m.expr);
    const id = m.id ?? this.freeId();
    this.entries.get(id)?.stop?.();
    const entry: Entry = { ...m, id, fn, channel: m.channel & 15 };
    this.entries.set(id, entry);
    this.start(entry);
    this.tell();
    return id;
  }
  unmap(id: string): boolean {
    const m = this.entries.get(id);
    if (!m) return false;
    m.stop?.();
    this.entries.delete(id);
    this.tell();
    return true;
  }
  /** `active` is false while what plays on the channel has no such control */
  list = (): (Mapping & { active: boolean })[] => [...this.entries.values()].map(({ stop, fn: _fn, ...m }) => ({ ...m, active: !!stop }));
  onChange(cb: (m: (Mapping & { active: boolean })[]) => void): () => void {
    this.subs.add(cb);
    return () => this.subs.delete(cb);
  }

  private freeId(): string {
    let id: string;
    do id = `m${++this.seq}`;
    while (this.entries.has(id));
    return id;
  }
  private tell(): void {
    const l = this.list();
    this.subs.forEach((cb) => cb(l));
  }
  private start(m: Entry): void {
    m.stop?.();
    m.stop = undefined;
    if (!this.target) return;
    const smooth = m.smooth ?? 0.05;
    const [lo, hi] = m.range ?? [0, 1];
    let y: number | null = null, last = 0;
    const source = (_time: number, t: number) => {
      const raw = m.fn(t, (name) => this.values.get(name) ?? 0);
      const x = m.units ? raw : lo + (hi - lo) * Math.min(1, Math.max(0, raw));
      const dt = t - last;
      last = t;
      y = y === null || smooth <= 0 ? x : y + (x - y) * (1 - Math.exp(-dt / smooth));
      return y;
    };
    try {
      m.stop = this.target.modulate(m.channel, m.control, source, { rate: m.rate ?? 60, units: m.units });
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      // (no such control on the channel now: tried again at the next refresh)
    }
  }
}
