import { createCover } from './cover.js';
import { animate, clamp, mix, roll } from './motion.js';
import { buildReel, choose } from './picker.js';

// The run of posters, edge to edge and in black and white. It rolls right to left
// and stops with the pick on the spot, near the left of the screen.

const EDGE = 14; // films kept either side of the spot, more than any screen shows
const DIM = 0.52; // how dark the posters off the spot are
const ROLLING_DIM = 0.4; // and every poster, while the reel rolls
const SPOTLIGHT_OFF = 1.84; // posters a second at which the spot is as dark as the rest

// One spin: 12 posters in 7 seconds, peaking at about 4 a second.
export const SPIN = { distance: 12, ms: 7000, push: 0.24, drag: 1.5 };

export const stripPosterSize = () => (innerWidth < 700 ? 'w342' : 'w500');

export function createReel(strip) {
  const spot = strip.querySelector('.spot');
  let films = [];
  let position = EDGE; // which film is on the spot; 3.5 is halfway to the next
  let speed = 0; // in films a second
  let left = 0;
  let width = 0;
  let reach = 0; // films from the spot to the right edge of the screen
  let frames = [];

  function measure() {
    const [view, place] = [strip, spot].map((element) => element.getBoundingClientRect());
    left = place.left - view.left;
    width = place.width;
    if (!width) return;
    reach = Math.ceil((view.width - left) / width);
    const needed = Math.ceil(view.width / width) + 3;
    if (frames.length === needed) return;
    frames.forEach(({ element }) => element.remove());
    // Just enough frames to fill the screen, each reused for a film further on
    // once its own has rolled away.
    frames = Array.from({ length: needed }, () => {
      const element = document.createElement('div');
      const shade = document.createElement('i');
      element.className = 'frame';
      element.append(shade);
      strip.append(element);
      return { element, shade, film: null };
    });
  }

  function draw() {
    if (!films.length || !width) return;
    // The spot's light only comes up as the reel slows. Lit all the time, it made
    // every passing poster flash.
    const light = clamp(1.15 * (1 - speed / SPOTLIGHT_OFF), 0, 1);
    const first = Math.ceil(position - 1 - left / width);
    for (let index = first; index < first + frames.length; index += 1) {
      const frame = frames[((index % frames.length) + frames.length) % frames.length];
      const film = films[clamp(index, 0, films.length - 1)];
      if (frame.film !== film) {
        frame.film = film;
        frame.element.querySelector('.cover')?.remove();
        frame.element.prepend(createCover(film, stripPosterSize()));
      }
      const away = index - position;
      frame.element.style.transform = `translate3d(${left + away * width}px, 0, 0)`;
      frame.shade.style.opacity = mix(ROLLING_DIM, clamp(Math.abs(away), 0, 1) * DIM, light).toFixed(3);
    }
  }

  new ResizeObserver(() => {
    measure();
    draw();
  }).observe(strip);

  return {
    // Posters at rest, before the first spin.
    rest(pool) {
      films = buildReel({ lead: [], pool, winner: choose(pool), stopAt: EDGE, length: EDGE * 2 + 1 });
      position = EDGE;
      measure();
      draw();
    },

    // Rolls on from what is on screen until `winner` is on the spot. `still` skips
    // the movement.
    async spin({ pool, winner, still }) {
      const start = position;
      const stopAt = start + SPIN.distance;
      const lead = films.slice(0, start + Math.min(reach + 1, SPIN.distance - 1));
      films = buildReel({ lead, pool, winner, stopAt, length: stopAt + EDGE + 1 });
      if (!still) {
        const { gone, speed: speedAt } = roll(SPIN);
        await animate(SPIN.ms, (t) => {
          position = start + gone(t);
          speed = speedAt(t);
          draw();
        });
      }
      position = stopAt;
      speed = 0;
      draw();
    },
  };
}
