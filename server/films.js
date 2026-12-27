import { AppError } from './app-error.js';
import { readList } from './letterboxd.js';
import { lookUpFilm } from './tmdb.js';

const LOOKUPS_AT_ONCE = 8; // TMDB allows about 40 requests a second
const LOOKUPS_DEADLINE_MS = 20_000; // for the whole list; 62 films take about 2 seconds
const HOUR = 3600;

// How long each kind of answer is reused, in seconds.
const KEPT_FOR = HOUR;
const PARTIAL_KEPT_FOR = 60;
const FAILURE_KEPT_FOR = 5;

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

export async function loadFilms({ listUrl, token: pastedToken, fetchFn = fetch, deadlineMs = LOOKUPS_DEADLINE_MS }) {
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
      return { ...film, runtime: null, poster: null };
    }
  });
  if (failures === films.length) throw new AppError("TMDB didn't answer, so there are no covers or runtimes.");
  return { films, incomplete: failures > 0 };
}

async function attempt(load) {
  try {
    const body = await load();
    return { status: 200, body, keepFor: body.incomplete ? PARTIAL_KEPT_FOR : KEPT_FOR };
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
    const stale = body.incomplete ? '' : `, stale-while-revalidate=${24 * HOUR}`;
    return Response.json(body, { headers: { 'Cache-Control': `public, max-age=0, s-maxage=${left}${stale}` } });
  };
}
