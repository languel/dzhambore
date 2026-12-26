// Build what a harness loads, as plain ES modules with nothing to install:
//   pnpm build:lib [--no-minify]
//   dist/dzhambore.js   the engine, the MIDI synth, every category's descriptions (the page)
//   dist/worklet.js     the models and the mixing desk (the audio thread)
//   dist/abc.js         ABC notation to MIDI and to a score
//   dist/roll.js        a piano roll of a MIDI file
//   dist/mapping.js     expressions that move controls, MIDI keyboards in
//   dist/instruments.json  every instrument, program and control, for tools that only read
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { SETS } from '../bundle/src/index.ts';
import { defaultMap, describeControls } from '@dzhambore/midi';
import { Catalog } from '@dzhambore/engine';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'dist');
const minify = !process.argv.includes('--no-minify');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

/** the notice that must travel with every build (LICENSE) */
const BANNER = '/*! dzhambore (c) 2026 languel · built on "instruments" (c) 2026 Stephen Wu, https://github.com/wustep/instruments · MIT, see LICENSE */';
const ABCJS = '/*! includes abcjs (c) Paul Rosen and Gregory Dyke, https://github.com/paulrosen/abcjs · MIT, see licenses/abcjs.txt */';

const entries: [file: string, entry: string, banner: string][] = [
  ['dzhambore.js', 'bundle/src/index.ts', BANNER],
  ['worklet.js', 'bundle/src/worklet.ts', BANNER],
  ['abc.js', 'modules/abc/src/index.ts', `${BANNER}\n${ABCJS}`],
  ['roll.js', 'modules/roll/src/index.ts', BANNER],
  ['mapping.js', 'modules/mapping/src/index.ts', BANNER],
];
for (const [file, entry, js] of entries)
  await build({ entryPoints: [join(ROOT, entry)], outfile: join(OUT, file), bundle: true, format: 'esm', target: 'es2020', minify, banner: { js }, legalComments: 'none', logLevel: 'warning' });
execFileSync('node', [join(ROOT, 'tools/check-worklet-syntax.mjs'), join(OUT, 'worklet.js')], { stdio: 'inherit' });

const catalog = new Catalog(SETS);
const describe = SETS.map((s) => ({ id: s.id, label: s.label, blurb: s.blurb, banks: s.banks, instruments: s.instruments.map(({ assets: _a, defaults: _d, ...def }) => def) }));
writeFileSync(join(OUT, 'instruments.json'), JSON.stringify({ sets: describe, controls: describeControls(catalog, defaultMap(catalog.instruments)) }, null, 1) + '\n');

mkdirSync(join(OUT, 'licenses'));
cpSync(join(ROOT, 'LICENSE'), join(OUT, 'LICENSE'));
cpSync(join(ROOT, 'instruments/voice/licenses/chimera-vocal-synth.txt'), join(OUT, 'licenses/chimera-vocal-synth.txt'));
cpSync(join(ROOT, 'node_modules/abcjs/LICENSE.md'), join(OUT, 'licenses/abcjs.txt'));

// the player page loads the same files a foreign harness would
const site = join(ROOT, 'harnesses/player/public/engine');
rmSync(site, { recursive: true, force: true });
cpSync(OUT, site, { recursive: true });
// and the starters are published beside it, to try and to copy
const starters = join(ROOT, 'harnesses/player/public/starters');
rmSync(starters, { recursive: true, force: true });
cpSync(join(ROOT, 'starters'), starters, { recursive: true });

const kb = (n: number) => `${(n / 1024).toFixed(0)} kB`.padStart(8);
for (const [file] of entries) {
  const b = readFileSync(join(OUT, file));
  console.log(`${file.padEnd(14)}${kb(b.length)}   gzip${kb(gzipSync(b, { level: 9 }).length)}`);
}
