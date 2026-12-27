import { createFilmsEndpoint, loadFilms } from '../server/films.js';

export const GET = createFilmsEndpoint(() => loadFilms({
  listUrl: process.env.LETTERBOXD_LIST_URL,
  token: process.env.TMDB_READ_TOKEN,
}));
