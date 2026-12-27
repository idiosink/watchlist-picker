import { AppError } from './app-error.js';

const LIST_HOSTS = new Set(['letterboxd.com', 'www.letterboxd.com', 'boxd.it']);
const PAGE_HOSTS = new Set(['letterboxd.com', 'www.letterboxd.com']);
const MAX_FILMS = 500; // about as many as TMDB can look up before the time limit
const MAX_PAGES = 20; // a list page holds 100 films, a watchlist page 28
const TIMEOUT_MS = 10_000;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(text) {
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? whole;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function attribute(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return match ? decode(match[1]) : null;
}

// One page of a list: its films, and the path of the next page if there is one.
export function parseListPage(html) {
  const films = [];
  for (const [tag] of html.matchAll(/<[a-z][^>]*\sdata-item-slug="[^>]*>/gi)) {
    const slug = attribute(tag, 'data-item-slug');
    const name = attribute(tag, 'data-item-full-display-name') ?? attribute(tag, 'data-item-name');
    if (!name || !/^[\w-]+$/.test(slug)) continue;
    const [, title, year] = name.match(/^(.*?)(?:\s+\((\d{4})\))?$/s);
    films.push({ slug, title, year: year ? Number(year) : null });
  }
  const nextTag = html.match(/<a\s[^>]*class="next"[^>]*>/)?.[0];
  return { films, next: nextTag ? attribute(nextTag, 'href') : null };
}

async function fetchPage(url, fetchFn) {
  let response;
  let html;
  try {
    response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    html = await response.text();
  } catch (cause) {
    throw new AppError("Letterboxd didn't answer.", { cause });
  }
  if (response.status === 404) throw new AppError('Letterboxd has no public list at that address.');
  if (!response.ok) throw new AppError(`Letterboxd refused to share the list (error ${response.status}).`);
  return { html, url: response.url || url };
}

// Every film on a public list, in list order, each one once.
export async function readList(listUrl, fetchFn = fetch) {
  if (!URL.canParse(listUrl) || !LIST_HOSTS.has(new URL(listUrl).hostname) || new URL(listUrl).protocol !== 'https:') {
    throw new AppError('LETTERBOXD_LIST_URL needs to be a https://letterboxd.com or https://boxd.it link.');
  }

  const films = new Map();
  let url = listUrl;
  for (let page = 1; url; page += 1) {
    const result = await fetchPage(url, fetchFn);
    const parsed = parseListPage(result.html);
    for (const film of parsed.films) films.set(film.slug, film);

    const next = parsed.next && new URL(parsed.next, result.url);
    url = next && next.protocol === 'https:' && PAGE_HOSTS.has(next.hostname) ? next.href : null;
    if (films.size > MAX_FILMS || (url && page === MAX_PAGES)) {
      throw new AppError(`That list is too long. This app handles up to ${MAX_FILMS} films.`);
    }
  }
  if (films.size === 0) {
    throw new AppError('No films could be read from the list. It may be empty, or Letterboxd may have changed its page.');
  }
  return [...films.values()];
}
