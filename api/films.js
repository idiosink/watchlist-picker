import { filmsResponse, loadFilms } from '../server/films.js';

export function GET() {
  return filmsResponse(() => loadFilms({
    listUrl: process.env.LETTERBOXD_LIST_URL,
    token: process.env.TMDB_READ_TOKEN,
  }));
}
