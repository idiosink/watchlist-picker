import assert from 'node:assert/strict';
import test from 'node:test';
import { parseListPage, readList } from '../server/letterboxd.js';
import { fakeFetch, listPage } from './helpers/fakes.js';

const LIST = 'https://letterboxd.com/someone/list/films/';

test('reads titles, years and slugs from a list page', () => {
  const { films, next } = parseListPage(listPage([
    ['alien', 'Alien (1979)'],
    ['withnail-i', 'Withnail &amp; I (1987)'],
    ['8-half', '8½ (1963)'],
    ['blade-runner-2049', 'Blade Runner 2049 (2017)'],
    ['untitled', 'Someday &#039;Soon&#039;'],
  ]));
  assert.deepEqual(films, [
    { slug: 'alien', title: 'Alien', year: 1979 },
    { slug: 'withnail-i', title: 'Withnail & I', year: 1987 },
    { slug: '8-half', title: '8½', year: 1963 },
    { slug: 'blade-runner-2049', title: 'Blade Runner 2049', year: 2017 },
    { slug: 'untitled', title: "Someday 'Soon'", year: null },
  ]);
  assert.equal(next, null);
});

test('skips an entry whose slug could not be a film page', () => {
  assert.deepEqual(parseListPage(listPage([['../evil', 'Evil (2000)']])).films, []);
});

test('follows a short link and every page, keeping each film once', async () => {
  const fetchFn = fakeFetch({
    'https://boxd.it/abc': { body: listPage([['alien', 'Alien (1979)']], '/someone/list/films/page/2/'), url: LIST },
    [`${LIST}page/2/`]: { body: listPage([['alien', 'Alien (1979)'], ['heat', 'Heat (1995)']]) },
  });
  assert.deepEqual((await readList('https://boxd.it/abc', fetchFn)).map((film) => film.slug), ['alien', 'heat']);
});

test('never follows a next page off Letterboxd', async () => {
  const fetchFn = fakeFetch({ [LIST]: { body: listPage([['alien', 'Alien (1979)']], 'https://example.com/page/2/') } });
  assert.equal((await readList(LIST, fetchFn)).length, 1);
  assert.equal(fetchFn.calls.length, 1);
});

test('says so when a list is too long, rather than leaving films out', async () => {
  const names = Array.from({ length: 501 }, (_, index) => [`film-${index}`, `Film ${index} (2000)`]);
  await assert.rejects(readList(LIST, fakeFetch({ [LIST]: { body: listPage(names) } })), /too long.*500/);

  const endless = fakeFetch({ [LIST]: { body: listPage([['alien', 'Alien (1979)']], '/someone/list/films/') } });
  await assert.rejects(readList(LIST, endless), /too long/);
  assert.equal(endless.calls.length, 20);
});

test('refuses an address that is not Letterboxd, without fetching it', async () => {
  const fetchFn = fakeFetch({});
  for (const url of ['https://example.com/list/', 'http://letterboxd.com/a/list/b/', 'nonsense']) {
    await assert.rejects(readList(url, fetchFn), /LETTERBOXD_LIST_URL/);
  }
  assert.equal(fetchFn.calls.length, 0);
});

test('says what went wrong when the list cannot be read', async () => {
  const cases = [
    [{ status: 403, body: 'Just a moment...' }, /refused.*403/],
    [{ status: 404, body: '' }, /no public list/],
    [{ throws: new TypeError('fetch failed') }, /didn't answer/],
    [{ body: '<html>a new design</html>' }, /No films could be read/],
  ];
  for (const [answer, message] of cases) {
    await assert.rejects(readList(LIST, fakeFetch({ [LIST]: answer })), message);
  }
});
