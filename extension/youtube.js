// Reads YouTube's and YouTube Music's own player. Only music is passed on (songs, music videos, mixes and playlists), never other videos.
(() => {
  window.moonsleeveStop?.(); // after an update, the reader from before makes way
  const music = location.hostname === 'music.youtube.com', $ = (q, root = document) => root.querySelector(q);
  const player = () => { const p = document.getElementById('movie_player'); return p?.getVideoData ? p : null; };
  const text = (v) => (typeof v === 'string' ? v : v?.simpleText ?? v?.runs?.map((r) => r.text).join('') ?? '');
  const best = (list) => [...(list ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url ?? null;
  // Album covers come in any size asked for.
  const large = (u) => (u ? u.replace(/=w\d+-h\d+/, '=w720-h720').replace(/=s\d+/, '=s720') : null);

  function nextMusic() {
    const all = [...document.querySelectorAll('ytmusic-player-queue-item')].filter((q) => !q.closest('#counterpart-renderer')), at = all.findIndex((q) => q.hasAttribute('selected'));
    return at < 0 ? [] : all.slice(at + 1, at + 14).map((q) => ({
      uri: q.data?.videoId ?? null, title: text(q.data?.title) || $('.song-title', q)?.textContent.trim(),
      artist: (text(q.data?.shortBylineText) || $('.byline', q)?.textContent.trim() || '').split(' • ')[0], art: large(best(q.data?.thumbnail?.thumbnails)),
    }));
  }
  function nextVideo() {
    const all = [...document.querySelectorAll('ytd-playlist-panel-video-renderer')], at = all.findIndex((q) => q.hasAttribute('selected'));
    return at < 0 ? [] : all.slice(at + 1, at + 14).map((q) => ({
      uri: q.data?.videoId ?? null, title: text(q.data?.title) || $('#video-title', q)?.textContent.trim(),
      artist: (text(q.data?.shortBylineText) || $('#byline', q)?.textContent.trim() || '').replace(/ - Topic$/, ''), art: q.data?.videoId ? `https://i.ytimg.com/vi/${q.data.videoId}/hqdefault.jpg` : null,
    }));
  }
  let last = null;
  const skipped = (state) => (state === 1 ? { hint: 'video' } : null); // lets Moonsleeve explain why nothing shows
  /** YouTube files every video under a category. Podcasts on YouTube Music aren't songs, whatever their category says. */
  function isMusic(p, id) {
    const r = p.getPlayerResponse?.(); if (r?.videoDetails?.videoId !== id) return false; // still about the video before
    const type = r.videoDetails.musicVideoType ?? ''; if (/PODCAST/.test(type)) return false;
    return type.startsWith('MUSIC_VIDEO_TYPE_') || (r.microformat?.playerMicroformatRenderer ?? r.microformat?.microformatDataRenderer)?.category === 'Music';
  }
  function read() {
    const p = player(), d = p?.getVideoData(), state = p?.getPlayerState();
    if (p?.classList.contains('ad-showing')) return last?.title ? { ...last, playing: false } : { hint: 'advert' }; // an advert counts as a pause
    if (!d?.video_id || state === -1 || state === 5) return null;
    const list = p.getPlaylistId?.() || new URLSearchParams(location.search).get('list') || '', albumList = list.startsWith('OLAK5uy_');
    const now = { site: 'youtube', uri: d.video_id, title: d.title, artist: (d.author ?? '').replace(/ - Topic$/, ''), album: '', art: `https://i.ytimg.com/vi/${d.video_id}/hqdefault.jpg`,
      duration: p.getDuration?.() || 0, position: p.getCurrentTime?.() || 0, playing: state === 1 || state === 3, volume: p.isMuted?.() ? 0 : Math.round(p.getVolume?.() ?? 100), list: albumList ? list : null };
    if (music) {
      const bar = $('ytmusic-player-bar'), link = bar && [...bar.querySelectorAll('.byline a')].find((a) => /browse\/MPRE/.test(a.getAttribute('href') ?? ''));
      if (!link && !albumList && !isMusic(p, d.video_id)) return skipped(state);
      const meta = navigator.mediaSession?.metadata;
      now.title = (bar && $('.title', bar))?.textContent.trim() || now.title; now.album = link?.textContent.trim() || meta?.album || '';
      now.artist = [...(bar?.querySelectorAll('.byline a') ?? [])].filter((a) => a !== link).map((a) => a.textContent.trim()).filter(Boolean).join(', ') || meta?.artist || now.artist;
      now.art = large([...(meta?.artwork ?? [])].at(-1)?.src || (bar && $('img.image', bar)?.src)) || now.art; now.next = nextMusic();
    } else {
      if (!albumList && !isMusic(p, d.video_id)) return skipped(state);
      if (albumList) now.album = ($('ytd-playlist-panel-renderer #header-description a, ytd-playlist-panel-renderer .title')?.textContent ?? '').trim().replace(/^Album - /, ''); // a mix or playlist name is no album
      now.next = nextVideo();
    }
    return now;
  }
  const tell = () => { let now = null; try { now = last = read(); } catch { /* the page is still loading */ } document.dispatchEvent(new CustomEvent('moonsleeve:song', { detail: JSON.stringify(now) })); };
  const press = (e) => {
    const { action, value } = JSON.parse(e.detail), p = player(); if (!p) return;
    if (action === 'toggle') { const s = p.getPlayerState(); s === 1 || s === 3 ? p.pauseVideo() : p.playVideo(); }
    else if (action === 'next') (music && $('ytmusic-player-bar .next-button')) ? $('ytmusic-player-bar .next-button').click() : p.nextVideo();
    else if (action === 'previous') (music && $('ytmusic-player-bar .previous-button')) ? $('ytmusic-player-bar .previous-button').click() : p.previousVideo();
    else if (action === 'seek') p.seekTo(value, true);
    else if (action === 'volumeTo') { p.unMute(); p.setVolume(value); }
    else if (action === 'play') { const q = [...document.querySelectorAll('ytmusic-player-queue-item, ytd-playlist-panel-video-renderer')].find((x) => x.data?.videoId === value); ($('ytmusic-play-button-renderer', q) ?? $('a#wc-endpoint', q))?.click(); }
    setTimeout(tell, 120);
  };
  document.addEventListener('moonsleeve:press', press); const timer = setInterval(tell, 1000);
  window.moonsleeveStop = () => { clearInterval(timer); document.removeEventListener('moonsleeve:press', press); };
  tell();
})();
