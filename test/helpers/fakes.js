import jpeg from 'jpeg-js';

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
    const body = typeof answer.body === 'string' || answer.body instanceof Uint8Array ? answer.body : JSON.stringify(answer.body ?? {});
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

// A film's details, with its credits and Japanese posters in the same answer.
export function detailsUrl(id) {
  return `https://api.themoviedb.org/3/movie/${id}?append_to_response=credits%2Cimages&include_image_language=ja`;
}

export function smallPosterUrl(path) {
  return `https://image.tmdb.org/t/p/w92${path}`;
}

// A JPEG poster made of flat stripes: [share of the height, [r, g, b]], ...
export function poster(...stripes) {
  const width = 92;
  const height = 138;
  const data = Buffer.alloc(width * height * 4, 255);
  let row = 0;
  for (const [share, colour] of stripes) {
    for (const end = Math.min(height, row + Math.round(share * height)); row < end; row += 1) {
      for (let column = 0; column < width; column += 1) data.set(colour, (row * width + column) * 4);
    }
  }
  return jpeg.encode({ width, height, data }, 95).data;
}
