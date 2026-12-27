<!-- project-docs:start -->
# Watchlist Picker

Picks a film to watch from one public Letterboxd list, with a CS:GO-style case opening that rolls through the posters and stops on the pick.

**For:** Sam, choosing something to watch from the list.

## Running it

**Stack:** Plain JavaScript on Node 24 with no framework, hosted on Vercel. Films from Letterboxd, posters, credits and runtimes from TMDB. ESLint, Node's built-in test runner, Playwright.

- **Install:** `npm ci`
- **Run:** `npm start`
- **Test:** `npm test`
- **Lint:** `npm run lint`
<!-- project-docs:end -->

## Usage

Click **Pick a film**. The reel rolls through the list's posters in black and white and stops on one, then the screen turns to that film's colour and shows its title, director, stars, year, runtime and a link to its Letterboxd page. **Reroll** goes again and never repeats a film until you reload the page. Tick **Shorter film** first to get one under 2 hours; a film whose runtime isn't known never counts as shorter. There is no sound.

Posters are the Japanese ones where TMDB has them, and the usual ones where it doesn't. To choose a different Japanese poster for a film, or none, add a line to `server/poster-picks.js`.

To see it without any setup, run `npm run demo` and open http://localhost:4748. It uses 24 sample films with printed covers instead of posters.

### Settings

The app needs two values. On this computer they go in a file called `.env`, copied from `.env.example`. On Vercel they go in the project's Environment Variables, followed by a redeploy.

| Setting | What it is |
| --- | --- |
| `LETTERBOXD_LIST_URL` | The public list to pick from: its full address or its `boxd.it` link. |
| `TMDB_READ_TOKEN` | TMDB's **API Read Access Token**, the long one, from [TMDB's API settings](https://www.themoviedb.org/settings/api). A free account is enough. |

On Vercel, import the repository and leave every build option as it is.

### Good to know

- A change to the list shows up within about five minutes, because each answer is kept that long. After that, the next visit takes a few seconds while the app reads the list again. If the list can't be read at that moment, for example because Letterboxd is down, you usually get the last copy, up to a day old. Without one, the page says what went wrong.
- A film shows a printed cover, no credits and "Runtime unknown" when TMDB has no clear match, for example two equally known films with the same title and year.
- The list can hold up to 500 films. A longer one gets a message, not a partial list.
- If the page says Letterboxd refused, Letterboxd is blocking the server. The app doesn't try to get around that.
- The tests drive Google Chrome, which has to be installed. They never contact Letterboxd or TMDB.
