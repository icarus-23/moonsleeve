// Reads the Spotify app on this Mac through AppleScript. No Spotify login or key is involved.
import { osascript, isRunning, SEP } from './osascript.js';

const READ = `
set d to character id 31
tell application id "com.spotify.client"
  set s to player state as string
  if s is "stopped" then return "stopped"
  set t to current track
  set a to ""
  try
    set a to artwork url of t
  end try
  return s & d & (id of t) & d & (name of t) & d & (artist of t) & d & (album of t) & d & a & d & (duration of t) & d & ((player position * 1000) as integer) & d & sound volume
end tell`;

export function parseSpotify(out) {
  if (!out || out === 'stopped') return { state: 'idle' };
  const [s, id, title, artist, album, art, ms, pos, vol] = out.split(SEP);
  if (!id) return { state: 'idle' };
  return {
    state: 'ok',
    track: {
      id, uri: id, title: title || 'Unknown song', artist: artist || '', album: album || '',
      art: art || null, duration: Number(ms) / 1000 || 0, position: Number(pos) / 1000 || 0, playing: s === 'playing', volume: vol === undefined ? null : Number(vol),
    },
  };
}

const ACTIONS = { toggle: 'playpause', next: 'next track', previous: 'previous track' };

export const spotifyMac = {
  async read() {
    if (!(await isRunning('Spotify'))) return { state: 'closed' };
    try { return parseSpotify(await osascript(READ)); } catch (e) { return { state: e.denied ? 'denied' : 'idle' }; }
  },
  async command(action, value) {
    if (action === 'album') { // starts Spotify too when it is closed
      if (/^[A-Za-z0-9]{22}$/.test(value)) await osascript('on run argv\ntell application id "com.spotify.client" to play track (item 1 of argv)\nend run', [`spotify:album:${value}`]);
      return;
    }
    if (!(await isRunning('Spotify'))) return;
    if (action === 'play' && /^spotify:(track|episode):[A-Za-z0-9]+$/.test(value ?? '')) {
      await osascript('on run argv\ntell application id "com.spotify.client" to play track (item 1 of argv)\nend run', [value]);
    } else if (action === 'seek' && Number.isFinite(value)) {
      await osascript(`tell application id "com.spotify.client" to set player position to ${Math.max(0, Math.round(value))}`);
    } else if (action === 'volume' && Math.abs(value) <= 100) {
      const by = Math.round(value);
      await osascript(`tell application id "com.spotify.client"\nset v to sound volume + (${by})\nif v > 100 then set v to 100\nif v < 0 then set v to 0\nset sound volume to v\nend tell`);
    } else if (action === 'volumeTo' && value >= 0 && value <= 100) {
      await osascript(`tell application id "com.spotify.client" to set sound volume to ${Math.round(value)}`);
    } else if (ACTIONS[action]) await osascript(`tell application id "com.spotify.client" to ${ACTIONS[action]}`);
  },
};
