import { setTimeout as wait } from 'node:timers/promises';
import { AppError } from './app-error.js';

const API = 'https://api.themoviedb.org/3';
const POSTERS = 'https://image.tmdb.org/t/p/w342';
const TIMEOUT_MS = 8_000;
const ATTEMPTS = 3;
const MAX_YEARS_APART = 3;
const CLEARLY_BETTER_KNOWN = 5; // times the votes of the next film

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
  return result.release_date ? Math.abs(Number(result.release_date.slice(0, 4)) - year) : Infinity;
}

// The one film these can only mean, or null. Films do share a title and year; then
// it has to be far better known than the others.
function clearest(matches) {
  const [first, second] = matches.toSorted((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0));
  if (!second) return first ?? null;
  const votes = first.vote_count ?? 0;
  return votes > 0 && votes >= CLEARLY_BETTER_KNOWN * (second.vote_count ?? 0) ? first : null;
}

// The TMDB film this list entry means, or null. A plain cover is better than
// the wrong film's, so anything short of the same title counts as none.
async function findMatch({ title, year }, options) {
  async function search(filter) {
    const { results } = await get('/search/movie', { query: title, ...filter }, options);
    return results.filter((result) => sameTitle(result, title));
  }
  if (!year) return clearest(await search({}));

  const sameYear = await search({ primary_release_year: year });
  if (sameYear.length) return clearest(sameYear);
  // Letterboxd dates a film by its first festival, which TMDB may not count as
  // its main release: The Fall is 2006 on one and 2008 on the other. `year`
  // covers every release, reissues of older films too, so take the closest.
  const anyRelease = await search({ year });
  const closest = Math.min(...anyRelease.map((result) => yearsApart(result, year)));
  return closest <= MAX_YEARS_APART ? clearest(anyRelease.filter((result) => yearsApart(result, year) === closest)) : null;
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
