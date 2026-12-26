// The smallest useful harness: a page around the synth. It holds no sound of its own, and what it does to the engine it
// does through the same calls any other harness has.
import { createScore, splitTunes, tuneFromAbc, tuneFromMidi, type Tune } from '@dzhambore/abc';
import { createRoll } from '@dzhambore/roll';
import { EXAMPLES, GROUPS } from '@dzhambore/abc/examples';
import { Catalog, type ControlSpec, createSynth, type InstrumentDef, parseSmf, RESERVED_CC, Router, SETS, toNormal, type Route, type Synth } from '@dzhambore/bundle';
import { connectMidi, Mappings } from '@dzhambore/mapping';
import { entriesOf, keyOf } from './find.ts';
import { createIndexPanel } from './index-panel.ts';
import { createMapPanel } from './map-panel.ts';
import { InstrumentMaps } from './maps.ts';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** the channel played by hand: not one a tune's first voices take */
const HAND = 15;
/** General MIDI's drums */
const DRUMS = 9;
const catalog = new Catalog(SETS);
const router = new Router(catalog);
const routes = router.list().filter((r) => r.kind !== 'none');
const defOf = (r: Route) => router.voice(r.voices[0]).instrument;
const lockOf = (r: Route) => r.id ?? r.program;
const setOf = (r: Route) => (r.voices[0] && catalog.setOf(router.voice(r.voices[0]).instrument.id)) || SETS[0];

let synth: Synth | null = null;
let starting: Promise<Synth> | null = null;
let tune: Tune | null = null;
let loaded: Tune | null = null;
/** what the hands play when no part of the tune is being cast */
let hands: Route = routes.find((r) => r.id === 'kaval') ?? routes[0];
/** what is on the page: the keys play it and the map is its own */
let chosen: Route = hands;
/** whose instrument the index chooses: the hands', or a voice of the tune by its channel */
let part = HAND;
const locks = new Map<number, Route>();
const maps = new Mappings();
/** each instrument's map, kept on this device */
const MAPS = 'dzhambore.maps';
const own = new InstrumentMaps(catalog, stored());
function stored(): unknown {
  try {
    return JSON.parse(localStorage.getItem(MAPS) ?? 'null');
  } catch {
    return null;
  }
}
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
      controlMap: own.controlMap(),
      sections: !matchMedia('(pointer: coarse) and (max-width: 900px)').matches,
      onStep: (step, detail) => detail && console.debug(step, detail),
    });
    s.output.connect(ctx.destination);
    await s.lockProgram(HAND, lockOf(chosen));
    maps.attach(s);
    s.onNote((n) => n.channel === HAND && key(n.note)?.classList.toggle('on', n.on));
    s.onControl((e) => e.channel === shownOn() && e.instrument === defOf(chosen).id && panel.moved(e.control, e.normal, e.cc));
    synth = s;
    sync();
    settle();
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

/** an instrument on the page: on the keys, in the index and with its map */
async function choose(r: Route): Promise<void> {
  chosen = r;
  hush();
  for (const b of $('singers').children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === r.id));
  index.mark(keyOf(r));
  drawChannels();
  const def = defOf(r);
  $('play-h').textContent = part === HAND ? r.name : `${r.name}, on the tune’s ${tune?.voices.find((v) => v.channel === part)?.name ?? 'part'} line`;
  $('about').textContent = def.blurb;
  // (two octaves are drawn: a compass narrower than that stands in the middle of them)
  base = r.strokes ? 60 : def.hi - def.lo < 24 ? Math.round((def.lo + def.hi) / 24 - 1) * 12 : Math.floor((Math.min(def.hi - 24, Math.max(def.lo, def.centre - 12)) + 6) / 12) * 12;
  drawKeys();
  $('model-box').hidden = (def.models?.length ?? 0) < 2;
  $('model').replaceChildren(...(def.models ?? []).map((m) => new Option(m.label, m.id)));
  panel.show(def);
  if (synth) {
    await synth.lockProgram(HAND, lockOf(r));
    sync();
    settle();
  }
}
/** choose for the hands, whatever part was being cast */
function toHands(r: Route): Promise<void> {
  part = HAND;
  hands = r;
  return choose(r);
}

// ---------------------------------------------------------------- the maps: an instrument has one, wherever it plays
/** where the sliders were left by hand, 0…1, by instrument and control */
const dials = new Map<string, Map<string, number>>();
/** the channels that play something now, with what leads each */
function playing(): [channel: number, def: InstrumentDef][] {
  const used = new Set([HAND, ...(loaded?.voices ?? []).map((v) => v.channel)]);
  return (synth?.channels ?? []).flatMap((c, ch): [number, InstrumentDef][] => (ch !== DRUMS && used.has(ch) && c.voices.length ? [[ch, router.voice(c.voices[0]).instrument]] : []));
}
const channelsOf = (def: InstrumentDef) => playing().filter(([, d]) => d === def).map(([ch]) => ch);
/** the channel the sliders show: the part being cast once it plays, else the hands' */
const shownOn = () => (channelsOf(defOf(chosen)).includes(part) ? part : HAND);

let wired = '';
let had = new Set<string>();
/** the sliders and the expressions of each instrument onto the channels that play it, when either has changed */
function sync(changed = false): void {
  if (!synth) return;
  const now = playing(), keys = now.map(([ch, d]) => `${ch}:${d.id}`), key = keys.join();
  const moved = key !== wired;
  if (!moved && !changed) return;
  wired = key;
  now.forEach(([ch, d], i) => {
    if (!had.has(keys[i])) dials.get(d.id)?.forEach((x, control) => synth!.setNormalized(ch, control, x));
  });
  had = new Set(keys);
  const want = new Map<string, Parameters<Mappings['map']>[0]>(now.flatMap(([ch, d]) => Object.entries(own.following(d.id)).map(([control, f]) => [`${ch}:${d.id}:${control}`, { channel: ch, control, ...f }] as const)));
  const there = new Map(maps.list().map((m) => [m.id, m]));
  for (const id of there.keys()) if (!want.has(id)) maps.unmap(id);
  for (const [id, m] of want) {
    const t = there.get(id);
    if (!t || t.expr !== m.expr || t.smooth !== m.smooth || String(t.range) !== String(m.range)) maps.map({ id, ...m });
  }
  if (moved) maps.refresh();
}
own.onChange(() => {
  try {
    localStorage.setItem(MAPS, JSON.stringify(own.saved()));
  } catch {
    // (no room, or none allowed: the page keeps it while it is open)
  }
  synth?.setControlMap(own.controlMap(), { replace: true });
  sync(true);
});

/** where a control stands: where it was put, else where the model has it, which it says once it is made */
function standing(def: InstrumentDef, c: ControlSpec): number | null {
  const ch = channelsOf(def).includes(part) ? part : HAND;
  const engine = synth?.enginesOf(ch).find((e) => e.engine.def === def)?.engine;
  const put = channelsOf(def).includes(ch) ? synth!.get(ch, c.id) : null;
  if (put !== null) return toNormal(c, put);
  const dial = dials.get(def.id)?.get(c.id);
  if (dial !== undefined) return dial;
  const params: Record<string, unknown> = { ...def.defaults?.(router.voice(chosen.voices[0]).preset), ...engine?.params };
  const v = params[c.param ?? c.id];
  const at = typeof v === 'number' ? v : c.curve === 'bipolar' ? (c.center ?? 0) : c.kind === 'native' ? c.min : null;
  return at === null ? null : toNormal(c, at);
}
/** the sliders to where the model has them, again when it has been made: its parameters may still be on their way */
function settle(): void {
  const def = defOf(chosen);
  panel.settle();
  synth?.enginesOf(shownOn()).find((e) => e.engine.def === def)?.engine.ready.then(() => defOf(chosen) === def && panel.settle(), () => {});
}

/** what the next controller that moves is for */
let learner: ((cc: number) => boolean) | null = null;
let midi: Promise<string[]> | null = null;
/** the MIDI keyboards, asked for once: notes to the hands, knobs to every part the instrument on the page plays */
function midiIn(): Promise<string[]> {
  midi ??= (async () => {
    const s = await start();
    const { inputs } = await connectMidi(
      (d) => {
        const cc = (d[0] & 0xf0) === 0xb0 ? d[1] : null;
        if (cc === null || RESERVED_CC.has(cc)) {
          if (cc !== null && learner) say(`CC ${cc} keeps its MIDI meaning. Turn another knob.`);
          return s.send(d);
        }
        if (learner?.(cc)) learner = null;
        for (const ch of new Set([HAND, ...channelsOf(defOf(chosen))])) s.send([0xb0 | ch, cc, d[2]]);
      },
      { channel: HAND, mappings: maps },
    );
    $<HTMLButtonElement>('midi').disabled = true;
    say(inputs.length ? `MIDI in: ${inputs.join(', ')}` : 'No MIDI keyboard found yet. Plug one in and it will be heard.');
    return inputs;
  })();
  midi.catch(() => (midi = null));
  return midi;
}
const panel = createMapPanel($('map'), {
  maps: own,
  standing,
  say,
  set(def, c, x) {
    const of = dials.get(def.id) ?? new Map<string, number>();
    dials.set(def.id, of.set(c.id, x));
    start().then((s) => channelsOf(def).forEach((ch) => s.setNormalized(ch, c.id, x)), failed);
  },
  async learn(heard) {
    await midiIn();
    learner = heard;
    return () => {
      if (learner === heard) learner = null;
    };
  },
});
// (the pointer, for an expression to follow: y is 1 at the top)
for (const t of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel'] as const)
  addEventListener(t, (e) => {
    maps.input('pointer.x', e.clientX / innerWidth);
    maps.input('pointer.y', 1 - e.clientY / innerHeight);
    maps.input('pointer.down', e.buttons ? 1 : 0);
  }, { passive: true });
// (a tune may change a channel's instrument as it plays)
setInterval(sync, 250);
(function live(): void {
  panel.frame();
  requestAnimationFrame(live);
})();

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
  await toHands(r);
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

const index = createIndexPanel(entriesOf(catalog, router), ({ route }) => {
  if (part === HAND) return void toHands(route).catch(failed);
  locks.set(part, route);
  choose(route).then(replay).catch(failed);
});
$('model').addEventListener('change', () => {
  const id = router.voice(chosen.voices[0]).instrument.id, model = $<HTMLSelectElement>('model').value;
  start().then((s) => s.setModel(id, model)).catch(failed);
});
$('midi').addEventListener('click', () => midiIn().catch(failed));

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
  written = writtenIn(t);
  // (the part that was being cast is gone with its tune)
  if (part !== HAND) toHands(hands).catch(failed);
  else drawChannels();
}
/** what each channel's program is when its first note comes, by the file alone */
let written = new Map<number, Route>();
function writtenIn(t: Tune): Map<number, Route> {
  const out = new Map<number, Route>(), bank = new Map<number, number>(), program = new Map<number, number>();
  for (const { data } of parseSmf(t.midi).events) {
    const st = data[0] & 0xf0, ch = data[0] & 15;
    if (st === 0xb0 && data[1] === 0) bank.set(ch, data[2]!);
    else if (st === 0xc0) program.set(ch, data[1]);
    else if (st === 0x90 && !out.has(ch)) {
      const b = bank.get(ch) ?? 0, p = program.get(ch) ?? 0;
      out.set(ch, (b ? router.program(b, p) : null) ?? router.byName(t.voices.find((v) => v.channel === ch)?.name) ?? router.plain(p));
    }
  }
  return out;
}
/** who plays: the hands, and each voice of the tune. The one pressed is the one the index chooses for */
function drawChannels(): void {
  const button = (ch: number, name: string, r: Route | undefined) => {
    const b = document.createElement('button'), what = document.createElement('small');
    b.className = 'part';
    b.dataset.channel = String(ch);
    b.setAttribute('aria-pressed', String(ch === part));
    what.textContent = ch === DRUMS ? 'Drum kit' : (r?.name ?? 'Nothing');
    b.append(name, what);
    b.disabled = ch === DRUMS || !r?.voices.length;
    b.addEventListener('click', () => {
      part = ch;
      choose(r!).catch(failed);
    });
    return b;
  };
  const nodes = [button(HAND, 'Your hands', hands), ...(tune?.voices ?? []).filter((v) => v.channel !== HAND).map((v) => button(v.channel, v.name, locks.get(v.channel) ?? written.get(v.channel)))];
  if (locks.has(part)) {
    const back = Object.assign(document.createElement('button'), { textContent: 'As the tune says' });
    back.addEventListener('click', () => {
      locks.delete(part);
      choose(written.get(part)!).then(replay).catch(failed);
    });
    nodes.push(back);
  }
  $('channels').replaceChildren(...nodes);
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
    loaded = t;
    sync();
    settle();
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
