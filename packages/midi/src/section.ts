import type { Instrument } from '@dzhambore/engine';

/** where one of a section's players stands, and how loud against the lead */
export interface Side {
  pan: number;
  gain: number;
}

/** several players taken as one: what is asked of the lead is asked of the others a little later (`late`, ms). What
 *  makes one line a section is that they are not copies: each has its own randomness */
export function asOne(all: Instrument[], late: readonly number[], now: () => number): Instrument {
  const [lead, ...rest] = all;
  const tell = (f: (e: Instrument, dt: number) => void) => rest.forEach((e, k) => f(e, late[k] / 1000));
  const after = (t: number | undefined, d: number) => (t ?? now()) + d;
  const gain = {
    get value() {
      return lead.output.gain.value;
    },
    set value(v: number) {
      for (const e of all) e.output.gain.value = v;
    },
    setTargetAtTime: (v: number, t: number, tau: number) => all.forEach((e) => e.output.gain.setTargetAtTime(v, t, tau)),
  };
  const own: Partial<Record<keyof Instrument, unknown>> = {
    output: { gain },
    noteOn: (m: number, v = 80, t?: number, g?: boolean) => (lead.noteOn(m, v, t, g), tell((e, d) => e.noteOn(m, Math.max(1, Math.round(v * 0.93)), after(t, d), g))),
    noteOff: (m: number, t?: number) => (lead.noteOff(m, t), tell((e, d) => e.noteOff(m, after(t, d)))),
    bend: (x: number, t?: number) => (lead.bend(x, t), tell((e, d) => e.bend(x, after(t, d)))),
    control: (cc: number, v: number, t?: number) => (lead.control(cc, v, t), tell((e, d) => e.control(cc, v, after(t, d)))),
  };
  for (const k of ['sustain', 'softPedal', 'sostenuto', 'allNotesOff', 'panic', 'clearScheduled', 'setParams', 'dispose'] as const) own[k] = (...a: unknown[]) => all.forEach((e) => (e[k] as (...x: unknown[]) => void)(...a));
  return new Proxy(lead, { get: (_, k: keyof Instrument) => (k in own ? own[k] : lead[k]) });
}
