// Stand-ins for Letterboxd and TMDB, so no test touches the live sites.

export function listPage(films, next) {
  const items = films.map(([slug, name]) => `
    <li class="posteritem"><div class="react-component" data-component-class="LazyPoster"
      data-item-name="${name}" data-item-slug="${slug}" data-item-link="/film/${slug}/"
      data-item-full-display-name="${name}" data-postered-identifier='{&quot;type&quot;:&quot;film&quot;}'></div></li>`);
  return `<ul>${items.join('')}</ul>${next ? `<a class="next" href="${next}">Older</a>` : ''}`;
}

// answers: { url: { status, body, headers, url, throws } }, or a list of those to give in turn.
export function fakeFetch(answers) {
  async function fetchFn(url, options) {
    fetchFn.calls.push({ url, options });
    const found = answers[url];
    const answer = Array.isArray(found) ? found.shift() : found;
    if (!answer) throw new Error(`Unexpected request: ${url}`);
    if (answer.throws) throw answer.throws;
    const body = typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body ?? {});
    const response = new Response(body, { status: answer.status ?? 200, headers: answer.headers });
    Object.defineProperty(response, 'url', { value: answer.url ?? url });
    return response;
  }
  fetchFn.calls = [];
  return fetchFn;
}

// The search by main release year, or with another filter in place of the year.
export function searchUrl(title, year, filter = { primary_release_year: year }) {
  return `https://api.themoviedb.org/3/search/movie?${new URLSearchParams({ query: title, ...filter })}`;
}

export function detailsUrl(id) {
  return `https://api.themoviedb.org/3/movie/${id}?`;
}
