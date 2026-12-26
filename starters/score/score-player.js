// A score that plays: ABC notation in, a drawn score or a piano roll out, its notes lit as they are heard. This file has
// no page of its own and names no id: give it an element. index.html beside it is one page round it.
//
//   const player = await createScorePlayer(element, { engine: 'https://…/engine/' });
//   player.open(abcText);
//   button.onclick = () => player.play();      // from a click: a browser asks for one before it makes sound
//   player.show('roll');                       // or 'score': the same place in the tune, drawn the other way
//
// How it works, and what to change for another notation or another synth: docs/SCORE.md.

export async function createScorePlayer(el, { engine, view = 'score', onError = console.error }) {
  // These two draw, and make no sound. The instruments are loaded at the first play.
  const [{ createScore, tuneFromAbc }, { createRoll }] = await Promise.all([import(`${engine}abc.js`), import(`${engine}roll.js`)]);

  let ctx, starting, synth;
  let tune = null; // what is on the page
  let loaded = null; // what the synth holds
  let asked = 0; // counts requests, so that one overtaken while the engine loads does nothing
  let state = 'stopped'; // stopped, loading, playing or paused
  const programs = new Map(); // channel → the program chosen in place of the tune's own

  // Two views of one tune. Each takes the time by at(seconds), and gives the time of a click.
  const boxes = { score: document.createElement('div'), roll: document.createElement('div') };
  el.replaceChildren(boxes.score, boxes.roll);
  const paper = boxes.score.appendChild(document.createElement('div')); // (abcjs sets this one's own style, display too)
  const views = {
    score: createScore(paper, { onClickNote: ({ seconds }) => seconds !== null && play(seconds) }),
    roll: createRoll(boxes.roll, { onSeek: play }),
  };
  let drawn = null; // the tune the score was last drawn for
  function show(name) {
    if (!views[name]) throw new RangeError(`no view "${name}": ${Object.keys(views).join(', ')}`);
    view = name;
    for (const [n, box] of Object.entries(boxes)) box.hidden = n !== view;
    // The score is measured as it is drawn, so it is drawn when it is seen.
    if (view === 'score' && tune && drawn !== tune) {
      views.score.render(tune.abc);
      drawn = tune;
    }
    if (state !== 'stopped' && synth && loaded === tune) views[view].at(synth.position);
  }

  function start() {
    ctx ??= new AudioContext();
    ctx.resume();
    return (starting ??= (async () => {
      const { createSynth } = await import(`${engine}dzhambore.js`);
      synth = await createSynth(ctx, { worklet: `${engine}worklet.js` });
      synth.output.connect(ctx.destination);
    })().catch((e) => {
      starting = null;
      throw e;
    }));
  }

  /** the tune's MIDI file into the synth, each line on its instrument */
  async function load() {
    const t = tune;
    if (loaded === t) return;
    loaded = null;
    for (let ch = 0; ch < 16; ch++) {
      synth.name(ch, t.voices.find((v) => v.channel === ch)?.name ?? null); // a line named "Kaval" is played on one
      await synth.lockProgram(ch, programs.get(ch) ?? null);
    }
    await synth.load(t.midi);
    loaded = t;
  }

  let working = Promise.resolve(); // one load at a time
  async function play(from) {
    if (!tune) return;
    const mine = ++asked;
    const at = from ?? (state === 'paused' ? synth.position : 0);
    synth?.pause();
    state = 'loading';
    try {
      await start();
      working = working.catch(() => {}).then(() => (mine === asked ? load() : undefined));
      await working;
      if (mine !== asked) return;
      synth.play(at);
      state = 'playing';
    } catch (e) {
      if (mine === asked) state = 'stopped';
      onError(e);
    }
  }
  function pause() {
    asked++;
    synth?.pause();
    state = loaded && loaded === tune ? 'paused' : 'stopped';
  }
  function stop() {
    asked++;
    synth?.stop();
    for (const v of Object.values(views)) v.clear();
    state = 'stopped';
  }

  // The synth's clock moves the light: what is lit is what is heard, also after a seek or a slow frame.
  let frame = requestAnimationFrame(function tick() {
    if (state === 'playing') {
      if (synth.playing) views[view].at(synth.position);
      else stop(); // the end
    }
    frame = requestAnimationFrame(tick);
  });

  return {
    /** show a tune (ABC text). Returns its lines: [{ id, name, channel }] */
    open(abc) {
      const next = tuneFromAbc(abc); // (throws where there is no tune: the old one stays)
      stop();
      programs.clear();
      tune = next;
      views.roll.render(tune.midi);
      show(view);
      return tune.voices;
    },
    play,
    pause,
    stop,
    /** 'score' or 'roll' */
    show,
    get view() { return view; },
    /** play a channel on another program, an id ('gadulka') or a General MIDI number; null: as the tune says */
    setProgram(channel, program) {
      if (program === null) programs.delete(channel);
      else programs.set(channel, program);
      loaded = null;
      if (state === 'playing') play(synth.position);
      else if (state === 'paused') stop();
    },
    get tune() { return tune; },
    get state() { return state; },
    get position() { return state === 'stopped' ? 0 : (synth?.position ?? 0); },
    get duration() { return loaded === tune ? (synth?.duration ?? 0) : 0; },
    /** the synth, once something has played: controls, the mixing desk, onNote */
    get synth() { return synth; },
    dispose() {
      cancelAnimationFrame(frame);
      stop();
      views.roll.dispose();
      synth?.dispose();
      ctx?.close();
      el.replaceChildren();
    },
  };
}
