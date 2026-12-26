// A MIDI synthesizer over the instruments of whatever categories it is given: sixteen channels, banks and programs,
// drum kits, the controllers a MIDI file uses, and the models' own controls. It takes MIDI messages as they come (Web
// MIDI, a sequencer, a game) or plays a Standard MIDI File.
//
//   const synth = await createSynth(ctx, { worklet: '/engine/worklet.js', sets: [symphonic, balkan, voice] });
//   synth.output.connect(ctx.destination);
//   synth.send([0xc0, 40]);                 // channel 1: violin
//   synth.send([0x90, 67, 96]);             // G4
//   midiInput.onmidimessage = (e) => synth.send(e.data);
//   await synth.load(await (await fetch('song.mid')).arrayBuffer()); synth.play();
//
// `send(bytes, time)` is all a harness needs. A wind or brass instrument plays one note: a channel's chord on one is
// played by more players of it, a string chord by players two notes each, as a section would.

import { Catalog, CC_DRONE, createInstrument, fromNormal, fromRelative, loadWorklet, toNormal, type ControlSpec, type Instrument, type InstrumentDef, type InstrumentOptions, type InstrumentSet, type Kind, type Relative } from '@dzhambore/engine';
import { Desk, SCENES, type Amounts, type Meters, type Saved, type Scene, type StudioPatch, type StudioState } from '@dzhambore/studio';
import { bindingOf, ccNormal, ccsOf, defaultMap, describeControls, mergeMaps, RESERVED_CC, resolve, type ControlMap } from './map.ts';
import { Router, strokeOf, within, type Hit, type Route } from './router.ts';
import { asOne, type Side } from './section.ts';
import { parseSmf, type Smf } from './smf.ts';

/** how far ahead a file's messages are sent, and how often (s, ms) */
const AHEAD = 0.2;
const TICK_MS = 25;
const DRUMS = 9;
/** where a drum's or a drone's players are kept beside a program's presets */
const PLAIN = '';
const DRONE = 'drone';

export interface EngineRequest extends InstrumentOptions {
  channel: number;
  side?: Side;
}

export interface SynthOptions {
  /** the audio thread's script: the host, the cores of the sets and the desk */
  worklet: string | URL;
  /** the categories it plays */
  sets: readonly InstrumentSet[];
  /** instruments on another model than their default, by id */
  models?: Readonly<Record<string, string>>;
  /** the hall: 0 dry … 1 a large room (default 0.32) */
  room?: number;
  /** the level into the limiter, without the desk (default 0.4) */
  gain?: number;
  /** most players at once, every channel together; past it a note takes the oldest note's player (default 40) */
  maxEngines?: number;
  onStep?: (step: string, detail?: unknown) => void;
  /** CC bindings laid over the default map (map.ts), or in its place */
  controlMap?: ControlMap;
  replaceControlMap?: boolean;
  /** every channel on a mixing desk (default); false: each instrument in a small room of its own */
  studio?: boolean;
  /** the second and third players of a section (default true; a phone may want one of each) */
  sections?: boolean;
  /** a desk made another way than an AudioWorkletNode (an offline render): given each change to it */
  makeStudio?: (send: (cb: (p: StudioPatch) => void) => void) => void;
  /** an instrument made another way than an AudioWorkletNode */
  makeEngine?: (ctx: BaseAudioContext, def: InstrumentDef, o: EngineRequest) => Promise<Instrument>;
}

export interface StudioControl {
  readonly state: StudioState;
  readonly scenes: readonly Scene[];
  readonly scene: string;
  /** move the whole desk to a scene; faders, pans and mutes stay */
  setScene(id: string): void;
  /** turn anything on it: { strips: { 0: { hall: 0.8 } }, cloud: { freeze: true } } */
  set(patch: StudioPatch): void;
  /** how much every channel sends to the hall, the cloud and the echo: 0 none … 1 as voiced … 2 */
  setAmounts(a: Partial<Amounts>): void;
  readonly amounts: Amounts;
  /** how loud the second and third players are: 0 none … 1 as voiced … 2 */
  setPlayers(x: number): void;
  readonly players: number;
  /** about 24 times a second: each strip's peak, the loudness, what the limiter takes */
  onMeters(cb: (m: Meters) => void): () => void;
  save(): Saved;
  restore(s: Partial<Saved>): void;
}

/** a control moved, by a CC, a call or a modulation */
export interface ControlEvent {
  channel: number;
  instrument: string;
  control: string;
  value: number;
  /** 0…1 through the control's curve */
  normal: number;
  cc?: number;
  time: number;
}

/** a source of values for a control: given the audio clock's time and the time since it began (s), 0…1 (or, with
 *  `units`, a value in the control's units); undefined or null leaves the control where it is */
export type Modulator = (time: number, elapsed: number) => number | null | undefined;

export interface SynthNote {
  channel: number;
  /** the note as sent */
  note: number;
  /** what plays it, and the pitch it plays */
  voice: string;
  midi: number;
  velocity: number;
  on: boolean;
  time: number;
}

export interface ChannelInfo {
  bank: number;
  program: number;
  /** the program's id, for lockProgram ('kaval'); null for one with only a number */
  id: string | null;
  name: string;
  kind: Kind;
  voices: readonly string[];
  /** the players the channel has made */
  players: number;
}

export interface Synth {
  readonly context: BaseAudioContext;
  readonly catalog: Catalog;
  /** every program that is loaded */
  readonly programs: readonly Route[];
  /** connect this to your graph (stereo) */
  readonly output: AudioNode;
  /** a MIDI message (status byte with its channel, then data), at `time` on the audio clock (default now) */
  send(data: ArrayLike<number>, time?: number): void;
  noteOn(channel: number, note: number, velocity?: number, time?: number): void;
  noteOff(channel: number, note: number, time?: number): void;
  programChange(channel: number, program: number, time?: number): void;
  controlChange(channel: number, cc: number, value: number, time?: number): void;
  /** 14-bit, 8192 the centre */
  pitchBend(channel: number, value: number, time?: number): void;
  /** keep a channel on a program, by number or id, whatever the file says (null: the file's again). Its players are
   *  made at once: await it before the first note */
  lockProgram(channel: number, program: number | string | null): Promise<void>;
  /** make the players a channel will need ahead of its notes */
  prepare(channel: number, program: number | string, players?: number): Promise<void>;
  /** route a channel by the name of the line it plays; null: the file's own track names again */
  name(channel: number, name: string | null): void;
  /** a channel's drone: its tonic; false: none; null (the default): the file's last note, or the first one played */
  drone(channel: number, tonic: number | false | null): void;
  /** play an instrument by another of its models from now on (null: its default). Its players are made again */
  setModel(instrument: string, model: string | null): Promise<void>;
  /** add a category while running; `worklet`: the module that registers its cores, if the synth's does not */
  use(set: InstrumentSet, worklet?: string | URL): Promise<void>;
  readonly channels: readonly ChannelInfo[];
  setRoom(room: number): void;
  /** the mixing desk (null with `studio: false`) */
  readonly studio: StudioControl | null;
  /** a Standard MIDI File: parsed, and every player it needs made */
  load(file: ArrayBuffer | Uint8Array): Promise<Smf>;
  play(from?: number): void;
  pause(): void;
  stop(): void;
  readonly position: number;
  readonly playing: boolean;
  readonly duration: number;
  onNote(cb: (e: SynthNote) => void): () => void;
  /** every channel back to its defaults, every note let go */
  reset(time?: number): void;
  panic(): void;
  dispose(): void;
  /** the instruments made so far: params, stats, visual frames */
  readonly engines: readonly Instrument[];
  /** a channel's instruments, by what each plays */
  enginesOf(channel: number): { voice: string; engine: Instrument }[];

  // ---- the models' controls
  /** the controls of what a channel plays, or of an instrument by id */
  controls(of: number | string): (Omit<ControlSpec, 'cc'> & { instrument: string; value: number | null; cc: number[] })[];
  /** a control on a channel, in its own units, on every instrument of the channel that has it */
  set(channel: number, control: string, value: number, time?: number): void;
  /** the same, 0…1 through each instrument's curve */
  setNormalized(channel: number, control: string, normal: number, time?: number): void;
  /** where a control stands on a channel, null if never set */
  get(channel: number, control: string): number | null;
  /** drive a control from any source; returns a stop */
  modulate(channel: number, control: string, source: Modulator, opts?: { rate?: number; units?: boolean }): () => void;
  readonly controlMap: ControlMap;
  setControlMap(map: ControlMap, opts?: { replace?: boolean }): void;
  /** the next controller that moves is bound to a control; resolves with its number */
  learn(channel: number, control: string): Promise<number>;
  describe(): ReturnType<typeof describeControls>;
  onControl(cb: (e: ControlEvent) => void): () => void;
}

const capacity = (d: InstrumentDef): number => d.capacity ?? d.poly;
const maxPlayers = (d: InstrumentDef): number => d.maxPlayers ?? 4;

interface Player {
  voice: string;
  def: InstrumentDef;
  kind: string;
  channel: number;
  engine: Instrument | null;
  /** asked of it before it was made */
  queue: ((e: Instrument) => void)[];
  /** pitches it sounds → when they began */
  notes: Map<number, number>;
  /** each pitch it has sounded and when its end is due (Infinity: none sent yet): a stop clears what is scheduled
   *  ahead, an end among it, and sends those ends again now */
  ends: Map<number, number>;
}

interface Channel {
  bank: number;
  program: number;
  volume: number;
  expression: number;
  pan: number;
  sustain: boolean;
  bendRange: number;
  bend: number;
  rpn: [number, number];
  players: Map<string, Player[]>;
  /** the note as sent → its player and the pitch it plays */
  held: Map<number, { player: Player; midi: number }>;
  /** notes let go while the pedal is down (an instrument with pedals holds its own) */
  sustained: Set<number>;
  /** each control set on the channel, per instrument ('violin:bowPressure'): a player made later starts with them */
  values: Map<string, { spec: ControlSpec; value: number; rel?: { x: number; how: Relative } }>;
  /** the program the line's name asks for */
  named: Route | null;
  droneTonic: number | false | null;
  /** the drone sounding on a player of its own */
  droning: { player: Player; midi: number } | null;
  /** the tonic told to an instrument whose drones are its own, and to which player */
  tuned: number | null;
  tunedOn: Player | null;
}

const fresh = (): Channel => ({ bank: 0, program: 0, volume: 100, expression: 127, pan: 64, sustain: false, bendRange: 2, bend: 0, rpn: [127, 127], players: new Map(), held: new Map(), sustained: new Set(), values: new Map(), named: null, droneTonic: null, droning: null, tuned: null, tunedOn: null });
/** GM's volume and expression, 40·log10 each, unity at volume 100 */
const gainOf = (c: Channel): number => (c.volume / 100) ** 2 * (c.expression / 127) ** 2;

export async function createSynth(ctx: BaseAudioContext, opts: SynthOptions): Promise<Synth> {
  const worklet = String(opts.worklet);
  const maxEngines = opts.maxEngines ?? 40;
  const catalog = new Catalog(opts.sets);
  let router = new Router(catalog);
  const models: Record<string, string | undefined> = { ...opts.models };
  for (const id of Object.keys(models)) catalog.get(id);
  const now = () => ctx.currentTime;
  const at = (t?: number) => (t === undefined || t < now() ? now() : t);
  const step = opts.onStep ?? (() => {});

  // ---------------------------------------------------------------- the way out: the desk, or a bus and a limiter
  let room = opts.room ?? 0.32;
  const busLevel = opts.gain ?? 0.4;
  const bus = ctx.createGain();
  bus.gain.value = busLevel;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.15;
  bus.connect(limiter);

  if (!opts.makeEngine) await loadWorklet(ctx, worklet, step);
  let node: AudioWorkletNode | null = null;
  const meterSubs = new Set<(m: Meters) => void>();
  let sendDesk: (p: StudioPatch) => void = () => {};
  const desk = opts.studio !== false ? new Desk((p) => sendDesk(p), (id) => (catalog.has(id) ? catalog.get(id).desk : undefined)) : null;
  let sectionLevel = desk?.scene.players ?? 1;
  /** the second and third players' gains, to be moved together */
  const sides = new Set<{ gain: AudioParam; own: number }>();
  /** nodes made for sections beyond one a player (maxEngines counts players) */
  let extra = 0;
  if (desk && opts.makeStudio) opts.makeStudio((cb) => (cb(desk.state as unknown as StudioPatch), (sendDesk = cb)));
  else if (desk) {
    node = new AudioWorkletNode(ctx, 'dzhambore-studio', { numberOfInputs: 16, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { state: desk.state } });
    node.port.onmessage = (e: MessageEvent<{ type: string; meters?: Meters; message?: string }>) => {
      if (e.data.type === 'meters') meterSubs.forEach((f) => f(e.data.meters!));
      else step('the studio', e.data.message);
    };
    sendDesk = (p) => node!.port.postMessage({ type: 'set', patch: p });
  }

  // ---------------------------------------------------------------- the players
  const chans: Channel[] = Array.from({ length: 16 }, fresh);
  const all: Player[] = [];
  const engines: Instrument[] = [];
  /** how many of a voice were ever made: each is another player, with its own randomness */
  const made = new Map<string, number>();
  const pending = new Set<Promise<unknown>>();
  const noteSubs = new Set<(e: SynthNote) => void>();
  const emit = (e: SynthNote) => noteSubs.forEach((cb) => cb(e));
  const run = (p: Player, f: (e: Instrument) => void) => (p.engine ? f(p.engine) : p.queue.push(f));
  const eachPlayer = (c: Channel, f: (p: Player) => void) => c.players.forEach((l) => l.forEach(f));
  const seatOf = (c: Channel, d: InstrumentDef): [number, number] => [((c.pan - 64) / 64) * 6, d.depth ?? 3];

  /** channels kept on a program: their program changes and bank selects are not taken */
  const locked = new Map<number, Route>();
  const userNames = new Map<number, string>();
  let fileNames: string[] = [];
  /** each channel's last note in the file: a drone's tonic when none is given */
  let fileLast: (number | undefined)[] = [];
  const routeOf = (p: number | string): Route => (typeof p === 'number' ? router.plain(p) : router.byId(p));
  /** what a channel plays: kept on a program, else the selected bank's, else the line's name's, else the plain one */
  const pick = (ch: number, bank: number, program: number): Route => locked.get(ch) ?? (bank ? router.program(bank, program) : null) ?? chans[ch].named ?? router.plain(program);
  const routeAt = (ch: number): Route => pick(ch, chans[ch].bank, chans[ch].program);
  /** the preset a voice is played on: the program's where the instrument has it, else the voice's own */
  const presetOf = (r: Route, voice: string): string => {
    const v = router.voice(voice);
    return (r.preset && v.instrument.presets?.some((p) => p.id === r.preset) ? r.preset : v.preset) ?? PLAIN;
  };
  const rename = () => chans.forEach((c, ch) => (c.named = router.byName(userNames.get(ch) ?? fileNames[ch])));

  /** a section's players into the channel's strip: the lead as it is, the others to their sides */
  function wire(three: Instrument[], ch: number, pan: number, own: number): void {
    three[0].output.connect(node!, 0, ch);
    three.slice(1).forEach((e, k) => {
      const g = ctx.createGain(), p = ctx.createStereoPanner();
      g.gain.value = own * sectionLevel;
      p.pan.value = k === 0 ? -pan : pan;
      e.output.connect(g).connect(p).connect(node!, 0, ch);
      const s = { gain: g.gain, own };
      sides.add(s);
      const gone = e.dispose;
      e.dispose = () => {
        extra--;
        sides.delete(s);
        gone();
        g.disconnect();
        p.disconnect();
      };
    });
  }
  /** what each channel plays, told to the desk (its first voice, not its drone) */
  function voiced(): void {
    chans.forEach((c, ch) => {
      const ps = [...c.players.values()].flat();
      desk?.voice(ch, (ps.find((p) => p.kind !== DRONE) ?? ps[0])?.def.id ?? null);
    });
  }

  function makePlayer(ch: number, voice: string, kind: string): Player {
    const c = chans[ch], v = router.voice(voice), def = v.instrument;
    const p: Player = { voice, def, kind, channel: ch, engine: null, queue: [], notes: new Map(), ends: new Map() };
    all.push(p);
    const index = made.get(voice) ?? 0;
    made.set(voice, index + 1);
    const preset = kind === DRONE || kind === PLAIN ? v.preset : kind;
    const one = (player: number, side?: Side) => (opts.makeEngine ?? createInstrument)(ctx, def, { model: models[def.id], preset, player, dry: !!desk, waitReady: false, onStep: opts.onStep, channel: ch, side } as EngineRequest);
    const section = desk && all.length + extra + 2 <= maxEngines && opts.sections !== false ? desk.sectionOf(def.id) : null;
    const level = section ? 10 ** (section.db / 20) : 0;
    if (section) extra += 2;
    const job = (
      section
        ? Promise.all([one(index), one(1 + 2 * (index % 2), { pan: -section.pan, gain: level }), one(2 + 2 * (index % 2), { pan: section.pan, gain: level })]).then((three) => {
            if (node) wire(three, ch, section.pan, level);
            return asOne(three, section.late, now);
          })
        : one(index).then((e) => {
            if (node) e.output.connect(node, 0, ch);
            return e;
          })
    ).then((e) => {
      if (!desk) e.connect(bus);
      e.setParams({ seat: seatOf(c, def), room, bus: busLevel });
      const mine = () => [...c.values].filter(([key]) => key.startsWith(`${def.id}:`));
      for (const [, { spec, value, rel }] of mine()) applyTo(e, spec, rel ? fromRelative(spec, rel.x, baseOf(e, spec), rel.how) : value, now());
      // a relative control set before the engine said what its own value is: again, from it (and said, for a page)
      e.ready?.then(() => {
        for (const [key, { spec, rel }] of mine()) {
          if (!rel) continue;
          const value = fromRelative(spec, rel.x, baseOf(e, spec), rel.how), time = now();
          applyTo(e, spec, value, time);
          c.values.set(key, { spec, value, rel });
          tellControl({ channel: ch, instrument: def.id, control: spec.id, value, normal: toNormal(spec, value), time });
        }
      }, () => {});
      e.onError?.((m) => step(`the ${def.id} on channel ${ch + 1}`, m));
      e.output.gain.value = gainOf(c);
      if (c.bend && kind !== DRONE) e.bend(c.bend);
      engines.push(e);
      p.engine = e;
      for (const f of p.queue.splice(0)) f(e);
    });
    pending.add(job);
    job.catch((err) => step('a player could not be made', String(err))).finally(() => pending.delete(job));
    return p;
  }

  /** the channel's players of a voice, at least `n` of them (no more than it may have, or the engines allow) */
  function playersOf(ch: number, voice: string, kind: string, n = 1): Player[] {
    const c = chans[ch], key = `${voice}|${kind}`;
    let list = c.players.get(key);
    if (!list) c.players.set(key, (list = []));
    while (list.length < Math.min(n, maxPlayers(router.voice(voice).instrument)) && all.length < maxEngines) list.push(makePlayer(ch, voice, kind));
    voiced();
    return list;
  }

  /** let a player go: its engine disposed of (once made) */
  function drop(p: Player): void {
    const i = all.indexOf(p);
    if (i >= 0) all.splice(i, 1);
    run(p, (e) => {
      e.dispose();
      const j = engines.indexOf(e);
      if (j >= 0) engines.splice(j, 1);
    });
  }

  // ---------------------------------------------------------------- notes
  function release(c: Channel, note: number, time: number): void {
    const h = c.held.get(note);
    if (!h) return;
    c.held.delete(note);
    c.sustained.delete(note);
    h.player.notes.delete(h.midi);
    h.player.ends.set(h.midi, time);
    run(h.player, (e) => e.noteOff(h.midi, time));
    emit({ channel: h.player.channel, note, voice: h.player.voice, midi: h.midi, velocity: 0, on: false, time });
  }

  function noteOn(ch: number, note: number, vel: number, time: number): void {
    const c = chans[ch];
    if (vel <= 0) return noteOff(ch, note, time);
    if (ch === DRUMS) return strike(ch, router.kit(c.bank).get(note) ?? null, note, vel, time);
    const r = routeAt(ch);
    if (r.strokes) return strike(ch, strokeOf(r, note), note, vel, time);
    if (r.drone) startDrone(ch, r.drone, note, time);
    if (r.ownDrones) tuneDrones(ch, r, note, time);
    const to = router.voiceFor(r.voices, note, r.split);
    if (!to) return;
    if (c.held.has(note)) release(c, note, time);
    const kind = presetOf(r, to.voice);
    const list = playersOf(ch, to.voice, kind);
    if (!list.length) return;
    const def = list[0].def, cap = capacity(def);
    // the player already on this pitch, else the least busy with room, else another player, else the one whose oldest
    // note is oldest lets it go
    let p = list.find((q) => q.notes.has(to.midi)) ?? list.filter((q) => q.notes.size < cap).sort((a, b) => a.notes.size - b.notes.size)[0];
    if (!p && list.length < maxPlayers(def) && all.length < maxEngines) p = playersOf(ch, to.voice, kind, list.length + 1).at(-1)!;
    if (!p) {
      const oldest = (q: Player) => Math.min(...q.notes.values());
      p = list.reduce((a, b) => (oldest(b) < oldest(a) ? b : a));
    }
    const player = p;
    if (player.notes.has(to.midi) || player.notes.size >= cap) {
      const midi = player.notes.has(to.midi) ? to.midi : [...player.notes].sort((a, b) => a[1] - b[1])[0][0];
      for (const [n, h] of c.held) if (h.player === player && h.midi === midi) release(c, n, time);
      if (player.notes.delete(midi)) run(player, (e) => e.noteOff(midi, time));
    }
    player.notes.set(to.midi, time);
    player.ends.set(to.midi, Infinity);
    c.held.set(note, { player, midi: to.midi });
    run(player, (e) => e.noteOn(to.midi, vel, time));
    emit({ channel: ch, note, voice: to.voice, midi: to.midi, velocity: vel, on: true, time });
  }

  /** a drum's stroke: it rings as struck, or is let go after its hold */
  function strike(ch: number, d: Pick<Hit, 'voice' | 'midi' | 'hold'> | null, note: number, vel: number, time: number): void {
    const p = d && playersOf(ch, d.voice, PLAIN)[0];
    if (!p) return;
    run(p, (e) => {
      e.noteOn(d.midi, vel, time);
      if (d.hold) e.noteOff(d.midi, time + d.hold);
    });
    emit({ channel: ch, note, voice: d.voice, midi: d.midi, velocity: vel, on: true, time });
  }

  /** an instrument whose drones are its own strings told the tonic, when it is another than the last */
  function tuneDrones(ch: number, r: Route, note: number, time: number): void {
    const c = chans[ch], tonic = c.droneTonic === false ? -1 : (c.droneTonic ?? fileLast[ch] ?? c.tuned ?? note);
    const p = r.voices[0] && playersOf(ch, r.voices[0], presetOf(r, r.voices[0]))[0];
    if (!p || (c.tuned === tonic && c.tunedOn === p)) return;
    c.tuned = tonic;
    c.tunedOn = p;
    run(p, (e) => e.control(CC_DRONE, tonic, time));
  }

  /** the drone under a melody, two octaves below its tonic: from its first note until the channel is stopped, reset or
   *  changed */
  function startDrone(ch: number, { voice, velocity }: { voice: string; velocity: number }, note: number, time: number): void {
    const c = chans[ch];
    if (c.droning || c.droneTonic === false) return;
    const { lo, hi } = router.voice(voice).instrument;
    const midi = within((c.droneTonic ?? fileLast[ch] ?? note) - 24, lo, hi);
    const p = playersOf(ch, voice, DRONE)[0];
    if (!p) return;
    p.notes.set(midi, time);
    p.ends.set(midi, Infinity);
    c.droning = { player: p, midi };
    run(p, (e) => e.noteOn(midi, velocity, time));
  }
  function stopDrone(ch: number, time: number): void {
    const d = chans[ch].droning;
    if (!d) return;
    chans[ch].droning = null;
    d.player.notes.delete(d.midi);
    d.player.ends.set(d.midi, time);
    run(d.player, (e) => e.noteOff(d.midi, time));
  }

  function noteOff(ch: number, note: number, time: number): void {
    const c = chans[ch];
    if (ch === DRUMS || routeAt(ch).strokes) return; // a drum rings as struck
    const h = c.held.get(note);
    if (!h) return;
    if (c.sustain && !h.player.def.pedals) c.sustained.add(note);
    else release(c, note, time);
  }

  // ---------------------------------------------------------------- the models' controls
  const baseMap = () => (opts.replaceControlMap ? {} : defaultMap(catalog.instruments));
  let map: ControlMap = mergeMaps(baseMap(), opts.controlMap);
  let learning: { channel: number; control: string; done: (cc: number) => void } | null = null;
  const controlSubs = new Set<(e: ControlEvent) => void>();
  const tellControl = (e: ControlEvent) => controlSubs.forEach((f) => f(e));

  /** the instruments a channel plays: its program's voices and its drone's, or its kit's */
  function instrumentsOf(ch: number): InstrumentDef[] {
    const r = routeAt(ch);
    const voices = ch === DRUMS ? router.kitVoices(chans[ch].bank) : r.drone ? [...r.voices, r.drone.voice] : r.voices;
    return [...new Set(voices.map((v) => router.voice(v).instrument))];
  }
  /** a channel's instruments that have a control, with it. None is an error that says what there is */
  function having(ch: number, control: string): { def: InstrumentDef; spec: ControlSpec }[] {
    const defs = instrumentsOf(ch);
    const found = defs.flatMap((def) => def.controls.filter((s) => s.id === control).map((spec) => ({ def, spec })));
    if (!found.length) throw new RangeError(`no control "${control}" on channel ${ch + 1} (${defs.map((d) => d.id).join(', ') || 'silent'}): ${[...new Set(defs.flatMap((d) => d.controls.map((s) => s.id)))].join(', ')}`);
    return found;
  }

  /** each engine's own values of its parameters, as it was made: what a relative controller is relative to */
  const bases = new WeakMap<Instrument, Record<string, number>>();
  function baseOf(e: Instrument, spec: ControlSpec): number {
    let b = bases.get(e);
    if (!b) bases.set(e, (b = {}));
    const k = spec.param ?? spec.id;
    if (!(k in b)) {
      const v = e.params[k];
      // (an engine made without waiting has not said its parameters yet: not known, and not kept)
      if (typeof v !== 'number') return spec.curve === 'bipolar' ? (spec.center ?? 0) : spec.min;
      b[k] = v;
    }
    return b[k];
  }

  /** a control's value onto one engine: a parameter when its time comes, a native controller on the audio clock */
  function applyTo(e: Instrument, spec: ControlSpec, value: number, time: number): void {
    if (desk && spec.kind === 'mix') return; // (the desk's: setValue)
    if (spec.kind === 'native') return e.control(spec.native!, value, time);
    const p = { [spec.param ?? spec.id]: value };
    const wait = (time - now()) * 1000;
    if (wait > 5) setTimeout(() => e.setParams(p), wait);
    else e.setParams(p);
  }

  /** `rel`: from each engine's own value (a cello's vibrato from the cello's), not to one value */
  function setValue(ch: number, def: InstrumentDef, spec: ControlSpec, value: number, time: number, cc?: number, rel?: { x: number; how: Relative }): void {
    const c = chans[ch];
    let shown: number | null = null;
    eachPlayer(c, (p) => {
      if (p.def !== def) return;
      run(p, (e) => {
        const v = rel ? fromRelative(spec, rel.x, baseOf(e, spec), rel.how) : value;
        shown ??= v;
        applyTo(e, spec, v, time);
      });
    });
    value = shown ?? value;
    c.values.set(`${def.id}:${spec.id}`, { spec, value, rel });
    if (desk && spec.kind === 'mix') desk.set({ strips: { [ch]: { hall: value } } });
    tellControl({ channel: ch, instrument: def.id, control: spec.id, value, normal: toNormal(spec, value), cc, time });
  }

  /** a control on a channel, by id: each of its instruments' own (`normal`: 0…1 through its curve) */
  function setControl(ch: number, control: string, x: number, time: number, normal: boolean): void {
    for (const { def, spec } of having(ch, control)) setValue(ch, def, spec, normal ? fromNormal(spec, x) : Math.min(spec.max, Math.max(spec.min, x)), time);
  }

  function setControlMap(over: ControlMap, o: { replace?: boolean } = {}): void {
    map = mergeMaps(o.replace ? {} : map, over);
  }

  /** a CC through the map: whether any instrument of the channel took it */
  function mapped(ch: number, cc: number, v: number, time: number): boolean {
    if (learning) {
      const { channel, control, done } = learning;
      learning = null;
      setControlMap(Object.fromEntries(having(channel, control).map(({ def }) => [def.id, { [cc]: control }])));
      done(cc);
    }
    let bound = false;
    for (const def of instrumentsOf(ch)) {
      const b = bindingOf(map, def.id, cc);
      const r = b && resolve(def, b);
      if (!r) continue;
      bound = true;
      const x = r.invert ? 1 - ccNormal(v) : ccNormal(v);
      setValue(ch, def, r.spec, fromNormal(r.spec, x), time, cc, r.relative === 'absolute' ? undefined : { x, how: r.relative });
    }
    return bound;
  }

  // modulators: one timer at the fastest rate asked for
  const mods = new Set<{ ch: number; control: string; f: Modulator; every: number; last: number; start: number; units: boolean }>();
  let modTimer: ReturnType<typeof setInterval> | null = null;
  function modTick(): void {
    const t = now();
    for (const m of mods) {
      if (t - m.last < m.every * 0.9) continue;
      m.last = t;
      try {
        const x = m.f(t, t - m.start);
        if (x !== null && x !== undefined && Number.isFinite(x)) setControl(m.ch, m.control, x, t, !m.units);
      } catch (err) {
        mods.delete(m);
        step('a modulator threw and was stopped', String(err));
      }
    }
  }
  function restartMods(): void {
    if (modTimer !== null) clearInterval(modTimer);
    modTimer = mods.size ? setInterval(modTick, Math.max(4, Math.min(...[...mods].map((m) => m.every)) * 1000)) : null;
  }

  // ---------------------------------------------------------------- channel messages
  function controlChange(ch: number, cc: number, v: number, time: number): void {
    const c = chans[ch];
    if (!RESERVED_CC.has(cc) && mapped(ch, cc, v, time)) return;
    const pedalled = (f: (e: Instrument) => void) => eachPlayer(c, (p) => p.def.pedals && run(p, f));
    switch (cc) {
      case 0:
        if (!locked.has(ch)) c.bank = v;
        break;
      case 7:
      case 11: {
        if (cc === 7) c.volume = v;
        else c.expression = v;
        const g = gainOf(c);
        eachPlayer(c, (p) => run(p, (e) => e.output.gain.setTargetAtTime(g, time, 0.015)));
        break;
      }
      case 10:
        c.pan = v;
        desk?.pan(ch, (v - 64) / 63);
        eachPlayer(c, (p) => run(p, (e) => e.setParams({ seat: seatOf(c, p.def) })));
        break;
      case 64:
        c.sustain = v >= 64;
        pedalled((e) => e.sustain(v / 127, time));
        if (!c.sustain) for (const n of [...c.sustained]) release(c, n, time);
        break;
      case 66:
        pedalled((e) => e.sostenuto(v >= 64, time));
        break;
      case 67:
        pedalled((e) => e.softPedal(v >= 64, time));
        break;
      case 101:
        c.rpn[0] = v;
        break;
      case 100:
        c.rpn[1] = v;
        break;
      case 6:
        if (c.rpn[0] === 0 && c.rpn[1] === 0) c.bendRange = v;
        break;
      case 38:
        if (c.rpn[0] === 0 && c.rpn[1] === 0) c.bendRange = Math.floor(c.bendRange) + v / 100;
        break;
      case 120: // all sound off
        stopDrone(ch, time);
        for (const n of [...c.held.keys()]) release(c, n, time);
        eachPlayer(c, (p) => run(p, (e) => e.allNotesOff(time)));
        break;
      case 121: // reset all controllers
        Object.assign(c, { expression: 127, sustain: false, rpn: [127, 127] });
        controlChange(ch, 11, 127, time);
        controlChange(ch, 64, 0, time);
        pitchBend(ch, 8192, time);
        break;
      case 123: // all notes off
        for (const n of [...c.held.keys()]) noteOff(ch, n, time);
        break;
    }
  }

  function pitchBend(ch: number, value: number, time: number): void {
    const c = chans[ch];
    c.bend = ((value - 8192) / 8192) * c.bendRange;
    // (a drone is its own pipe, tuned once: the melody's bends never reach it)
    eachPlayer(c, (p) => p.kind !== DRONE && run(p, (e) => e.bend(c.bend, time)));
  }

  /** set while a file's own messages are sent: load has made its players already */
  let fromFile = false;
  function programChange(ch: number, program: number, time: number): void {
    if (locked.has(ch)) return;
    chans[ch].program = program & 0x7f;
    const r = routeAt(ch);
    if (!r.drone) stopDrone(ch, time);
    // (played by hand: its first voice made ahead of the first note; the others as a note asks for one)
    if (ch !== DRUMS && !fromFile && r.voices[0]) playersOf(ch, r.voices[0], r.strokes ? PLAIN : presetOf(r, r.voices[0]));
  }

  async function prepare(ch: number, program: number | string, n = 1): Promise<void> {
    if (ch === DRUMS) for (const v of router.kitVoices(chans[ch].bank)) playersOf(ch, v, PLAIN);
    else {
      const r = routeOf(program);
      // a drum's voices one each; a section's first voice as many as asked, the others one each; a drone's one
      if (r.strokes) for (const v of new Set(r.strokes.map((x) => x.voice))) playersOf(ch, v, PLAIN);
      else r.voices.forEach((v, i) => playersOf(ch, v, presetOf(r, v), i === 0 ? n : 1));
      if (r.drone) playersOf(ch, r.drone.voice, DRONE);
    }
    await Promise.all([...pending]);
  }

  function send(d: ArrayLike<number>, time?: number): void {
    const t = at(time), ch = d[0] & 0x0f;
    switch (d[0] & 0xf0) {
      case 0x90:
        return noteOn(ch, d[1], d[2], t);
      case 0x80:
        return noteOff(ch, d[1], t);
      case 0xb0:
        return controlChange(ch, d[1], d[2], t);
      case 0xc0:
        return programChange(ch, d[1], t);
      case 0xe0:
        return pitchBend(ch, d[1] | (d[2] << 7), t);
    }
  }

  function reset(time?: number): void {
    const t = at(time);
    for (let ch = 0; ch < 16; ch++) {
      controlChange(ch, 120, 0, t);
      Object.assign(chans[ch], { program: 0, bank: 0, volume: 100, pan: 64, bendRange: 2 });
      controlChange(ch, 121, 0, t);
      controlChange(ch, 7, 100, t);
      controlChange(ch, 10, 64, t);
    }
  }

  // ---------------------------------------------------------------- a file
  let smf: Smf | null = null;
  let playing = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let idx = 0;
  /** the clock when play began, and the place in the file it began from */
  let t0 = 0;
  let pos0 = 0;
  let pos = 0;

  function sendFile(data: ArrayLike<number>, time: number): void {
    fromFile = true;
    send(data, time);
    fromFile = false;
  }

  function tick(): void {
    if (!smf) return;
    const t = now();
    for (; idx < smf.events.length; idx++) {
      const when = t0 + (smf.events[idx].t - pos0);
      if (when > t + AHEAD) break;
      sendFile(smf.events[idx].data, Math.max(when, t));
    }
    pos = Math.max(0, pos0 + (t - t0));
    if (idx >= smf.events.length && pos > smf.duration + 1) stop();
  }

  /** let go of everything the file holds: what is scheduled ahead is forgotten, held notes' ends sent now */
  function letGo(): void {
    const t = now();
    for (const p of all) {
      const due = [...p.ends].filter(([, end]) => end >= t - 0.05);
      run(p, (e) => {
        e.clearScheduled();
        for (const [midi] of due) e.noteOff(midi);
        if (p.def.pedals) e.sustain(0);
      });
      p.ends.clear();
      p.notes.clear();
    }
    chans.forEach((c, ch) => {
      for (const [note, h] of c.held) emit({ channel: ch, note, voice: h.player.voice, midi: h.midi, velocity: 0, on: false, time: t });
      c.held.clear();
      c.sustained.clear();
      c.sustain = false;
      c.droning = null;
    });
  }

  function pause(): void {
    if (!playing) return;
    pos = Math.max(pos0, pos0 + (now() - t0));
    playing = false;
    if (timer !== null) clearInterval(timer);
    timer = null;
    letGo();
  }
  function stop(): void {
    pause();
    pos = 0;
  }

  /** the players a file will want, by channel, voice and preset, first heard first (a player's own randomness goes by
   *  the order it was made in): its notes played through, and the most each voice holds at once */
  function plan(s: Smf): { ch: number; key: string; n: number }[] {
    const bank = Array<number>(16).fill(0), program = Array<number>(16).fill(0);
    const on = Array.from({ length: 16 }, () => new Map<number, string>());
    const most = new Map<string, { ch: number; key: string; n: number }>();
    const want = (ch: number, key: string, n: number) => {
      const id = `${ch}#${key}`, w = most.get(id);
      if (w) w.n = Math.max(w.n, n);
      else most.set(id, { ch, key, n });
    };
    for (const { data } of s.events) {
      const st = data[0] & 0xf0, ch = data[0] & 15, note = data[1];
      if (st === 0xb0 && note === 0) bank[ch] = data[2]!;
      else if (st === 0xc0) program[ch] = note & 0x7f;
      else if (st === 0x80 || (st === 0x90 && !data[2])) on[ch].delete(note);
      else if (st === 0x90) {
        const r = pick(ch, bank[ch], program[ch]);
        const struck = ch === DRUMS || !!r.strokes;
        const voice = ch === DRUMS ? router.kit(bank[ch]).get(note)?.voice : r.strokes ? strokeOf(r, note)?.voice : router.voiceFor(r.voices, note, r.split)?.voice;
        if (!struck) {
          fileLast[ch] = note;
          if (r.drone) want(ch, `${r.drone.voice}|${DRONE}`, 1);
        }
        if (!voice) continue;
        const key = `${voice}|${struck ? PLAIN : presetOf(r, voice)}`;
        on[ch].set(note, key);
        want(ch, key, [...on[ch].values()].filter((k) => k === key).length);
      }
    }
    return [...most.values()].map((w) => {
      const d = router.voice(w.key.split('|')[0]).instrument;
      return { ...w, n: w.ch === DRUMS ? 1 : Math.min(maxPlayers(d), Math.ceil(w.n / capacity(d))) };
    });
  }

  async function load(file: ArrayBuffer | Uint8Array): Promise<Smf> {
    stop();
    reset();
    const s = parseSmf(file);
    fileNames = s.channelNames;
    fileLast = [];
    rename();
    const want = plan(s);
    // (the last file's players this one does not want go)
    chans.forEach((c, ch) =>
      c.players.forEach((list, key) => {
        list.splice(want.find((w) => w.ch === ch && w.key === key)?.n ?? 0).forEach(drop);
        if (!list.length) c.players.delete(key);
      }),
    );
    voiced();
    for (const { ch, key, n } of want) {
      const [voice, kind] = key.split('|');
      playersOf(ch, voice, kind, n);
    }
    await Promise.all([...pending]);
    smf = s;
    pos = 0;
    return s;
  }

  function play(from?: number): void {
    if (!smf || playing) return;
    if (from !== undefined) pos = Math.max(0, Math.min(smf.duration, from));
    if (pos >= smf.duration) pos = 0;
    t0 = now() + 0.12;
    pos0 = pos;
    // the channels as the file has set them where it starts: programs, controllers, bends
    reset(t0);
    for (idx = 0; idx < smf.events.length && smf.events[idx].t < pos; idx++) {
      const { data } = smf.events[idx], st = data[0] & 0xf0;
      if (st !== 0x90 && st !== 0x80) sendFile(data, t0);
    }
    playing = true;
    tick();
    timer = setInterval(tick, TICK_MS);
  }

  const studio: StudioControl | null = desk && {
    get state() {
      return desk.state;
    },
    scenes: SCENES,
    get scene() {
      return desk.scene.id;
    },
    setScene: (id) => studio!.setPlayers(desk.setScene(id).players),
    set: (p) => desk.set(p),
    setPlayers(x) {
      sectionLevel = Math.min(2, Math.max(0, x));
      for (const s of sides) s.gain.setTargetAtTime(s.own * sectionLevel, now(), 0.05);
    },
    get players() {
      return sectionLevel;
    },
    onMeters(cb) {
      meterSubs.add(cb);
      return () => meterSubs.delete(cb);
    },
    setAmounts: (a) => desk.setAmounts(a),
    get amounts() {
      return desk.amount;
    },
    save: () => desk.save(),
    restore(s) {
      desk.restore(s);
      studio!.setPlayers(desk.scene.players);
    },
  };

  return {
    context: ctx,
    catalog,
    output: node ?? limiter,
    get programs() {
      return router.list();
    },
    send,
    noteOn: (ch, note, vel = 90, time) => noteOn(ch & 15, note, vel, at(time)),
    noteOff: (ch, note, time) => noteOff(ch & 15, note, at(time)),
    programChange: (ch, program, time) => programChange(ch & 15, program, at(time)),
    controlChange: (ch, cc, v, time) => controlChange(ch & 15, cc, v, at(time)),
    pitchBend: (ch, v, time) => pitchBend(ch & 15, v, at(time)),
    prepare: (ch, program, n) => prepare(ch & 15, program, n),
    async lockProgram(ch, program) {
      ch &= 15;
      if (program === null) return void locked.delete(ch);
      const r = routeOf(program);
      locked.set(ch, r);
      if (!r.drone) stopDrone(ch, now());
      // as many players as a file holding notes on it would want
      await prepare(ch, program, r.voices[0] && router.voice(r.voices[0]).instrument.poly < 4 ? 2 : 1);
    },
    async setModel(id, model) {
      const def = catalog.get(id);
      if (model !== null && def.models && !def.models.some((m) => m.id === model)) throw new RangeError(`the ${id} has no model "${model}": ${def.models.map((m) => m.id).join(', ')}`);
      if (model === null) delete models[id];
      else models[id] = model;
      const again: [number, string, string, number][] = [];
      chans.forEach((c, ch) =>
        c.players.forEach((list, key) => {
          if (list[0]?.def !== def) return;
          for (const [n, h] of [...c.held]) if (list.includes(h.player)) release(c, n, now());
          if (c.droning && list.includes(c.droning.player)) c.droning = null;
          again.push([ch, list[0].voice, list[0].kind, list.length]);
          list.forEach(drop);
          c.players.delete(key);
        }),
      );
      for (const a of again) playersOf(...a);
      await Promise.all([...pending]);
    },
    async use(set, url) {
      if (url) await loadWorklet(ctx, String(url), step);
      catalog.add(set);
      router = new Router(catalog);
      map = mergeMaps(opts.replaceControlMap ? {} : defaultMap(set.instruments), map);
      rename();
    },
    get channels() {
      return chans.map((c, ch) => {
        const players = [...c.players.values()].reduce((n, l) => n + l.length, 0);
        if (ch === DRUMS) return { bank: c.bank, program: c.program, id: null, name: `${router.label(router.kitBank(c.bank))} kit`, kind: 'stand-in' as Kind, voices: router.kitVoices(c.bank), players };
        const r = routeAt(ch);
        return { bank: r.bank, program: r.program, id: r.id ?? null, name: r.name, kind: r.kind, voices: r.drone ? [...r.voices, r.drone.voice] : r.voices, players };
      });
    },
    name(ch, name) {
      if (name === null) userNames.delete(ch & 15);
      else userNames.set(ch & 15, name);
      rename();
    },
    drone(ch, tonic) {
      chans[ch & 15].droneTonic = tonic;
      stopDrone(ch & 15, now());
    },
    setRoom(r) {
      room = r;
      desk?.setSpace(r);
      for (const e of engines) e.setParams({ room: r });
    },
    load,
    play,
    pause,
    stop,
    get position() {
      return playing ? Math.max(pos0, now() - t0 + pos0) : pos;
    },
    get playing() {
      return playing;
    },
    get duration() {
      return smf?.duration ?? 0;
    },
    onNote(cb) {
      noteSubs.add(cb);
      return () => noteSubs.delete(cb);
    },
    reset,
    panic() {
      pause();
      for (const e of engines) e.panic();
      for (const p of all) p.notes.clear();
      for (const c of chans) {
        c.held.clear();
        c.sustained.clear();
        c.droning = null;
      }
    },
    dispose() {
      stop();
      mods.clear();
      restartMods();
      for (const p of [...all]) drop(p);
      bus.disconnect();
      limiter.disconnect();
      node?.port.postMessage({ type: 'dispose' });
      node?.disconnect();
      meterSubs.clear();
      noteSubs.clear();
      controlSubs.clear();
    },
    enginesOf: (ch) => [...chans[ch & 15].players.values()].flat().filter((p) => p.engine).map((p) => ({ voice: p.voice, engine: p.engine! })),
    engines,
    studio,
    controls(of) {
      const defs = typeof of === 'number' ? instrumentsOf(of & 15) : [catalog.get(of)];
      const values = typeof of === 'number' ? chans[of & 15].values : null;
      return defs.flatMap((d) => d.controls.map((s) => ({ ...s, instrument: d.id, value: values?.get(`${d.id}:${s.id}`)?.value ?? null, cc: ccsOf(map, d, s.id) })));
    },
    set: (ch, control, value, time) => setControl(ch & 15, control, value, at(time), false),
    setNormalized: (ch, control, x, time) => setControl(ch & 15, control, x, at(time), true),
    get(ch, control) {
      for (const d of instrumentsOf(ch & 15)) {
        const v = chans[ch & 15].values.get(`${d.id}:${control}`);
        if (v) return v.value;
      }
      return null;
    },
    modulate(ch, control, f, o = {}) {
      // (an unknown control throws here, not on the first tick)
      having(ch & 15, control);
      const m = { ch: ch & 15, control, f, every: 1 / Math.min(240, Math.max(1, o.rate ?? 60)), last: -Infinity, start: now(), units: !!o.units };
      mods.add(m);
      restartMods();
      return () => {
        mods.delete(m);
        restartMods();
      };
    },
    get controlMap() {
      return map;
    },
    setControlMap,
    async learn(ch, control) {
      having(ch & 15, control);
      return new Promise((done) => (learning = { channel: ch & 15, control, done }));
    },
    describe: () => describeControls(catalog, map),
    onControl(cb) {
      controlSubs.add(cb);
      return () => controlSubs.delete(cb);
    },
  };
}
