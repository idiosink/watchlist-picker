import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { extname } from 'node:path';

// Runs the app on this computer the way Vercel does: public/ as it is, the
// films at /api/films, and the headers from vercel.json.

const root = new URL('../', import.meta.url);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

async function answer(path, films) {
  if (!URL.canParse(path, 'http://localhost')) return new Response('Bad address', { status: 400 });
  const url = new URL(path, 'http://localhost');
  if (url.pathname === '/api/films') return films(new Request(url));
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!/^[\w-]+\.(html|css|js|svg)$/.test(name)) return new Response('Not found', { status: 404 });
  try {
    const body = await readFile(new URL(`public/${name}`, root));
    return new Response(body, { headers: { 'Content-Type': TYPES[extname(name)] } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

// `films` answers /api/films: a function from a Request to a Response.
export async function createLocalServer(films) {
  const config = JSON.parse(await readFile(new URL('vercel.json', root), 'utf8'));
  const extraHeaders = config.headers.flatMap(({ headers }) => headers);
  return http.createServer(async (request, reply) => {
    const response = await answer(request.url, films);
    for (const { key, value } of extraHeaders) reply.setHeader(key, value);
    reply.writeHead(response.status, Object.fromEntries(response.headers));
    reply.end(Buffer.from(await response.arrayBuffer()));
  });
}
