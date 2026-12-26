// The smallest useful harness: a page around the synth. It holds no sound of its own, and what it does to the engine it
// does through the same calls any other harness has.
import { createScore, splitTunes, tuneFromAbc, tuneFromMidi, type Tune } from '@dzhambore/abc';
import { createRoll } from '@dzhambore/roll';
import { EXAMPLES, GROUPS } from '@dzhambore/abc/examples';
import { Catalog, createSynth, fromNormal, Router, SETS, toNormal, type Route, type Synth } from '@dzhambore/bundle';
import { connectMidi, Mappings } from '@dzhambore/mapping';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** the channel played by hand: not one a tune's first voices take */
const HAND = 15;
const catalog = new Catalog(SETS);
const router = new Router(catalog);
const routes = router.list().filter((r) => r.kind !== 'none');
const keyOf = (r: Route) => `${r.bank}:${r.program}`;
const lockOf = (r: Route) => r.id ?? r.program;
const setOf = (r: Route) => (r.voices[0] && catalog.setOf(router.voice(r.voices[0]).instrument.id)) || SETS[0];

let synth: Synth | null = null;
let starting: Promise<Synth> | null = null;
let tune: Tune | null = null;
let loaded: Tune | null = null;
let chosen: Route = routes.find((r) => r.id === 'kaval') ?? routes[0];
const locks = new Map<number, Route>();
const maps = new Mappings();
const say = (s: string) => ($('status').textContent = s);
const failed = (e: unknown) => say(e instanceof Error ? e.message : String(e));

// ---------------------------------------------------------------- the engine, on the first gesture
async function start(): Promise<Synth> {
  starting ??= (async () => {
    say('Loading the instruments…');
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    void ctx.resume();
    const s = await createSynth(ctx, {
      worklet: new URL(`${import.meta.env.BASE_URL}engine/worklet.js`, location.href),
      room: +$<HTMLInputElement>('room').value / 100,
      sections: !matchMedia('(pointer: coarse) and (max-width: 900px)').matches,
      onStep: (step, detail) => detail && console.debug(step, detail),
    });
    s.output.connect(ctx.destination);
    await s.lockProgram(HAND, lockOf(chosen));
    maps.attach(s);
    s.onNote((n) => n.channel === HAND && key(n.note)?.classList.toggle('on', n.on));
    synth = s;
    drawControls();
    (window as unknown as { synth: Synth }).synth = s; // for a console, and for the browser check
    say('');
    return s;
  })();
  starting.catch((e) => {
    starting = null;
    failed(e);
  });
  const s = await starting;
  if (s.context.state === 'suspended') await (s.context as AudioContext).resume();
  return s;
}

// ---------------------------------------------------------------- one instrument, by hand
let base = 60;
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const LETTERS = 'awsedftgyhujk';
const down = new Map<string, number>();
const key = (note: number) => $('keys').querySelector<HTMLElement>(`[data-note="${note}"]`);

function drawKeys(): void {
  const strokes = chosen.strokes;
  $('keys').replaceChildren(
    ...Array.from({ length: 25 }, (_, i) => {
      const note = base + i, b = document.createElement('button');
      b.className = `key${NATURAL.includes(note % 12) ? '' : ' black'}`;
      b.dataset.note = String(note);
      b.tabIndex = -1;
      b.title = strokes?.find((s) => s.written === note)?.name ?? '';
      b.setAttribute('aria-label', `Note ${note}`);
      return b;
    }),
  );
}
async function press(id: string, note: number, velocity = 92): Promise<void> {
  if (down.has(id)) return;
  hush();
  down.set(id, note);
  const s = await start();
  if (down.get(id) === note) s.noteOn(HAND, note, velocity);
}
function lift(id: string): void {
  const note = down.get(id);
  if (note === undefined) return;
  down.delete(id);
  synth?.noteOff(HAND, note);
}
const noteAt = (e: PointerEvent) => Number((document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset?.note ?? NaN);
$('keys').addEventListener('pointerdown', (e) => {
  const n = noteAt(e);
  if (Number.isNaN(n)) return;
  $('keys').setPointerCapture(e.pointerId);
  press(`p${e.pointerId}`, n).catch(failed);
});
$('keys').addEventListener('pointermove', (e) => {
  const id = `p${e.pointerId}`, n = noteAt(e);
  if (!down.has(id) || Number.isNaN(n) || down.get(id) === n) return;
  const old = down.get(id)!;
  down.delete(id);
  // the next note before the last one's end: a legato
  press(id, n).then(() => synth?.noteOff(HAND, old), failed);
});
for (const t of ['pointerup', 'pointercancel'] as const) $('keys').addEventListener(t, (e) => lift(`p${e.pointerId}`));
const typing = (e: KeyboardEvent) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) || e.ctrlKey || e.metaKey || e.altKey;
addEventListener('keydown', (e) => {
  if (typing(e) || e.repeat) return;
  const k = e.key.toLowerCase(), i = LETTERS.indexOf(k);
  if (k === 'z' || k === 'x') {
    base = Math.min(96, Math.max(12, base + (k === 'z' ? -12 : 12)));
    drawKeys();
  } else if (i >= 0) press(k, base + i).catch(failed);
});
addEventListener('keyup', (e) => lift(e.key.toLowerCase()));
addEventListener('blur', () => [...down.keys()].forEach(lift));

const programOption = (r: Route) => new Option(r.kind === 'model' ? r.name : `${r.name} (${r.kind === 'near' ? 'close' : 'stand-in'})`, keyOf(r));
function drawPrograms(): void {
  const set = $<HTMLSelectElement>('set').value;
  $('program').replaceChildren(...routes.filter((r) => setOf(r).id === set).map(programOption));
}
async function choose(r: Route): Promise<void> {
  chosen = r;
  hush();
  for (const b of $('singers').children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === r.id));
  $<HTMLSelectElement>('set').value = setOf(r).id;
  drawPrograms();
  $<HTMLSelectElement>('program').value = keyOf(r);
  const def = router.voice(r.voices[0]).instrument;
  $('about').textContent = def.blurb;
  // (two octaves are drawn: a compass narrower than that stands in the middle of them)
  base = r.strokes ? 60 : def.hi - def.lo < 24 ? Math.round((def.lo + def.hi) / 24 - 1) * 12 : Math.floor((Math.min(def.hi - 24, Math.max(def.lo, def.centre - 12)) + 6) / 12) * 12;
  drawKeys();
  $('model-box').hidden = (def.models?.length ?? 0) < 2;
  $('model').replaceChildren(...(def.models ?? []).map((m) => new Option(m.label, m.id)));
  drawControls();
  if (synth) {
    await synth.lockProgram(HAND, lockOf(r));
    maps.refresh();
    drawControls();
  }
}
/** the sliders of what is chosen. They stand where the model has them, which it says once it is made */
function drawControls(wait = true): void {
  const def = router.voice(chosen.voices[0]).instrument;
  const own = synth?.enginesOf(HAND).find((e) => e.engine.def === def)?.engine;
  const now: Record<string, unknown> = { ...def.defaults?.(router.voice(chosen.voices[0]).preset), ...own?.params };
  $('controls').replaceChildren(
    ...def.controls.filter((c) => c.live).map((c) => {
      const row = document.createElement('label'), slider = document.createElement('input'), out = document.createElement('output'), name = document.createElement('span');
      row.className = 'control';
      row.title = c.unit ? `${c.doc} (${c.unit})` : c.doc;
      name.textContent = c.label;
      slider.type = 'range';
      slider.max = '1000';
      const show = (v: number) => (out.textContent = Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2));
      const param = now[c.param ?? c.id];
      const at = synth?.get(HAND, c.id) ?? (typeof param === 'number' ? param : c.curve === 'bipolar' ? (c.center ?? 0) : c.kind === 'native' ? c.min : null);
      slider.value = at === null ? '0' : String(toNormal(c, at) * 1000);
      if (at === null) out.textContent = '–';
      else show(at);
      slider.addEventListener('input', () => {
        show(fromNormal(c, +slider.value / 1000));
        start().then((s) => s.setNormalized(HAND, c.id, +slider.value / 1000), failed);
      });
      row.append(name, slider, out);
      return row;
    }),
  );
  // (made a moment ago: its parameters may still be on their way)
  if (wait && own) own.ready.then(() => drawControls(false), () => {});
}

// ---------------------------------------------------------------- the category at the top of the page
const featured = SETS.find((s) => s.id === 'throat')!;
/** rendered from the models in this repository, with their controls moving (harnesses/player/public/heard) */
const HEARD: [file: string, title: string][] = [
  ['balkan-harmony', 'Balkan harmony: three women and a man, in close seconds over a drone'],
  ['throat-singing', 'Throat singing: the voice drops an octave, then a melody of overtones'],
  ['rusalka', 'Rusalka: two of them, over the water'],
  ['kikimora', 'Kikimora: muttering behind the stove'],
  ['leshy', 'Leshy: low in the forest'],
  ['one-note-many-bodies', 'One note, many bodies: vowel, muscles, size, neck, then the false folds'],
];
let singing: { note: number; timers: number[] } | null = null;
/** end the phrase a card began */
function hush(): void {
  if (!singing) return;
  singing.timers.forEach(clearTimeout);
  synth?.noteOff(HAND, singing.note);
  singing = null;
}
/** choose a voice and let it sing a short phrase, one note tied to the next */
async function sing(r: Route): Promise<void> {
  await choose(r);
  const s = await start();
  if (chosen !== r) return;
  hush();
  quiet();
  const { centre, hi } = router.voice(r.voices[0]).instrument;
  const now: { note: number; timers: number[] } = (singing = { note: centre, timers: [] });
  s.noteOn(HAND, centre, 92);
  [Math.min(hi, centre + 3), Math.min(hi, centre + 2), centre].forEach((note, i) =>
    now.timers.push(
      window.setTimeout(() => {
        const old = now.note;
        now.note = note;
        s.noteOn(HAND, note, 92);
        s.noteOff(HAND, old);
      }, 1100 + i * 700),
    ),
  );
  now.timers.push(window.setTimeout(hush, 4600));
}
/** stop the recordings, but for one */
const quiet = (but?: EventTarget | null) => $('heard').querySelectorAll('audio').forEach((a) => a !== but && a.pause());
$('feature-h').textContent = 'Throats and creatures';
$('feature-about').textContent = `${featured.blurb} Press one to hear it, then play it on the keys and move its controls below.`;
$('singers').replaceChildren(
  ...routes.filter((r) => setOf(r) === featured).map((r) => {
    const b = document.createElement('button'), name = document.createElement('strong'), about = document.createElement('span');
    b.className = 'singer';
    b.dataset.id = String(r.id);
    name.textContent = r.name;
    about.textContent = router.voice(r.voices[0]).instrument.blurb;
    b.append(name, about);
    b.addEventListener('click', () => sing(r).catch(failed));
    return b;
  }),
);
$('heard').replaceChildren(
  ...HEARD.map(([file, title]) => {
    const f = document.createElement('figure'), c = document.createElement('figcaption'), a = document.createElement('audio');
    c.textContent = title;
    a.controls = true;
    a.preload = 'none';
    a.src = `${import.meta.env.BASE_URL}heard/${file}.mp3`;
    a.setAttribute('aria-label', title);
    a.addEventListener('play', () => {
      hush();
      synth?.pause();
      quiet(a);
    });
    f.append(c, a);
    return f;
  }),
);

$('set').replaceChildren(...SETS.map((s) => new Option(s.label, s.id)));
$('set').addEventListener('change', () => choose(routes.find((r) => setOf(r).id === $<HTMLSelectElement>('set').value)!).catch(failed));
$('program').addEventListener('change', () => choose(routes.find((r) => keyOf(r) === $<HTMLSelectElement>('program').value)!).catch(failed));
$('model').addEventListener('change', () => {
  const id = router.voice(chosen.voices[0]).instrument.id, model = $<HTMLSelectElement>('model').value;
  start().then((s) => s.setModel(id, model)).catch(failed);
});
$('midi').addEventListener('click', async () => {
  try {
    const s = await start();
    const { inputs } = await connectMidi((d) => s.send(d), { channel: HAND, mappings: maps });
    $<HTMLButtonElement>('midi').disabled = true;
    say(inputs.length ? `MIDI in: ${inputs.join(', ')}` : 'No MIDI keyboard found yet. Plug one in and it will be heard.');
  } catch (e) {
    failed(e);
  }
});

// ---------------------------------------------------------------- a tune
const score = createScore($('score'), { onClickNote: ({ seconds }) => seconds !== null && seek(seconds).catch(failed) });
const roll = createRoll($('roll'), { onSeek: (seconds) => seek(seconds).catch(failed) });
/** the one that is seen: both take the time the same way */
const view = () => (seen === 'score' ? score : roll);
let seen: 'score' | 'roll' = 'score';
let wanted: 'score' | 'roll' = remembered() === 'roll' ? 'roll' : 'score';
// (a page inside another may be kept from its storage)
function remembered(): string | null {
  try {
    return localStorage.getItem('view');
  } catch {
    return null;
  }
}

/** the score or the roll, as was chosen: a MIDI file has no score */
function show(): void {
  seen = tune?.abc ? wanted : 'roll';
  $('score-box').hidden = seen !== 'score';
  $('roll').hidden = seen !== 'roll';
  $<HTMLButtonElement>('view-score').disabled = !tune?.abc;
  for (const v of ['score', 'roll']) $(`view-${v}`).setAttribute('aria-pressed', String(seen === v));
  // (a score is measured as it is drawn, so it is drawn when it is seen)
  if (seen === 'score' && !$('score').firstChild) score.render(tune!.abc);
  if (synth && loaded === tune && synth.position > 0) view().at(synth.position);
}
for (const v of ['score', 'roll'] as const)
  $(`view-${v}`).addEventListener('click', () => {
    wanted = v;
    try {
      localStorage.setItem('view', v);
    } catch {}
    show();
  });

function setTune(t: Tune): void {
  tune = t;
  locks.clear();
  score.clear();
  $('score').replaceChildren();
  roll.render(t.midi);
  show();
  $<HTMLTextAreaElement>('abc').value = t.abc;
  $('warnings').replaceChildren(...t.warnings.map((w) => Object.assign(document.createElement('li'), { textContent: w })));
  drawChannels();
}
function drawChannels(): void {
  $('channels').replaceChildren(
    ...tune!.voices.map((v) => {
      const row = document.createElement('label'), select = document.createElement('select'), name = document.createElement('span');
      row.className = 'channel';
      name.textContent = v.name;
      select.append(new Option('As the tune says', ''));
      for (const s of SETS) {
        const group = document.createElement('optgroup');
        group.label = s.label;
        group.append(...routes.filter((r) => setOf(r) === s).map(programOption));
        select.append(group);
      }
      select.disabled = v.channel === 9;
      select.addEventListener('change', () => {
        const r = routes.find((x) => keyOf(x) === select.value);
        if (r) locks.set(v.channel, r);
        else locks.delete(v.channel);
        replay().catch(failed);
      });
      row.append(name, select);
      return row;
    }),
  );
}
/** the tune into the synth, if it is not there already */
async function ready(): Promise<Synth> {
  const s = await start();
  if (loaded !== tune && tune) {
    say('Tuning up…');
    const t = tune;
    for (let ch = 0; ch < HAND; ch++) {
      const r = locks.get(ch);
      await s.lockProgram(ch, r ? lockOf(r) : null);
      s.name(ch, t.voices.find((v) => v.channel === ch)?.name ?? null);
    }
    // (a tune's voices are fewer than sixteen: the hand keeps its channel)
    await s.load(t.midi);
    await s.lockProgram(HAND, lockOf(chosen));
    maps.refresh();
    drawControls();
    loaded = t;
    say('');
  }
  return s;
}
/** play on from where it was, after a change of who plays */
async function replay(): Promise<void> {
  if (!synth) return;
  const was = synth.playing, at = synth.position;
  synth.stop();
  loaded = null;
  if (was) (await ready()).play(at);
}
async function seek(seconds: number): Promise<void> {
  const s = await ready();
  s.pause();
  s.play(seconds);
}
$('play').addEventListener('click', async () => {
  try {
    if (synth?.playing) synth.pause();
    else {
      quiet();
      (await ready()).play();
    }
  } catch (e) {
    failed(e);
  }
});
$('stop').addEventListener('click', () => {
  synth?.stop();
  score.clear();
  roll.clear();
});
$('seek').addEventListener('change', () => seek((+$<HTMLInputElement>('seek').value / 1000) * (synth?.duration ?? 0)).catch(failed));
$('room').addEventListener('input', () => synth?.setRoom(+$<HTMLInputElement>('room').value / 100));

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function frame(): void {
  if (synth) {
    const { playing, position, duration } = synth;
    $('play').textContent = playing ? 'Pause' : 'Play';
    $('time').textContent = `${clock(position)} / ${clock(duration)}`;
    if (playing) {
      if (!$('seek').matches(':active')) $<HTMLInputElement>('seek').value = String((1000 * position) / (duration || 1));
      view().at(position);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

const examples = $<HTMLSelectElement>('examples');
for (const g of GROUPS) {
  const group = document.createElement('optgroup');
  group.label = g;
  group.append(...EXAMPLES.filter((e) => e.group === g).map((e) => new Option(e.title, e.id)));
  if (group.children.length) examples.append(group);
}
function example(id: string): void {
  const e = EXAMPLES.find((x) => x.id === id)!;
  synth?.stop();
  setTune(tuneFromAbc(e.abc));
  $('credit').textContent = e.credit;
}
examples.addEventListener('change', () => example(examples.value));
let typed = 0;
$('abc').addEventListener('input', () => {
  clearTimeout(typed);
  typed = window.setTimeout(() => {
    const text = $<HTMLTextAreaElement>('abc').value;
    try {
      synth?.stop();
      const at = $<HTMLTextAreaElement>('abc').selectionStart;
      setTune(tuneFromAbc(text));
      $<HTMLTextAreaElement>('abc').setSelectionRange(at, at);
    } catch (e) {
      failed(e);
    }
  }, 500);
});
$('file').addEventListener('change', async () => {
  const f = $<HTMLInputElement>('file').files?.[0];
  if (!f) return;
  try {
    synth?.stop();
    if (/\.midi?$/i.test(f.name)) setTune(tuneFromMidi(await f.arrayBuffer(), f.name));
    else setTune(tuneFromAbc(splitTunes(await f.text())[0] ?? ''));
    $('credit').textContent = f.name;
  } catch (e) {
    failed(e);
  }
});
$('save-midi').addEventListener('click', () => {
  if (!tune) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([tune.midi as Uint8Array<ArrayBuffer>], { type: 'audio/midi' }));
  a.download = `${tune.title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.mid`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

choose(chosen).catch(failed);
examples.value = 'ruchenitsa-study';
example(examples.value);
