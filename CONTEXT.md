# Project context

<!-- project-docs:start -->
**Project:** Watchlist Picker

**Purpose:** Picks a film to watch from one public Letterboxd list, with a CS:GO-style case opening that rolls through the posters and stops on the pick.

**Users:** Sam, choosing something to watch from the list.

**Stack:** Plain JavaScript on Node 24 with no framework, hosted on Vercel. Films from Letterboxd, posters, credits and runtimes from TMDB. ESLint, Node's built-in test runner, Playwright.
<!-- project-docs:end -->

## Product intent

Choosing what to watch from a long list is slow, so the app chooses. It reads one public Letterboxd list. A click plays an animation like a CS:GO case opening, with film posters rolling past, and stops on the pick.

The look is Sam's choice, settled on mockups: stylish but retro, after Kurosawa and Criterion rather than a game. Posters run edge to edge in black and white, Japanese ones where they exist. One wipe turns the screen into the pick's own colour, and a reroll wipes it back. It is silent. The reel peaks at about 4 posters a second, because 9 was dizzying (`SPIN` in `public/reel.js`).

A reroll spins again. An optional "shorter film" checkbox beside the button limits the pick to films under 2 hours. A reroll never repeats a film.

## Boundaries

- One fixed list, chosen by Sam. Its link is a setting, not a line in this public repository. Letting visitors enter their own list has not been asked for.
- Posters, credits and runtimes come from TMDB, not Letterboxd. Letterboxd's list pages carry titles and links only, and its poster lookup sits behind a bot check, which this project does not work around.
- Reading the list page is unofficial: Letterboxd can change its markup or block the reader at any time. Tests use saved or made-up pages, never the live site.
- No license, by Sam's choice.

## Architecture

The page in `public/` asks one Vercel function, `api/films.js`, for the whole list, and does the picking and the animation itself.

The function reads every page of the Letterboxd list (`server/letterboxd.js`), then finds each film on TMDB by title and year (`server/tmdb.js`). Anything short of a clear match gets no poster, credits or runtime, because a wrong film is worse than a plain cover. It also works out the colour each poster is shown on (`server/colour.js`), because TMDB's picture server doesn't let a web page read its pictures' pixels. A complete answer is kept for five minutes and a partial one for a minute, both by Vercel's cache and in the function's own memory, so repeated requests can't use up the other sites' limits. After that a visitor waits for a fresh one, and Vercel may bring out the last answer, up to a day old, only if the fresh one fails. The TMDB key stays on the server.

`public/picker.js` holds the rules for choosing, apart from anything visual. `public/reel.js` is the black and white run of posters and `public/reveal.js` the colour that wipes over it. The wipe may only animate `transform`: the graphics card does that alone, and the versions that animated anything else stuttered. `server/local.js` runs the same app on this computer, with the headers from `vercel.json`.

Letterboxd answers requests from Vercel's servers, as of the first deployment on 2026-12-27. It could stop at any time.

## Decisions

Link to decision records in `docs/adr/` when a consequential choice needs its rationale preserved. Keep this section brief.

- [0001: Own the agent skills in the repository](docs/adr/0001-own-agent-skills-in-the-repository.md)
