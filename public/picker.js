// The rules for choosing a film, with nothing about how it looks.

export const SHORTER_THAN = 120; // minutes

export function isShorter(film) {
  return film.runtime !== null && film.runtime < SHORTER_THAN;
}

// Films a spin may land on: not given yet and, if asked, under two hours.
export function candidates(films, given, shorterOnly) {
  return films.filter((film) => !given.has(film) && (!shorterOnly || isShorter(film)));
}

export function choose(items, random = Math.random) {
  return items[Math.floor(random() * items.length)];
}

// The films a reel shows: `lead` (what is already on screen), then a run of
// films from `pool` with `winner` at `stopAt`. Films keep their distance from
// their own repeats, and from the winner, as far as the size of the pool allows.
const APART = 7;
export function buildReel({ lead, pool, winner, stopAt, length, random = Math.random }) {
  const reel = [...lead];
  while (reel.length < length) {
    const at = reel.length;
    if (at === stopAt) {
      reel.push(winner);
      continue;
    }
    for (let apart = APART; apart >= 0; apart -= 1) {
      const near = new Set(apart ? reel.slice(-apart) : []);
      if (Math.abs(stopAt - at) <= apart) near.add(winner);
      const options = pool.filter((film) => !near.has(film));
      if (options.length === 0) continue;
      reel.push(choose(options, random));
      break;
    }
  }
  return reel;
}

export function formatRuntime(minutes) {
  if (minutes === null) return 'Runtime unknown';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours}h`, rest && `${rest}m`].filter(Boolean).join(' ');
}
