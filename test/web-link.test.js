import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import http from 'node:http';
import { cleanSong, createWebLink, EXTENSION } from '../main/web-link.js';

const call = (port, path, body, headers = { Origin: EXTENSION }) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port, path, method: 'POST', headers }, (res) => { let s = ''; res.on('data', (d) => { s += d; }); res.on('end', () => ok({ code: res.statusCode, body: s ? JSON.parse(s) : null })); }); r.on('error', no); r.end(JSON.stringify(body)); });
test('the extension keeps the address Moonsleeve expects', async () => {
  const { key } = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url)));
  const id = [...createHash('sha256').update(Buffer.from(key, 'base64')).digest().subarray(0, 16)].map((b) => String.fromCharCode(97 + (b >> 4), 97 + (b & 15))).join('');
  assert.equal(EXTENSION, `chrome-extension://${id}`);
});
test('only the extension is let in', async () => {
  let played = 0; const link = createWebLink({ port: 0, onPlaying: () => { played++; } }); assert.ok(await link.start()); const p = link.port(), now = { site: 'youtube', uri: 'dQw4w9WgXcQ', title: 'Song', artist: 'Band', duration: 200, position: 5, playing: true, next: [{ title: 'Two' }] };
  for (const Origin of ['https://evil.example', 'https://music.youtube.com', 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']) assert.equal((await call(p, '/now', now, { Origin })).code, 403);
  assert.equal((await call(p, '/now', now, {})).code, 403); assert.equal((await call(p, '/now', now, { Origin: EXTENSION, Host: 'evil.example' })).code, 403); assert.equal(link.read(), null);
  assert.equal((await call(p, '/now', now)).code, 200); assert.equal(link.read().track.title, 'Song'); assert.equal(link.read().track.next[0].title, 'Two'); assert.equal(played, 1);
  await call(p, '/now', now); assert.equal(played, 1);
  const wait = call(p, '/wait', null); setTimeout(() => link.command('next'), 40); assert.deepEqual((await wait).body, [{ action: 'next' }]);
  await call(p, '/now', null); assert.equal(link.read(), null); link.stop();
});
test('what a page sends is cut down to a song', () => {
  assert.equal(cleanSong(null), null); assert.equal(cleanSong({ title: '  ' }), null); assert.equal(cleanSong('x'), null);
  const s = cleanSong({ site: 'x', title: 'a'.repeat(999), artist: { bad: 1 }, art: 'https://evil.example/a.png', uri: '../../x', duration: NaN, position: -4, volume: 900, next: 'no', extra: 1 });
  assert.equal(s.title.length, 300); assert.equal(s.artist, ''); assert.equal(s.art, null); assert.equal(s.uri, null); assert.equal(s.duration, 0); assert.equal(s.position, 0); assert.equal(s.volume, 100); assert.deepEqual(s.next, []); assert.equal('extra' in s, false);
});
