import { createCover } from './cover.js';
import { clamp, pause } from './motion.js';
import { formatRuntime, nameList } from './words.js';

// The pick in colour. One line wipes across the screen from left to right: behind
// it the black and white reel becomes the film's own colour, with the poster in
// exactly the same place. The next spin wipes it away in the same direction.

const POSTER_PATIENCE_MS = 1500; // how long to hold the reveal for a slow poster
const SMALLEST_TITLE = 18;
const GAP_BELOW = 14;

export function createReveal(screen, foot) {
  const find = (selector) => screen.querySelector(selector);
  const card = find('.card');
  const page = find('.page');
  const edge = find('.edge');
  const place = find('.card .place');
  const words = find('.words');
  const title = find('#title');
  const directors = find('#directors');
  const cast = find('#cast');
  const link = find('#link');
  const phone = matchMedia('(max-aspect-ratio: 17/20)'); // as in style.css
  let film = null;

  // The card slides one way while the page inside it slides the other, so the
  // page seems to stand still and be uncovered. -1 is waiting on the left, 0 is on
  // screen, 1 is gone to the right.
  const slide = (at) => `translateX(${at * 100}%)`;
  function put(at) {
    card.style.transform = slide(at);
    page.style.transform = slide(-at);
  }

  // Only `transform` may be animated here. The graphics card can do that alone;
  // anything else is redrawn every frame, which is what made this stutter.
  async function wipe(from, to, still) {
    if (!still) {
      const timing = { duration: clamp(820 + screen.clientWidth * 0.12, 880, 1250), fill: 'both' };
      const slides = [
        card.animate([{ transform: slide(from) }, { transform: slide(to) }], timing),
        page.animate([{ transform: slide(-from) }, { transform: slide(-to) }], timing),
        edge.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(calc(100vw + 100%))' }], { ...timing, fill: 'none' }),
      ];
      await Promise.all(slides.map((one) => one.finished));
      put(to);
      slides.forEach((one) => one.cancel());
    }
    put(to);
  }

  function writeCredits() {
    const stars = film.cast.slice(0, phone.matches ? 2 : 3);
    directors.textContent = film.directors.length ? `Directed by ${nameList(film.directors)}` : '';
    cast.textContent = stars.length ? `With ${nameList(stars)}` : '';
    directors.hidden = !film.directors.length;
    cast.hidden = !stars.length;
  }

  // The title is as big as its box and the credits allow. On a very small screen
  // with a very long title, the credits give way.
  function fit() {
    if (!film) return;
    writeCredits();
    title.style.fontSize = '';
    let size = parseFloat(getComputedStyle(title).fontSize);
    const top = words.offsetTop;
    const bottom = phone.matches ? foot.offsetTop - GAP_BELOW : place.offsetTop + place.offsetHeight;
    const tooBig = () => title.scrollWidth > title.clientWidth + 1 || words.offsetHeight > bottom - top;
    while (size > SMALLEST_TITLE && tooBig()) {
      size *= 0.96;
      title.style.fontSize = `${size}px`;
    }
    for (const line of [cast, directors]) line.hidden ||= tooBig();
  }

  return {
    fit,

    // Lays out the next film where nobody can see it yet. Resolves once its poster
    // is ready to show, or has had long enough.
    async prepare(next) {
      film = next;
      const cover = createCover(film, 'w780');
      place.replaceChildren(cover);
      title.textContent = film.title;
      find('#facts').textContent = [film.year, formatRuntime(film.runtime)].filter(Boolean).join(', ');
      link.href = film.url;
      // With no colour of its own, a film is shown on cream, as set in style.css.
      screen.style.setProperty('--ground', film.colour?.ground ?? '');
      card.dataset.type = film.colour && !film.colour.darkType ? 'light' : 'dark';
      fit();
      const poster = cover.querySelector('img');
      if (poster) await Promise.race([poster.decode().catch(() => {}), pause(POSTER_PATIENCE_MS)]);
    },

    async show(still) {
      await wipe(-1, 0, still);
      screen.dataset.type = card.dataset.type; // the controls change colour with it
      card.inert = false;
    },

    async hide(still) {
      if (card.inert) return;
      card.inert = true;
      await wipe(0, 1, still);
      put(-1);
      delete screen.dataset.type;
    },
  };
}
