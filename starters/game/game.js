// A game loop with a band in it. Three musicians stand in a field, each one instrument at a place in the world: you hear
// them from where you stand. The music is made as the game runs, and how fast you move changes how it is played.
//
// The parts to take: `Band` (instruments in space, notes scheduled ahead of the clock) and how `step` talks to it.

// Where the engine's built files are: your own copy, or 'https://languel.github.io/dzhambore/engine/'.
const ENGINE = new URL('../../engine/', import.meta.url).href;

// ---------------------------------------------------------------- the sound
const BEAT = 0.2; // an eighth, in seconds
const BAR = 7; // 7/8: 2+2+3
const AHEAD = 0.15; // notes are sent this far ahead: a slow frame then does not make a late note

const MUSICIANS = [
  { id: 'kaval', x: -9, z: -6, color: '#8fd0c0', notes: [74, null, 77, null, 81, 79, 77], hold: 0.9 },
  { id: 'gadulka', x: 9, z: -5, color: '#f2c14e', notes: [62, null, 65, null, 69, null, null], hold: 1.8 },
  { id: 'tapan', x: 0, z: 9, color: '#e0785a', notes: 'low', hold: 0.5 },
];

class Band {
  static async create(ctx) {
    const { createEngine, SETS } = await import(`${ENGINE}dzhambore.js`);
    const engine = createEngine(ctx, { worklet: `${ENGINE}worklet.js`, sets: SETS });
    const players = await Promise.all(MUSICIANS.map(async (m) => {
      const instrument = await engine.create(m.id, { params: { room: 0 } }); // no room of its own: the world is outside
      const panner = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 3, rolloffFactor: 1.4, positionX: m.x, positionY: 1, positionZ: m.z });
      instrument.output.connect(panner).connect(ctx.destination);
      await instrument.ready;
      return { ...m, instrument, flash: 0 };
    }));
    return new Band(ctx, players);
  }
  constructor(ctx, players) {
    this.ctx = ctx;
    this.players = players;
    this.beat = 0;
    this.next = ctx.currentTime + 0.1; // when the next beat is due, on the audio clock
    this.due = []; // notes sent and not yet heard: the picture waits for them
  }
  /** where the listener stands, and which way is forward (here always up the screen) */
  listen(x, z) {
    const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(x, t, 0.03);
      l.positionY.setTargetAtTime(1, t, 0.03);
      l.positionZ.setTargetAtTime(z, t, 0.03);
    } else l.setPosition(x, 1, z); // (older Safari and Firefox)
  }
  /** once a frame: send what is due soon. `energy` 0…1 is the game's */
  update(energy) {
    const { ctx } = this;
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.02; // (the tab was asleep: go on from now)
    for (; this.next < ctx.currentTime + AHEAD; this.next += BEAT, this.beat++) {
      const i = this.beat % BAR, strong = i === 0 || i === 2 || i === 4;
      for (const p of this.players) {
        const note = p.notes === 'low' ? (strong ? p.instrument.def.centre : null) : p.notes[i];
        if (note === null) continue;
        const velocity = Math.round(55 + 60 * energy + (strong ? 10 : 0));
        p.instrument.noteOn(note, Math.min(127, velocity), this.next);
        p.instrument.noteOff(note, this.next + BEAT * p.hold);
        this.due.push({ p, time: this.next });
      }
    }
    this.due = this.due.filter(({ p, time }) => time > ctx.currentTime || void (p.flash = 1));
  }
}

// ---------------------------------------------------------------- the game
const canvas = document.querySelector('canvas'), g = canvas.getContext('2d');
const me = { x: 0, z: 2, speed: 0 };
const keys = new Set();
let pointer = null, band = null, ctx = null;

const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
addEventListener('keydown', (e) => KEYS[e.key] && (keys.add(e.key), e.preventDefault()));
addEventListener('keyup', (e) => keys.delete(e.key));
addEventListener('blur', () => keys.clear());
canvas.onpointerdown = canvas.onpointermove = (e) => { if (e.buttons) pointer = [e.clientX, e.clientY]; };
canvas.onpointerup = canvas.onpointercancel = () => (pointer = null);

const scale = () => Math.min(innerWidth, innerHeight) / 28;
const toScreen = (x, z) => [innerWidth / 2 + x * scale(), innerHeight / 2 + z * scale()];

function step(dt) {
  let dx = 0, dz = 0;
  for (const k of keys) { dx += KEYS[k][0]; dz += KEYS[k][1]; }
  if (pointer) {
    const [x, y] = toScreen(me.x, me.z);
    dx = pointer[0] - x;
    dz = pointer[1] - y;
    if (Math.hypot(dx, dz) < 8) dx = dz = 0;
  }
  const length = Math.hypot(dx, dz);
  me.speed += ((length ? 1 : 0) - me.speed) * Math.min(1, dt * 2); // eases in and out: the music follows it
  if (length) {
    me.x = Math.max(-13, Math.min(13, me.x + (dx / length) * 7 * dt));
    me.z = Math.max(-13, Math.min(13, me.z + (dz / length) * 7 * dt));
  }
  band?.listen(me.x, me.z);
  band?.update(me.speed);
  for (const p of band?.players ?? []) p.flash = Math.max(0, p.flash - dt * 4);
}

function draw() {
  const ratio = devicePixelRatio;
  if (canvas.width !== Math.round(innerWidth * ratio) || canvas.height !== Math.round(innerHeight * ratio)) {
    canvas.width = Math.round(innerWidth * ratio);
    canvas.height = Math.round(innerHeight * ratio);
  }
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, innerWidth, innerHeight);
  const dot = (x, z, r, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(...toScreen(x, z), r * scale(), 0, 7);
    g.fill();
  };
  g.font = '15px system-ui';
  g.textAlign = 'center';
  for (const p of band?.players ?? MUSICIANS) {
    dot(p.x, p.z, 0.8 + 0.5 * (p.flash ?? 0), p.color);
    const [x, y] = toScreen(p.x, p.z + 2.4);
    g.fillText(p.id, x, y);
  }
  dot(me.x, me.z, 0.5, '#f4eedc');
}

let last = performance.now();
requestAnimationFrame(function frame(now) {
  step(Math.min(0.1, (now - last) / 1000));
  last = now;
  draw();
  requestAnimationFrame(frame);
});

const button = document.querySelector('#start');
button.onclick = async () => {
  button.disabled = true;
  button.textContent = 'Loading…';
  ctx ??= new AudioContext(); // from the click: a browser asks for one
  ctx.resume();
  try {
    band = await Band.create(ctx);
    button.remove();
  } catch (e) {
    button.disabled = false;
    button.textContent = 'Try again';
    document.querySelector('#status').textContent = `The engine did not start: ${e.message}`;
  }
};
// A hidden tab draws no frames, so nothing would send the next notes: stop the clock with it.
document.addEventListener('visibilitychange', () => (document.hidden ? ctx?.suspend() : ctx?.resume()));
// (for a console and for the test of this page)
window.game = { me, get band() { return band; }, get ctx() { return ctx; } };
