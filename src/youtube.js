// YouTube's own player, kept visible as YouTube asks of apps that embed it.
let api;
const loadApi = () => (api ??= new Promise((ok, fail) => {
  window.onYouTubeIframeAPIReady = () => ok(window.YT);
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => { api = null; fail(new Error('offline')); }; document.head.append(s);
}));

const PROBLEMS = { 2: 'That link doesn’t point to a video.', 100: 'That video was removed or is private.', 101: 'The owner doesn’t allow this video outside YouTube.', 150: 'The owner doesn’t allow this video outside YouTube.' };

export class Tube {
  constructor(holder, { onChange, onProblem }) { this.holder = holder; this.onChange = onChange; this.onProblem = onProblem; }

  async open({ videoId, listId, seconds }) {
    const YT = await loadApi(); this.close();
    const spot = document.createElement('div'); this.holder.append(spot);
    this.player = new YT.Player(spot, {
      width: '100%', height: '100%', ...(videoId ? { videoId } : {}),
      playerVars: { autoplay: 1, playsinline: 1, rel: 0, ...(seconds ? { start: Math.floor(seconds) } : {}), origin: location.origin, ...(listId ? { listType: 'playlist', list: listId } : {}) },
      events: {
        onReady: () => { this.ready = true; this.player.playVideo(); this.onChange(); },
        onStateChange: () => this.onChange(),
        onError: (e) => { this.onProblem(PROBLEMS[e.data] ?? `YouTube couldn’t play this (error ${e.data}).`); if (this.list().length > 1) this.player.nextVideo(); },
      },
    });
  }
  close() { this.ready = false; try { this.player?.destroy(); } catch { /* already gone */ } this.player = null; this.holder.replaceChildren(); }
  list() { return (this.ready && this.player.getPlaylist?.()) || []; }
  now() {
    if (!this.ready) return null;
    const id = this.player.getVideoData?.()?.video_id; if (!id) return null;
    const s = this.player.getPlayerState();
    return { id, playing: s === 1 || s === 3, position: this.player.getCurrentTime() || 0, duration: this.player.getDuration() || 0, volume: this.player.isMuted?.() ? 0 : Math.round(this.player.getVolume?.() ?? 100) };
  }
  command(action, value) {
    if (!this.ready) return;
    if (action === 'toggle') this.now()?.playing ? this.player.pauseVideo() : this.player.playVideo();
    else if (action === 'next') this.player.nextVideo();
    else if (action === 'previous') this.player.previousVideo();
    else if (action === 'volume') { this.player.unMute(); this.player.setVolume(Math.max(0, Math.min(100, this.player.getVolume() + value))); }
    else if (action === 'volumeTo') { this.player.unMute(); this.player.setVolume(value); }
    else if (action === 'seek') this.player.seekTo(value, true);
    else if (action === 'play') { const i = this.list().indexOf(value); i >= 0 ? this.player.playVideoAt(i) : this.player.loadVideoById(value); }
  }
}
