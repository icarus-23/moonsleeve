import test from 'node:test';
import assert from 'node:assert/strict';
import { BeatFinder } from '../src/beat.js';
import { readTimed, createLyrics } from '../main/lyrics.js';
import { createAccount, readQueue, refusal, REDIRECT } from '../main/spotify-account.js';

/* A dense loud mix like real music: pad, held bass note, noise, hats, and a kick drum. */
function spectra(bpm, seconds, kick = 0.5) {
  const rate = 48000, N = 2048, n = rate * seconds, x = new Float32Array(n), gap = 60 / bpm; let r = 7;
  for (let i = 0; i < n; i++) { const t = i / rate, k = t % gap, h = t % (gap / 2); r = (r * 16807) % 2147483647; const noise = r / 1073741824 - 1;
    x[i] = 0.12 * Math.sin(6.283 * 55 * t) + 0.08 * Math.sin(6.283 * 220 * t) + 0.08 * Math.sin(6.283 * 330 * t) + 0.05 * Math.sin(6.283 * 660 * t) + 0.03 * noise + 0.12 * noise * Math.exp(-h * 60) + kick * Math.sin(6.283 * (50 * k + 6 * (1 - Math.exp(-k * 30)))) * Math.exp(-k * 13); }
  const win = Float32Array.from({ length: N }, (_, i) => 0.42 - 0.5 * Math.cos((6.283185 * i) / N) + 0.08 * Math.cos((12.56637 * i) / N)), out = [];
  for (let p = N; p < n; p += 800) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) { let j = 0; for (let b = 0; b < 11; b++) j |= ((i >> b) & 1) << (10 - b); re[j] = x[p - N + i] * win[i]; }
    for (let s = 2; s <= N; s *= 2) for (let k = 0; k < s / 2; k++) { const c = Math.cos((-6.283185307 * k) / s), d = Math.sin((-6.283185307 * k) / s); for (let i = k; i < N; i += s) { const q = i + s / 2, a = re[q] * c - im[q] * d, b = re[q] * d + im[q] * c; re[q] = re[i] - a; im[q] = im[i] - b; re[i] += a; im[i] += b; } }
    out.push(Float32Array.from({ length: N / 2 }, (_, i) => 20 * Math.log10(Math.hypot(re[i], im[i]) / N + 1e-9))); }
  return out;
}
const beatsIn = (frames) => { const f = new BeatFinder(48000, 1024); const at = []; frames.forEach((s, i) => { if (f.push(s, 1 / 60).beat) at.push(i / 60); }); return at; };
for (const bpm of [92, 120, 140]) test(`finds the beat at ${bpm}`, () => {
  const at = beatsIn(spectra(bpm, 9)).filter((t) => t > 1.5), gap = 60 / bpm, want = 7.4 / gap;
  assert.ok(at.length > want * 0.85 && at.length < want * 1.3, `${at.length} beats, about ${want.toFixed(0)} expected`);
});
test('no kick means few beats', () => { const f = new BeatFinder(48000, 1024); let n = 0; for (let i = 0; i < 400; i++) n += f.push(new Float32Array(1024).fill(-60), 1 / 60).beat ? 1 : 0; assert.equal(n, 0); });

test('timed lyrics', () => {
  assert.deepEqual(readTimed('[ar:x]\n[00:12.50]one two\n[01:02.00][00:05.00] again\n[00:20.00]'), [{ at: 5, text: 'again' }, { at: 12.5, text: 'one two' }, { at: 20, text: '' }, { at: 62, text: 'again' }]);
});
test('lyrics of a different recording are not used', async () => {
  const reply = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });
  const get = createLyrics(async (u) => (u.includes('/get?') ? reply(null, 404) : reply([{ duration: 300, syncedLyrics: '[00:01.00]long' }, { duration: 201, syncedLyrics: '[00:01.00]right' }])));
  assert.equal((await get({ title: 'S', artist: 'A', album: 'B', duration: 200 }))[0].text, 'right');
  assert.deepEqual(await createLyrics(async () => reply([{ duration: 300, syncedLyrics: '[00:01.00]x' }]))({ title: 'S', artist: 'A', duration: 200 }), []);
});

test('account link and next songs', async () => {
  let saved = null, refreshes = 0; const song = (n) => ({ uri: `spotify:track:${n}`, name: `Song ${n}`, artists: [{ name: 'A' }, { name: 'B' }], album: { name: 'Alb', images: [{ url: `https://i.scdn.co/image/${n}` }] }, duration_ms: 1000 });
  const fetch = async (u, o) => { const ok = (b) => ({ ok: true, status: 200, headers: new Headers(), json: async () => b });
    if (u.endsWith('/api/token')) { const q = new URLSearchParams(o.body); if (q.get('grant_type') === 'authorization_code') { assert.equal(q.get('code'), 'abc'); assert.ok(q.get('code_verifier').length > 43); } else refreshes++; return ok({ access_token: 't', expires_in: 3600, refresh_token: 'r' }); }
    assert.equal(o.headers.Authorization, 'Bearer t'); return ok({ queue: [song(1), song(2), song(1)] }); };
  const make = () => createAccount({ fetch, store: { get: () => saved, set: (v) => { saved = v; } }, open: async (u) => { const s = new URL(u).searchParams; assert.equal(s.get('redirect_uri'), REDIRECT);
    assert.equal((await globalThis.fetch(`${REDIRECT}?code=evil&state=wrong`)).status, 404); await globalThis.fetch(`${REDIRECT}?code=abc&state=${s.get('state')}`); } });
  assert.deepEqual(await make().link('nope'), { problem: 'id' });
  assert.deepEqual(await make().link('0'.repeat(32)), { ok: true }); assert.equal(saved.refresh, 'r');
  const { songs } = await make().next(); assert.equal(refreshes, 1);
  assert.deepEqual(songs.map((s) => s.title), ['Song 1', 'Song 2']); assert.equal(songs[0].artist, 'A, B');
  assert.deepEqual(readQueue(null), []);
});
test('drawn words follow the song clock', async () => {
  const { wordAt } = await import('../src/timing.js');
  const lines = [{ at: 10, text: 'one two three four' }, { at: 14, text: '' }, { at: 20, text: 'last' }];
  assert.equal(wordAt(lines, 5), null); assert.equal(wordAt(lines, 10).word, 'one'); assert.equal(wordAt(lines, 11.3).word, 'three'); assert.equal(wordAt(lines, 13).word, 'four');
  assert.equal(wordAt(lines, 15), null); assert.equal(wordAt(lines, 20.1).word, 'last'); assert.equal(wordAt(lines, 60), null);
});

test('Spotify\'s reason for refusing the next songs is told apart', () => {
  const said = (message, reason) => refusal(JSON.stringify({ error: { status: 403, message, reason } })).problem;
  assert.equal(refusal('Active premium subscription required for the owner of the app. When the subscription status changes, it can take a few hours before requests are allowed again.').problem, 'owner');
  assert.equal(said('Player command failed: Premium required', 'PREMIUM_REQUIRED'), 'premium');
  assert.equal(refusal('Check settings on developer.spotify.com/dashboard, the user may not be registered.').problem, 'member');
  assert.equal(said('Insufficient client scope'), 'unlinked'); assert.equal(refusal('').problem, 'refused');
});
