// Zero-dependency static server for running the booth fully offline.
//   node serve.mjs          -> http://localhost:5173  (game)  and /board.html (leaderboard)
// Bound to localhost only.

import { createServer } from 'node:http';
import process from 'node:process';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 5173;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon' };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(root, path === '/' ? 'index.html' : path));
  if (!file.startsWith(root) || /[\\/](\.git|node_modules|test)([\\/]|$)/.test(file.slice(root.length))) { res.writeHead(404).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => {
  console.log(`Sky Gauntlet:      http://localhost:${port}/`);
  console.log(`Booth leaderboard: http://localhost:${port}/board.html`);
  console.log(`Soak test:         http://localhost:${port}/?soak&speed=8`);
});
