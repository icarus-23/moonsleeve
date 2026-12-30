// Small pure helpers: reading YouTube links and tidying song names.
const ID = /^[\w-]{11}$/;
const ALBUM = /^OLAK5uy_[\w-]{20,60}$/; // YouTube gives every official album a list that starts like this
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);

/** Accepts music albums only. Returns { listId, videoId } or { problem }. */
export function parseAlbumLink(text) {
  const raw = String(text ?? '').trim();
  if (ALBUM.test(raw)) return { listId: raw, videoId: null };
  let url;
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return { problem: 'link' }; }
  if (!YT_HOSTS.has(url.hostname) && url.hostname !== 'youtu.be') return { problem: 'link' };
  if (/^\/browse\/MPREb_/.test(url.pathname)) return { problem: 'share' }; // an album page address holds no list
  const listId = url.searchParams.get('list') ?? '';
  if (!ALBUM.test(listId)) return { problem: 'album' };
  const videoId = url.hostname === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') ?? '';
  return { listId, videoId: ID.test(videoId) ? videoId : null };
}

/** Spotify album links only: spotify:album:ID or open.spotify.com/album/ID. */
export function parseSpotifyAlbum(text) {
  const raw = String(text ?? '').trim(), code = raw.match(/^spotify:album:([A-Za-z0-9]{22})$/); if (code) return code[1];
  try { const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); if (u.hostname !== 'open.spotify.com') return null; return u.pathname.match(/^\/(?:intl-[a-z-]+\/)?album\/([A-Za-z0-9]{22})\/?$/)?.[1] ?? null; } catch { return null; }
}

const NOISE = /\s*[([][^)\]]*\b(official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|hd|hq|4k|mv|m\/v)\b[^)\]]*[)\]]/gi;

export function tidyVideoTitle(title, channel = '') {
  const clean = String(title ?? '').replace(NOISE, '').replace(/(\S)\s+[|｜]\s.*$/, '$1').replace(/\s+/g, ' ').trim() || String(title ?? '');
  const by = String(channel ?? '').replace(/\s+-\s+Topic$/, '').replace(/VEVO$/, '').trim();
  const cut = clean.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (cut) return { artist: cut[1].trim(), title: cut[2].trim() };
  return { artist: by, title: clean };
}

const IMAGE_HOSTS = [/^i\.scdn\.co$/, /^[\w-]+\.scdn\.co$/, /^[\w-]+\.spotifycdn\.com$/, /^i\d?\.ytimg\.com$/, /^(lh|yt)\d\.(googleusercontent|ggpht)\.com$/];
export function isAllowedImage(address) {
  try {
    const u = new URL(address);
    return u.protocol === 'https:' && IMAGE_HOSTS.some((h) => h.test(u.hostname));
  } catch { return false; }
}
