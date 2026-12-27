import assert from 'node:assert/strict';
import test from 'node:test';
import { lookUpFilm } from '../server/tmdb.js';
import { POSTER_PICKS } from '../server/poster-picks.js';
import { detailsUrl, fakeFetch, poster, searchUrl, smallPosterUrl } from './helpers/fakes.js';

const NOTHING = { body: { results: [] } };
const found = (...results) => ({ body: { results } });
const details = (runtime, poster_path = '/p.jpg') => ({ body: { runtime, poster_path } });
const UNKNOWN = { runtime: null, poster: null, colour: null, directors: [], cast: [] };

test.beforeEach((t) => t.mock.method(console, 'error', () => {}));
const noPause = async () => {};

test('finds the film by title and year, and sends the key in a header', async () => {
  const fetchFn = fakeFetch({
    [searchUrl('Hamlet', 2025)]: found(
      { id: 1, title: 'Hamlet Rehearsals', release_date: '2025-01-01' },
      { id: 2, title: 'Hamlet', release_date: '2025-08-01' },
    ),
    [detailsUrl(2)]: details(113, '/hamlet.jpg'),
  });
  const film = await lookUpFilm({ title: 'Hamlet', year: 2025 }, { token: 'secret', fetchFn });
  assert.deepEqual([film.runtime, film.poster], [113, '/hamlet.jpg']);
  assert.equal(fetchFn.calls[0].options.headers.Authorization, 'Bearer secret');
  assert.ok(fetchFn.calls.every(({ url }) => !url.includes('secret')));
});

test('accents, case and punctuation do not stop a match', async () => {
  const fetchFn = fakeFetch({
    [searchUrl('Léon: The Professional', 1994)]: found({ id: 1, title: 'Other' }, { id: 2, title: 'Leon - the professional' }),
    [detailsUrl(2)]: details(111),
  });
  assert.equal((await lookUpFilm({ title: 'Léon: The Professional', year: 1994 }, { token: 't', fetchFn })).runtime, 111);
});

test('finds a film TMDB dates later than its festival year, and ignores reissues', async () => {
  const fall = { id: 5, title: 'The Fall', release_date: '2008-01-03' };
  const reissue = { id: 6, title: 'The Fall', release_date: '1948-05-01' };
  const lookUp = (...results) => lookUpFilm({ title: 'The Fall', year: 2006 }, { token: 't', fetchFn: fakeFetch({
    [searchUrl('The Fall', 2006)]: found({ id: 1, title: 'The Fall of Fujimori' }),
    [searchUrl('The Fall', 2006, { year: 2006 })]: found(...results),
    [detailsUrl(5)]: details(117),
  }) });
  assert.equal((await lookUp(reissue, fall)).runtime, 117);
  assert.equal((await lookUp(reissue)).runtime, null);
});

test('of two releases, takes the one nearest the year on the list', async () => {
  const fetchFn = fakeFetch({
    [searchUrl('Twice', 2006)]: NOTHING,
    [searchUrl('Twice', 2006, { year: 2006 })]: found(
      { id: 1, title: 'Twice', release_date: '2009-01-01', vote_count: 900 },
      { id: 2, title: 'Twice', release_date: '2007-01-01', vote_count: 3 },
    ),
    [detailsUrl(2)]: details(88),
  });
  assert.equal((await lookUpFilm({ title: 'Twice', year: 2006 }, { token: 't', fetchFn })).runtime, 88);
});

test('two films with one title and year: takes the far better known, or neither', async () => {
  const lookUp = (votes, otherVotes) => lookUpFilm({ title: 'Alone', year: 2020 }, { token: 't', fetchFn: fakeFetch({
    [searchUrl('Alone', 2020)]: found({ id: 2, title: 'Alone', vote_count: otherVotes }, { id: 1, title: 'Alone', vote_count: votes }),
    [detailsUrl(1)]: details(98),
  }) });
  assert.equal((await lookUp(20000, 9)).runtime, 98);
  assert.equal((await lookUp(1200, 900)).runtime, null);
  assert.equal((await lookUp(0, 0)).runtime, null);
});

test('a film with no year is matched only when one film has that title', async () => {
  const lookUp = (...results) => lookUpFilm({ title: 'Someday', year: null }, { token: 't', fetchFn: fakeFetch({
    [searchUrl('Someday', null, {})]: found(...results),
    [detailsUrl(1)]: details(95),
  }) });
  assert.equal((await lookUp({ id: 1, title: 'Someday' }, { id: 2, title: 'Someday Soon' })).runtime, 95);
  assert.equal((await lookUp({ id: 1, title: 'Someday' }, { id: 2, title: 'Someday' })).runtime, null);
});

test('leaves everything empty rather than take a film with another title', async () => {
  const fetchFn = fakeFetch({
    [searchUrl('Obscure', 1970)]: found({ id: 1, title: 'A' }),
    [searchUrl('Obscure', 1970, { year: 1970 })]: NOTHING,
  });
  assert.deepEqual(await lookUpFilm({ title: 'Obscure', year: 1970 }, { token: 't', fetchFn }), UNKNOWN);
});

test('treats a runtime of 0, a missing poster and missing credits as unknown', async () => {
  const fetchFn = fakeFetch({ [searchUrl('Soon', 2026)]: found({ id: 9, title: 'Soon' }), [detailsUrl(9)]: details(0, null) });
  assert.deepEqual(await lookUpFilm({ title: 'Soon', year: 2026 }, { token: 't', fetchFn }), UNKNOWN);
});

test('waits and tries again when TMDB says slow down', async () => {
  const pauses = [];
  const fetchFn = fakeFetch({
    [searchUrl('Heat', 1995)]: [{ status: 429, headers: { 'retry-after': '2' } }, found({ id: 3, title: 'Heat' })],
    [detailsUrl(3)]: details(170),
  });
  assert.equal((await lookUpFilm({ title: 'Heat', year: 1995 }, { token: 't', fetchFn, pause: async (ms) => pauses.push(ms) })).runtime, 170);
  assert.deepEqual(pauses, [2000]);
});

test('gives up on a film after three slow-downs, and explains a refused key', async () => {
  const busy = fakeFetch({ [searchUrl('Heat', 1995)]: { status: 429 } });
  await assert.rejects(lookUpFilm({ title: 'Heat', year: 1995 }, { token: 't', fetchFn: busy, pause: noPause }), /429/);
  assert.equal(busy.calls.length, 3);
  const refused = fakeFetch({ [searchUrl('Heat', 1995)]: { status: 401 } });
  await assert.rejects(lookUpFilm({ title: 'Heat', year: 1995 }, { token: 't', fetchFn: refused }), /TMDB refused the key/);
});

// Looks up a film TMDB knows by this id, with these details.
function lookUpId(id, body, more = {}) {
  const fetchFn = fakeFetch({ [searchUrl('Ran', 1985)]: found({ id, title: 'Ran' }), [detailsUrl(id)]: { body }, ...more });
  return lookUpFilm({ title: 'Ran', year: 1985 }, { token: 'secret', fetchFn }).then((film) => ({ film, calls: fetchFn.calls }));
}
const japanese = (...paths) => ({
  posters: [{ iso_639_1: 'en', file_path: '/english.jpg' }, ...paths.map((file_path) => ({ iso_639_1: 'ja', file_path }))],
});

test('takes the Japanese poster, and the usual one when there is none', async () => {
  const usual = { runtime: 160, poster_path: '/usual.jpg' };
  assert.equal((await lookUpId(1, { ...usual, images: japanese('/first.jpg', '/second.jpg') })).film.poster, '/first.jpg');
  assert.equal((await lookUpId(1, { ...usual, images: japanese() })).film.poster, '/usual.jpg');
});

test('a poster picked by eye wins while TMDB still has it, and a film can opt out', async () => {
  const [picked, path] = Object.entries(POSTER_PICKS).find(([, value]) => value);
  const [optedOut] = Object.entries(POSTER_PICKS).find(([, value]) => value === null);
  const usual = { runtime: 160, poster_path: '/usual.jpg' };
  assert.equal((await lookUpId(picked, { ...usual, images: japanese('/first.jpg', path) })).film.poster, path);
  assert.equal((await lookUpId(picked, { ...usual, images: japanese('/first.jpg') })).film.poster, '/first.jpg');
  assert.equal((await lookUpId(optedOut, { ...usual, images: japanese('/first.jpg') })).film.poster, '/usual.jpg');
});

test('names every director and the first three of the cast', async () => {
  const { film } = await lookUpId(1, { runtime: 88, credits: {
    crew: [{ job: 'Producer', name: 'P' }, { job: 'Director', name: 'Jim' }, { job: 'Director', name: 'Jerry' }, { job: 'Director', name: 'Jim' }],
    cast: [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }],
  } });
  assert.deepEqual(film.directors, ['Jim', 'Jerry']);
  assert.deepEqual(film.cast, ['A', 'B', 'C']);
});

test("reads the screen's colour from the poster, without sending the key to the picture server", async () => {
  const { film, calls } = await lookUpId(1, { runtime: 160, poster_path: '/red.jpg' }, {
    [smallPosterUrl('/red.jpg')]: { body: poster([0.7, [200, 40, 30]], [0.3, [16, 14, 12]]) },
  });
  assert.match(film.colour.ground, /^#[89a-c]/);
  assert.equal(film.colour.darkType, false);
  const picture = calls.find(({ url }) => url === smallPosterUrl('/red.jpg'));
  assert.ok(!JSON.stringify(picture.options.headers ?? {}).includes('secret'));
});

test('a poster download that stalls is tried once more', async () => {
  const red = { body: poster([1, [200, 40, 30]]) };
  const { film } = await lookUpId(1, { runtime: 160, poster_path: '/red.jpg' }, {
    [smallPosterUrl('/red.jpg')]: [{ throws: new DOMException('timed out', 'TimeoutError') }, red],
  });
  assert.equal(film.colour.darkType, false);
});

test('a poster whose colour cannot be read still counts as found', async () => {
  for (const answer of [{ status: 404 }, { body: 'not a picture' }, { throws: new TypeError('fetch failed') }]) {
    const { film } = await lookUpId(1, { runtime: 160, poster_path: '/odd.jpg' }, { [smallPosterUrl('/odd.jpg')]: answer });
    assert.deepEqual([film.runtime, film.poster, film.colour], [160, '/odd.jpg', null]);
  }
});
