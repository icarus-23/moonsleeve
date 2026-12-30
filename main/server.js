// Serves the bundled screen to this computer only. YouTube's player refuses pages without a web address,
// and many record labels' videos refuse "127.0.0.1" but play on "localhost".
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://www.youtube.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  'frame-src https://www.youtube.com https://www.youtube-nocookie.com',
  "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'",
].join('; ');

export function startServer(dir) {
  const server = http.createServer(async (req, res) => {
    const { port } = server.address();
    if (req.headers.host !== `localhost:${port}` || req.method !== 'GET') { res.writeHead(403).end(); return; }
    try {
      const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const file = path.join(dir, name === '/' ? 'index.html' : name);
      if (!file.startsWith(dir + path.sep) || !TYPES[path.extname(file)]) throw new Error('not served');
      const body = await readFile(file);
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)], 'Content-Security-Policy': CSP, 'Cache-Control': 'no-store',
        'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Content-Type-Options': 'nosniff',
      }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => ok({ origin: `http://localhost:${server.address().port}`, close: () => server.close() }));
  });
}
