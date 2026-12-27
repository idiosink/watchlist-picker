import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createFilmsEndpoint, loadFilms } from '../server/films.js';
import { detailsUrl, fakeFetch, listPage, poster, searchUrl, smallPosterUrl } from './helpers/fakes.js';

const listUrl = 'https://letterboxd.com/someone/list/films/';
const twoFilms = { body: listPage([['alien', 'Alien (1979)'], ['heat', 'Heat (1995)']]) };
const alien = {
  [searchUrl('Alien', 1979)]: { body: { results: [{ id: 1, title: 'Alien' }] } },
  [detailsUrl(1)]: { body: {
    runtime: 117,
    poster_path: '/alien.jpg',
    credits: { crew: [{ job: 'Director', name: 'Ridley Scott' }], cast: [{ name: 'Sigourney Weaver' }] },
  } },
};
const heat = {
  [searchUrl('Heat', 1995)]: { body: { results: [{ id: 2, title: 'Heat' }] } },
  [detailsUrl(2)]: { body: { runtime: 170, poster_path: '/heat.jpg' } },
};

const pictures = {
  [smallPosterUrl('/alien.jpg')]: { body: poster([1, [40, 120, 60]]) },
  [smallPosterUrl('/heat.jpg')]: { body: poster([1, [120, 120, 120]]) },
};

const request = (query = '') => new Request(`https://picker.example/api/films${query}`);
const ask = (load) => createFilmsEndpoint(load)(request());

// A server that takes the request and never answers.
const hang = (url, { signal }) => new Promise((_, reject) => {
  if (signal.aborted) reject(signal.reason);
  signal.addEventListener('abort', () => reject(signal.reason));
});

test.beforeEach((t) => t.mock.method(console, 'error', () => {}));

test('answers with every film on the list, kept for five minutes', async () => {
  const fetchFn = fakeFetch({ [listUrl]: twoFilms, ...alien, ...heat, ...pictures });
  const response = await ask(() => loadFilms({ listUrl, token: 'secret', fetchFn }));
  assert.equal(response.status, 200);
  // After five minutes a visitor waits for the new list. Vercel may only bring out
  // the old one, for up to a day, when the new one can't be had.
  assert.equal(response.headers.get('cache-control'), 'public, max-age=0, s-maxage=300, stale-if-error=86400');
  const asked = (host) => fetchFn.calls.filter(({ url }) => new URL(url).host === host).map(({ options }) => JSON.stringify(options.headers ?? {}));
  assert.ok(asked('api.themoviedb.org').every((headers) => headers.includes('secret')));
  assert.equal(asked('image.tmdb.org').length, 2);
  assert.ok(asked('image.tmdb.org').every((headers) => !headers.includes('secret')), 'the picture server never gets the key');
  const body = await response.json();
  const { colour } = body.films[0];
  assert.match(colour.ground, /^#\w{6}$/);
  assert.deepEqual(body, {
    incomplete: false,
    films: [
      { title: 'Alien', year: 1979, url: 'https://letterboxd.com/film/alien/', runtime: 117, poster: '/alien.jpg', colour, directors: ['Ridley Scott'], cast: ['Sigourney Weaver'] },
      { title: 'Heat', year: 1995, url: 'https://letterboxd.com/film/heat/', runtime: 170, poster: '/heat.jpg', colour: null, directors: [], cast: [] },
    ],
  });
});

test('a poster that cannot be read costs only its colour, and is tried again within a minute', async () => {
  const fetchFn = fakeFetch({ [listUrl]: twoFilms, ...alien, ...heat, ...pictures, [smallPosterUrl('/alien.jpg')]: { status: 503 } });
  const response = await ask(() => loadFilms({ listUrl, token: 't', fetchFn }));
  assert.match(response.headers.get('cache-control'), /s-maxage=60, stale-if-error=86400$/);
  const { films, incomplete } = await response.json();
  assert.equal(incomplete, false, 'nothing the visitor needs warning about');
  assert.deepEqual([films[0].runtime, films[0].poster, films[0].colour], [117, '/alien.jpg', null]);
});

test('a picture server that hangs costs no film its runtime', async () => {
  const names = Array.from({ length: 40 }, (_, index) => [`film-${index}`, `Film ${index} (2000)`]);
  const answers = Object.fromEntries(names.flatMap((_, id) => [
    [searchUrl(`Film ${id}`, 2000), { body: { results: [{ id, title: `Film ${id}` }] } }],
    [detailsUrl(id), { body: { runtime: 90, poster_path: `/${id}.jpg` } }],
  ]));
  const known = fakeFetch({ [listUrl]: { body: listPage(names) }, ...answers });
  const fetchFn = (url, options) => (new URL(url).host === 'image.tmdb.org' ? hang(url, options) : known(url, options));
  const started = Date.now();
  const alive = setInterval(() => {}, 1000);
  const { films, incomplete } = await loadFilms({ listUrl, token: 't', fetchFn, coloursDeadlineMs: 200 });
  clearInterval(alive);
  assert.equal(incomplete, false);
  assert.ok(films.every(({ runtime, colour }) => runtime === 90 && colour === null));
  assert.ok(Date.now() - started < 2000);
});

test('one failed lookup keeps the film, says so, and is retried within a minute', async () => {
  const fetchFn = fakeFetch({ [listUrl]: twoFilms, ...alien, [searchUrl('Heat', 1995)]: { status: 500 } });
  const response = await ask(() => loadFilms({ listUrl, token: 't', fetchFn }));
  const body = await response.json();
  assert.equal(body.incomplete, true);
  assert.deepEqual(body.films.map(({ title, runtime }) => [title, runtime]), [['Alien', 117], ['Heat', null]]);
  assert.deepEqual([body.films[1].directors, body.films[1].cast, body.films[1].colour], [[], [], null]);
  assert.match(response.headers.get('cache-control'), /s-maxage=60, stale-if-error=86400$/);
});

test('failures are explained and never cached', async () => {
  const down = { status: 500 };
  const cases = [
    [{ token: 't' }, {}, /LETTERBOXD_LIST_URL is missing/],
    [{ listUrl }, {}, /TMDB_READ_TOKEN is missing/],
    [{ listUrl, token: 't' }, { [listUrl]: { status: 403 } }, /refused/],
    [{ listUrl, token: 't' }, { [listUrl]: twoFilms, [searchUrl('Alien', 1979)]: down, [searchUrl('Heat', 1995)]: down }, /TMDB didn't answer/],
    [{ listUrl, token: 't' }, { [listUrl]: twoFilms, [searchUrl('Alien', 1979)]: { status: 401 }, ...heat }, /TMDB refused the key/],
  ];
  for (const [settings, answers, message] of cases) {
    const response = await ask(() => loadFilms({ ...settings, fetchFn: fakeFetch(answers) }));
    assert.equal(response.status, 502);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.match((await response.json()).error, message);
  }
});

test('a TMDB that never answers fails soon, not after every film has timed out', async () => {
  const names = Array.from({ length: 40 }, (_, index) => [`film-${index}`, `Film ${index} (2000)`]);
  const list = fakeFetch({ [listUrl]: { body: listPage(names) } });
  const fetchFn = (url, options) => (url === listUrl ? list(url, options) : hang(url, options));
  const started = Date.now();
  // Keeps the test process alive: the timers behind AbortSignal don't.
  const alive = setInterval(() => {}, 1000);
  const response = await ask(() => loadFilms({ listUrl, token: 't', fetchFn, deadlineMs: 200 }));
  clearInterval(alive);
  assert.match((await response.json()).error, /TMDB didn't answer/);
  assert.ok(Date.now() - started < 2000);
});

test('a key pasted with a line break is refused, and never reaches the logs', async () => {
  const response = await ask(() => loadFilms({ listUrl, token: 'eyJhb\nSECRET', fetchFn: fakeFetch({ [listUrl]: twoFilms }) }));
  const shown = (await response.json()).error;
  const logged = console.error.mock.calls.flatMap((call) => call.arguments).map((value) => value.stack ?? String(value)).join();
  assert.match(shown, /Paste it again/);
  assert.ok(!`${shown}${logged}`.includes('SECRET'));

  const fetchFn = fakeFetch({ [listUrl]: twoFilms, ...alien, ...heat });
  assert.equal((await ask(() => loadFilms({ listUrl, token: ' abc\n', fetchFn }))).status, 200);
  assert.equal(fetchFn.calls.find(({ url }) => url.includes('api.themoviedb.org')).options.headers.Authorization, 'Bearer abc');
});

test('a change to the list shows after five minutes, and visits before that share one load', async () => {
  let time = 0;
  let loads = 0;
  let list = ['Alien', 'Heat'];
  const endpoint = createFilmsEndpoint(async () => {
    loads += 1;
    if (!list) throw new Error('down');
    return { films: list, incomplete: false };
  }, () => time);
  const films = async (response) => (await response.json()).films;
  await Promise.all([endpoint(request()), endpoint(request())]);
  list = ['Heat', 'Ronin'];
  time = 299_000;
  const late = await endpoint(request());
  assert.deepEqual(await films(late), ['Alien', 'Heat']);
  assert.equal(loads, 1);
  assert.match(late.headers.get('cache-control'), /s-maxage=1,/, 'Vercel keeps it only for the time left');
  assert.equal((await endpoint(request('?x=1'))).status, 404, 'extra text in the address gets nothing');
  time = 300_000;
  assert.deepEqual(await films(await endpoint(request())), ['Heat', 'Ronin']);
  assert.equal(loads, 2);
  list = null;
  time = 600_000;
  assert.equal((await endpoint(request())).status, 502, 'an error, so Vercel knows to bring out its old copy');
});

test('a failure is reused for five seconds, then tried again', async () => {
  let time = 0;
  let loads = 0;
  const endpoint = createFilmsEndpoint(async () => {
    loads += 1;
    if (loads === 1) throw new Error('down');
    return { films: [], incomplete: false };
  }, () => time);
  assert.equal((await endpoint(request())).status, 502);
  time = 4999;
  assert.equal((await endpoint(request())).status, 502);
  time = 5000;
  assert.equal((await endpoint(request())).status, 200);
  assert.equal(loads, 2);
});

test('the deployed function reads the two settings named in .env.example', async (t) => {
  const example = await readFile(new URL('../.env.example', import.meta.url), 'utf8');
  const names = [...example.matchAll(/^(\w+)=/gm)].map((match) => match[1]);
  assert.equal(names.length, 2);
  const settings = { LETTERBOXD_LIST_URL: listUrl, TMDB_READ_TOKEN: 'abc' };
  for (const name of names) process.env[name] = settings[name];
  t.after(() => names.forEach((name) => delete process.env[name]));
  t.mock.method(globalThis, 'fetch', fakeFetch({ [listUrl]: twoFilms, ...alien, ...heat }));
  const { GET } = await import('../api/films.js');
  assert.equal((await (await GET(request())).json()).films.length, 2);
});

test('an unexpected fault does not show its details to visitors', async () => {
  const response = await ask(() => { throw new Error('internal detail'); });
  assert.equal((await response.json()).error, 'Something went wrong loading the list.');
});
