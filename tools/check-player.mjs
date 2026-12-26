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
await page.click('#stop');

for (const set of await page.locator('#set option').evaluateAll((o) => o.map((x) => x.value))) {
  await page.selectOption('#set', set);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.synth.panic());
  const note = +(await page.locator('.key').nth(7).getAttribute('data-note'));
  await page.evaluate((n) => window.synth.noteOn(15, n, 100), note);
  heard(`${set}: ${await page.locator('#program option:checked').textContent()}`, await peak(1200));
  await page.evaluate((n) => window.synth.noteOff(15, n), note);
}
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
