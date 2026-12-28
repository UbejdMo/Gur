// Serves the exported web game (dist/) the way GitHub Pages does: a file when there is one,
// and the game itself for any other address, so /gur, /pishpirik or /lobby?code=… open
// directly and survive a reload, as they do on the live site (where 404.html is the game).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'dist');
const port = Number(process.argv[2] ?? 8090);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

async function file(path) {
  try {
    return (await stat(path)).isFile() ? path : null;
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const found = (await file(join(root, path))) ?? (await file(join(root, path + '.html'))) ?? join(root, 'index.html');
  res.writeHead(200, { 'Content-Type': types[extname(found)] ?? 'application/octet-stream' });
  const body = await readFile(found);
  res.end(found.endsWith('index.html') ? allowTests(String(body)) : body);
}).listen(port);

/** The game's page may talk to the real servers only (scripts/finish-web.mjs): here, to the tests' own as well. */
function allowTests(html) {
  return html
    .replace("connect-src 'self'", "connect-src 'self' http://localhost:* ws://localhost:*")
    .replace("img-src 'self'", "img-src 'self' https://pictures.test");
}
