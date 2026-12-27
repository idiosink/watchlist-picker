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

async function open({ still = true, width = 1280, height = 720, poster = null } = {}) {
  const context = await browser.newContext({
    reducedMotion: still ? 'reduce' : 'no-preference',
    viewport: { width, height },
  });
  // Counts the animations the page starts from code.
  await context.addInitScript(() => {
    window.animationsStarted = 0;
    const { animate } = Element.prototype;
    Element.prototype.animate = function count(...args) {
      window.animationsStarted += 1;
      return animate.apply(this, args);
    };
  });
  page = await context.newPage();
  page.on('pageerror', (error) => faults.push(error.message));
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) faults.push(message.text());
  });
  // Fonts and posters come from other sites; the tests stay off the network.
  await page.route((url) => url.origin !== address, (route) => route.abort());
  if (poster) await page.route('https://image.tmdb.org/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: poster }));
  await page.goto(address);
}
const text = (id) => page.locator(`#${id}`).innerText();
const button = (name) => page.getByRole('button', { name });
const landed = (timeout = 12_000) => page.locator('#screen[data-state="landed"]').waitFor({ timeout });

async function press(name) {
  await button(name).click();
  await landed();
  return text('title');
}

// The title and place of the black and white film on the spot, and the place of
// the one in colour. Titles are read from the printed cover under the poster.
const posters = () => page.evaluate(() => {
  const place = (element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { left, top, width, height };
  };
  const spot = place(document.querySelector('.spot'));
  const frame = [...document.querySelectorAll('.frame')].find((one) => Math.abs(place(one).left - spot.left) < 0.5);
  const cover = document.querySelector('.place .cover');
  return {
    grey: { title: frame.querySelector('.cover-title').textContent, ...place(frame) },
    colour: { title: cover.querySelector('.cover-title').textContent, ...place(cover) },
  };
});

// Whether the pick in colour is what fills the screen, rather than waiting beside it.
const inColour = () => page.evaluate(() => {
  const [card, page_] = ['.card', '.page'].map((selector) => document.querySelector(selector).getBoundingClientRect());
  const middle = document.elementsFromPoint(innerWidth * 0.75, innerHeight * 0.4);
  return card.left <= 0 && card.right >= innerWidth && page_.left <= 0 && page_.right >= innerWidth
    && middle.some((element) => element.closest('.page'));
});

test('opens on posters from the list and a button', async () => {
  await open();
  await button('Pick a film').waitFor();
  assert.equal(await text('count'), '24 films');
  assert.ok(await page.locator('.frame .cover').count() >= 5);
  assert.equal(await page.getByLabel('Shorter film').count(), 1);
});

test('a click rolls past posters, slows, and stops on the film it then shows in colour', async () => {
  await open({ still: false });
  await button('Pick a film').click();
  // How far posters move in 300 ms, going by those on screen before and after.
  const moved = () => page.evaluate(async () => {
    const places = () => new Map([...document.querySelectorAll('.frame')]
      .map((frame) => [frame.querySelector('.cover'), new DOMMatrix(getComputedStyle(frame).transform).m41]));
    const before = places();
    await new Promise((resolve) => { setTimeout(resolve, 300); });
    const after = places();
    return Math.max(...[...before].filter(([cover]) => after.has(cover)).map(([cover, x]) => x - after.get(cover)));
  });
  await page.waitForTimeout(1500);
  const early = await moved();
  assert.match(await page.locator('.frame .cover').first().evaluate((cover) => getComputedStyle(cover).filter), /grayscale\(1\)/);
  const cardIsAway = () => page.locator('.card').evaluate((card) => card.inert && card.getBoundingClientRect().right <= 0);
  assert.ok(await cardIsAway(), 'the pick is not given away early');
  assert.equal(await inColour(), false);
  await page.waitForTimeout(3700);
  const late = await moved();
  assert.ok(early > 3 * late && late > 0, `slows down: moved ${early}px, then ${late}px`);
  await landed();
  assert.equal(await inColour(), true);

  const title = await text('title');
  const picked = sampleFilms.find((one) => one.title === title);
  assert.ok((await text('directors')).startsWith('Directed by '));
  assert.match(await text('facts'), new RegExp(`^${picked.year}, \\d`));
  assert.equal(await page.locator('#link').getAttribute('href'), picked.url);
  assert.match(await text('spoken'), new RegExp(`${picked.year}`), 'screen readers are told the pick');

  const { grey, colour } = await posters();
  assert.deepEqual([grey.title, colour.title], [title, title]);
  assert.deepEqual([grey.left, grey.top, grey.height], [colour.left, colour.top, colour.height], 'the colour poster lies exactly over the grey one');
});

test('a reroll wipes back to black and white the way it came, moving things and never repainting', async () => {
  await open({ still: false });
  const first = await press('Pick a film');
  const watch = page.evaluate(async () => {
    const card = document.querySelector('.card');
    const seen = { places: [], animated: new Set() };
    while (document.getElementById('screen').dataset.state !== 'spin') await new Promise(requestAnimationFrame);
    const until = performance.now() + 2500;
    while (performance.now() < until) {
      seen.places.push(card.getBoundingClientRect().left);
      for (const animation of document.querySelector('#screen').getAnimations({ subtree: true })) {
        if (animation.effect.target.closest('.card, .edge')) {
          animation.effect.getKeyframes().flatMap(Object.keys).forEach((key) => seen.animated.add(key));
        }
      }
      await new Promise(requestAnimationFrame);
    }
    return { places: seen.places, animated: [...seen.animated], width: card.offsetWidth, type: document.getElementById('screen').dataset.type };
  });
  await button('Reroll').click();
  const { places, animated, width, type } = await watch;
  // The card leaves to the right, then waits out of sight on the left.
  const gone = places.findIndex((left) => left < -width / 2);
  assert.ok(gone > 10, 'the wipe takes a while');
  places.slice(1, gone).forEach((left, at) => assert.ok(left >= places[at] - 0.5, 'moves only to the right'));
  assert.ok(places[gone - 1] > width / 2);
  assert.equal(type, undefined, 'the controls are back to black and white too');
  assert.deepEqual(animated.filter((key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key)), ['transform']);
  await landed();
  assert.notEqual(await text('title'), first);
});

test("the screen takes the poster's colour, with type that suits it, or cream when there is none", async () => {
  const looks = async () => page.evaluate(() => {
    const css = (selector, name) => getComputedStyle(document.querySelector(selector))[name];
    return [css('.page', 'backgroundColor'), css('#title', 'color'), css('.foot', 'color')];
  });
  const [cream, dark, red, yellow] = ['rgb(241, 232, 212)', 'rgb(21, 19, 15)', 'rgb(138, 31, 31)', 'rgb(217, 182, 89)'];
  const cases = [
    [{ ground: '#8a1f1f', darkType: false }, [red, cream, cream]],
    [{ ground: '#d9b659', darkType: true }, [yellow, dark, dark]],
    [null, ['rgb(232, 223, 201)', dark, dark]],
  ];
  for (const [colour, expected] of cases) {
    if (page) await page.context().close();
    load = async () => ({ incomplete: false, films: [{ ...sampleFilms[0], colour }] });
    await open();
    await press('Pick a film');
    assert.deepEqual(await looks(), expected);
  }
});

test('names the director and three stars, two on a phone, and nothing it does not know', async () => {
  const [airplane] = sampleFilms.filter(({ title }) => title === 'Airplane!');
  const plain = async (id) => (await text(id)).replaceAll('\u00a0', ' ');
  load = async () => ({ incomplete: false, films: [airplane] });
  await open();
  await press('Pick a film');
  assert.equal(await plain('directors'), 'Directed by Jim Abrahams, David Zucker and Jerry Zucker');
  assert.equal(await plain('cast'), 'With Robert Hays, Julie Hagerty and Leslie Nielsen');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.getElementById('cast').textContent.endsWith('Julie\u00a0Hagerty'));

  await page.context().close();
  load = async () => ({ incomplete: false, films: [{ ...airplane, year: null, runtime: null, directors: [], cast: [] }] });
  await open();
  await press('Pick a film');
  assert.equal(await page.locator('#directors').isVisible(), false);
  assert.equal(await page.locator('#cast').isVisible(), false);
  assert.equal(await text('facts'), 'Runtime unknown');
});

test('clicking again during a spin uses up no film', async () => {
  load = async () => ({ films: sampleFilms.slice(0, 2), incomplete: false });
  await open({ still: false });
  await button('Pick a film').click();
  await page.locator('#main').dispatchEvent('click');
  await page.locator('#main').press('Enter');
  await landed();
  assert.equal(await text('main'), 'Reroll', 'the second film is still to come');
});

test('with reduced motion, the pick appears at once', async () => {
  await open();
  await button('Pick a film').click();
  await landed(1000);
  assert.equal(await inColour(), true);
  assert.equal(await page.evaluate(() => window.animationsStarted), 0);
  await press('Reroll');
  assert.equal(await page.evaluate(() => window.animationsStarted), 0);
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
  assert.equal(await page.locator('#shorter-option').isVisible(), true);
});

test('shorter picks stay under two hours, then say when none are left', async () => {
  load = async () => ({
    incomplete: false,
    films: [...sampleFilms, { ...sampleFilms[0], title: 'Mystery', runtime: null }, { ...sampleFilms[0], title: 'Two Hours', runtime: 120 }],
  });
  await open();
  await page.locator('#shorter-option').click();
  const short = sampleFilms.filter((film) => film.runtime < 120).map((film) => film.title);
  const seen = [await press('Pick a film')];
  while (seen.length < short.length) seen.push(await press('Reroll'));
  assert.deepEqual(seen.toSorted(), short.toSorted());

  await button('Reroll').click();
  assert.match(await text('note'), /No films under 2 hours left/);
  assert.equal(await text('title'), seen.at(-1), 'the last pick stays put');
  await page.locator('#shorter-option').click();
  assert.equal(await text('note'), '');
  assert.ok(!seen.includes(await press('Reroll')));
});

test('a list that fails to load says why, and Try again recovers', async () => {
  load = async () => { throw new AppError('Letterboxd refused to share the list (error 403).'); };
  await open();
  await button('Try again').waitFor();
  assert.equal(await text('headline'), 'The list didn’t load');
  assert.equal(await text('detail'), 'Letterboxd refused to share the list (error 403).');
  assert.equal(await page.locator('#shorter-option').isVisible(), false);
  load = async () => ({ films: sampleFilms, incomplete: true });
  await button('Try again').click();
  await button('Pick a film').waitFor();
  assert.equal(await text('headline'), '');
  assert.match(await text('note'), /may miss a few/);
});

test('when runtimes failed to load, it does not claim every shorter film is used up', async () => {
  load = async () => ({ incomplete: true, films: sampleFilms.slice(0, 2).map((film) => ({ ...film, runtime: null })) });
  await open();
  await press('Pick a film');
  await page.locator('#shorter-option').click();
  await button('Reroll').click();
  assert.match(await text('note'), /some runtimes didn’t load/);
});

test("shows TMDB's poster over the printed cover, larger in colour than in the reel", async () => {
  load = async () => ({ incomplete: false, films: [{ ...sampleFilms[0], poster: '/alien.jpg' }] });
  await open({ poster: '<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513"><rect width="342" height="513"/></svg>' });
  await press('Pick a film');
  const sources = (selector) => page.locator(selector).evaluateAll((images) => images.map((image) => [image.src, image.naturalWidth]));
  assert.deepEqual(await sources('.place img'), [['https://image.tmdb.org/t/p/w780/alien.jpg', 342]]);
  assert.deepEqual((await sources('.frame img'))[0], ['https://image.tmdb.org/t/p/w500/alien.jpg', 342]);
});

test('a poster that fails to load leaves the printed cover with the title', async () => {
  load = async () => ({ incomplete: false, films: [{ ...sampleFilms[0], poster: '/gone.jpg' }] });
  await open();
  assert.equal(await press('Pick a film'), 'Alien');
  assert.equal(await page.locator('.cover img').count(), 0);
  assert.equal(await page.locator('.place .cover-title').innerText(), 'Alien');
});

test('a slow poster holds the reveal for a moment, not for good', async () => {
  load = async () => ({ incomplete: false, films: [{ ...sampleFilms[0], poster: '/slow.jpg' }] });
  await open();
  await page.route('https://image.tmdb.org/**', () => {}); // never answered
  await button('Pick a film').click();
  await landed(4000);
});

test('titles and names are shown as text, never run as a page', async () => {
  const attack = '<img src=x onerror=alert(1)>';
  load = async () => ({ incomplete: false, films: [{ ...sampleFilms[0], title: attack, directors: [attack], cast: [attack] }] });
  await open();
  assert.equal(await press('Pick a film'), attack);
  assert.equal(await page.locator('.place .cover-title').innerText(), attack);
  assert.equal(await page.locator('.strip img, .card img').count(), 0);
});

test('credits TMDB in the words and with the logo its terms ask for', async () => {
  await open();
  const footer = page.locator('footer');
  assert.match(await footer.innerText(), /uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB\./);
  assert.ok(await footer.getByAltText('TMDB').evaluate((logo) => logo.naturalWidth) > 0);
});

test('nothing is cut off or on top of anything else, on phones and computers', async () => {
  // Everything a visitor reads or presses that leaves the screen or its own box, or
  // covers something else.
  const misplaced = () => page.evaluate(() => {
    scrollTo(0, 0);
    const box = (element) => element.getBoundingClientRect();
    const all = [...document.querySelectorAll('.spot, .words > *, #headline, #detail, #count, #note, #shorter-option, #main, footer')]
      .filter((element) => box(element).width && !element.closest('[inert]') && (element.matches('.spot') || element.textContent.trim()))
      .filter((element) => !element.matches('.spot') || document.getElementById('screen').dataset.state !== 'loading');
    const name = (element) => element.id || element.className || element.tagName;
    const cut = all.filter((element) => {
      const { left, right, top, bottom } = box(element);
      return left < 0 || top < 0 || right > innerWidth + 1 || bottom > document.documentElement.scrollHeight + 1 || element.scrollWidth > element.clientWidth + 1;
    });
    const covering = all.flatMap((a, at) => all.slice(at + 1)
      .filter((b) => box(a).left < box(b).right - 1 && box(b).left < box(a).right - 1 && box(a).top < box(b).bottom - 1 && box(b).top < box(a).bottom - 1)
      .map((b) => `${name(a)} on ${name(b)}`));
    return [...cut.map(name), ...covering];
  });
  const long = {
    ...sampleFilms[0],
    title: 'The Assassination of Jesse James by the Coward Robert Ford',
    directors: ['Michelangelo Antonioni', 'Federico Fellini', 'Pier Paolo Pasolini'],
    cast: ['Mary Elizabeth Mastrantonio', 'Chiwetel Ejiofor', 'Mary Elizabeth Winstead'],
  };
  const screens = [
    [360, 640], [375, 553], [390, 844], [844, 390], [667, 375], [1024, 768], [1280, 720], [3440, 1300], [3440, 500],
    [412, 400], // split screen on a phone
    [195, 330], [160, 260], // a phone zoomed in a lot, where the page may scroll
  ];
  for (const [width, height] of screens) {
    for (const films of [sampleFilms, [long], [{ ...long, title: 'Ran' }]]) {
      if (page) await page.context().close();
      load = async () => ({ films, incomplete: true });
      await open({ width, height });
      await button('Pick a film').waitFor();
      assert.deepEqual(await misplaced(), [], `at rest, ${width}x${height}`);
      const title = await press('Pick a film');
      assert.deepEqual(await misplaced(), [], `${title}, ${width}x${height}`);
      const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
      assert.equal(scrolls, height < 340, `scrolling at ${width}x${height}`);
    }
    await page.context().close();
    load = async () => { throw new AppError('That list is too long. This app handles up to 500 films.'); };
    await open({ width, height });
    await button('Try again').waitFor();
    assert.deepEqual(await misplaced(), [], `failed to load, ${width}x${height}`);
  }
});
