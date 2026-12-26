// Dzhambore as a sound output: the same shape as artistmodelstudio's built-in General MIDI sound
// (src/score/outputs/gm.js), so it can stand beside it or in its place.
//
//   const out = createDzhamboreOutput();
//   await out.resume();                     // from a click: browsers start audio only after one
//   out.send([0x90, 74, 96], atMs);         // atMs: a performance.now() time; left out or past: now
//   out.setProgram(1, 'kaval');             // channels 1…16; an id, or a General MIDI number 0…127
//   out.clear();                            // everything silent, nothing still to come
//
// Any host that sends MIDI bytes with performance.now() times can use it.

export function createDzhamboreOutput({ engine = 'https://languel.github.io/dzhambore/engine/', programs = {}, onError = console.error } = {}) {
  let ctx = null, synth = null, starting = null;
  const chosen = { ...programs };
  const lock = (ch) => synth.lockProgram(ch - 1, chosen[ch]);

  const start = () => (starting ??= (async () => {
    const { createSynth } = await import(/* @vite-ignore */ `${engine}dzhambore.js`);
    const made = await createSynth(ctx, { worklet: `${engine}worklet.js` });
    made.output.connect(ctx.destination);
    synth = made;
    await Promise.all(Object.keys(chosen).map((ch) => lock(+ch)));
  })().catch((e) => {
    starting = null;
    throw e;
  }));

  return {
    id: 'dzhambore',
    name: 'Dzhambore',
    /** load the engine and start the audio: call it from a click */
    async resume() {
      ctx ??= new AudioContext({ latencyHint: 'interactive' });
      const running = ctx.resume(); // (before any wait: Safari wants it inside the click)
      await start();
      await running;
      return ctx.state;
    },
    get ready() { return Boolean(synth); },
    /** the synth itself: its controls by name, the mixing desk, onNote */
    get synth() { return synth; },
    send(bytes, atMs) {
      if (!synth) return; // not started: nothing sounds, nothing is queued
      const ahead = Number.isFinite(atMs) ? (atMs - performance.now()) / 1000 : 0;
      synth.send(Uint8Array.from(bytes), ctx.currentTime + Math.max(0, ahead));
    },
    setProgram(channel, program) {
      chosen[channel] = program;
      if (synth) lock(channel).catch(onError);
    },
    clear() {
      synth?.panic();
    },
    async close() {
      synth?.dispose();
      synth = starting = null;
      await ctx?.close();
      ctx = null;
    },
  };
}
