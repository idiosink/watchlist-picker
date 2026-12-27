# For a human developer to review

Changes that touch the sensitive surface named in `AGENTS.md`. Read these before the project takes real users.

- **Case-opening app (#4)**, outside input and a secret. Check that `server/letterboxd.js` can only be sent to Letterboxd's own addresses and reads titles safely, that titles reach the page only as text (`public/cover.js`, `public/app.js`), and that the TMDB key stays in the request header in `server/tmdb.js`. `/api/films` has no rate limit; the hour of caching is all that stands between a visitor and TMDB's limit.
