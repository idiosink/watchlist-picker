import { setTimeout as wait } from 'node:timers/promises';
import { AppError } from './app-error.js';
import { colourFrom } from './colour.js';
import { POSTER_PICKS } from './poster-picks.js';

const API = 'https://api.themoviedb.org/3';
const SMALL_POSTERS = 'https://image.tmdb.org/t/p/w92'; // plenty for reading a colour
const TIMEOUT_MS = 8_000;
const ATTEMPTS = 3;
const PICTURE_TIMEOUT_MS = 3_000; // the picture server now and then leaves a connection hanging
const PICTURE_ATTEMPTS = 2;
const MAX_YEARS_APART = 3;
const CLEARLY_BETTER_KNOWN = 5; // times the votes of the next film
const STARS = 3;

// What a film has when TMDB doesn't know it.
export const UNKNOWN = { runtime: null, poster: null, colour: null, directors: [], cast: [] };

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

// The film's Japanese poster, or its usual one when it has none.
function choosePoster({ id, poster_path: usual, images }) {
  const japanese = (images?.posters ?? []).filter((poster) => poster.iso_639_1 === 'ja').map((poster) => poster.file_path);
  const pick = POSTER_PICKS[id];
  if (pick === null) return usual || null;
  return (japanese.includes(pick) ? pick : japanese[0]) || usual || null;
}

// The colour to show a poster on, or null. A film is still worth having without
// one, so nothing that goes wrong here fails the lookup.
async function readColour(poster, { fetchFn, deadline }) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetchFn(SMALL_POSTERS + poster, {
        signal: AbortSignal.any([AbortSignal.timeout(PICTURE_TIMEOUT_MS), deadline].filter(Boolean)),
      });
      if (!response.ok) throw new Error(`TMDB answered ${response.status}`);
      return colourFrom(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      if (attempt < PICTURE_ATTEMPTS && !deadline?.aborted) continue;
      console.error(`No colour for poster ${poster}: ${error.message}`);
      return null;
    }
  }
}

const names = (people) => [...new Set(people.map(({ name }) => name))];

// What TMDB knows about a film: its runtime in minutes, its poster's path on
// TMDB's picture server, the colour to show that on, its directors and its first
// few stars. Anything TMDB doesn't have is null, or an empty list.
// Gives up once `deadline`, an AbortSignal, has passed.
export async function lookUpFilm(film, { token, fetchFn = fetch, pause = wait, deadline }) {
  const options = { token, fetchFn, pause, deadline };
  const match = await findMatch(film, options);
  if (!match) return UNKNOWN;
  const details = await get(`/movie/${match.id}`, { append_to_response: 'credits,images', include_image_language: 'ja' }, options);
  const poster = choosePoster({ ...details, id: match.id });
  return {
    runtime: details.runtime || null, // TMDB says 0 when it doesn't know
    poster,
    colour: poster && await readColour(poster, options),
    directors: names((details.credits?.crew ?? []).filter(({ job }) => job === 'Director')),
    cast: names(details.credits?.cast ?? []).slice(0, STARS),
  };
}
