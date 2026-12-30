// Listens for Moonsleeve's own Chrome extension on this computer. Nothing else is let in: web pages can't fake the extension's address.
import http from 'node:http';
import { isAllowedImage, tidyVideoTitle } from './names.js';

export const PORT = 43880;
export const EXTENSION = 'chrome-extension://dmgkmadicfiicfpanlpdckbpepaihoab';

const line = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 300) : '');
const number = (v, most) => (Number.isFinite(v) ? Math.min(most, Math.max(0, v)) : 0);
const song = (r, site) => { const raw = line(r?.title); if (!raw) return null; const { title, artist } = site === 'youtube' ? tidyVideoTitle(raw, line(r.artist)) : { title: raw, artist: line(r.artist) }, uri = /^[\w-]{11}$/.test(r.uri ?? '') ? r.uri : null; return { id: `${site}:${uri ?? `${title}|${artist}`}`, uri, title, artist, album: line(r.album), art: isAllowedImage(r.art) ? r.art : null }; };
/** Keeps only the expected fields of what a page sent, in the expected shape. */
export function cleanSong(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const site = raw.site === 'spotify' ? 'spotify' : 'youtube', main = song(raw, site); if (!main) return null;
  return { ...main, site, list: /^OLAK5uy_[\w-]+$/.test(raw.list ?? '') ? raw.list : null, duration: number(raw.duration, 86400), position: number(raw.position, 86400), playing: raw.playing === true, volume: Number.isFinite(raw.volume) ? Math.round(number(raw.volume, 100)) : null, next: (Array.isArray(raw.next) ? raw.next : []).slice(0, 13).map((n) => song(n, site)).filter(Boolean) };
}

export function createWebLink({ onPlaying, port = PORT }) {
  let now = null, hint = null, at = 0, seeked = 0, heard = 0, asking = null; const queue = [];
  const flush = () => { if (asking && queue.length) { asking(queue.splice(0)); asking = null; } };
  const server = http.createServer((req, res) => {
    const answer = (code, body) => res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': EXTENSION, 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' }).end(body === undefined ? undefined : JSON.stringify(body));
    if (req.headers.origin !== EXTENSION || req.headers.host !== `127.0.0.1:${server.address().port}`) { res.writeHead(403).end(); return; }
    if (req.method === 'OPTIONS') { answer(204); return; }
    if (req.method !== 'POST') { answer(405); return; }
    let body = ''; req.setEncoding('utf8');
    req.on('data', (d) => { body += d; if (body.length > 65536) req.destroy(); });
    req.on('end', () => {
      heard = Date.now();
      if (req.url === '/now') {
        let raw; try { raw = JSON.parse(body || 'null'); } catch { answer(400); return; }
        const was = now; now = cleanSong(raw); hint = !now && ['video', 'advert'].includes(raw?.hint) ? raw.hint : null;
        if (now && was?.id === now.id && Date.now() - seeked < 900) now.position = was.position + (was.playing ? (Date.now() - at) / 1000 : 0); // the page needs a moment to reach the new place
        at = Date.now(); answer(200, {});
        if (now?.playing && !(was?.playing && was.site === now.site)) onPlaying?.();
      } else if (req.url === '/wait') {
        asking?.([]); const mine = (list) => { clearTimeout(timer); answer(200, list); }; const timer = setTimeout(() => { if (asking === mine) asking = null; mine([]); }, 20000);
        asking = mine; res.on('close', () => { clearTimeout(timer); if (asking === mine) asking = null; }); flush();
      } else answer(404);
    });
  });
  return {
    start: () => new Promise((ok) => { server.once('error', () => ok(false)); server.listen(port, '127.0.0.1', () => ok(true)); }),
    port: () => server.address()?.port,
    stop: () => { server.closeAllConnections(); server.close(); },
    /** True while the extension keeps in touch. A paused, hidden tab reports less often, so it gets more time. */
    get here() { return Date.now() - heard < 45000; },
    get hint() { return Date.now() - at < 8000 ? hint : null; },
    read() {
      const age = (Date.now() - at) / 1000; if (!now || age > (now.playing ? 8 : 90)) return null;
      return { state: 'ok', track: { ...now, position: now.position + (now.playing ? age : 0) } };
    },
    command(action, value) { queue.push({ action, value }); if (queue.length > 5) queue.shift(); if (now && action === 'toggle') now = { ...now, position: now.position + (now.playing ? (Date.now() - at) / 1000 : 0), playing: !now.playing }, at = Date.now(); if (now && action === 'seek') { now = { ...now, position: number(value, 86400) }; at = seeked = Date.now(); } flush(); },
  };
}
