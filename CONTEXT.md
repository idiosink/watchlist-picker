# Project context

<!-- project-docs:start -->
**Project:** Watchlist Picker

**Purpose:** Picks a film to watch from one public Letterboxd list, with a CS:GO-style case opening that spins through the covers and stops on the pick.

**Users:** Sam, choosing something to watch from the list.

**Stack:** Plain JavaScript on Node 24 with no framework, hosted on Vercel. Films from Letterboxd, covers and runtimes from TMDB. ESLint, Node's built-in test runner, Playwright.
<!-- project-docs:end -->

## Product intent

Choosing what to watch from a long list is slow, so the app chooses. It reads one public Letterboxd list. A click plays an animation like a CS:GO case opening, with film covers racing past, and stops on the pick.

A reroll spins again. An optional "shorter film" checkbox beside it limits that reroll to films under 2 hours. A reroll never repeats a film.

## Boundaries

- One fixed list, chosen by Sam. Its link is a setting, not a line in this public repository. Letting visitors enter their own list has not been asked for.
- Covers and runtimes come from TMDB, not Letterboxd. Letterboxd's list pages carry titles and links only, and its poster lookup sits behind a bot check, which this project does not work around.
- Reading the list page is unofficial: Letterboxd can change its markup or block the reader at any time. Tests use saved or made-up pages, never the live site.
- No license, by Sam's choice.

## Architecture

The page in `public/` asks one Vercel function, `api/films.js`, for the whole list, and does the picking and the animation itself.

The function reads every page of the Letterboxd list (`server/letterboxd.js`), then finds each film on TMDB by title and year (`server/tmdb.js`). Anything short of a clear match gets no cover and no runtime, because a wrong film is worse than a plain cover. A complete answer is kept for an hour and a partial one for a minute, both by Vercel's cache and in the function's own memory, so repeated requests can't use up the other sites' limits. The TMDB key stays on the server.

`public/picker.js` holds the rules for choosing, apart from anything visual. `server/local.js` runs the same app on this computer, with the headers from `vercel.json`.

Not yet known: whether Letterboxd answers requests from Vercel's servers. It has only been tried from Sam's computer.

## Decisions

Link to decision records in `docs/adr/` when a consequential choice needs its rationale preserved. Keep this section brief.

- [0001: Own the agent skills in the repository](docs/adr/0001-own-agent-skills-in-the-repository.md)
