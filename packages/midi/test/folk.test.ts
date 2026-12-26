import { beforeEach, describe, expect, it } from 'vitest';
import type { Instrument, InstrumentDef } from '@dzhambore/engine';
import { Catalog } from '@dzhambore/engine';
import { FOLK_BANK as BANK } from '@dzhambore/balkan/programs';
import { SETS } from '@dzhambore/bundle';
import { createSynth, Router, strokeOf, within } from '../src/index.ts';
import { parseSmf } from '../src/smf.ts';

const FOLK_BANK = BANK.bank;
const router = new Router(new Catalog(SETS));
const FOLK = router.list().filter((r) => r.bank === FOLK_BANK);
const KIT = router.kit(FOLK_BANK);
const VOICE = (id: string) => router.voice(id).instrument;

// ---------------------------------------------------------------- the engine, faked: what each player is told
type Call = [string, ...number[]];
interface Fake {
  instrument: string;
  calls: Call[];
  params: Record<string, unknown>;
  /** the params each setParams was given */
  set: Record<string, unknown>[];
  /** the engine says its own params (the worklet's 'ready') */
  ready: () => void;
}
const made: Fake[] = [];
async function fakeEngine(_ctx: BaseAudioContext, def: InstrumentDef): Promise<Instrument> {
  let ready = () => {};
  const isReady = new Promise<void>((r) => (ready = r));
  const f: Fake = { instrument: def.id, calls: [], params: {}, set: [], ready: () => {} };
  f.ready = () => {
    f.params.vowel = 2;
    f.params.twang = 0.7;
    ready();
  };
  made.push(f);
  const log =
    (name: string) =>
    (...a: number[]) =>
      f.calls.push([name, ...a.filter((x) => typeof x === 'number')]);
  return {
    instrument: def.id,
    output: { gain: { value: 1, setTargetAtTime() {} } },
    get params() {
      return f.params;
    },
    ready: isReady,
    connect() {},
    setParams(p: Record<string, unknown>) {
      f.set.push(p);
    },
    noteOn: log('on'),
    noteOff: log('off'),
    bend: log('bend'),
    sustain() {},
    sostenuto() {},
    softPedal() {},
    allNotesOff: log('allOff'),
    clearScheduled() {},
    control: log('cc'),
    panic() {},
    dispose() {},
  } as unknown as Instrument;
}
// ('GM' for the synth as a General MIDI file sees it)
const createGM = (c: BaseAudioContext, o: { studio: false }) => createSynth(c, { worklet: 'w.js', sets: SETS, makeEngine: fakeEngine, ...o });

const node = () => ({ gain: { value: 1, setTargetAtTime() {} }, threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 }, connect() {}, disconnect() {} });
const ctx = () => ({ currentTime: 0, createGain: node, createDynamicsCompressor: node }) as unknown as BaseAudioContext;
const settle = () => new Promise((r) => setTimeout(r, 0));
const of = (inst: string) => made.filter((f) => f.instrument === inst);
const ons = (inst: string) => of(inst).flatMap((f) => f.calls.filter((c) => c[0] === 'on').map((c) => c[1]));

beforeEach(() => {
  made.length = 0;
});

// ---------------------------------------------------------------- a Standard MIDI File, built by hand
const smf = (tracks: number[][]): Uint8Array => {
  const u32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const out = [...'MThd'].map((c) => c.charCodeAt(0)).concat(u32(6), [0, 1, 0, tracks.length, 1, 0xe0]);
  for (const t of tracks) out.push(...[...'MTrk'].map((c) => c.charCodeAt(0)), ...u32(t.length), ...t);
  return new Uint8Array(out);
};
const named = (name: string): number[] => {
  const b = [...new TextEncoder().encode(name)];
  return [0, 0xff, 0x03, b.length, ...b];
};
/** a track: its name, a program change to 0 (what abcjs writes for a voice with none), then notes a beat each */
const track = (name: string, ch: number, notes: number[]): number[] => [
  ...named(name),
  0, 0xc0 | ch, 0,
  ...notes.flatMap((n) => [0, 0x90 | ch, n, 90, 0x83, 0x60, 0x80 | ch, n, 0]),
  0, 0xff, 0x2f, 0,
];

describe('the folk bank', () => {
  it('has seventeen instruments numbered in order, each a model of its own', () => {
    expect(FOLK.map((f) => f.id)).toEqual(['kaval', 'gaida', 'kaba-gaida', 'zurna', 'gadulka', 'tambura', 'tapan', 'tarabuka', 'daire', 'choir', 'accordion', 'chant', 'lyra', 'kemenche', 'gusle', 'nyckelharpa', 'hurdy-gurdy']);
    FOLK.forEach((f, i) => {
      expect(f.program).toBe(i);
      expect(f.kind).toBe('model');
      if (f.id === 'tarabuka') expect(f.voices).toEqual(['tarabuka']);
      expect(f.voices.length).toBeGreaterThan(0);
      expect(router.program(FOLK_BANK, i)).toBe(f);
      expect(router.program(0, i)?.id).toBeUndefined();
    });
    expect(FOLK.filter((f) => f.strokes).map((f) => f.id)).toEqual(['tapan', 'tarabuka', 'daire']);
    expect(FOLK.filter((f) => f.drone).map((f) => f.id)).toEqual(['gaida', 'kaba-gaida']);
  });

  it('tells a hurdy-gurdy the tune’s tonic once, for its own drones, and keeps one of it for a chord', async () => {
    const gm = await createGM(ctx(), { studio: false });
    await gm.lockProgram(2, 'hurdy-gurdy');
    gm.drone(2, 62);
    for (const n of [74, 76, 77]) gm.noteOn(2, n, 90);
    await settle();
    expect(of('hurdy-gurdy')).toHaveLength(1);
    expect(of('hurdy-gurdy')[0].calls.filter((c) => c[0] === 'cc' && c[1] === 135).map((c) => c[2])).toEqual([62]);
    gm.dispose();
  });

  it('gives each kit key to one stroke, and each drum’s strokes their own written notes', () => {
    const keys = FOLK.flatMap((f) => (f.strokes ?? []).flatMap((s) => s.keys));
    expect(new Set(keys).size).toBe(keys.length);
    expect(KIT.size).toBe(keys.length);
    for (const f of FOLK) {
      const written = (f.strokes ?? []).map((s) => s.written);
      expect(new Set(written).size).toBe(written.length);
      for (const s of f.strokes ?? []) expect(s.midi).toBeGreaterThanOrEqual(VOICE(s.voice).lo), expect(s.midi).toBeLessThanOrEqual(VOICE(s.voice).hi);
    }
    const at = (drum: string, id: string) => {
      const { voice, midi } = router.byId(drum).strokes!.find((x) => x.id === id)!;
      return { voice, midi };
    };
    // beside General MIDI's meaning: the tapan's beater on the bass drum, its switch on the snare
    expect(KIT.get(36)).toMatchObject(at('tapan', 'kukuda'));
    expect(KIT.get(38)).toMatchObject(at('tapan', 'prachka'));
    expect(KIT.get(54)!.voice).toBe('daire');
  });

  it('finds an instrument by its name in a line’s name, Latin or Cyrillic, and nothing else', () => {
    const cases: [string, string | null][] = [
      ['Kaval', 'kaval'],
      ['Kaval 1', 'kaval'],
      ['Gaida (dzhura)', 'gaida'],
      ['Kaba gaida', 'kaba-gaida'],
      ['KABA-GAIDA', 'kaba-gaida'],
      ['Гайда', 'gaida'],
      ['Каба гайда', 'kaba-gaida'],
      ['Тъпан — кукуда', 'tapan'],
      ['Gǎdulka', 'gadulka'],
      ['Zurla 2', 'zurna'],
      ['Darbuka', 'tarabuka'],
      ['Def', 'daire'],
      ['Choir', 'choir'],
      ['Women’s voices', 'choir'],
      ['Гласове', 'choir'],
      ['Хор 2', 'choir'],
      ['Chant (low)', 'chant'],
      ['Monks', 'chant'],
      ['Throat singers', 'chant'],
      // (the player names a line with none "Voice 1": that is not a choir)
      ['Voice 1', null],
      ['Violin', null],
      ['Default', null],
      ['Melody', null],
      ['', null],
    ];
    for (const [name, id] of cases) expect(router.byName(name)?.id ?? null, name).toBe(id);
  });

  it('plays a drum by stroke: the written note on its own channel, a kit key, else low or high', () => {
    const tapan = router.byId('tapan');
    expect(strokeOf(tapan, 60)!.id).toBe('kukuda');
    expect(strokeOf(tapan, 72)!.id).toBe('prachka');
    expect(strokeOf(tapan, 73)!.id).toBe('prachka-rim');
    expect(strokeOf(tapan, 36)!.id).toBe('kukuda');
    expect(strokeOf(tapan, 50)!.id).toBe('kukuda');
    expect(strokeOf(tapan, 79)!.id).toBe('prachka');
    // (D on the drum's own channel is its mute, as the tapan's; a kit key that is no written note: its stroke)
    expect(strokeOf(router.byId('tarabuka'), 62)!.id).toBe('mute');
    expect(strokeOf(router.byId('tarabuka'), 63)!.id).toBe('tek');
    expect(strokeOf(router.byId('kaval'), 60)).toBeNull();
  });

  it('tunes a drone two octaves under its tonic, inside its voice', () => {
    const { lo, hi } = VOICE('gaida-drone');
    expect(within(62 - 24, lo, hi)).toBe(38);
    expect(within(50 - 24, lo, hi)).toBe(38);
    const m = within(100 - 24, lo, hi);
    expect(m).toBeLessThanOrEqual(hi);
    expect((100 - m) % 12).toBe(0);
  });
});

describe('a file’s lines and their names', () => {
  it('names each channel by the first named track that plays on it, read as UTF-8', () => {
    const s = parseSmf(smf([named('Tune').concat([0, 0xff, 0x2f, 0]), track('Гайда', 1, [62]), track('Tapan', 9, [36])]));
    expect(s.channelNames[1]).toBe('Гайда');
    expect(s.channelNames[9]).toBe('Tapan');
    expect(s.channelNames[0]).toBe('');
  });
});

describe('the synthesizer and the folk bank', () => {
  it('leaves a General MIDI file as it was', async () => {
    const gm = await createGM(ctx(), { studio: false });
    gm.programChange(0, 73);
    gm.noteOn(0, 74, 90);
    await settle();
    expect(ons('flute')).toEqual([74]);
    expect(gm.channels[0]).toMatchObject({ program: 73, bank: 0, id: null, kind: 'model' });
  });

  it('a relative controller sent before the engine says its params is set again from the model’s own once it does', async () => {
    const gm = await createGM(ctx(), { studio: false });
    gm.controlChange(0, 0, FOLK_BANK);
    gm.programChange(0, router.byId('choir').program);
    gm.controlChange(0, 79, 32); // the vowel, a quarter of the way: halfway from /u/ (0) to the model's own /a/ (2)
    gm.noteOn(0, 69, 90);
    await settle();
    const f = of('choir')[0];
    f.set.length = 0;
    f.ready();
    await settle();
    expect(f.set.filter((p) => 'vowel' in p).at(-1)).toEqual({ vowel: 1 });
    // and from then on, from the model's own, never from the last value sent
    gm.controlChange(0, 79, 32);
    gm.controlChange(0, 79, 32);
    await settle();
    expect(f.set.filter((p) => 'vowel' in p).at(-1)).toEqual({ vowel: 1 });
  });

  it('takes a folk instrument by bank select and program change, and says what it is played on', async () => {
    const gm = await createGM(ctx(), { studio: false });
    gm.controlChange(0, 0, FOLK_BANK);
    gm.programChange(0, router.byId('zurna').program);
    gm.noteOn(0, 69, 90);
    await settle();
    expect(ons('zurna')).toEqual([69]);
    expect(gm.channels[0]).toMatchObject({ bank: FOLK_BANK, id: 'zurna', name: 'Zurna', kind: 'model' });
  });

  it('routes a line by its name over the file’s program, and a kept program over both', async () => {
    const gm = await createGM(ctx(), { studio: false });
    gm.name(2, 'Kaval');
    gm.programChange(2, 0); // a piano by number: the name wins
    gm.noteOn(2, 74, 90);
    await settle();
    expect(ons('kaval')).toEqual([74]);
    expect(of('piano')).toEqual([]);
    await gm.lockProgram(2, 'gadulka');
    gm.noteOn(2, 76, 90);
    await settle();
    expect(ons('gadulka')).toEqual([76]);
    expect(gm.channels[2].id).toBe('gadulka');
    await gm.lockProgram(2, null);
    gm.name(2, null);
    gm.noteOn(2, 60, 90);
    await settle();
    expect(ons('piano')).toEqual([60]);
  });

  it('plays the gaida’s chanter with its drone under it, from the first note until it stops', async () => {
    const gm = await createGM(ctx(), { studio: false });
    gm.name(1, 'Gaida');
    gm.drone(1, 62); // D
    gm.noteOn(1, 64, 90);
    gm.noteOff(1, 64);
    gm.noteOn(1, 66, 90);
    await settle();
    expect(ons('gaida')).toEqual([64, 66]);
    // one drone, D two octaves down, however many notes
    expect(ons('gaida-drone')).toEqual([38]);
    // the chanter's bend (a tuned step) bends the chanter, never the drone's pipe
    gm.pitchBend(1, 8192 + 1024);
    await settle();
    expect(of('gaida')[0].calls.some((c) => c[0] === 'bend')).toBe(true);
    expect(of('gaida-drone')[0].calls.some((c) => c[0] === 'bend')).toBe(false);
    gm.controlChange(1, 120, 0);
    await settle();
    expect(of('gaida-drone')[0].calls.some((c) => c[0] === 'off' && c[1] === 38)).toBe(true);
    // no drone when it is asked for none
    gm.drone(1, false);
    gm.noteOn(1, 64, 90);
    await settle();
    expect(ons('gaida-drone')).toEqual([38]);
  });

  it('strikes a drum channel’s strokes, not its pitches, and lets a short stroke go', async () => {
    const gm = await createGM(ctx(), { studio: false });
    gm.name(3, 'Tapan');
    gm.noteOn(3, 60, 100);
    gm.noteOn(3, 72, 60);
    gm.noteOff(3, 60);
    await settle();
    const t = of('tapan')[0].calls;
    // (its own model: the keys are its strokes, the kukuda's 60 and the prachka's 72)
    expect(t.filter((c) => c[0] === 'on').map((c) => c[1])).toEqual([60, 72]);
    // the beater's stroke rings (its note-off is not taken)
    expect(t.filter((c) => c[0] === 'off').map((c) => c[1])).not.toContain(60);
  });

  it('plays the folk kit on channel 10 when the folk bank is selected there, the GM kit when not', async () => {
    const gm = await createGM(ctx(), { studio: false });
    gm.noteOn(9, 64, 100); // GM's low conga: nothing here plays it
    await settle();
    expect(made).toEqual([]);
    gm.controlChange(9, 0, FOLK_BANK);
    gm.noteOn(9, 64, 100); // the tarabuka's doum
    gm.noteOn(9, 54, 100); // the daire's jingles
    await settle();
    // (the tarabuka's own model: its doum is its key 60)
    expect(ons('tarabuka')).toEqual([60]);
    expect(ons('daire')).toEqual([73]);
    expect(gm.channels[9].name).toBe('Folk kit');
  });

  it('loads a file whose tracks are named for folk instruments, making those players and no others', async () => {
    const gm = await createGM(ctx(), { studio: false });
    const file = smf([named('Tune').concat([0, 0xff, 0x2f, 0]), track('Kaval', 0, [74, 76]), track('Гайда', 1, [62, 64, 62]), track('Тъпан', 2, [60, 72])]);
    await gm.load(file);
    expect(made.map((f) => f.instrument).sort()).toEqual(['gaida', 'gaida-drone', 'kaval', 'tapan']);
    expect(gm.channels.slice(0, 3).map((c) => c.id)).toEqual(['kaval', 'gaida', 'tapan']);
    // the drone's tonic is the line's last note: D
    gm.noteOn(1, 64, 90);
    await settle();
    expect(ons('gaida-drone')).toEqual([38]);
  });
});
