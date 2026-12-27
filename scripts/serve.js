import { loadFilms } from '../server/films.js';
import { createLocalServer } from '../server/local.js';
import { sampleFilms } from '../server/sample-films.js';

const demo = process.argv.includes('--demo');
const port = Number(process.env.PORT) || 4748;

const load = demo
  ? async () => ({ films: sampleFilms, incomplete: false })
  : () => loadFilms({ listUrl: process.env.LETTERBOXD_LIST_URL, token: process.env.TMDB_READ_TOKEN });

const server = await createLocalServer(load);
server.listen(port, '127.0.0.1', () => {
  console.log(`Watchlist Picker${demo ? ' (sample films)' : ''}: http://localhost:${port}`);
});
