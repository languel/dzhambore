import { describe, expect, it } from 'vitest';
import abcjs from 'abcjs';
import { blankMarks, liltWarp, noise, performAbc, readPlay, swingWarp } from '../src/perform.ts';
import { EXAMPLES } from '../src/examples.ts';

interface N { ch: number; pitch: number; vel: number; on: number; off: number; bend: number }

/** a performed file's notes in seconds (its one tempo), with the pitch bend each began under */
function notes(b: Uint8Array): N[] {
  const ppq = (b[12] << 8) | b[13];
  let us = 500000;
  const out: N[] = [];
  const u32 = (p: number) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
  for (let p = 14; p + 8 <= b.length; ) {
    const end = p + 8 + u32(p + 4);
    let q = p + 8, t = 0;
    const open = new Map<number, N>(), bend = new Map<number, number>();
    const vlq = () => { let v = 0, c: number; do { c = b[q++]; v = (v << 7) | (c & 127); } while (c & 128); return v; };
    while (q < end) {
      t += vlq();
      const st = b[q];
      if (st === 0xff) { const type = b[q + 1]; q += 2; const n = vlq(); if (type === 0x51) us = (b[q] << 16) | (b[q + 1] << 8) | b[q + 2]; q += n; continue; }
      const ty = st & 0xf0, ch = st & 15, s = (t * us) / ppq / 1e6;
      if (ty === 0xe0) bend.set(ch, b[q + 1] | (b[q + 2] << 7));
      if (ty === 0x90 && b[q + 2] > 0) { const n = { ch, pitch: b[q + 1], vel: b[q + 2], on: s, off: s, bend: bend.get(ch) ?? 8192 }; open.set(ch * 128 + b[q + 1], n); out.push(n); }
      else if (ty === 0x80 || ty === 0x90) { const n = open.get(ch * 128 + b[q + 1]); if (n) { n.off = s; open.delete(ch * 128 + b[q + 1]); } }
      q += ty === 0xc0 || ty === 0xd0 ? 2 : 3;
    }
    p = end;
  }
  return out.sort((a, b) => a.on - b.on || a.ch - b.ch);
}

interface E { ch: number; type: number; d1: number; d2: number; s: number }
/** every channel event, in seconds */
function events(b: Uint8Array): E[] {
  const ppq = (b[12] << 8) | b[13], us = 500000, out: E[] = [];
  const u32 = (p: number) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
  for (let p = 14; p + 8 <= b.length; ) {
    const end = p + 8 + u32(p + 4);
    let q = p + 8, t = 0;
    const vlq = () => { let v = 0, c: number; do { c = b[q++]; v = (v << 7) | (c & 127); } while (c & 128); return v; };
    while (q < end) {
      t += vlq();
      const st = b[q];
      if (st === 0xff) { q += 2; const n = vlq(); q += n; continue; }
      const ty = st & 0xf0;
      out.push({ ch: st & 15, type: ty, d1: b[q + 1], d2: ty === 0xc0 ? 0 : b[q + 2], s: (t * us) / ppq / 1e6 });
      q += ty === 0xc0 || ty === 0xd0 ? 2 : 3;
    }
    p = end;
  }
  return out;
}

const tune = (head: string, body: string) => `X:1\nT:t\n${head}\nK:G\nV:1 name="Gaida"\n%%MIDI program 109\n[V:1] ${body}`;

describe('performed ABC', () => {
  it('a grace is a cut of 30 ms on the beat, at any tempo; the note waits for it', () => {
    for (const q of [46, 180]) {
      const n = notes(performAbc(tune(`M:4/4\nL:1/8\nQ:1/4=${q}`, '{a}G4 {cb}c4 |]')));
      expect(n[0].pitch).toBe(81);
      expect(n[0].off - n[0].on).toBeCloseTo(0.03, 3);
      expect(n[1].on).toBeCloseTo(0.03, 3);
      // two graces: 60 ms before the note they lead to, which begins 60 ms after its beat
      const beat = (4 * 60) / q / 2;
      expect(n[2].on).toBeCloseTo(beat, 3);
      expect(n[4].on).toBeCloseTo(beat + 0.06, 3);
    }
    const slow = notes(performAbc(tune('M:4/4\nL:1/8\nQ:1/4=46\n%play graces 20', '{a}G4 |]')));
    expect(slow[0].off - slow[0].on).toBeCloseTo(0.02, 3);
  });

  it('an additive meter lilts: its 3 held 1.4 × a 2, the bar its own length, every voice together', () => {
    const abc = `X:1\nT:t\nM:2+2+3/8\nL:1/8\nQ:1/8=300\nK:D\nV:1 name="Kaval"\n%%MIDI program 73\nV:2 name="Tapan"\n%%MIDI program 116\n[V:1] ddddddd | d7 |]\n[V:2] C2 C2 C3 | C7 |]`;
    const n = notes(performAbc(abc));
    const on = (ch: number) => n.filter((x) => x.ch === ch).map((x) => x.on);
    const kaval = on(0), tapan = on(1), e = 0.2; // an eighth at 300
    const bar = 7 * e;
    expect(kaval[7]).toBeCloseTo(bar, 3);
    const two = kaval[2] - kaval[0], three = kaval[7] - kaval[4];
    expect(three / two).toBeCloseTo(1.4, 2);
    expect(tapan.slice(0, 3)).toEqual([kaval[0], kaval[2], kaval[4]]);
    // inside the 3, its eighths evenly
    expect(kaval[5] - kaval[4]).toBeCloseTo(kaval[6] - kaval[5], 6);
    // even when asked: 1.5
    const even = notes(performAbc(abc.replace('K:D', '%play lilt 1.5\nK:D'))).filter((x) => x.ch === 0).map((x) => x.on);
    even.slice(0, 7).forEach((t, i) => expect(t).toBeCloseTo(i * e, 6));
  });

  it('accents a group’s first note in an additive meter, not a voice held at one velocity', () => {
    const abc = `X:1\nT:t\nM:2+3/8\nL:1/8\nQ:1/8=300\nK:D\nV:1 name="Kaval"\n%%MIDI program 73\nV:2 name="Gaida"\n%play velocity 90\n%%MIDI program 109\n[V:1] ddddd |]\n[V:2] {e}ddddd |]`;
    const n = notes(performAbc(abc));
    const k = n.filter((x) => x.ch === 0).map((x) => x.vel);
    expect(k[0]).toBeGreaterThan(k[1]);
    expect(k[2]).toBeGreaterThan(k[1]);
    expect(k[2]).toBeGreaterThan(k[3]);
    expect(new Set(n.filter((x) => x.ch === 1).map((x) => x.vel))).toEqual(new Set([90]));
  });

  it('tunes a pitch class by a pitch bend before its note, and back', () => {
    const n = notes(performAbc(tune('M:4/4\nL:1/4\nQ:1/4=120', 'F G f g |]').replace('[V:1]', '%play tuning F#-20 G+30\n[V:1]')));
    // K:G: F is F♯
    expect(n.map((x) => x.bend)).toEqual([8192 - 819, 8192 + 1229, 8192 - 819, 8192 + 1229]);
    expect(notes(performAbc(tune('M:4/4\nL:1/4\nQ:1/4=120', 'F G |]'))).map((x) => x.bend)).toEqual([8192, 8192]);
    expect(readPlay('%play tuning Eb+15\nV:1\n%play tuning B-10').tuning.get(0)![11]).toBe(-10);
  });

  it('keeps abcjs’s own tempo for every meter (its MIDI took a sixteenth meter’s four times too fast)', () => {
    const n = notes(performAbc(tune('M:2+2+3+2+2/16\nL:1/16\nQ:1/16=640\n%play lilt 1.5', 'd2 d2 ddd d2 d2 | d11 |]')));
    expect(n[7].on).toBeCloseTo((11 * 60) / 640, 3);
    const free = notes(performAbc(tune('M:none\nL:1/8\nQ:1/4=46', 'G2 A2 B4 |]')));
    expect(free[1].on).toBeCloseTo(60 / 46, 3);
  });

  it('every example: a track a voice, each on its own channel, with notes', () => {
    for (const ex of EXAMPLES) {
      const n = notes(performAbc(ex.abc));
      const voices = [...ex.abc.matchAll(/^V:(\S+)/gm)].length || 1;
      expect(new Set(n.map((x) => x.ch)).size, ex.id).toBe(voices);
      expect(n.every((x) => x.off > x.on), ex.id).toBe(true);
    }
  });

  it('the lilt’s map keeps the groups’ edges in order and the bar’s ends where they were', () => {
    const w = liltWarp([2, 2, 3, 2, 2], 1.3);
    expect(w(0)).toBe(0);
    expect(w(11)).toBeCloseTo(11, 9);
    for (let u = 0; u < 11; u += 0.5) expect(w(u + 0.5)).toBeGreaterThan(w(u));
  });

  it('swing: each pair long-short at the ratio, the beat kept; not in an additive meter', () => {
    const n = notes(performAbc(tune('M:4/4\nL:1/8\nQ:1/4=60\n%play swing 2', 'GGGG GGGG |]')));
    expect(n.slice(0, 4).map((x) => +x.on.toFixed(3))).toEqual([0, 0.667, 1, 1.667]);
    expect(n[0].off).toBeCloseTo(0.667, 3);
    const s16 = notes(performAbc(tune('M:2/4\nL:1/16\nQ:1/4=60\n%play swing 1.5 1/16', 'GGGG GGGG |]')));
    expect(s16[1].on).toBeCloseTo(0.3, 3);
    expect(s16[2].on).toBeCloseTo(0.5, 3);
    const w = swingWarp(1.7, 1 / 8);
    for (let x = 0; x < 1; x += 0.01) expect(w(x + 0.01)).toBeGreaterThan(w(x));
    // 2+2+3/8 has its lilt and no swing
    const abc = `X:1\nT:t\nM:2+2+3/8\nL:1/8\nQ:1/8=300\n%play swing 2\n%play lilt 1.5\nK:D\nV:1\n[V:1] ddddddd |]`;
    expect(notes(performAbc(abc))[1].on).toBeCloseTo(0.2, 3);
  });

  it('the noise: seeded, smooth, within ±1', () => {
    let max = 0;
    for (let x = 0; x < 50; x += 0.01) {
      const v = noise(3, 1, x);
      max = Math.max(max, Math.abs(v));
      expect(Math.abs(noise(3, 1, x + 0.01) - v)).toBeLessThan(0.05);
    }
    expect(max).toBeLessThanOrEqual(1);
    expect(max).toBeGreaterThan(0.4);
    expect(noise(3, 1, 7.3)).toBe(noise(3, 1, 7.3));
    expect(noise(3, 1, 7.3)).not.toBe(noise(4, 1, 7.3));
    expect(noise(3, 1, 7.3)).not.toBe(noise(3, 2, 7.3));
  });

  const band = (live: string) => `X:1\nT:Band\nM:2/4\nL:1/16\nQ:1/4=120\n${live || '%'}\nK:G\nV:1 name="Kaval"\n%play tuning F+30\n%%MIDI program 73\nV:2 name="Gaida"\n%play velocity 96\n%%MIDI program 109\nV:3 name="Tapan"\n%%MIDI program 116\n` +
    `[V:1] ${'GABc defg '.repeat(16)}|]\n[V:2] ${'{a}G2{a}G2 {B}A2{c}B2 '.repeat(16)}|]\n[V:3] ${'C2c2 C2c2 '.repeat(16)}|]`;

  it('live 0 is the reading as it was; a seed is one performance, another seed another', () => {
    expect(performAbc(band('%play live 0'))).toEqual(performAbc(band('')));
    expect(performAbc(band('%play live 0.8'))).toEqual(performAbc(band('%play live 0.8')));
    expect(performAbc(band('%play live 0.8\n%play seed 2'))).not.toEqual(performAbc(band('%play live 0.8')));
  });

  it('live: time, level, pitch and the models’ controls move, within their bounds, nothing out of order', () => {
    const plain = notes(performAbc(band(''))), live = notes(performAbc(band('%play live 1')));
    expect(live.length).toBe(plain.length);
    for (const ch of [0, 1, 2]) {
      const a = plain.filter((x) => x.ch === ch), b = live.filter((x) => x.ch === ch);
      let moved = 0;
      for (let i = 0; i < a.length; i++) {
        const d = b[i].on - a[i].on;
        expect(Math.abs(d)).toBeLessThan(0.06 * 2 + 0.016 + 0.002);
        moved = Math.max(moved, Math.abs(d));
        if (i) expect(b[i].on).toBeGreaterThanOrEqual(b[i - 1].on);
        // joined notes stay joined
        if (Math.abs(a[i].off - a[i + 1]?.on) < 1e-6) expect(b[i].off).toBeCloseTo(b[i + 1].on, 3);
      }
      expect(moved).toBeGreaterThan(0.005);
    }
    // the voices that began together part by milliseconds
    const k0 = live.filter((x) => x.ch === 0), t0 = live.filter((x) => x.ch === 2);
    expect(Math.max(...t0.map((t, i) => Math.abs(t.on - k0[2 * i]?.on || 0)))).toBeGreaterThan(0.002);
    // the kaval's level moves; the bag's does not
    const vels = new Set(live.filter((x) => x.ch === 0).map((x) => x.vel));
    expect(vels.size).toBeGreaterThan(5);
    expect(new Set(live.filter((x) => x.ch === 1).map((x) => x.vel))).toEqual(new Set([96]));
    const ev = events(performAbc(band('%play live 1')));
    const cc = (ch: number, n: number) => ev.filter((e) => e.type === 0xb0 && e.ch === ch && e.d1 === n).map((e) => e.d2);
    const bends = (ch: number) => ev.filter((e) => e.type === 0xe0 && e.ch === ch).map((e) => (((e.d1 | (e.d2 << 7)) - 8192) / 8192) * 200);
    for (const [ch, amp] of [[0, 8], [1, 12]]) {
      const f = cc(ch, 71);
      expect(f.length).toBeGreaterThan(5);
      expect(Math.max(...f.map((v) => Math.abs(v - 64)))).toBeLessThanOrEqual(amp);
      expect(Math.max(...cc(ch, 74).map((v) => Math.abs(v - 64)))).toBeLessThanOrEqual(8);
    }
    // the pitch drifts round the tuning: the kaval's F +30, its others 0; the bag's further
    const kb = bends(0);
    expect(kb.length).toBeGreaterThan(20);
    expect(Math.min(...kb)).toBeGreaterThanOrEqual(-6.1);
    expect(Math.max(...kb)).toBeLessThanOrEqual(36.1);
    expect(Math.max(...bends(1).map(Math.abs))).toBeLessThanOrEqual(9.1);
    // a drum's strokes land in different places, and it is never bent
    expect(new Set(cc(2, 79)).size).toBeGreaterThan(3);
    expect(bends(2)).toEqual([]);
  });

  it('%play cc: a controller set as the voice begins, or swept from its first note to its last', () => {
    const abc = `X:1\nT:cc\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nV:1 name="Choir"\n%play cc 82 127\n%play cc 79 0>127\n%%MIDI program 52\n[V:1] C D E F | G A B c |]`;
    expect(readPlay(abc).cc.get(0)).toEqual([{ cc: 82, from: 127, to: 127 }, { cc: 79, from: 0, to: 127 }]);
    const ev = events(performAbc(abc));
    const on = ev.filter((e) => e.type === 0x90 && e.d2 > 0);
    const c82 = ev.filter((e) => e.type === 0xb0 && e.d1 === 82);
    expect(c82.map((e) => e.d2)).toEqual([127]);
    expect(c82[0].s).toBeLessThanOrEqual(on[0].s);
    const c79 = ev.filter((e) => e.type === 0xb0 && e.d1 === 79);
    // (from 0 at the start to 127 by the last note's end, never going back)
    expect(c79[0].d2).toBe(0);
    expect(c79.at(-1)!.d2).toBe(127);
    expect(c79.at(-1)!.s).toBeCloseTo(on.at(-1)!.s + 0.5, 1);
    for (let i = 1; i < c79.length; i++) expect(c79[i].d2).toBeGreaterThanOrEqual(c79[i - 1].d2);
  });

  it('every pitch a voice is tuned on is one it plays', () => {
    for (const ex of EXAMPLES) {
      const play = readPlay(ex.abc), n = notes(performAbc(ex.abc));
      for (const [v, cents] of play.tuning) {
        const pcs = new Set(n.filter((x) => x.ch === v).map((x) => x.pitch % 12));
        cents.forEach((c, pc) => { if (c) expect(pcs.has(pc), `${ex.id} voice ${v + 1}: pitch class ${pc} is tuned and never played`).toBe(true); });
      }
    }
  });

  it('a knob over the tune: live scales its voices, sets a tune that asks for none, 0 is the reading', () => {
    const asks = band('%play live 0.5');
    expect(performAbc(asks, { live: 0.5 })).toEqual(performAbc(asks));
    expect(performAbc(asks, { live: 1 })).toEqual(performAbc(band('%play live 1')));
    expect(performAbc(asks, { live: 0 })).toEqual(performAbc(band('')));
    expect(performAbc(band(''), { live: 0.7 })).toEqual(performAbc(band('%play live 0.7')));
  });
});

describe('words', () => {
  const abc = 'X:1\nT:words\nM:4/4\nL:1/4\nQ:1/4=60\nK:C\nV:1 nm="Choir"\n|: C D E2 :| G2 A2 |\nw: Зла-ти ст-рах * | mmm a_\n';
  const words = (b: Uint8Array) => events(b).filter((e) => e.type === 0xb0 && e.d1 >= 87 && e.d1 <= 89);
  it('sends each syllable’s vowel and onset before its note, its coda before the note ends, and starts the note ahead of the beat', () => {
    const b = performAbc(abc);
    const ev = words(b);
    const ns = notes(b);
    // "Зла": z, l before the first note, its vowel /a/ (2 → 51)
    const first = ev.filter((e) => e.s < 0.5);
    expect(first.filter((e) => e.d1 === 87).map((e) => e.d2)).toEqual([10, 20]);
    expect(first.find((e) => e.d1 === 89)!.d2).toBe(51);
    // "ти": the vowel on the beat (1 s), its t (65 ms and 15 of breath) ahead; the note before let go there
    expect(ns[1].on).toBeCloseTo(0.92, 2);
    expect(ns[0].off).toBeCloseTo(0.92, 2);
    // "ст" has no vowel and nothing to hum on: sung on ъ (3 → 76), its s and t before it, neither held
    const st = ev.filter((e) => Math.abs(e.s - ns[2].on) < 1e-3);
    expect(st.find((e) => e.d1 === 89)!.d2).toBe(76);
    expect(st.filter((e) => e.d1 === 87).map((e) => e.d2)).toEqual([9, 3]);
    // "рах" over G and A (a melisma): its х (x, 13) once, before the last note's end, which comes early for it
    const coda = ev.filter((e) => e.d1 === 88);
    expect(coda.map((e) => e.d2)).toEqual([13]);
    expect(coda[0].s).toBeCloseTo(ns[ns.length - 1].off, 3);
    expect(ns[ns.length - 1].off).toBeLessThan(12);
  });
  it('hums a syllable with no vowel on its m, sings the second verse on the repeat, and leaves a voice with no lyrics as it was', () => {
    const hum = words(performAbc('X:1\nT:h\nM:4/4\nL:1/4\nK:C\nC2 D2|\nw: mmm ла\n'));
    expect(hum.some((e) => e.d1 === 87 && e.d2 === 17 + 64)).toBe(true);
    const two = 'X:1\nT:v\nM:4/4\nL:1/4\nK:C\n|: C D :|\nw: ма ня\nw: ло ни\n';
    expect(words(performAbc(two)).filter((e) => e.d1 === 89).map((e) => e.d2)).toEqual([51, 51, 25, 127]);
    const plain = 'X:1\nT:p\nM:4/4\nL:1/4\nK:C\n|: C D :|\n';
    expect(words(performAbc(plain))).toHaveLength(0);
  });
});

describe('marks: a controller moved at a note', () => {
  const head = 'X:1\nT:m\nM:4/4\nL:1/4\nQ:1/4=60\nK:C\nV:1 nm="Choir"\n';
  const ccs = (b: Uint8Array, cc: number) => events(b).filter((e) => e.type === 0xb0 && e.d1 === cc).map((e) => [Math.round(e.s * 1000) / 1000, e.d2]);
  it('sets a value at its note, by a role’s name or a number, and blanks itself so abcjs neither prints nor warns of it', () => {
    const warn = (abc: string) => (abcjs.parseOnly(blankMarks(abc))[0].warnings ?? []) as string[];
    expect(ccs(performAbc(head + 'C !bright=90!D !cc11=40!E F |\n'), 74)).toEqual([[1, 90]]);
    expect(ccs(performAbc(head + 'C !bright=90!D !cc11=40!E F |\n'), 11)).toEqual([[2, 40]]);
    expect(warn(head + 'C !bright=90!D !vowel=i!E F |\n')).toEqual([]);
    expect(blankMarks(head + 'C !bright=90!D |\n')).toBe(head + 'C ' + ' '.repeat('!bright=90!'.length) + 'D |\n');
    // a name it does not know is left for abcjs, which warns of it
    expect(warn(head + 'C !shine=90!D |\n').length).toBeGreaterThan(0);
    // a vowel by its letter
    expect(ccs(performAbc(head + '!vowel=i!C D |\n'), 79)).toEqual([[0, 127]]);
    // on the first note of a bar (whose start, after the bar line, takes in the space before the mark)
    expect(ccs(performAbc(head + 'C D E F | !bright=90!G A B c |\n'), 74)).toEqual([[4, 90]]);
  });
  it('glides over its note, or on to the next mark of its name, in steps of 20 ms', () => {
    const over = ccs(performAbc(head + '!dynamic=40>100!C2 D2 |\n'), 76);
    expect(over[0]).toEqual([0, 40]);
    expect(over.at(-1)![1]).toBe(100);
    expect(over.at(-1)![0]).toBeCloseTo(2, 1);
    for (let k = 1; k < over.length; k++) expect(over[k][1]).toBeGreaterThan(over[k - 1][1]);
    const across = ccs(performAbc(head + '!bright=20>!C D E !bright=80!F |\n'), 74);
    expect(across[0]).toEqual([0, 20]);
    expect(across.at(-1)![1]).toBe(80);
    expect(across.at(-1)![0]).toBeGreaterThan(2.95);
    // halfway there at halfway (the last step sent by 1.5 s)
    const mid = across.filter((x) => (x[0] as number) <= 1.5).at(-1)!;
    expect(Math.abs((mid[1] as number) - 50)).toBeLessThanOrEqual(1);
  });
  it('under live, a mark on 74 is the centre the player moves round; it stops a %play cc sweep', () => {
    const lv = ccs(performAbc(head.replace('K:C', '%play live 1\nK:C') + '!bright=20!C D !bright=110!E F |\n'), 74);
    const early = lv.filter((x) => (x[0] as number) < 1.9).map((x) => x[1] as number);
    const late = lv.filter((x) => (x[0] as number) > 2.1).map((x) => x[1] as number);
    expect(Math.max(...early)).toBeLessThan(35);
    expect(Math.min(...late)).toBeGreaterThan(95);
    const sw = ccs(performAbc(head.replace('K:C', '%play cc 79 0>127\nK:C') + 'C D !vowel=e!E F |\n'), 79);
    expect(sw).toEqual([[0, 0], [2, 102]]);
  });
});

describe('a voice’s own tempo', () => {
  // two voices at 60 to the quarter: the second's notes against the first's
  const two = (v2: string, v1 = 'C C C C | C C C C | C4 |', extra = '') =>
    `X:1\nT:tp\nM:4/4\nL:1/4\nQ:1/4=60\n${extra}K:C\nV:1\n${v1}\nV:2\n${v2}\n`;
  // (both voices on one channel: the first sings C, the second E)
  const ch = (b: Uint8Array, c: number) => notes(b).filter((n) => n.pitch === (c ? 64 : 60));
  it('runs at its own pace from a mark, and blanks the mark', () => {
    const ns = ch(performAbc(two('!tempo=200!E E E E | E E E E | E4 |')), 1);
    expect(ns.map((n) => n.on)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].map((x) => expect.closeTo(x, 2)));
    expect(ns[0].off).toBeCloseTo(0.5, 2);
    expect(blankMarks('C !tempo=120>!D !meet!E !trill!F')).toBe('C ' + ' '.repeat('!tempo=120>!'.length) + 'D ' + ' '.repeat('!meet!'.length) + 'E !trill!F');
    // the first voice untouched
    expect(ch(performAbc(two('!tempo=200!E E E E | E E E E | E4 |')), 0).map((n) => n.on)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    // a %play tempo line under its V: header, the whole voice
    const all = ch(performAbc(two('E E E E | E E E E | E4 |').replace('V:2\n', 'V:2\n%play tempo 50\n')), 1);
    expect(all[1].on).toBeCloseTo(2, 2);
  });
  it('glides between tempi: an accelerando’s gaps shrink, steadily', () => {
    const ns = ch(performAbc(two('!tempo=100>!E E E E | E E E !tempo=150!E | E4 |')), 1);
    const gaps = ns.slice(1, 8).map((n, k) => n.on - ns[k].on);
    for (let k = 1; k < gaps.length; k++) expect(gaps[k]).toBeLessThan(gaps[k - 1]);
    expect(gaps[0]).toBeLessThan(1);
    expect(gaps[6]).toBeGreaterThan(1 / 1.5);
  });
  it('meets the others: the time since it left them scaled so it arrives on the beat, then a tempo', () => {
    const ns = ch(performAbc(two('E E !tempo=100>!E E | E E E !tempo=160!E | !meet!E4 |')), 1);
    expect(ns[0].on).toBe(0);
    expect(ns[1].on).toBeCloseTo(1, 2); // before it left, with the others
    expect(ns[8].on).toBeCloseTo(8, 2); // arrives with them
    // its rubato: slow at first, fast at the end, the same time in all
    const gaps = ns.slice(3, 8).map((n, k) => n.on - ns[k + 2].on);
    expect(gaps[0]).toBeGreaterThan(1);
    expect(gaps.at(-1)!).toBeLessThan(1);
    expect(ns[8].off).toBeCloseTo(12, 2); // a tempo after
  });
  it('waits for the others: ahead, it holds its note to the beat; a note before a rest stays ended', () => {
    const held = ch(performAbc(two('!tempo=200!E E E E | E E E E | !wait!E4 |')), 1);
    expect(held[7].on).toBeCloseTo(3.5, 2);
    expect(held[7].off).toBeCloseTo(8, 2); // held until they come
    expect(held[8].on).toBeCloseTo(8, 2);
    expect(held[8].off).toBeCloseTo(12, 2);
    const rest = ch(performAbc(two('!tempo=200!E E E E | E E E z | !wait!E4 |')), 1);
    expect(rest[6].off).toBeCloseTo(3.5, 2);
    expect(rest[7].on).toBeCloseTo(8, 2);
    // behind, a wait is a meet
    const late = ch(performAbc(two('!tempo=50!E E E E | E E E E | !wait!E4 |')), 1);
    expect(late[8].on).toBeCloseTo(8, 2);
  });
  it('sends no controller for a tempo, and the marks of a voice’s words still land on its notes', () => {
    const b = performAbc(two('!tempo=200!E E !bright=90!E E | E E E E | E4 |'));
    expect(events(b).filter((e) => e.type === 0xb0 && e.d1 > 119)).toEqual([]);
    const br = events(b).filter((e) => e.type === 0xb0 && e.d1 === 74);
    expect(br[0].s).toBeCloseTo(1, 2);
  });
});

describe('a slide mark, in cents', () => {
  it('sends CC 81 on the control map’s bipolar range: 64 none, a fifth up 101, an octave down 0', () => {
    const head = 'X:1\nT:s\nM:4/4\nL:1/4\nQ:1/4=60\nK:C\nV:1 nm="Choir"\n';
    const s = events(performAbc(head + '!slide=0>700!C2 !slide=0!D !slide=-1200!E |\n')).filter((e) => e.type === 0xb0 && e.d1 === 81);
    expect(s[0].d2).toBe(64);
    expect(Math.max(...s.map((e) => e.d2))).toBe(101);
    expect(s.find((e) => Math.abs(e.s - 2) < 1e-3)!.d2).toBe(64);
    expect(s.at(-1)!.d2).toBe(0);
  });
});
