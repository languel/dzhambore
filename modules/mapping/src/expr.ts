/**
 * A tiny, safe expression language for procedural mappings: arithmetic over the time `t` (seconds since the
 * mapping began), named inputs (`pointer.x`, `midi.cc74`, `energy`, anything the page sets with `player.input`)
 * and a few functions. No assignment, no strings, no brackets, no property access: what is written can only
 * compute a number. The result is a control's position, 0…1 (or its units, if the mapping says so).
 *
 *   sine(0.25)                       a slow swell, 0…1, four seconds a cycle
 *   0.5 + 0.4 * noise(0.3)           a wandering value
 *   pointer.x                        the pointer across the page
 *   mix(0.2, 0.9, midi.cc1)          the mod wheel over part of the range
 *   energy > 0.5 ? 1 : 0.3           a project's own parameter
 */

export type Inputs = (name: string) => number;
export type Compiled = ((t: number, inputs: Inputs) => number) & { source: string; inputs: string[] };

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const TAU = Math.PI * 2;
let T = 0;
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const vnoise = (x: number) => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
};

/** the functions an expression may call; the waves are 0…1 at `hz` cycles a second, read at the time t */
export const FUNCTIONS: Record<string, { f: ((...a: number[]) => number) | number; doc: string }> = {
  sine: { f: (hz = 1, ph = 0) => 0.5 + 0.5 * Math.sin(TAU * (hz * T + ph)), doc: 'sine wave 0…1 (hz, phase 0…1)' },
  tri: { f: (hz = 1, ph = 0) => 1 - Math.abs(((hz * T + ph) % 1) * 2 - 1), doc: 'triangle wave 0…1' },
  saw: { f: (hz = 1, ph = 0) => (hz * T + ph) % 1, doc: 'rising saw 0…1' },
  square: { f: (hz = 1, ph = 0, duty = 0.5) => ((hz * T + ph) % 1 < duty ? 1 : 0), doc: 'square wave 0 or 1 (hz, phase, duty)' },
  noise: { f: (hz = 1, seed = 0) => vnoise(hz * T + seed * 101.3), doc: 'smooth random 0…1, changing about hz times a second' },
  random: { f: (hz = 1, seed = 0) => hash(Math.floor(hz * T) + seed * 101.3), doc: 'a new random value 0…1 hz times a second' },
  env: { f: (attack = 1, hold = 0, release = 1) => (T < attack ? T / attack : T < attack + hold ? 1 : Math.max(0, 1 - (T - attack - hold) / release)), doc: 'one envelope from the start: rise (s), hold (s), fall (s)' },
  clamp: { f: clamp, doc: 'clamp(x, lo = 0, hi = 1)' },
  mix: { f: (a: number, b: number, x: number) => a + (b - a) * x, doc: 'mix(a, b, x): a at x = 0, b at x = 1' },
  map: { f: (x: number, a: number, b: number, c = 0, d = 1) => c + ((x - a) / (b - a || 1)) * (d - c), doc: 'map(x, inLo, inHi, outLo = 0, outHi = 1)' },
  smoothstep: { f: (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a || 1)); return u * u * (3 - 2 * u); }, doc: 'smoothstep(edge0, edge1, x)' },
  step: { f: (edge: number, x: number) => (x < edge ? 0 : 1), doc: 'step(edge, x)' },
  quantize: { f: (x: number, steps = 4) => Math.round(x * steps) / steps, doc: 'quantize(x, steps)' },
  sin: { f: Math.sin, doc: '' }, cos: { f: Math.cos, doc: '' }, abs: { f: Math.abs, doc: '' }, min: { f: Math.min, doc: '' },
  max: { f: Math.max, doc: '' }, pow: { f: Math.pow, doc: '' }, sqrt: { f: Math.sqrt, doc: '' }, exp: { f: Math.exp, doc: '' },
  log: { f: Math.log, doc: '' }, floor: { f: Math.floor, doc: '' }, round: { f: Math.round, doc: '' }, sign: { f: Math.sign, doc: '' },
  PI: { f: Math.PI, doc: 'π' }, TAU: { f: TAU, doc: '2π' },
};

const TOKEN = /\s*(?:(\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)|(\*\*|==|!=|<=|>=|&&|\|\||[-+*/%(),?:<>!]))/y;

/** compile an expression; throws a SyntaxError naming what it does not allow */
export function compile(source: string): Compiled {
  if (source.length > 500) throw new SyntaxError('expression too long (500 characters at most)');
  let js = '', i = 0;
  const inputs = new Set<string>();
  TOKEN.lastIndex = 0;
  while (i < source.length) {
    if (/^\s*$/.test(source.slice(i))) break;
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(source);
    if (!m) throw new SyntaxError(`not allowed at ${i + 1}: "${source.slice(i, i + 12)}"`);
    i = TOKEN.lastIndex;
    if (m[1]) js += m[1];
    else if (m[2]) {
      const id = m[2];
      if (id === 't') js += 't';
      else if (Object.hasOwn(FUNCTIONS, id)) js += `F[${JSON.stringify(id)}]`;
      else {
        if (/^\s*\(/.test(source.slice(i))) throw new SyntaxError(`no function "${id}" (functions: ${Object.keys(FUNCTIONS).join(', ')})`);
        inputs.add(id);
        js += `I(${JSON.stringify(id)})`;
      }
    } else js += m[3];
    js += ' ';
  }
  if (!js.trim()) throw new SyntaxError('empty expression');
  const F = Object.fromEntries(Object.entries(FUNCTIONS).map(([k, v]) => [k, v.f]));
  let body: (t: number, I: Inputs, F: Record<string, unknown>) => unknown;
  try {
    body = new Function('t', 'I', 'F', `"use strict"; return (${js});`) as typeof body;
  } catch (e) {
    throw new SyntaxError(`cannot read "${source}": ${(e as Error).message}`);
  }
  const run = ((t: number, I: Inputs) => {
    T = t;
    const v = Number(body(t, I, F));
    return Number.isFinite(v) ? v : 0;
  }) as Compiled;
  // a trial run: what cannot be computed is refused now, not at every update
  try {
    T = 0;
    body(0, () => 0, F);
  } catch (e) {
    throw new SyntaxError(`cannot compute "${source}": ${(e as Error).message}`);
  }
  run.source = source;
  run.inputs = [...inputs];
  return run;
}
