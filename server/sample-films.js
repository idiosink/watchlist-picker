// Made-up list for the demo and the browser tests. Runtimes are approximate.
const SAMPLE = [
  ['Alien', 1979, 117], ['Paddington 2', 2017, 104], ['Heat', 1995, 170], ['Seven Samurai', 1954, 207],
  ['Airplane!', 1980, 88], ['Rear Window', 1954, 112], ['Spirited Away', 2001, 125], ['The Thing', 1982, 109],
  ['Butch Cassidy and the Sundance Kid', 1969, 110], ['Amadeus', 1984, 160], ['Fargo', 1996, 98], ['Jaws', 1975, 124],
  ['Stand by Me', 1986, 89], ['Ran', 1985, 160], ['Moonstruck', 1987, 102], ['Before Sunrise', 1995, 101],
  ['Dr. Strangelove', 1964, 95], ['Goodfellas', 1990, 145], ['Clue', 1985, 94], ['Lawrence of Arabia', 1962, 227],
  ['The Umbrellas of Cherbourg', 1964, 91], ['Casablanca', 1943, 102], ['Barry Lyndon', 1975, 185], ['Duck Soup', 1933, 69],
];

export const sampleFilms = SAMPLE.map(([title, year, runtime]) => ({
  title,
  year,
  runtime,
  poster: null,
  url: `https://letterboxd.com/film/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}/`,
}));
