import { GET } from '../api/films.js';
import { createLocalServer } from '../server/local.js';
import { sampleFilms } from '../server/sample-films.js';

const demo = process.argv.includes('--demo');
const port = Number(process.env.PORT) || 4748;

const server = await createLocalServer(demo ? () => Response.json({ films: sampleFilms, incomplete: false }) : GET);
server.listen(port, '127.0.0.1', () => {
  console.log(`Watchlist Picker${demo ? ' (sample films)' : ''}: http://localhost:${port}`);
});
