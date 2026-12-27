import { setTimeout as wait } from 'node:timers/promises';
import { AppError } from './app-error.js';

const API = 'https://api.themoviedb.org/3';
const POSTERS = 'https://image.tmdb.org/t/p/w342';
const TIMEOUT_MS = 8_000;
const ATTEMPTS = 3;

async function get(path, params, { token, fetchFn, pause }) {
  const url = `${API}${path}?${new URLSearchParams(params)}`;
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetchFn(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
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
// the wrong film's, so anything short of a clear match counts as none.
async function findMatch({ title, year }, options) {
  if (year) {
    const { results } = await get('/search/movie', { query: title, primary_release_year: year }, options);
    const match = results.find((result) => sameTitle(result, title)) ?? (results.length === 1 ? results[0] : null);
    if (match) return match;
  }
  const { results } = await get('/search/movie', { query: title }, options);
  const matches = results.filter((result) => sameTitle(result, title));
  if (year) return matches.find((result) => yearsApart(result, year) <= 1) ?? null;
  return matches.length === 1 ? matches[0] : null;
}

// Runtime in minutes and poster address, each null when TMDB doesn't have it.
export async function lookUpFilm(film, token, fetchFn = fetch, pause = wait) {
  const options = { token, fetchFn, pause };
  const match = await findMatch(film, options);
  if (!match) return { runtime: null, poster: null };
  const details = await get(`/movie/${match.id}`, {}, options);
  return {
    runtime: details.runtime || null, // TMDB says 0 when it doesn't know
    poster: details.poster_path ? POSTERS + details.poster_path : null,
  };
}
