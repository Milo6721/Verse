// Serwer tylko do pracy lokalnej: npm run dev. Na Vercelu nie jest używany.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import * as chat from './api/chat.js';
import * as admin from './api/admin.js';
import * as image from './api/image.js';

const api = { '/api/chat': chat, '/api/admin': admin, '/api/image': image };
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const port = process.env.PORT || 3000;

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const fn = api[url.pathname]?.[req.method];
  if (fn) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const r = await fn(new Request(url, {
      method: req.method,
      headers: { ...req.headers, 'x-real-ip': req.socket.remoteAddress },
      body: req.method === 'GET' ? undefined : Buffer.concat(chunks),
    }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(Buffer.from(await r.arrayBuffer()));
  }
  let path = normalize(url.pathname);
  if (path === '/') path = '/index.html';
  if (!extname(path)) path += '.html';
  try {
    const file = await readFile(join(import.meta.dirname, 'public', path));
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' });
    res.end(file);
  } catch { res.writeHead(404).end('Nie znaleziono'); }
}).listen(port, () => console.log(`http://localhost:${port}  (panel: /admin)`));
