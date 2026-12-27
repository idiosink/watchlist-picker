import { buildReel, choose } from './picker.js';
import { createCover } from './cover.js';

const EDGE = 12; // covers either side of the marker, enough for a screen 5,000 pixels wide
const TRAVEL = 46; // covers that pass the marker in one spin
const SPIN_MS = 6800;
const SETTLE_MS = 420;

const spinEase = (t) => 1 - (1 - t) ** 4.4; // full speed at once, then a long slowdown
const settleEase = (t) => 1 - (1 - t) ** 3;

function animate(duration, draw) {
  return new Promise((resolve) => {
    const start = performance.now();
    function frame(now) {
      const t = Math.min(Math.max((now - start) / duration, 0), 1);
      draw(t);
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

export function createReel(viewport, strip, { onTick, onLand }) {
  let films = [];
  let position = 0; // which cover is at the marker, in covers; 3.5 is the gap after the third
  let coverWidth = 0;
  let step = 0;

  function measure() {
    if (strip.children.length < 2) return;
    // Exact fractions: offsetLeft rounds, and over a whole spin that adds up to
    // stopping visibly off the marker.
    const [first, second] = [...strip.children].slice(0, 2).map((frame) => frame.getBoundingClientRect());
    coverWidth = first.width;
    step = second.left - first.left;
  }

  function moveTo(next) {
    position = next;
    const x = viewport.clientWidth / 2 - position * step - coverWidth / 2;
    strip.style.transform = `translate3d(${x}px, 0, 0)`;
  }

  function show(nextFilms, at) {
    films = nextFilms;
    strip.replaceChildren(...films.map((film) => {
      const frame = document.createElement('li');
      frame.append(createCover(film));
      return frame;
    }));
    measure();
    moveTo(at);
  }

  new ResizeObserver(() => {
    measure();
    moveTo(position);
  }).observe(viewport);

  function fill(pool) {
    const length = EDGE * 2 + 1;
    return buildReel({ lead: [], pool, winner: choose(pool), stopAt: EDGE, length });
  }

  return {
    // Covers at rest, before the first spin.
    rest(pool) {
      viewport.dataset.state = 'rest';
      show(fill(pool), EDGE);
    },

    // Spins from whatever is on screen to `winner`. `still` skips the movement.
    async spin({ pool, winner, still }) {
      const middle = Math.round(position);
      const lead = films.slice(middle - EDGE, middle + EDGE + 1);
      const stopAt = EDGE + TRAVEL;
      const reel = buildReel({ lead, pool, winner, stopAt, length: stopAt + EDGE + 1 });

      viewport.dataset.state = 'spinning';
      show(reel, EDGE);
      if (!still) {
        // Stop somewhere on the cover, not always dead centre, then ease to the middle.
        const target = stopAt + (Math.random() - 0.5) * 0.76;
        let atMarker = EDGE;
        await animate(SPIN_MS, (t) => {
          moveTo(EDGE + (target - EDGE) * spinEase(t));
          if (Math.round(position) !== atMarker) {
            atMarker = Math.round(position);
            onTick();
          }
        });
        await animate(SETTLE_MS, (t) => moveTo(target + (stopAt - target) * settleEase(t)));
      }
      moveTo(stopAt);
      strip.children[stopAt].classList.add('winner');
      viewport.dataset.state = 'landed';
      onLand();
    },
  };
}
