import { AppError } from './app-error.js';
import { readList } from './letterboxd.js';
import { lookUpFilm } from './tmdb.js';

const LOOKUPS_AT_ONCE = 8; // TMDB allows about 40 requests a second
const LOOKUPS_DEADLINE_MS = 20_000; // for the whole list; 62 films take about 2 seconds
const HOUR = 3600;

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

export async function loadFilms({ listUrl, token, fetchFn = fetch, deadlineMs = LOOKUPS_DEADLINE_MS }) {
  if (!listUrl) throw new AppError("The app isn't set up yet: LETTERBOXD_LIST_URL is missing.");
  if (!token) throw new AppError("The app isn't set up yet: TMDB_READ_TOKEN is missing.");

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

// The answer to GET /api/films. Vercel keeps a complete answer for an hour, so
// most visits reach neither Letterboxd nor TMDB. A partial one is retried soon.
export async function filmsResponse(load) {
  try {
    const body = await load();
    const keep = body.incomplete ? 's-maxage=60' : `s-maxage=${HOUR}, stale-while-revalidate=${24 * HOUR}`;
    return Response.json(body, { headers: { 'Cache-Control': `public, max-age=0, ${keep}` } });
  } catch (error) {
    console.error(error);
    const message = error instanceof AppError ? error.message : 'Something went wrong loading the list.';
    return Response.json({ error: message }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
