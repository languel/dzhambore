// Open the starters in Chromium as they are published, and use them: each must sound, and the score's two views must
// follow one playback.
//   node tools/check-starters.mjs http://127.0.0.1:4173/
import { chromium } from '@playwright/test';

const site = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const check = (what, ok, seen = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what} ${seen}`);
  if (!ok) errors.push(what);
};

async function open(starter) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
  page.on('pageerror', (e) => errors.push(`${starter}: ${e}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${starter}: ${m.text()} ${m.location().url}`));
  // (what goes to the speakers goes to a meter too)
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination) {
        window.meter ??= new AnalyserNode(this.context, { fftSize: 2048 });
        connect.call(this, window.meter);
      }
      return connect.call(this, to, ...rest);
    };
  });
  await page.goto(`${site}starters/${starter}/index.html`);
  return page;
}
const heard = async (what, page) => {
  const peak = await page.evaluate(async () => {
    const b = new Float32Array(2048);
    let top = 0;
    for (const end = performance.now() + 1500; window.meter && performance.now() < end; await new Promise((r) => setTimeout(r, 20))) {
      window.meter.getFloatTimeDomainData(b);
      for (const x of b) top = Math.max(top, Math.abs(x));
    }
    return top;
  });
  check(what, peak > 0.005 && peak <= 1, `peak ${peak.toFixed(3)}`);
};

{
  const page = await open('first-note');
  await page.locator('#keys button').nth(4).hover();
  await page.mouse.down();
  await page.waitForFunction(() => window.meter && !document.querySelector('#status').textContent, null, { timeout: 30000 });
  await heard('first note', page);
  await page.mouse.up();
}
{
  const page = await open('score');
  const button = (text) => page.waitForFunction((t) => document.querySelector('#play').textContent === t, text, { timeout: 30000 });
  const at = () => page.locator('#seek').evaluate((e) => +e.value);
  const lit = () => page.locator('#score .lit').count();
  await page.click('#play');
  await button('Pause');
  await heard('score', page);
  check('score: notes are lit', (await lit()) > 0);
  const before = await at();
  await page.selectOption('#view', 'roll');
  check('score: the piano roll is seen, the score is not', (await page.locator('#score canvas').isVisible()) && !(await page.locator('#score svg').isVisible()));
  await page.waitForTimeout(300);
  const after = await at();
  check('score: the piano roll goes on from the same place', after > before && after < before + 0.2, `${before} → ${after}`);
  await page.click('#play');
  await button('Play');
  await page.selectOption('#view', 'score');
  check('score: back on the score while paused, its notes are lit', (await lit()) > 0);
  await page.locator('#score').scrollIntoViewIfNeeded();
  const note = await page.locator('.abcjs-note').first().boundingBox();
  await page.mouse.click(note.x + note.width / 2, note.y + 4);
  await button('Pause');
  check('score: a click on the first note plays from it', (await at()) < after);
}
{
  const page = await open('game');
  await page.click('#start');
  await page.waitForFunction(() => window.game.band, null, { timeout: 30000 });
  await heard('game', page);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(500);
  check('game: the player walks', await page.evaluate(() => window.game.me.x < -1));
}
await browser.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
