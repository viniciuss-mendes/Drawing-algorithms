import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { type Browser, type Page, chromium } from 'playwright-core';
import { type PreviewServer, preview } from 'vite';

// Uses the browser that is already installed, and the site in dist, as it will be published.
const CHANNEL = process.env.BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');
const PORT = 8140;
const ADDRESS = `http://localhost:${PORT}/`;

let server: PreviewServer;
let browser: Browser;
let page: Page;
let problems: string[];

before(async () => {
  server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'warn' });
  browser = await chromium.launch({ channel: CHANNEL });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

beforeEach(async () => {
  page = await open('');
});

// A failure in the page fails the test, even if nothing else notices it.
afterEach(async () => {
  await page.context().close();
  assert.deepEqual(problems, []);
});

async function open(hash: string, viewport = { width: 1440, height: 1000 }, touch = false) {
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  const opened = await context.newPage();
  opened.setDefaultTimeout(5000);
  problems = [];
  opened.on('pageerror', error => problems.push(error.message));
  opened.on('console', message => message.type() === 'error' && problems.push(message.text()));
  await opened.goto(ADDRESS + hash);
  return opened;
}

const text = (selector: string) => page.locator(selector).innerText();
const shapes = () => page.locator('#shapes button').allInnerTexts();

/** The middle of a pixel of the drawing, given how many there are from the centre to each edge. */
async function at(x: number, y: number, [halfWidth, halfHeight]: [number, number]) {
  const box = (await page.locator('#canvas').boundingBox())!;
  return [
    box.x + ((x + halfWidth + 0.5) / (2 * halfWidth + 1)) * box.width,
    box.y + ((halfHeight - y + 0.5) / (2 * halfHeight + 1)) * box.height,
  ] as const;
}
const WIDE: [number, number] = [48, 36];
const MIDDLE: [number, number] = [24, 18];
const CLOSE: [number, number] = [12, 9];

async function click(x: number, y: number, zoom: [number, number]) {
  await page.mouse.click(...(await at(x, y, zoom)));
}

async function drag(from: [number, number], to: [number, number], zoom: [number, number]) {
  await page.mouse.move(...(await at(...from, zoom)));
  await page.mouse.down();
  await page.mouse.move(...(await at(...to, zoom)), { steps: 4 });
  await page.mouse.up();
}

test('the first visit shows a line halfway through, with its code marked', async () => {
  assert.equal(await text('#step-count'), 'Step 20 of 37');
  assert.ok((await page.locator('#code .ran').count()) > 3);
  assert.match(await text('#code'), /doubled > -dy\) \{\s*-?\d+ > -16: (yes|no)/);
  assert.ok(await page.locator('#undo').isDisabled());

  await page.click('#next');
  assert.equal(await text('#step-count'), 'Step 21 of 37');
  assert.equal(await page.locator('#values .current td').first().innerText(), '21');
});

test('playing goes on to the end and stops', async () => {
  await page.locator('#step').fill('34');
  await page.click('#play');
  await page.waitForFunction(() => document.querySelector('#play')!.textContent === 'Play');
  assert.equal(await text('#step-count'), 'Step 37 of 37');
});

test('draws a line by dragging, and a curve and a polygon by clicking', async () => {
  await drag([-10, 12], [10, 16], MIDDLE);
  assert.equal((await shapes()).at(-1), '2. Bresenham line, (-10, 12) to (10, 16)');

  await page.check('[name=tool][value=bezier]');
  for (const [x, y] of [[-20, 0], [-10, 15], [10, -15], [20, 0]] as const) await click(x, y, MIDDLE);
  assert.equal((await shapes()).at(-1), '3. Bézier curve, (-20, 0) to (20, 0)');

  await page.check('[name=tool][value=polygon]');
  for (const [x, y] of [[0, -15], [12, -8], [5, -2], [0, -15]] as const) await click(x, y, MIDDLE);
  assert.equal((await shapes()).at(-1), '4. Filled polygon, 3 corners, from (0, -15)');

  // Dragging a corner reshapes it, and does not draw anything else.
  await drag([0, -15], [-6, -12], MIDDLE);
  assert.equal((await shapes()).at(-1), '4. Filled polygon, 3 corners, from (-6, -12)');
  await page.click('#undo');
  assert.equal((await shapes()).at(-1), '4. Filled polygon, 3 corners, from (0, -15)');
});

test('an unfinished polygon can be undone, cancelled or finished with the keyboard', async () => {
  await page.check('[name=tool][value=polygon]');
  for (const [x, y] of [[-15, 10], [-5, 10], [-5, 17], [-15, 17]] as const) await click(x, y, MIDDLE);
  await page.keyboard.press('Control+z');
  await page.locator('#canvas').press('Enter');
  assert.match((await shapes()).at(-1)!, /3 corners/);

  await click(10, -10, MIDDLE);
  await page.locator('#canvas').press('Escape');
  assert.equal((await shapes()).length, 2);
  await page.locator('#canvas').press('Enter');
  assert.equal((await shapes()).length, 2);
});

test('typed points are checked, and the view steps back to show them', async () => {
  await page.check('[name=tool][value=polygon]');
  await page.fill('[name=points]', '0,0 10,0');
  await page.click('#coordinates button');
  assert.match(await text('#message'), /3 to 20 points/);
  await page.fill('[name=points]', '40,20 45,20 45,30');
  await page.click('#coordinates button');
  assert.match((await shapes()).at(-1)!, /from \(40, 20\)/);
  await page.check('[name=tool][value=bresenham]');
  // It is now in the middle of the closest zoom, so a click there selects it.
  await page.locator('#shapes button').first().click();
  await page.mouse.click(...(await at(1, 0, CLOSE)));
  assert.equal(await page.locator('#shapes button').nth(1).getAttribute('aria-pressed'), 'true');
});

test('compares two algorithms, and the link brings back the same comparison', async () => {
  await page.click('text=Same line, other pixels');
  const expected =
    '21 pixels in common, 20 only in the DDA line and 20 only in the Bresenham line.';
  assert.equal(await text('#difference'), expected);
  await page.locator('#step').fill('3');
  assert.match(await text('#difference'), /^2 pixels in common, 1 only/);

  await page.click('#share');
  const hash = new URL(page.url()).hash;
  assert.match(hash, /step=3&compare=bresenham/);
  await page.context().close();
  page = await open(hash);
  assert.match(await text('#difference'), /^2 pixels in common, 1 only/);
  assert.equal(await text('#step-count'), 'Step 3 of 41');
});

test('an exercise from a link is solved with the mouse', async () => {
  await page.context().close();
  // Its pixels are (0, 0), (1, 0), (2, 1), (3, 1).
  page = await open('#practice=dda_0_0_3_1');
  assert.ok(await page.locator('#play').isHidden());
  assert.equal(await page.locator('#values tr').count(), 1);

  await click(1, 1, CLOSE);
  assert.match(await text('#message'), /^Not \(1, 1\)\. .*y is 0\.33\. Try again\.$/);
  await click(1, 0, CLOSE);
  assert.match(await text('#message'), /^Right\./);
  assert.equal(await text('#score'), '0 right of 1, 2 to go');
  await click(2, 1, CLOSE);
  await click(3, 1, CLOSE);
  assert.match(await text('#message'), /Finished: 2 of 3 right at the first try\.$/);
  assert.ok(await page.locator('#reveal').isDisabled());

  await page.click('text=Explore');
  assert.equal((await shapes()).length, 1);
});

test('an exercise is solved with the keyboard alone', async () => {
  await page.click('#practise-shape');
  const canvas = page.locator('#canvas');
  await canvas.focus();
  for (let step = 0; step < 3; step++) {
    // Always to the right. Up too, when the first answer was wrong.
    const score = await text('#score');
    await canvas.press('ArrowRight');
    await canvas.press('Enter');
    if ((await text('#score')) === score) {
      await canvas.press('ArrowUp');
      await canvas.press('Enter');
    }
    assert.notEqual(await text('#score'), score);
  }
});

test('works on a phone: nothing overflows, and an exercise is solved by touch', async () => {
  await page.context().close();
  page = await open('#practice=bresenham_0_0_3_1', { width: 360, height: 740 }, true);
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(await overflow(), 0);
  await page.touchscreen.tap(...(await at(1, 0, CLOSE)));
  assert.equal(await text('#score'), '1 right of 1, 2 to go');
  await page.tap('text=Explore');
  assert.equal(await overflow(), 0);
});

test('a broken link says so and keeps the page working', async () => {
  await page.context().close();
  page = await open('#shapes=dda_1_2');
  assert.match(await text('#message'), /not have a valid drawing/);
  await drag([-10, 12], [10, 16], MIDDLE);
  assert.equal((await shapes()).length, 2);
});

test('the theme lasts, and the widest zoom shows everything', async () => {
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const before = await theme();
  await page.click('#theme');
  await page.reload();
  assert.notEqual(await theme(), before);

  await page.click('#zoom-out');
  assert.ok(await page.locator('#zoom-out').isDisabled());
  await page.mouse.move(...(await at(-48, 36, WIDE)));
  assert.equal(await text('#position'), 'x -48, y 36');
});
