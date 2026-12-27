import assert from 'node:assert/strict';
import test from 'node:test';
import { filmsResponse, loadFilms } from '../server/films.js';
import { detailsUrl, fakeFetch, listPage, searchUrl } from './helpers/fakes.js';

const listUrl = 'https://letterboxd.com/someone/list/films/';
const twoFilms = { body: listPage([['alien', 'Alien (1979)'], ['heat', 'Heat (1995)']]) };
const alien = {
  [searchUrl('Alien', 1979)]: { body: { results: [{ id: 1, title: 'Alien' }] } },
  [detailsUrl(1)]: { body: { runtime: 117, poster_path: '/alien.jpg' } },
};
const heat = {
  [searchUrl('Heat', 1995)]: { body: { results: [{ id: 2, title: 'Heat' }] } },
  [detailsUrl(2)]: { body: { runtime: 170, poster_path: '/heat.jpg' } },
};

test.beforeEach((t) => t.mock.method(console, 'error', () => {}));

test('answers with every film on the list, cached for an hour', async () => {
  const fetchFn = fakeFetch({ [listUrl]: twoFilms, ...alien, ...heat });
  const response = await filmsResponse(() => loadFilms({ listUrl, token: 't', fetchFn }));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /s-maxage=3600/);
  assert.deepEqual(await response.json(), {
    incomplete: false,
    films: [
      { title: 'Alien', year: 1979, url: 'https://letterboxd.com/film/alien/', runtime: 117, poster: 'https://image.tmdb.org/t/p/w342/alien.jpg' },
      { title: 'Heat', year: 1995, url: 'https://letterboxd.com/film/heat/', runtime: 170, poster: 'https://image.tmdb.org/t/p/w342/heat.jpg' },
    ],
  });
});

test('one failed lookup keeps the film, says so, and is retried within a minute', async () => {
  const fetchFn = fakeFetch({ [listUrl]: twoFilms, ...alien, [searchUrl('Heat', 1995)]: { status: 500 } });
  const response = await filmsResponse(() => loadFilms({ listUrl, token: 't', fetchFn }));
  const body = await response.json();
  assert.equal(body.incomplete, true);
  assert.deepEqual(body.films.map(({ title, runtime }) => [title, runtime]), [['Alien', 117], ['Heat', null]]);
  assert.match(response.headers.get('cache-control'), /s-maxage=60$/);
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
    const response = await filmsResponse(() => loadFilms({ ...settings, fetchFn: fakeFetch(answers) }));
    assert.equal(response.status, 502);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.match((await response.json()).error, message);
  }
});

test('a TMDB that never answers fails soon, not after every film has timed out', async () => {
  const names = Array.from({ length: 40 }, (_, index) => [`film-${index}`, `Film ${index} (2000)`]);
  const list = fakeFetch({ [listUrl]: { body: listPage(names) } });
  const hang = (url, { signal }) => new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener('abort', () => reject(signal.reason));
  });
  const fetchFn = (url, options) => (url === listUrl ? list(url, options) : hang(url, options));
  const started = Date.now();
  // Keeps the test process alive: the timers behind AbortSignal don't.
  const alive = setInterval(() => {}, 1000);
  const response = await filmsResponse(() => loadFilms({ listUrl, token: 't', fetchFn, deadlineMs: 200 }));
  clearInterval(alive);
  assert.match((await response.json()).error, /TMDB didn't answer/);
  assert.ok(Date.now() - started < 2000);
});

test('an unexpected fault does not show its details to visitors', async () => {
  const response = await filmsResponse(() => { throw new Error('internal detail'); });
  assert.equal((await response.json()).error, 'Something went wrong loading the list.');
});
