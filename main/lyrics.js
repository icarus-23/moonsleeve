// Timed lyrics from LRCLIB, a free public collection. Spotify does not share its own lyrics with other apps.
// Only the song's title, artist, album and length are sent.
export function readTimed(text) {
  const lines = [];
  for (const row of String(text ?? '').split(/\r?\n/)) {
    const stamps = [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]; if (!stamps.length) continue;
    const words = row.replace(/\[[^\]]*\]/g, '').replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
    for (const s of stamps) lines.push({ at: Number(s[1]) * 60 + Number(s[2]), text: words });
  }
  return lines.sort((a, b) => a.at - b.at);
}
const plain = (t) => t.replace(/\s*[([](feat|ft|with)\b[^)\]]*[)\]]/i, '').replace(/\s+(feat|ft)\.?\s.*$/i, '').replace(/\s+-\s+.*(remaster|version|edit|mix).*$/i, '').trim();

export function createLyrics(fetch) {
  const kept = new Map();
  const ask = async (path, params) => {
    const r = await fetch(`https://lrclib.net/api/${path}?${new URLSearchParams(params)}`, { headers: { 'User-Agent': 'Moonsleeve/1.0' }, signal: AbortSignal.timeout(9000) });
    if (r.status === 404) return null; if (!r.ok) throw new Error(String(r.status)); return r.json();
  };
  return async ({ title, artist, album, duration }) => {
    if (!title || !artist) return [];
    const key = `${title}|${artist}`; if (kept.has(key)) return kept.get(key);
    const name = plain(title), who = artist.split(/,| & /)[0].trim();
    let found = null;
    try {
      if (album && duration) found = await ask('get', { track_name: title, artist_name: artist, album_name: album, duration: Math.round(duration) });
      if (!found?.syncedLyrics) {
        const list = (await ask('search', { track_name: name, artist_name: who })) ?? [];
        // A different length means a different recording, whose timing would be wrong.
        found = list.filter((l) => l.syncedLyrics && (!duration || Math.abs(l.duration - duration) <= 3)).sort((a, b) => Math.abs(a.duration - duration) - Math.abs(b.duration - duration))[0] ?? null;
      }
    } catch { return null; } // not reachable: try again with the next song
    const lines = readTimed(found?.syncedLyrics); kept.set(key, lines); if (kept.size > 200) kept.delete(kept.keys().next().value);
    return lines;
  };
}
