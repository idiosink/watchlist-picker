import { AppError } from './app-error.js';
import { readList } from './letterboxd.js';
import { lookUpFilm, readPosterColour, UNKNOWN } from './tmdb.js';

const LOOKUPS_AT_ONCE = 8; // TMDB allows about 40 requests a second
const LOOKUPS_DEADLINE_MS = 20_000; // for the whole list; 62 films take about 2 seconds
const PICTURES_AT_ONCE = 8; // more, and TMDB's picture server leaves some hanging
const COLOURS_DEADLINE_MS = 8_000; // for the whole list; 62 posters take about half a second

// How long each kind of answer is reused, in seconds.
const KEPT_FOR = 5 * 60; // so a change to the list shows up within this
const PARTIAL_KEPT_FOR = 60;
const FAILURE_KEPT_FOR = 5;

// How much longer Vercel may bring out an old answer when a fresh one fails
// (https://vercel.com/docs/caching/cache-control-headers). Not
// `stale-while-revalidate`: that hands the first visitor after a quiet spell the
// old list every time.
const SPARE_KEPT_FOR = 24 * 3600;

async function mapWithLimit(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await work(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Adds the colour each poster is shown on. A film can do without one, so this has
// its own time limit, after every film's details are in.
async function addColours(films, { fetchFn, deadlineMs }) {
  const deadline = AbortSignal.timeout(deadlineMs);
  let failures = 0;
  const coloured = await mapWithLimit(films, PICTURES_AT_ONCE, async (film) => {
    if (!film.poster) return { ...film, colour: null };
    try {
      return { ...film, colour: await readPosterColour(film.poster, { fetchFn, deadline }) };
    } catch (error) {
      failures += 1;
      console.error(`No colour for poster ${film.poster}: ${error.message}`);
      return { ...film, colour: null };
    }
  });
  return { coloured, missed: failures > 0 };
}

export async function loadFilms({
  listUrl,
  token: pastedToken,
  fetchFn = fetch,
  deadlineMs = LOOKUPS_DEADLINE_MS,
  coloursDeadlineMs = COLOURS_DEADLINE_MS,
}) {
  const token = pastedToken?.trim();
  if (!listUrl) throw new AppError("The app isn't set up yet: LETTERBOXD_LIST_URL is missing.");
  if (!token) throw new AppError("The app isn't set up yet: TMDB_READ_TOKEN is missing.");
  // A key with a stray space or line break can't be sent, and the error for that
  // would quote the key in the logs.
  if (!/^[\w.-]+$/.test(token)) throw new AppError('TMDB_READ_TOKEN has a space, line break or other stray character in it. Paste it again.');

  const list = await readList(listUrl, fetchFn);
  const deadline = AbortSignal.timeout(deadlineMs);
  let failures = 0;
  const films = await mapWithLimit(list, LOOKUPS_AT_ONCE, async ({ slug, title, year }) => {
    const film = { title, year, url: `https://letterboxd.com/film/${slug}/` };
    try {
      return { ...film, ...(await lookUpFilm({ title, year }, { token, fetchFn, deadline })) };
    } catch (error) {
      if (error instanceof AppError) throw error;
      failures += 1;
      console.error(`TMDB lookup failed for ${slug}: ${error.message}`);
      return { ...film, ...UNKNOWN };
    }
  });
  if (failures === films.length) throw new AppError("TMDB didn't answer, so there are no posters or runtimes.");
  const { coloured, missed } = await addColours(films, { fetchFn, deadlineMs: coloursDeadlineMs });
  // `incomplete` is what the page warns about. A missing colour isn't worth a
  // warning, only a fresh try soon.
  return { films: coloured, incomplete: failures > 0, tryAgainSoon: failures > 0 || missed };
}

async function attempt(load) {
  try {
    const { tryAgainSoon = false, ...body } = await load();
    return { status: 200, body, keepFor: tryAgainSoon ? PARTIAL_KEPT_FOR : KEPT_FOR };
  } catch (error) {
    console.error(error);
    const message = error instanceof AppError ? error.message : 'Something went wrong loading the list.';
    return { status: 502, body: { error: message }, keepFor: FAILURE_KEPT_FOR };
  }
}

// Answers GET /api/films. Vercel's cache handles most visits, but anyone can get
// past it, so the last answer is kept here too, and requests that arrive together
// share one load. Otherwise a stranger could use up TMDB's and Letterboxd's patience.
export function createFilmsEndpoint(load, now = Date.now) {
  let latest = null;

  return async function answer(request) {
    if (new URL(request.url).search) {
      return Response.json({ error: 'Not found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    if (!latest || now() >= latest.until) {
      const entry = { until: Infinity };
      entry.result = attempt(load).then((result) => {
        entry.until = now() + result.keepFor * 1000;
        return result;
      });
      latest = entry;
    }
    const entry = latest;
    const { status, body } = await entry.result;
    if (status !== 200) return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
    const left = Math.max(1, Math.round((entry.until - now()) / 1000));
    return Response.json(body, { headers: { 'Cache-Control': `public, max-age=0, s-maxage=${left}, stale-if-error=${SPARE_KEPT_FOR}` } });
  };
}
