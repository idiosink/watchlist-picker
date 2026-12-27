// A film's poster, on top of a plain printed cover that shows while it loads or
// when there isn't one.

const POSTERS = 'https://image.tmdb.org/t/p/'; // then a size and the poster's path
const INKS = 6;
const SHAPES = 4;

export const posterAddress = (film, size) => `${POSTERS}${size}${film.poster}`;

function numberFrom(text) {
  let hash = 7;
  for (const letter of text) hash = (hash * 31 + letter.codePointAt(0)) >>> 0;
  return hash;
}

// Type size as a share of the cover's width, so long words and long titles both fit.
function titleSize(title) {
  const longestWord = Math.max(...title.split(/\s+/).map((word) => word.length));
  return Math.min(0.2, 1.35 / longestWord, 0.95 / Math.sqrt(title.length));
}

export function createCover(film, size) {
  const cover = document.createElement('div');
  const look = numberFrom(film.url);
  cover.className = `cover ink-${look % INKS} shape-${Math.floor(look / INKS) % SHAPES}`;
  cover.style.setProperty('--title-size', titleSize(film.title).toFixed(3));

  const title = document.createElement('span');
  title.className = 'cover-title';
  title.textContent = film.title;
  cover.append(title);

  if (film.poster) {
    const poster = document.createElement('img');
    poster.alt = '';
    poster.decoding = 'async';
    poster.addEventListener('error', () => poster.remove());
    poster.src = posterAddress(film, size);
    cover.append(poster);
  }
  return cover;
}
