import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { extname } from 'node:path';
import { filmsResponse } from './films.js';

// Runs the app on this computer the way Vercel does: public/ as it is, the
// films at /api/films, and the headers from vercel.json.

const root = new URL('../', import.meta.url);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

async function answer(path, load) {
  if (path === '/api/films') return filmsResponse(load);
  const name = path === '/' ? 'index.html' : path.slice(1);
  if (!/^[\w-]+\.(html|css|js|svg)$/.test(name)) return new Response('Not found', { status: 404 });
  try {
    const body = await readFile(new URL(`public/${name}`, root));
    return new Response(body, { headers: { 'Content-Type': TYPES[extname(name)] } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

export async function createLocalServer(load) {
  const config = JSON.parse(await readFile(new URL('vercel.json', root), 'utf8'));
  const extraHeaders = config.headers.flatMap(({ headers }) => headers);
  return http.createServer(async (request, reply) => {
    const response = await answer(new URL(request.url, 'http://localhost').pathname, load);
    for (const { key, value } of extraHeaders) reply.setHeader(key, value);
    reply.writeHead(response.status, Object.fromEntries(response.headers));
    reply.end(Buffer.from(await response.arrayBuffer()));
  });
}
