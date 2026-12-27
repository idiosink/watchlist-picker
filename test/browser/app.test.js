import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { chromium } from 'playwright-core';
import { AppError } from '../../server/app-error.js';
import { createFilmsEndpoint } from '../../server/films.js';
import { createLocalServer } from '../../server/local.js';
import { sampleFilms } from '../../server/sample-films.js';

let browser;
let server;
let address;
let page;
let load; // what the server answers with; each test may change it
let faults;

before(async () => {
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  server = await createLocalServer((request) => createFilmsEndpoint(load)(request));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await browser?.close();
  server?.close();
});
beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
  load = async () => ({ films: sampleFilms, incomplete: false });
  faults = [];
});
afterEach(async () => {
  await page.context().close();
  assert.deepEqual(faults, [], 'the page reported errors');
});

async function open({ still = true, width = 1280, height = 720, poster = null, noSound = false } = {}) {
  const context = await browser.newContext({
    reducedMotion: still ? 'reduce' : 'no-preference',
    viewport: { width, height },
  });
  // Sound goes to a context that renders nowhere, so a test run is silent, and
  // each sound started is counted.
  await context.addInitScript((silenced) => {
    window.soundsStarted = 0;
    if (silenced) {
      delete window.AudioContext;
      return;
    }
    window.AudioContext = class extends OfflineAudioContext {
      constructor() {
        super(1, 44100, 44100);
      }
      resume() {
        return Promise.resolve();
      }
    };
    const start = AudioScheduledSourceNode.prototype.start;
    AudioScheduledSourceNode.prototype.start = function count(...args) {
      window.soundsStarted += 1;
      return start.apply(this, args);
    };
    AudioBufferSourceNode.prototype.start = function count() {
      window.soundsStarted += 1;
    };
  }, noSound);
  page = await context.newPage();
  page.on('pageerror', (error) => faults.push(error.message));
  // Fonts and posters come from other sites; the tests stay off the network.
  await page.route((url) => url.origin !== address, (route) => route.abort());
  if (poster) await page.route('https://image.tmdb.org/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: poster }));
  await page.goto(address);
}
const text = (id) => page.locator(`#${id}`).innerText();
const button = (name) => page.getByRole('button', { name });
const picked = (timeout = 10_000) => page.locator('#link:visible').waitFor({ timeout });
const sounds = () => page.evaluate(() => window.soundsStarted);

async function press(name) {
  await button(name).click();
  await picked();
  return text('headline');
}

test('opens on covers from the list and a button', async () => {
  await open();
  await button('Pick a film').waitFor();
  assert.equal(await text('headline'), '24 films on the list');
  assert.ok(await page.locator('.cover').count() > 10);
  assert.equal(await page.locator('#shorter-option').isVisible(), false);
});

test('a click spins past covers, slows, and stops on the film it names', async () => {
  await open({ still: false });
  const x = () => page.locator('#strip').evaluate((strip) => new DOMMatrix(getComputedStyle(strip).transform).m41);
  await button('Pick a film').click();
  await page.waitForTimeout(300);
  const [a, , b] = [await x(), await page.waitForTimeout(500), await x()];
  assert.equal(await text('headline'), '', 'the pick is not given away early');
  assert.ok(await sounds() > 10, 'it ticks as covers pass');
  await page.waitForTimeout(4000);
  const [c, , d] = [await x(), await page.waitForTimeout(500), await x()];
  assert.ok(a - b > 4 * (c - d) && c > d, `slows down: moved ${a - b}px, then ${c - d}px`);
  await picked();

  const title = await text('headline');
  const film = sampleFilms.find((one) => one.title === title);
  assert.equal(await page.locator('.winner .cover-title').innerText(), title);
  assert.match(await text('detail'), new RegExp(`^${film.year} · \\d`));
  assert.equal(await page.locator('#link').getAttribute('href'), film.url);
  const offCentre = await page.locator('.winner').evaluate((winner) => {
    const box = winner.getBoundingClientRect();
    return Math.abs(box.left + box.width / 2 - document.getElementById('reel').clientWidth / 2);
  });
  assert.ok(offCentre < 1, `the winner is ${offCentre}px off the marker`);
});

test('clicking again during a spin uses up no film, and muting stops the ticks at once', async () => {
  load = async () => ({ films: sampleFilms.slice(0, 2), incomplete: false });
  await open({ still: false });
  await button('Pick a film').click();
  await button('Pick a film').click({ force: true });
  await button('Sound on').click();
  const before = await sounds();
  await page.waitForTimeout(1000);
  assert.equal(await sounds(), before);
  await picked();
  assert.equal(await page.locator('.winner').count(), 1);
  assert.equal(await text('main'), 'Reroll', 'the second film is still to come');
});

test('with reduced motion, the pick appears at once', async () => {
  await open();
  await button('Pick a film').click();
  await picked(1000);
});

test('a browser with no sound can still pick', async () => {
  await open({ noSound: true });
  await press('Pick a film');
});

test('rerolls give every film once, then offer to start over; a reload also resets', async () => {
  load = async () => ({ films: sampleFilms.slice(0, 6), incomplete: false });
  const everyFilm = async () => {
    const seen = [await press('Pick a film')];
    while (await button('Reroll').isVisible()) seen.push(await press('Reroll'));
    assert.equal(seen.length, 6);
    assert.equal(new Set(seen).size, 6);
    assert.match(await text('note'), /every film on the list/);
  };
  await open();
  await everyFilm();
  await page.reload();
  await everyFilm();
  await press('Start over');
  assert.equal(await button('Reroll').isVisible(), true);
});

test('shorter rerolls stay under two hours, then say when none are left', async () => {
  load = async () => ({
    incomplete: false,
    films: [...sampleFilms, { ...sampleFilms[0], title: 'Mystery', runtime: null }, { ...sampleFilms[0], title: 'Two Hours', runtime: 120 }],
  });
  await open();
  const first = await press('Pick a film');
  await page.getByLabel('Shorter film').check();
  const short = sampleFilms.filter((film) => film.runtime < 120 && film.title !== first).map((film) => film.title);
  const seen = [];
  for (let i = 0; i < short.length; i += 1) seen.push(await press('Reroll'));
  assert.deepEqual(seen.toSorted(), short.toSorted());

  await button('Reroll').click();
  assert.match(await text('note'), /No films under 2 hours left/);
  assert.equal(await text('headline'), seen.at(-1), 'the last pick stays put');
  await page.getByLabel('Shorter film').uncheck();
  assert.ok(!seen.includes(await press('Reroll')));
});

test('a list that fails to load says why, and Try again recovers', async () => {
  load = async () => { throw new AppError('Letterboxd refused to share the list (error 403).'); };
  await open();
  await button('Try again').waitFor();
  assert.equal(await text('headline'), "The list didn't load");
  assert.equal(await text('detail'), 'Letterboxd refused to share the list (error 403).');
  load = async () => ({ films: sampleFilms, incomplete: true });
  await button('Try again').click();
  await button('Pick a film').waitFor();
  assert.match(await text('note'), /may miss a few/);
});

test('when runtimes failed to load, it does not claim every shorter film is used up', async () => {
  load = async () => ({ incomplete: true, films: sampleFilms.slice(0, 2).map((film) => ({ ...film, runtime: null })) });
  await open();
  await press('Pick a film');
  await page.getByLabel('Shorter film').check();
  await button('Reroll').click();
  assert.match(await text('note'), /some runtimes didn't load/);
});

test("shows TMDB's poster over the printed cover", async () => {
  load = async () => ({ incomplete: false, films: [{ ...sampleFilms[0], poster: 'https://image.tmdb.org/t/p/w342/alien.svg' }] });
  await open({ poster: '<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513"><rect width="342" height="513"/></svg>' });
  await press('Pick a film');
  await page.waitForFunction(() => document.querySelector('.winner img')?.naturalWidth === 342);
});

test('credits TMDB in the words and with the logo its terms ask for', async () => {
  await open();
  const footer = page.locator('footer');
  assert.match(await footer.innerText(), /uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB\./);
  assert.ok(await footer.getByAltText('TMDB').evaluate((logo) => logo.naturalWidth) > 0);
});

test('a poster that fails to load leaves the printed cover with the title', async () => {
  load = async () => ({ incomplete: false, films: [{ ...sampleFilms[0], poster: 'https://image.tmdb.org/t/p/w342/gone.jpg' }] });
  await open();
  assert.equal(await press('Pick a film'), 'Alien');
  assert.equal(await page.locator('.cover img').count(), 0);
  assert.equal(await page.locator('.winner .cover-title').isVisible(), true);
});

test('a film title is shown as text, never run as a page', async () => {
  load = async () => ({ incomplete: false, films: [{ ...sampleFilms[0], title: '<img src=x onerror=alert(1)>' }] });
  await open();
  assert.equal(await press('Pick a film'), '<img src=x onerror=alert(1)>');
  assert.equal(await page.locator('.winner .cover-title').innerText(), '<img src=x onerror=alert(1)>');
  assert.equal(await page.locator('main img').count(), 0);
});

test('sound can be turned off, and stays off next time', async () => {
  await open();
  await press('Pick a film');
  assert.ok(await sounds() > 0, 'landing makes a sound');
  await button('Sound on').click();
  const before = await sounds();
  await press('Reroll');
  assert.equal(await sounds(), before);
  await page.reload();
  await button('Sound off').waitFor();
  await press('Pick a film');
  assert.equal(await sounds(), 0);
});

test('everything fits on a phone and a laptop without scrolling', async () => {
  for (const [width, height] of [[360, 740], [390, 844], [1280, 720]]) {
    if (page) await page.context().close();
    await open({ width, height });
    await press('Pick a film');
    const outside = await page.evaluate(() => [...document.querySelectorAll('button, label, a, #headline, footer')]
      .filter((element) => element.getClientRects().length)
      .filter((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return left < 0 || top < 0 || right > innerWidth || bottom > innerHeight;
      })
      .map((element) => element.id || element.tagName));
    assert.deepEqual(outside, [], `off the screen at ${width}x${height}`);
  }
});
