// One instrument, one phrase, to a WAV file, with no browser:
//   pnpm render kaval out.wav [--notes 62,66,69] [--model NAME] [--velocity 90] [--rate 48000] [--param breath=0.7]…
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { type Asset, Catalog, modelsOf, renderInstrument, type TimedEvent } from '@dzhambore/engine';
import { encodeWav } from '@dzhambore/engine/analysis';
import { SETS } from '@dzhambore/bundle';
import '../test/setup.ts';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { notes: { type: 'string' }, model: { type: 'string' }, preset: { type: 'string' }, velocity: { type: 'string', default: '90' }, rate: { type: 'string', default: '48000' }, param: { type: 'string', multiple: true, default: [] } },
});
const catalog = new Catalog(SETS);
const [id, file] = positionals;
if (!id || !file) {
  console.log(`usage: pnpm render INSTRUMENT FILE.wav [options]\n${SETS.map((s) => `${s.label}: ${s.instruments.map((d) => `${d.id}${modelsOf(d.id).length > 1 ? ` (${modelsOf(d.id).join(', ')})` : ''}`).join(', ')}`).join('\n')}`);
  process.exit(1);
}
const def = catalog.get(id);
const sampleRate = +values.rate;
const params = Object.fromEntries(values.param.map((p) => p.split('=')).map(([k, v]) => [k, Number.isNaN(+v) ? v : +v]));
const notes = values.notes?.split(',').map(Number) ?? [0, 4, 7, 12, 7].map((d) => Math.min(def.hi, def.centre + d));
const events: TimedEvent[] = notes.flatMap((midi, i) => [
  { time: 0.05 + i * 0.6, event: { type: 'noteOn', midi, velocity: +values.velocity } },
  { time: 0.05 + i * 0.6 + 0.57, event: { type: 'noteOff', midi } },
]);
const made: Asset[] = (await def.assets?.({ sampleRate, model: values.model, preset: values.preset, params, has: () => false })) ?? [];
const r = renderInstrument({ instrument: id, model: values.model, preset: values.preset, sampleRate, params, events, duration: notes.length * 0.6 + 1.5, assets: new Map(made.map((a) => [a.key, a])) });
mkdirSync(dirname(resolve(file)), { recursive: true });
writeFileSync(file, encodeWav({ channels: [r.left, r.right], sampleRate }));
const seconds = r.left.length / sampleRate;
console.log(`${file}: ${def.label}, ${seconds.toFixed(1)} s, ${(seconds / (r.cpuMs / 1000)).toFixed(0)}× real time`);
