import assert from 'node:assert/strict';
import test from 'node:test';
import { lookUpFilm } from '../server/tmdb.js';
import { detailsUrl, fakeFetch, searchUrl } from './helpers/fakes.js';

const NOTHING = { body: { results: [] } };
const found = (...results) => ({ body: { results } });
const details = (runtime, poster_path = '/p.jpg') => ({ body: { runtime, poster_path } });
const noPause = async () => {};

test('finds the film by title and year, and sends the key in a header', async () => {
  const fetchFn = fakeFetch({
    [searchUrl('Hamlet', 2025)]: found(
      { id: 1, title: 'Hamlet Rehearsals', release_date: '2025-01-01' },
      { id: 2, title: 'Hamlet', release_date: '2025-08-01' },
    ),
    [detailsUrl(2)]: details(113, '/hamlet.jpg'),
  });
  assert.deepEqual(await lookUpFilm({ title: 'Hamlet', year: 2025 }, 'secret', fetchFn), {
    runtime: 113, poster: 'https://image.tmdb.org/t/p/w342/hamlet.jpg',
  });
  assert.equal(fetchFn.calls[0].options.headers.Authorization, 'Bearer secret');
  assert.ok(fetchFn.calls.every(({ url }) => !url.includes('secret')));
});

test('accents, case and punctuation do not stop a match', async () => {
  const fetchFn = fakeFetch({
    [searchUrl('Léon: The Professional', 1994)]: found({ id: 1, title: 'Other' }, { id: 2, title: 'Leon - the professional' }),
    [detailsUrl(2)]: details(111),
  });
  assert.equal((await lookUpFilm({ title: 'Léon: The Professional', year: 1994 }, 't', fetchFn)).runtime, 111);
});

test('accepts the same title one year out, and not further', async () => {
  const answers = (release_date) => fakeFetch({
    [searchUrl('Paprika', 2006)]: NOTHING,
    [searchUrl('Paprika')]: found({ id: 5, title: 'Paprika', release_date }),
    [detailsUrl(5)]: details(90),
  });
  assert.equal((await lookUpFilm({ title: 'Paprika', year: 2006 }, 't', answers('2007-01-02'))).runtime, 90);
  assert.equal((await lookUpFilm({ title: 'Paprika', year: 2006 }, 't', answers('1991-01-02'))).runtime, null);
});

test('leaves cover and runtime empty rather than guess between other films', async () => {
  const fetchFn = fakeFetch({
    [searchUrl('Obscure', 1970)]: found({ id: 1, title: 'A' }, { id: 2, title: 'B' }),
    [searchUrl('Obscure')]: NOTHING,
  });
  assert.deepEqual(await lookUpFilm({ title: 'Obscure', year: 1970 }, 't', fetchFn), { runtime: null, poster: null });
});

test('treats a runtime of 0 and a missing poster as unknown', async () => {
  const fetchFn = fakeFetch({ [searchUrl('Soon', 2026)]: found({ id: 9, title: 'Soon' }), [detailsUrl(9)]: details(0, null) });
  assert.deepEqual(await lookUpFilm({ title: 'Soon', year: 2026 }, 't', fetchFn), { runtime: null, poster: null });
});

test('waits and tries again when TMDB says slow down', async () => {
  const pauses = [];
  const fetchFn = fakeFetch({
    [searchUrl('Heat', 1995)]: [{ status: 429, headers: { 'retry-after': '2' } }, found({ id: 3, title: 'Heat' })],
    [detailsUrl(3)]: details(170),
  });
  assert.equal((await lookUpFilm({ title: 'Heat', year: 1995 }, 't', fetchFn, async (ms) => pauses.push(ms))).runtime, 170);
  assert.deepEqual(pauses, [2000]);
});

test('gives up on a film after three slow-downs, and explains a refused key', async () => {
  const busy = fakeFetch({ [searchUrl('Heat', 1995)]: { status: 429 } });
  await assert.rejects(lookUpFilm({ title: 'Heat', year: 1995 }, 't', busy, noPause), /429/);
  assert.equal(busy.calls.length, 3);
  const refused = fakeFetch({ [searchUrl('Heat', 1995)]: { status: 401 } });
  await assert.rejects(lookUpFilm({ title: 'Heat', year: 1995 }, 't', refused), /TMDB refused the key/);
});
