// Tune: an ABC tune played by Dzhambore on the timeline, and an object that moves with its notes.
// In threeditor: select an object, Add Component → Add Script, paste this, press Play.
// @panel
// @param engine = "https://languel.github.io/dzhambore/engine/"
// @label engine = "Engine files"
// @param instrument = "kaval" (kaval|gaida|gadulka|tambura|accordion|choir)
// @label instrument = "First line plays"
// @param force = 0.5 (0..1)
// @label force = "Force"
// @param bounce = 0.4 (0..2)
// @label bounce = "Bounce with the notes"

const ABC = `X:1
T:Two lines
C:written for this starter (CC0)
M:7/8
L:1/8
Q:1/8=300
K:Ddor
V:1 name="Kaval"
V:2 name="Tambura" clef=bass
[V:1] !mf!a2 g2 f3 | e2 f2 d3 | f2 g2 a3 | g2 e2 d3 |
[V:2] D,2 A,2 D3 | A,2 E2 D3 | F,2 C2 F3 | C2 A,2 D,3 |
[V:1] a2 c'2 b3 | a2 g2 a3 | f2 e2 g3 | e2 c2 d3 |]
[V:2] F,2 C2 F3 | C2 E2 F3 | D,2 A,2 C3 | A,2 C2 D,3 |]`;

const object = this, home = this.scale.clone();
let context = null, synth = null, tune = null, duration = 0;
let wanted = false; // the timeline asks for sound (it may ask before the engine is loaded)
let from = 0, gone = false, lift = 0;
let coming = []; // notes sent to the synth and not yet heard

// The tune is what plays here: the timeline's play, pause and scrubbing go to it, and keyed animation follows it.
const transport = {
  get name() { return tune?.title ?? 'Tune'; },
  get time() { return synth?.playing ? synth.position : from; },
  get duration() { return duration; },
  get playing() { return synth?.playing ?? false; },
  get busy() { return wanted && ! synth; },
  play() {
    wanted = true;
    if ( ! synth || synth.playing ) return;
    context.resume();
    synth.play( from );
  },
  pause() {
    wanted = false;
    if ( synth?.playing ) { synth.pause(); from = synth.position; }
    coming = [];
  },
  seek( time ) {
    const on = synth?.playing;
    if ( on ) synth.pause();
    coming = [];
    from = time;
    if ( on ) synth.play( from );
  },
  still: move
};

async function start() {
  // A browser lets a page sound only after a click: the editor's Play is one.
  wanted = Boolean( navigator.userActivation?.hasBeenActive );
  player.setTransport?.( transport );
  try {
    context = new AudioContext();
    const [ { createSynth }, { tuneFromAbc } ] = await Promise.all( [ import( params.engine + 'dzhambore.js' ), import( params.engine + 'abc.js' ) ] );
    if ( gone ) return;
    const made = await createSynth( context, { worklet: params.engine + 'worklet.js' } );
    if ( gone ) return made.dispose();
    made.output.connect( context.destination );
    tune = tuneFromAbc( ABC );
    tune.voices.forEach( v => made.name( v.channel, v.name ) );
    await made.lockProgram( tune.voices[ 0 ].channel, params.instrument );
    await made.load( tune.midi );
    if ( gone ) return made.dispose();
    // A note is announced when it is sent, a little before it sounds: `time` says when, on the audio clock.
    made.onNote( note => note.on && coming.push( note ) );
    synth = made;
    duration = made.duration;
    steer();
    if ( wanted ) transport.play();
  } catch ( error ) {
    wanted = false;
    if ( ! gone ) console.error( 'Dzhambore did not start:', error );
  }
}

// Controller 71 is force on every instrument: breath, bow, how hard a string is plucked.
function steer() {
  for ( const v of tune?.voices ?? [] ) synth?.controlChange( v.channel, 71, Math.round( 127 * params.force ) );
}

function move( delta ) { // seconds
  if ( synth ) {
    const now = context.currentTime;
    for ( const note of coming ) if ( note.time <= now ) {
      lift = note.velocity / 127;
      player.streams?.emit( 'dzhambore.note', note ); // for Logic Nodes and other scripts
    }
    coming = coming.filter( note => note.time > now );
    if ( wanted && ! synth.playing ) { wanted = false; from = 0; } // the end
  }
  lift *= Math.exp( - delta * 6 );
  object.scale.copy( home ).multiplyScalar( 1 + params.bounce * lift );
}

function update( event ) { move( event.delta / 1000 ); }

async function setParameters( next ) {
  const other = next.instrument !== undefined && next.instrument !== params.instrument;
  Object.assign( params, next );
  steer();
  if ( ! other || ! synth ) return;
  const at = transport.time, on = synth.playing;
  synth.pause();
  await synth.lockProgram( tune.voices[ 0 ].channel, params.instrument );
  await synth.load( tune.midi );
  from = at;
  steer();
  if ( on && ! gone ) synth.play( from );
}

function stop() {
  gone = true;
  wanted = false;
  synth?.dispose();
  synth = null;
  context?.close();
  object.scale.copy( home );
}
