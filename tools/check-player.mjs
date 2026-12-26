// Open the built player page in Chromium, play a tune and one instrument of each category, and measure what comes out:
//   node tools/check-player.mjs http://127.0.0.1:4173/ [screenshot.png]
// Fails on a silent instrument, a clipped output or any error on the page.
import { chromium } from '@playwright/test';

const [url, shot] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: shot ? 2 : 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
// a MIDI keyboard with one knob to turn: window.knob(cc, value)
await page.addInitScript(() => {
  const port = Object.assign(new EventTarget(), { name: 'Test keyboard', id: 'test', type: 'input', state: 'connected' });
  navigator.requestMIDIAccess = async () => Object.assign(new EventTarget(), { inputs: new Map([['test', port]]) });
  window.knob = (cc, value) => port.dispatchEvent(Object.assign(new Event('midimessage'), { data: new Uint8Array([0xb0, cc, value]) }));
});
await page.goto(url);

/** the loudest sample of the synth's output over `ms` */
const peak = (ms) =>
  page.evaluate(async (ms) => {
    const s = window.synth, a = s.context.createAnalyser(), b = new Float32Array((a.fftSize = 2048));
    s.output.connect(a);
    let top = 0;
    for (const end = performance.now() + ms; performance.now() < end; await new Promise((r) => setTimeout(r, 20))) {
      a.getFloatTimeDomainData(b);
      for (const x of b) top = Math.max(top, Math.abs(x));
    }
    s.output.disconnect(a);
    return top;
  }, ms);
const heard = (what, p) => {
  console.log(`${what.padEnd(28)} peak ${p.toFixed(3)}`);
  if (!(p > 0.005)) errors.push(`${what} is silent`);
  if (p > 1) errors.push(`${what} clips (${p.toFixed(2)})`);
};

await page.click('#play');
await page.waitForFunction(() => window.synth?.playing, null, { timeout: 60000 });
heard('the tune', await peak(4000));
if (shot) await page.screenshot({ path: shot });
if (!(await page.locator('#score .lit').count())) errors.push('no note is lit in the score');
// the piano roll in the score's place, and back, while the tune goes on
const place = () => page.evaluate(() => (window.synth.playing ? window.synth.position : -1));
const before = await place();
await page.click('#view-roll');
if (!(await page.locator('#roll canvas').isVisible()) || (await page.locator('#score').isVisible())) errors.push('the piano roll does not take the score’s place');
const after = await place();
if (!(before >= 0 && after >= before && after < before + 2)) errors.push(`the place is lost in the change to the piano roll: ${before}, ${after}`);
await page.click('#view-score');
if (!(await page.locator('#score .lit').count())) errors.push('no note is lit after the change back to the score');
await page.click('#stop');

/** the first note of the keys, heard */
const tryKeys = async (what) => {
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.synth.panic());
  const note = +(await page.locator('.key').nth(7).getAttribute('data-note'));
  await page.evaluate((n) => window.synth.noteOn(15, n, 100), note);
  heard(what, await peak(1200));
  await page.evaluate((n) => window.synth.noteOff(15, n), note);
};
const expect = (what, ok) => {
  console.log(`${what.padEnd(28)} ${ok ? 'ok' : 'WRONG'}`);
  if (!ok) errors.push(what);
};
const text = (selector) => page.locator(selector).first().textContent();

// the index: the first instrument of each category, then a search
for (const set of await page.locator('#sets .chip').evaluateAll((b) => b.map((x) => x.dataset.set).filter(Boolean))) {
  await page.click(`#sets [data-set="${set}"]`);
  await page.locator('.entry').first().click();
  await tryKeys(`${set}: ${await text('#play-h')}`);
}
await page.click('#sets [data-set=""]');
await page.fill('#find', 'гъдулка');
await page.press('#find', 'Enter');
expect('a search by a Cyrillic name', (await text('#play-h')) === 'Gadulka');
await page.fill('#find', '');

// a part of the tune is given another instrument, which plays there
const part = page.locator('.part[data-channel]:not([data-channel="15"]):enabled').first(), channel = +(await part.getAttribute('data-channel'));
await part.click();
await page.fill('#find', 'zurna');
await page.press('#find', 'Enter');
await page.click('#play');
await page.waitForFunction((ch) => window.synth.playing && window.synth.channels[ch].id === 'zurna', channel, { timeout: 30000 }).catch(() => {});
expect('a part played by another', (await page.evaluate((ch) => window.synth.channels[ch].id, channel)) === 'zurna');

// its map: a knob is learned and moves the control in both places, an expression moves another, and a reload keeps both
const knob = (cc, value) => page.evaluate(([cc, value]) => window.knob(cc, value), [cc, value]);
const at = (ch, control) => page.evaluate(([ch, control]) => window.synth.get(ch, control), [ch, control]);
const breath = page.locator('.wire[data-control="breath"]'), vibrato = page.locator('.wire[data-control="vibrato"]');
await breath.locator('.source').click();
await breath.locator('[data-f="learn"]').click();
await breath.getByText('Turn a knob').waitFor();
await knob(7, 100);
await knob(23, 127);
expect('a knob is learned', (await breath.locator('.source').textContent()).includes('CC 23'));
const high = [await at(15, 'breath'), await at(channel, 'breath')];
await knob(23, 0);
const low = [await at(15, 'breath'), await at(channel, 'breath')];
expect('it moves hands and part', high[0] > low[0] && high[1] > low[1]);
await vibrato.locator('.source').click();
await vibrato.locator('[data-f="gesture"]').selectOption('pointer.x');
const follows = [];
for (const x of [100, 1200]) {
  await page.mouse.move(x, 400);
  await page.waitForTimeout(600);
  follows.push(await at(channel, 'vibrato'));
}
expect('a control follows the pointer', follows[1] > follows[0]);
if (shot) await page.screenshot({ path: shot.replace(/(\.\w+)?$/, '-map$1'), fullPage: true });
await page.click('#stop');
await page.reload();
await page.fill('#find', 'zurna');
await page.press('#find', 'Enter');
expect('the map is kept', (await breath.locator('.source').textContent()).includes('CC 23') && (await vibrato.locator('.source').textContent()).includes('pointer.x'));
await page.getByRole('button', { name: 'Reset map' }).click();
expect('and is reset', !(await breath.locator('.source').textContent()).includes('CC 23') && !(await vibrato.locator('.source').textContent()).includes('pointer'));
await page.locator('.key').nth(7).click();
await page.waitForFunction(() => window.synth, null, { timeout: 60000 });
// the cards at the top: each sings its phrase, and ends it
for (const card of await page.locator('.singer').all()) {
  await page.evaluate(() => window.synth.panic());
  await card.click();
  heard(`card: ${await card.locator('strong').textContent()}`, await peak(2500));
}
for (const src of await page.locator('#heard audio').evaluateAll((a) => a.map((x) => x.src))) {
  const seconds = await page.evaluate((src) => new Promise((done) => {
    const a = new Audio(src);
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(0);
  }), src);
  if (!(seconds > 1)) errors.push(`${src} does not load`);
}
await browser.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
