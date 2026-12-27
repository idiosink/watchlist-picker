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
  assert.deepEqual(await lookUpFilm({ title: 'Hamlet', year: 2025 }, { token: 'secret', fetchFn }), {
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

test('leaves cover and runtime empty rather than take a film with another title', async () => {
  const fetchFn = fakeFetch({
    [searchUrl('Obscure', 1970)]: found({ id: 1, title: 'A' }),
    [searchUrl('Obscure', 1970, { year: 1970 })]: NOTHING,
  });
  assert.deepEqual(await lookUpFilm({ title: 'Obscure', year: 1970 }, { token: 't', fetchFn }), { runtime: null, poster: null });
});

test('treats a runtime of 0 and a missing poster as unknown', async () => {
  const fetchFn = fakeFetch({ [searchUrl('Soon', 2026)]: found({ id: 9, title: 'Soon' }), [detailsUrl(9)]: details(0, null) });
  assert.deepEqual(await lookUpFilm({ title: 'Soon', year: 2026 }, { token: 't', fetchFn }), { runtime: null, poster: null });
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
