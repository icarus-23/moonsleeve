// Spotify's web player tells the browser what it plays, for the keyboard's media keys. This listens to the same
// information and answers the same buttons, so it doesn't depend on how the page looks. Runs before the page's own code.
(() => {
  if (window.moonsleeveReader || !navigator.mediaSession) return; window.moonsleeveReader = true;
  const media = navigator.mediaSession, press = {}, setPress = media.setActionHandler.bind(media), setTime = media.setPositionState.bind(media);
  let time = { position: 0, duration: 0, at: 0 }, song = '', wasPlaying = false;
  const playing = () => media.playbackState === 'playing';
  const position = () => Math.min(time.duration || Infinity, time.position + (wasPlaying ? (performance.now() - time.at) / 1000 : 0));
  media.setActionHandler = (name, run) => { press[name] = run; return setPress(name, run); };
  media.setPositionState = (s) => { if (s?.duration) time = { position: s.position ?? 0, duration: s.duration, at: performance.now() }; return setTime(s); };
  const volume = () => document.querySelector('[data-testid="volume-bar"] input[type=range]');
  function read() {
    const m = media.metadata; if (!m?.title || media.playbackState === 'none') return null;
    if (playing() !== wasPlaying) { time = { ...time, position: position(), at: performance.now() }; wasPlaying = playing(); }
    const key = `${m.title}|${m.artist}`; if (key !== song) { if (song && performance.now() - time.at > 1500) time = { position: 0, duration: 0, at: performance.now() }; song = key; }
    const art = [...m.artwork].sort((a, b) => parseInt(b.sizes, 10) - parseInt(a.sizes, 10))[0]?.src ?? null, v = volume();
    return { site: 'spotify', uri: null, title: m.title, artist: m.artist, album: m.album, art, duration: time.duration, position: position(), playing: wasPlaying, volume: v ? Math.round((Number(v.value) / (Number(v.max) || 1)) * 100) : null, next: [] };
  }
  const tell = () => { let now = null; try { now = read(); } catch { /* nothing is loaded yet */ } document.dispatchEvent(new CustomEvent('moonsleeve:song', { detail: JSON.stringify(now) })); };
  document.addEventListener('moonsleeve:press', (e) => {
    const { action, value } = JSON.parse(e.detail), run = (name, more = {}) => press[name]?.({ action: name, ...more });
    if (action === 'toggle') run(playing() ? 'pause' : 'play');
    else if (action === 'next') run('nexttrack'); else if (action === 'previous') run('previoustrack');
    else if (action === 'seek') { run('seekto', { seekTime: value }); time = { ...time, position: value, at: performance.now() }; }
    else if (action === 'volumeTo' && volume()) { // the page notices a slider only when it changes the way a person changes it
      const v = volume(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(v, String((value / 100) * (Number(v.max) || 1)));
      for (const type of ['input', 'change']) v.dispatchEvent(new Event(type, { bubbles: true }));
    }
    setTimeout(tell, 200);
  });
  setInterval(tell, 1000);
})();
