// The optional link to a Spotify account. Spotify shares the list of next songs only this way.
import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';

export const REDIRECT_PORT = 43879;
export const REDIRECT = `http://127.0.0.1:${REDIRECT_PORT}/callback`;
const SCOPE = 'user-read-playback-state user-read-currently-playing';
const secret = (n) => randomBytes(n).toString('base64url');

export function readQueue(json) {
  const seen = new Set(), list = [];
  for (const t of json?.queue ?? []) {
    if (!t?.uri || seen.has(t.uri)) continue; seen.add(t.uri);
    const from = t.album ?? t.show ?? {}, images = from.images ?? t.images ?? [];
    list.push({ id: t.uri, uri: t.uri, title: t.name ?? 'Unknown song', artist: (t.artists ?? []).map((a) => a.name).join(', ') || from.publisher || '', album: from.name ?? '', art: images[0]?.url ?? null, duration: (t.duration_ms ?? 0) / 1000 });
  }
  return list;
}

/** Why Spotify said no. It refuses for several different reasons, and each needs a different fix. */
export function refusal(body) {
  let said = body; try { const e = JSON.parse(body).error; said = [e?.message, e?.reason].filter(Boolean).join(' ') || body; } catch { /* plain words */ }
  const problem = /owner/i.test(said) && /premium/i.test(said) ? 'owner' : /premium/i.test(said) ? 'premium' : /registered|allowlist|user management/i.test(said) ? 'member' : /scope/i.test(said) ? 'unlinked' : 'refused';
  return { problem, said: String(said).replace(/\s+/g, ' ').trim().slice(0, 200) };
}

/** store: { get(), set(value) } keeps { clientId, refresh }. */
export function createAccount({ fetch, open, store, login = 'https://accounts.spotify.com', api = 'https://api.spotify.com' }) {
  let access = null, until = 0, waitUntil = 0, server = null;
  async function token(body) {
    const r = await fetch(`${login}/api/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error ?? String(r.status)); e.revoked = j.error === 'invalid_grant' || j.error === 'invalid_client'; throw e; }
    access = j.access_token; until = Date.now() + (j.expires_in - 60) * 1000;
    if (j.refresh_token) store.set({ clientId: body.client_id, refresh: j.refresh_token });
  }
  return {
    linked: () => !!store.get()?.refresh,
    unlink() { store.set(null); access = null; },
    /** Opens Spotify's own sign-in page in the browser and waits for its answer. */
    link(clientId) {
      if (!/^[0-9a-f]{32}$/i.test(clientId ?? '')) return Promise.resolve({ problem: 'id' });
      server?.close();
      const verifier = secret(64), state = secret(16), challenge = createHash('sha256').update(verifier).digest('base64url');
      return new Promise((done) => {
        const mine = http.createServer(async (req, res) => {
          const q = new URL(req.url, REDIRECT);
          if (q.pathname !== '/callback' || q.searchParams.get('state') !== state) { res.writeHead(404).end(); return; }
          let result = { ok: true };
          if (!q.searchParams.get('code')) result = { problem: 'refused' };
          else try { await token({ grant_type: 'authorization_code', code: q.searchParams.get('code'), redirect_uri: REDIRECT, client_id: clientId, code_verifier: verifier }); } catch { result = { problem: 'refused' }; }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html><title>Moonsleeve</title><body style="font:600 22px system-ui;background:#0b0b0c;color:#fff;display:grid;place-items:center;height:90vh">${result.ok ? 'Moonsleeve is connected. You can close this page.' : 'Spotify did not connect. Go back to Moonsleeve and try again.'}`);
          finish(result);
        });
        const timer = setTimeout(() => finish({ problem: 'slow' }), 300000);
        const finish = (r) => { clearTimeout(timer); mine.close(); if (server === mine) server = null; done(r); };
        server = mine;
        mine.once('error', () => finish({ problem: 'port' }));
        mine.listen(REDIRECT_PORT, '127.0.0.1', () => open(`${login}/authorize?${new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPE, state, code_challenge_method: 'S256', code_challenge: challenge })}`));
      });
    },
    /** The next songs, or { problem }. */
    async next() {
      const saved = store.get(); if (!saved?.refresh) return { problem: 'unlinked' };
      if (Date.now() < waitUntil) return { problem: 'wait' };
      try {
        if (!access || Date.now() > until) await token({ grant_type: 'refresh_token', refresh_token: saved.refresh, client_id: saved.clientId });
        const r = await fetch(`${api}/v1/me/player/queue`, { headers: { Authorization: `Bearer ${access}` } });
        if (r.status === 401) { access = null; return { problem: 'wait' }; }
        if (r.status === 429) { waitUntil = Date.now() + (Number(r.headers.get('retry-after')) || 30) * 1000; return { problem: 'wait' }; }
        if (r.status === 403) return refusal(await r.text().catch(() => ''));
        if (!r.ok) return { problem: 'wait' };
        return { songs: readQueue(await r.json()) };
      } catch (e) { if (e.revoked) { store.set(null); return { problem: 'unlinked' }; } return { problem: 'wait' }; }
    },
  };
}
