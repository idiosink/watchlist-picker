# For a human developer to review

Changes that touch the sensitive surface named in `AGENTS.md`. Read these before the project takes real users.

- **Case-opening app (#4)**, outside input and a secret. Check that `server/letterboxd.js` can only be sent to Letterboxd's own addresses and reads titles safely, that titles and names reach the page only as text (`public/cover.js`, `public/reveal.js`, `public/app.js`), and that the TMDB key stays in the request header in `server/tmdb.js` and is never sent to TMDB's picture server. `server/colour.js` decodes posters from that server with `jpeg-js`, under a size limit. `/api/films` has no sign-in or rate limit: check that the answer kept in memory by `createFilmsEndpoint` in `server/films.js` is enough to stop a stranger using up TMDB's limit.
