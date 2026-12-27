import { setTimeout as wait } from 'node:timers/promises';
import { AppError } from './app-error.js';

const API = 'https://api.themoviedb.org/3';
const POSTERS = 'https://image.tmdb.org/t/p/w342';
const TIMEOUT_MS = 8_000;
const ATTEMPTS = 3;
const MAX_YEARS_APART = 3;

async function get(path, params, { token, fetchFn, pause, deadline }) {
  const url = `${API}${path}?${new URLSearchParams(params)}`;
  for (let attempt = 1; ; attempt += 1) {
    deadline?.throwIfAborted();
    const response = await fetchFn(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), deadline].filter(Boolean)),
    });
    if (response.ok) return response.json();
    if (response.status === 401) {
      throw new AppError('TMDB refused the key. TMDB_READ_TOKEN needs the long "API Read Access Token", not the short API key.');
    }
    if (response.status !== 429 || attempt === ATTEMPTS) throw new Error(`TMDB answered ${response.status}`);
    const seconds = Number(response.headers.get('retry-after')) || attempt;
    await pause(Math.min(seconds, 5) * 1000);
  }
}

// "Léon: The Professional" and "Leon - the professional" compare as equal.
function plain(title) {
  return title.normalize('NFKD').toLowerCase().replaceAll('&', 'and').replace(/[^\p{L}\p{N}]/gu, '');
}

function sameTitle(result, title) {
  return [result.title, result.original_title].some((name) => name && plain(name) === plain(title));
}

function yearsApart(result, year) {
  return Math.abs(Number(result.release_date?.slice(0, 4) || NaN) - year);
}

// The TMDB film this list entry means, or null. A plain cover is better than
// the wrong film's, so anything short of the same title counts as none.
async function findMatch({ title, year }, options) {
  async function search(filter) {
    const { results } = await get('/search/movie', { query: title, ...filter }, options);
    return results.filter((result) => sameTitle(result, title));
  }
  if (!year) {
    const matches = await search({});
    return matches.length === 1 ? matches[0] : null;
  }
  const [match] = await search({ primary_release_year: year });
  if (match) return match;
  // Letterboxd dates a film by its first festival, which TMDB may not count as
  // its main release: The Fall is 2006 on one and 2008 on the other. `year`
  // covers every release, reissues of older films too, so take the closest.
  const [closest] = (await search({ year }))
    .filter((result) => yearsApart(result, year) <= MAX_YEARS_APART)
    .sort((a, b) => yearsApart(a, year) - yearsApart(b, year));
  return closest ?? null;
}

// Runtime in minutes and poster address, each null when TMDB doesn't have it.
// Gives up once `deadline`, an AbortSignal, has passed.
export async function lookUpFilm(film, { token, fetchFn = fetch, pause = wait, deadline }) {
  const options = { token, fetchFn, pause, deadline };
  const match = await findMatch(film, options);
  if (!match) return { runtime: null, poster: null };
  const details = await get(`/movie/${match.id}`, {}, options);
  return {
    runtime: details.runtime || null, // TMDB says 0 when it doesn't know
    poster: details.poster_path ? POSTERS + details.poster_path : null,
  };
}
