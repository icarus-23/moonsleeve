import { Stage, SLOTS } from './stage.js';
import { cardOf, sleeveOf } from './cards.js';
import { strongColour, wallColour, inkOn } from './colour.js';
import { Listener } from './audio.js';
import { LyricsView } from './lyrics.js';
import { Sketch } from './sketch.js';
import { glass } from './glass.js';
import { Tube } from './youtube.js';

const $ = (id) => document.getElementById(id);
const body = document.body, moonsleeve = window.moonsleeve, mac = moonsleeve.platform === 'darwin';
const THEMES = { scene: 'Cover scene', dark: 'Dark', light: 'Light', cover: 'Cover colour' };
const PLAY = 'M7 4.5v15L19.5 12z', PAUSE = 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z';

const boot = await moonsleeve.boot(), settings = boot.settings, wallpaper = settings.wallpaper;
await Promise.all(['600 80px Archivo', '300 80px Archivo', '600 30px Archivo', '650 40px Figtree'].map((f) => document.fonts.load(f)));
const stage = new Stage($('stage')), listener = new Listener(), lyrics = new LyricsView($('lyrics')), sketch = new Sketch($('word'));
if (wallpaper) { stage.every = 2; body.classList.add('wallpaper'); for (const k of ['top', 'bottom', 'left']) body.style.setProperty(`--in-${k}`, `${boot.insets[k]}px`); }

let source = null;       // 'spotify' | 'browser' | 'youtube'
let current = null;      // the song on screen
let clock = { position: 0, at: 0, playing: false, duration: 0 };
let places = Array(SLOTS).fill(null), front = 0; // the song on each card, and which card leads
let opened = null, session = 0, linked = boot.linked, blocked = null; // blocked: linked, but Spotify won't share the list, and why
let started = false;     // the show only runs after a real connection
let auto = !!boot.resume || wallpaper; // going to and from the wallpaper keeps the show running
let pending = null;      // the song that is waiting for Start

/* ---------- Songs and covers ---------- */
const known = new Map();
function blankCover(title) {
  const c = document.createElement('canvas'); c.width = c.height = 320; const x = c.getContext('2d');
  let h = 0; for (const ch of title) h = (h * 31 + ch.codePointAt(0)) % 360;
  x.fillStyle = `hsl(${h} 26% 13%)`; x.fillRect(0, 0, 320, 320); // two soft lights in the dark, in colours of the title's own
  for (const [u, v, q, k, l] of [[250, 60, 260, h, 56], [60, 280, 240, (h + 38) % 360, 34]]) { const g = x.createRadialGradient(u, v, 0, u, v, q); g.addColorStop(0, `hsl(${k} 46% ${l}%)`); g.addColorStop(1, `hsl(${k} 46% ${l}% / 0)`); x.fillStyle = g; x.fillRect(0, 0, 320, 320); }
  return c;
}
async function dress(track) {
  const old = known.get(track.id);
  if (old && (old.hasArt || !track.art)) return old;
  let image = null;
  if (track.art) {
    const data = track.art.startsWith('data:image/') ? track.art : await moonsleeve.image(track.art);
    if (data) { const img = new Image(); img.src = data; try { await img.decode(); image = img; } catch { /* use the drawn cover */ } }
  }
  const hasArt = !!image; image ??= blankCover(track.title);
  const s = document.createElement('canvas'); s.width = s.height = 48; const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0, 48, 48);
  const tone = strongColour(x.getImageData(0, 0, 48, 48).data);
  const full = { ...track, image, tone, accent: tone.accent, hasArt, stamp: hasArt ? 1 : 0 };
  known.set(track.id, full); if (known.size > 120) known.delete(known.keys().next().value);
  return full;
}

const same = (a, b) => a && b && (a.id === b.id || (a.title === b.title && a.artist === b.artist));
/** One song per card. The playing song leads and the next ones follow in the order they will play. */
function place(song, next) {
  const at = places.findIndex((t) => same(t, song)), moved = at !== front || !same(places[front], song);
  if (at >= 0) front = at; else if (places.some(Boolean)) front = (front + 1) % SLOTS;
  places[front] = song;
  if (next) for (let k = 1; k < SLOTS; k++) places[(front + k) % SLOTS] = next[k - 1] ?? null;
  const wall = song.tone.sat ? wallColour(song.tone) : '#3a3a42'; stage.setCards(places.map((t, i) => (t ? cardOf(t) : sleeveOf(i, wall, song.accent)))); if (moved) stage.bring(front);
  const coming = next?.[0] ?? null; $('count').textContent = coming ? `Next: ${coming.title}${coming.artist ? ` by ${coming.artist}` : ''}` : '';
}
/* Spotify can link an account and still refuse the list. */
const NEXT_PROBLEMS = !__NEXT_SONGS__ ? {} : {
  owner: 'Spotify only shares next songs when the account that made the Client ID has Premium. If you just got Premium, Spotify needs a few hours. Moonsleeve keeps checking by itself.',
  premium: 'Spotify shares next songs only with Premium accounts.',
  member: 'This Spotify account isn’t on the app’s list yet. On Spotify’s developer page, open the app, choose User Management, and add your name and Spotify email.',
  refused: 'Spotify linked your account but won’t share your next songs right now. Moonsleeve will try again in a few minutes.',
};
let asking = false, askAgain = 0;
async function fetchNext() {
  if (!__NEXT_SONGS__ || !started || source !== 'spotify' || !linked || asking) return;
  asking = true; const mine = session, song = current; let pause = 15000;
  try {
    const r = await moonsleeve.next(); if (mine !== session) return;
    if (r.problem === 'unlinked') { linked = false; showButtons(); note('Spotify ended the link to your account. Link it again to see your next songs.', 'account', 'Link again', openAccount); return; }
    if (NEXT_PROBLEMS[r.problem]) { pause = 600000; if (blocked !== r.problem) { blocked = r.problem; showButtons(); if (!$('account').open) note(NEXT_PROBLEMS[blocked], 'account'); } return; }
    if (!r.songs) return;
    if (blocked) { blocked = null; showButtons(); }
    const next = await Promise.all(r.songs.filter((t) => !same(t, song)).slice(0, SLOTS - 1).map(dress));
    if (mine === session && same(song, current)) place(current, next);
  } finally { asking = false; askAgain = performance.now() + pause; }
}
setInterval(() => { if (performance.now() > askAgain) fetchNext(); }, 1000);

/* ---------- Title, colours, progress ---------- */
let titleTimer;
function setTitle(text) {
  const h = $('title');
  if (h.dataset.text === text) return;
  h.dataset.text = text; h.classList.add('leaving'); clearTimeout(titleTimer);
  titleTimer = setTimeout(() => {
    const longest = Math.max(...text.split(/\s+/).map((w) => [...w].length)), n = [...text].length, top = wallpaper ? 9 : 11;
    const of = Math.min(top, n > 60 ? 5.8 : n > 34 ? 7.6 : n > 18 ? 9.8 : top, 150 / longest); // share of the space the title has
    h.style.setProperty('--size', `clamp(30px, min(${of.toFixed(2)}cqw, 17vh), 150px)`);
    h.classList.remove('leaving');
    h.replaceChildren(...text.split(/\s+/).flatMap((w, i) => {
      const o = document.createElement('span'), s = document.createElement('span'); o.className = 'row-in'; s.textContent = w; s.style.setProperty('--n', Math.min(i, 10)); o.append(s); return i ? [' ', o] : [o];
    }));
  }, h.childElementCount ? 230 : 0);
}
const shade = (hex, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
const wallOf = () => (settings.theme === 'light' ? '#dedddb' : settings.theme === 'scene' ? (current?.tone.sat ? shade(wallColour(current.tone), 0.3) : '#0b0b0e') : settings.theme === 'cover' ? (current ? (current.tone.sat ? wallColour(current.tone) : '#2b2b30') : '#24243a') : '#060607');
function applyTheme() {
  const t = settings.theme, wall = wallOf(), accent = current?.accent ?? '#c9c9d1';
  body.dataset.theme = t; $('theme').lastElementChild.textContent = THEMES[t]; $('theme').setAttribute('aria-label', `Background: ${THEMES[t]}. Click to change.`);
  stage.setTheme({ bg: wall, glow: '#ffffff', edge: t === 'cover' ? 1 : 0, scene: t === 'scene' && current ? 1 : 0, silk: { scene: 1, dark: 0.85, cover: 0.5, light: 0 }[t] });
  body.style.setProperty('--card', current?.tone.sat ? wallColour(current.tone) : '#34343b'); body.style.setProperty('--glow', accent); body.style.setProperty('--glow-ink', inkOn(accent));
  body.style.setProperty('--wall', wall); body.style.setProperty('--accent', t === 'cover' ? '#ffffff' : accent); body.style.setProperty('--accent-ink', t === 'cover' ? '#0b0b0c' : inkOn(accent));
  tellMenu();
}
const stamp = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const position = () => { const p = clock.position + (clock.playing ? (performance.now() - clock.at) / 1000 : 0); return clock.duration ? Math.min(p, clock.duration) : p; };
const canSeek = () => clock.duration > 0 && (source === 'youtube' || source === 'browser' || (source === 'spotify' && mac));

function drawTicks() {
  const c = $('ticks'), r = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return;
  if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h);
  const n = 40, done = clock.duration ? position() / clock.duration : 0, bands = stage.energy.live ? stage.energy.bands : null;
  const ink = '#fff', accent = '#fff';
  for (let i = 0; i < n; i++) {
    const b = (i / n) * SLOTS, k = Math.floor(b), v = bands ? bands[k] * (1 - (b - k)) + (bands[k + 1] ?? 0) * (b - k) : 0;
    const past = (i + 0.5) / n <= done, high = bands ? 5 + v * (h - 6) : i % 5 ? 10 : 18;
    x.fillStyle = past ? accent : ink; x.globalAlpha = past ? 1 : 0.34; x.fillRect((i * (w - 3)) / (n - 1), h - high, 3, high);
  }
  if (clock.duration) { x.globalAlpha = 1; x.fillStyle = ink; x.fillRect(done * (w - 2), 0, 2, h); }
}
function drawClock() {
  $('time').textContent = clock.duration ? `${stamp(position())} / ${stamp(clock.duration)}` : '';
  const c = $('ticks'); c.classList.toggle('seek', canSeek()); c.setAttribute('aria-valuemax', Math.round(clock.duration)); c.setAttribute('aria-valuenow', Math.round(position())); c.setAttribute('aria-valuetext', $('time').textContent);
}

/* ---------- Showing what plays ---------- */
function showDisc(song) { stage.setDisc(`${song?.id ?? ''}|${song?.stamp ?? ''}`, song?.image ?? null, song?.accent ?? '#8a8f94'); }
/** Brings a changed piece in quickly, with a small spring. */
function enter(el, k = 0) { if (!stage.calm) el.animate([{ opacity: 0, transform: el.id === 'cover' ? 'perspective(500px) rotateY(-75deg) scale(.8)' : 'translateX(22px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: k * 45, easing: 'cubic-bezier(.2,1.25,.35,1)', fill: 'backwards' }); }
const credit = (t) => [t.artist, t.album === t.title ? '' : t.album].filter(Boolean).join(', ');
async function show(track, next) {
  const mine = session, full = await dress(track);
  if (mine !== session) return;
  const newSong = current?.id !== full.id, changed = newSong || current?.stamp !== full.stamp;
  setClock(track, newSong);
  if (!changed) return;
  current = full; body.dataset.mode = 'play'; closeOpened();
  setTitle(full.title); $('by').textContent = ''; $('nowTitle').textContent = full.title; $('nowBy').textContent = credit(full); $('cover').src = full.image.src ?? full.image.toDataURL(); showDisc(full); stage.setScene(full.image, full.accent); if (newSong) for (const [id, k] of [['cover', 0], ['nowTitle', 1], ['nowBy', 2]]) enter($(id), k); document.title = `${full.title} · Moonsleeve`;
  // Without a list, the songs already waiting on the ring stay where they are.
  const at = places.findIndex((t) => same(t, full)), rest = at >= 0 && ((linked && !blocked) || source !== 'spotify') ? Array.from({ length: SLOTS - 1 }, (_, k) => places[(at + 1 + k) % SLOTS]).filter((t, k, all) => t && all.slice(0, k + 1).every(Boolean)) : undefined;
  place(full, next ?? rest); applyTheme();
  if (source === 'browser') showButtons();
  if (newSong) { findLyrics(full, track.duration); setTimeout(fetchNext, 900); }
  if (settings.lock) { const id = full.id; setTimeout(() => { if (current?.id === id) lockPicture(); }, 900); }
}
function setClock(t, fresh = true) {
  // Spotify answers about once a second, a moment late. Small differences are ignored so the lyrics don't jump.
  const was = position(), now = t.position || 0, keep = !fresh && clock.playing && t.playing && Math.abs(was - now) < 0.4;
  if (!keep) clock = { position: now, at: performance.now(), playing: !!t.playing, duration: t.duration || 0 };
  if (t.volume != null) { const first = level === null; showVolume(t.volume); if (first) showButtons(); }
  const changed = stage.playing !== clock.playing; stage.playing = clock.playing; body.classList.toggle('playing', clock.playing);
  const icon = clock.playing ? PAUSE : PLAY; if ($('toggleIcon').getAttribute('d') !== icon) { $('toggleIcon').setAttribute('d', icon); if (!stage.calm) $('toggleIcon').parentNode.animate([{ transform: 'scale(.4) rotate(-40deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,1.6,.4,1)' }); } $('toggle').setAttribute('aria-label', clock.playing ? 'Pause' : 'Play');
  if (changed) { moonsleeve.awake(clock.playing && isFull); tellMenu(); }
}
async function findLyrics(song, duration) {
  lyrics.set([]); sketch.clear(); if (!settings.lyrics && !settings.sketch) return;
  const lines = await moonsleeve.lyrics({ title: song.title, artist: song.artist, album: song.album, duration: duration || 0 });
  if (current?.id !== song.id || !(settings.lyrics || settings.sketch)) return;
  lyrics.set(lines ?? [], lines?.length ? '' : lines ? 'No timed lyrics for this song yet.' : 'Lyrics can’t be reached right now.');
}

/* ---------- Connecting ---------- */
let mayWake = false, wokeAt = -1e9; // Spotify is started once when Moonsleeve opens or Spotify is chosen, never again after the person closes it
const NAMES = { spotify: 'Spotify', browser: 'Chrome', youtube: 'YouTube' };
function step({ title, by, main, action }) {
  setTitle(title); $('by').textContent = by ?? ''; $('pick').hidden = $('link').hidden = true; $('step').hidden = false;
  $('stepMain').hidden = !main; $('stepMain').textContent = main ?? ''; $('stepMain').onclick = action ?? null;
}
function ready(by) { $('status').textContent = `Connected to ${NAMES[source]}`; if (auto || source !== 'youtube') { auto = false; begin(); return; } // Spotify and Chrome start the show by themselves; an album waits for Start, because it would play out loud
  step({ title: 'Ready to start', by, main: 'Start', action: begin }); }
function begin() {
  if (!pending) return;
  const first = pending; pending = null; started = true; body.dataset.mode = 'play'; $('step').hidden = true; $('count').textContent = ''; $('by').textContent = ''; showButtons();
  if (settings.sound && !listener.on) moonsleeve.gesture();
  if (source === 'youtube') playAlbum(first); else if (source === 'browser') followWeb(first); else show(first);
  if (__NEXT_SONGS__ && source === 'spotify' && !linked) note('The plain cards are waiting for your next songs. Link your Spotify account once to fill them.', 'account', 'Show next songs', openAccount);
}
moonsleeve.onNow((now) => {
  if (now.source !== source || now.state === 'waiting') return;
  if (source === 'browser' && (now.extension || now.state === 'ok') && $('extension').open) { $('extensionSay').textContent = 'Connected. Play any music in Chrome.'; setTimeout(() => $('extension').close(), 1800); }
  const spotify = source === 'spotify'; if (now.state !== 'closed') mayWake = false;
  if (now.state === 'ok') {
    quietSince = 0;
    if (started) { $('status').textContent = `Following ${NAMES[source]}`; source === 'browser' ? followWeb(now.track) : show(now.track); return; }
    const by = now.track.artist ? `${now.track.title} by ${now.track.artist}` : now.track.title, fresh = pending?.id !== now.track.id;
    pending = now.track; if (fresh) ready(by); return;
  }
  // Chrome took over by itself and has gone quiet: go back to the Spotify app.
  if (started && source === 'browser' && borrowed) { quietSince ||= performance.now(); if (performance.now() - quietSince > 8000 && boot.hasSpotify) { connect('spotify', false); return; } }
  if (started && now.state === 'idle') { $('status').textContent = 'Nothing is playing'; if (clock.playing) setClock({ ...clock, position: position(), playing: false }); return; }
  // Closed or not allowed: the connection is gone, so go back to the connect screen and keep trying.
  if (started) { auto = wallpaper; connect(source); return; }
  pending = null;
  if (spotify && now.state === 'closed' && !boot.hasSpotify) { $('status').textContent = ''; step({ title: 'Spotify isn’t here', by: 'Install the Spotify app on this computer and Moonsleeve connects by itself.', main: 'Get Spotify', action: () => moonsleeve.getSpotify() }); return; }
  if (spotify && now.state === 'closed' && mayWake) { mayWake = false; wokeAt = performance.now(); moonsleeve.wakeSpotify(); }
  if (spotify && now.state !== 'denied' && performance.now() - wokeAt < 12000) { $('status').textContent = 'Connecting to Spotify'; step({ title: 'Opening Spotify' }); return; }
  $('status').textContent = `Waiting for ${NAMES[source]}`;
  if (!spotify && !now.extension) { step({ title: 'Add Moonsleeve to Chrome', by: 'A small Chrome extension tells Moonsleeve which song is playing. You add it once.', main: 'Show me how', action: openExtension }); return; }
  if (now.hint === 'advert') { step({ title: 'Almost there', by: 'YouTube is playing an advert. The song shows as soon as it ends.' }); return; }
  if (now.hint === 'video') { step({ title: 'That isn’t music', by: 'YouTube doesn’t list this video as music, so Moonsleeve skips it. Play a song, a music video or a mix.' }); return; }
  if (now.state === 'denied') step({ title: 'Allow Moonsleeve', by: `In System Settings, open Automation and switch on ${spotify ? 'Spotify' : 'your browser'} under Moonsleeve.`, main: 'Open settings', action: () => moonsleeve.openPrivacy('automation') });
  else if (now.state === 'closed') step(spotify ? { title: 'Open Spotify', by: 'Play any song there and Moonsleeve connects by itself.', main: 'Open Spotify', action: () => moonsleeve.openSpotify() } : { title: 'Open YouTube Music', by: 'Play any song in your browser and Moonsleeve connects by itself.' });
  else step({ title: 'Press play', main: spotify && mac ? 'Play' : null, action: () => moonsleeve.command('toggle'), by: spotify ? 'Spotify is connected. Start any song.' : 'Play any music on YouTube, YouTube Music or Spotify’s website. Other videos are skipped.' });
});
let noteKind = null;
function note(text, kind, label, action) {
  if (wallpaper && kind !== 'hint') return;
  noteKind = kind; $('note').hidden = false; $('note').querySelector('p').textContent = text;
  $('noteAction').hidden = !label; $('noteAction').textContent = label ?? ''; $('noteAction').onclick = () => { hideNote(); action?.(); };
}
function hideNote() { $('note').hidden = true; noteKind = null; }
$('noteClose').onclick = hideNote;

/** A song from the Chrome extension, together with the songs that follow it in the page's own list. */
async function followWeb(track) {
  const mine = session; await show(track); if (mine !== session || current?.id !== track.id) return;
  const list = track.next ?? [], key = [track.id, ...list.map((t) => t.id)].join(); if (key === webKey) return; webKey = key;
  const next = await Promise.all(list.map(dress)); if (mine === session && current?.id === track.id && key === webKey) place(current, next);
}
// Music that starts in Chrome is picked up by itself, unless something else is playing here.
moonsleeve.onWeb(() => { if (source !== 'browser' && !(started && (clock.playing || source === 'youtube')) && !document.querySelector('dialog[open]')) { if (!settings.source) { settings.source = 'browser'; moonsleeve.save({ source: 'browser' }); } connect('browser', false); } }); // someone who never chose is a Chrome person from now on
function openExtension() { $('extensionSay').textContent = ''; $('extension').showModal(); }
$('extensionClose').onclick = () => $('extension').close();
$('saveExtension').onclick = async () => { $('extensionSay').textContent = (await moonsleeve.saveExtension()) ? 'Saved. The folder “Moonsleeve for Chrome” is in your Downloads.' : 'The folder couldn’t be saved. Check that Moonsleeve may use your Downloads folder.'; };
$('openExtensions').onclick = async () => { if ((await moonsleeve.openExtensions()) === 'copied') $('extensionSay').textContent = 'The address is copied. Paste it into Chrome’s address bar.'; };

/* ---------- Choosing the music ---------- */
let tubeIds = '', album = null, albumId = null;
const tube = new Tube($('tube'), { onChange: () => followTube(), onProblem: (t) => { if (started) note(t, 'tube'); } });
const LINK_PROBLEMS = {
  link: 'That isn’t a YouTube link.', album: 'That is a video or a normal playlist. Moonsleeve only plays music albums.',
  share: 'Open the album, choose Share, and paste that link instead.', missing: 'YouTube couldn’t find that album. Check the link and your internet connection.',
};
/** Back to the dark screen: no song, no cards, only the light. */
function reset() { level = null;
  session++; source = null; current = null; pending = null; started = false; places = Array(SLOTS).fill(null); album = albumId = null; tubeIds = '';
  tube.close(); $('tube').hidden = true; closeOpened(); hideNote(); lyrics.set([]); sketch.clear(); stage.hush(false); stage.clearCards(); showDisc(null); stage.playing = false;
  moonsleeve.watch(null); moonsleeve.awake(false); clock = { position: 0, at: 0, playing: false, duration: 0 };
  body.dataset.mode = 'start'; body.classList.remove('idle'); for (const k of ['status', 'count', 'by']) $(k).textContent = ''; document.title = 'Moonsleeve'; showButtons(); applyTheme();
}
function chooseMusic() { auto = false; reset(); $('step').hidden = $('link').hidden = true; $('pick').hidden = false; setTitle('Connect your music'); }
let borrowed = false, quietSince = 0, webKey = '';
/** remember: false when Chrome only takes over for now, so Moonsleeve still opens with the usual music next time. */
function connect(next, remember = true) {
  reset(); source = next; borrowed = !remember; quietSince = 0; webKey = ''; if (remember) { settings.source = next; moonsleeve.save({ source: next }); }
  $('status').textContent = `Connecting to ${NAMES[next]}`; step({ title: 'Connecting' }); moonsleeve.watch(next);
}
async function connectAlbum(link, from) {
  reset(); openLink(); $('url').value = link; $('connectAlbum').disabled = true; $('wrong').textContent = 'Looking for the album…';
  const mine = session, found = await moonsleeve.album(link); $('connectAlbum').disabled = false;
  if (mine !== session) return;
  if (found.problem) { auto = false; $('wrong').textContent = LINK_PROBLEMS[found.problem]; return; }
  $('wrong').textContent = ''; source = 'youtube'; settings.source = 'youtube'; settings.link = link; moonsleeve.save({ source: 'youtube', link });
  pending = from?.video ? { ...found, videoId: from.video, seconds: from.seconds } : found; ready(found.name);
}
async function playAlbum(found) {
  album = found.name; albumId = found.listId; setTitle(album || 'Your album'); $('nowTitle').textContent = album; $('nowBy').textContent = ''; $('by').textContent = ''; $('status').textContent = 'Opening YouTube'; $('tube').hidden = false;
  const mine = session;
  try { await tube.open(found); } catch { if (mine === session) { reset(); openLink(); $('wrong').textContent = LINK_PROBLEMS.missing; } }
}
let following = false;
async function followTube() {
  if (source !== 'youtube' || following) return;
  const now = tube.now(); if (!now) return;
  following = true; const mine = session;
  try {
    const ids = tube.list(), at = ids.indexOf(now.id), order = `${now.id}|${ids.join()}`, fresh = current?.uri !== now.id;
    if (!fresh && order === tubeIds) { setClock(now, false); return; }
    const info = await moonsleeve.video(now.id); if (mine !== session || tube.now()?.id !== now.id || !info) return;
    const named = (v) => ({ ...v, album: album ?? '' });
    $('status').textContent = 'Playing from YouTube';
    await show({ ...named(info), playing: now.playing, position: now.position, duration: now.duration });
    if (now.duration) tubeIds = order;
    const next = await Promise.all(ids.slice(at + 1, at + SLOTS).map(async (id) => dress(named(await moonsleeve.video(id)))));
    if (mine === session && current?.uri === now.id) place(current, next);
  } finally { following = false; }
}
setInterval(followTube, 700);

function command(action, value) {
  if (!started) return;
  if (source === 'youtube') tube.command(action, value); else moonsleeve.command(action, value);
  if (action === 'seek') { setClock({ ...clock, position: value }); lyrics.again(); }
}
function openLink() { $('pick').hidden = $('step').hidden = true; $('link').hidden = false; $('wrong').textContent = ''; setTitle('Connect an album'); $('url').value = settings.link || ''; $('url').focus(); $('url').select(); }
body.addEventListener('click', (e) => { const s = e.target.closest('[data-source]')?.dataset.source; if (s === 'youtube') openLink(); else if (s) { mayWake = s === 'spotify'; connect(s); } });
$('link').onsubmit = (e) => { e.preventDefault(); auto = false; connectAlbum($('url').value.trim()); };
$('back').onclick = $('stepBack').onclick = $('change').onclick = chooseMusic;
for (const a of ['previous', 'toggle', 'next']) $(a).onclick = () => command(a);

/* The volume pill: drag it, press + and −, or use the arrow keys. */
let level = null, mine = 0, sendTimer;
function showVolume(v, now = false) { if (!now && performance.now() - mine < 1800) return; level = v; $('level').style.setProperty('--at', v / 100); $('loud').textContent = v; $('level').setAttribute('aria-valuenow', v); }
function setVolume(v) { v = Math.round(Math.max(0, Math.min(100, v))); mine = performance.now(); showVolume(v, true); clearTimeout(sendTimer); sendTimer = setTimeout(() => command('volumeTo', v), 70); }
$('quieter').onclick = () => setVolume((level ?? 50) - 10); $('louder').onclick = () => setVolume((level ?? 50) + 10);
$('level').onpointerdown = (e) => { const box = $('level').getBoundingClientRect(), to = (x) => setVolume(((x.clientX - box.left) / box.width) * 100); $('level').setPointerCapture(e.pointerId); to(e); $('level').onpointermove = to; };
$('level').onpointerup = $('level').onpointercancel = () => { $('level').onpointermove = null; };
$('level').onkeydown = (e) => { const by = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); setVolume((level ?? 50) + by); } };
$('go').onclick = () => { if (source === 'spotify') moonsleeve.openSpotify(); else if (source === 'browser' && current?.site) command('show'); else moonsleeve.openAlbum(albumId); };

/* ---------- Linking a Spotify account for the next songs ---------- */
const ACCOUNT_PROBLEMS = { id: 'A Client ID is 32 letters and numbers. Copy it again from the app’s settings.', refused: 'Spotify didn’t confirm. Check that the Redirect URI was added exactly, then try again.', slow: 'That took too long. Try again.', port: 'Another program is using the address Moonsleeve needs. Restart your computer and try again.' };
function openAccount() { $('accountSay').textContent = linked && blocked ? `Your account is linked. ${NEXT_PROBLEMS[blocked]}` : ''; $('redirect').textContent = boot.redirect; $('account').showModal(); }
if (__NEXT_SONGS__) {
$('nextSongs').onclick = openAccount; $('accountClose').onclick = () => $('account').close();
$('dashboard').onclick = () => moonsleeve.openDashboard();
$('copyRedirect').onclick = async () => { await moonsleeve.copyRedirect(); $('copyRedirect').textContent = 'Copied'; setTimeout(() => { $('copyRedirect').textContent = 'Copy'; }, 1600); };
$('accountForm').onsubmit = async (e) => {
  e.preventDefault(); $('accountSay').textContent = 'Finish in your browser, then come back here.';
  const r = await moonsleeve.linkAccount($('clientId').value);
  if (r.problem) { $('accountSay').textContent = ACCOUNT_PROBLEMS[r.problem]; return; }
  linked = true; blocked = null; $('accountSay').textContent = 'Linked. Asking Spotify for your next songs…';
  const first = await moonsleeve.next(); if (NEXT_PROBLEMS[first.problem]) blocked = first.problem;
  showButtons(); if (blocked) { askAgain = performance.now() + 600000; $('accountSay').textContent = `Your account is linked. ${NEXT_PROBLEMS[blocked]}`; return; }
  $('account').close(); askAgain = 0; fetchNext();
};
}

/* ---------- Library ---------- */
let saved = settings.library ?? [];
const LIBRARY_PROBLEMS = { ...LINK_PROBLEMS, link: 'That isn’t a Spotify or YouTube album link.', spotify: 'That Spotify link isn’t an album. Open the album, choose Share, then Copy link.', missing: 'That album couldn’t be found. Check the link and your internet connection.', twice: 'That album is already in your library.' };
function drawLibrary() {
  const list = $('albums'); if (!saved.length) { const p = document.createElement('li'); p.className = 'none'; p.textContent = 'No albums yet. Paste a link above and it stays here, ready to start.'; list.replaceChildren(p); return; }
  list.replaceChildren(...saved.map((a) => {
    const li = document.createElement('li'), open = document.createElement('button'), pic = document.createElement('i'), name = document.createElement('strong'), foot = document.createElement('div'), from = document.createElement('span'), off = document.createElement('button');
    open.type = off.type = 'button'; open.className = 'open'; name.textContent = a.name; from.textContent = a.kind === 'spotify' ? 'Spotify' : 'YouTube'; off.textContent = 'Remove'; off.setAttribute('aria-label', `Remove ${a.name}`); foot.className = 'foot';
    if (a.art) moonsleeve.image(a.art).then((d) => { if (d) { const img = new Image(); img.alt = ''; img.src = d; pic.replaceWith(img); } });
    open.append(pic, name); foot.append(from, off); li.append(open, foot); open.onclick = () => startAlbum(a); off.onclick = async () => { saved = await moonsleeve.removeAlbum(a.id); drawLibrary(); }; return li;
  }));
}
function openLibrary() { $('librarySay').textContent = ''; $('saveCurrent').hidden = !(source === 'youtube' && albumId && !saved.some((a) => a.ref === albumId)); drawLibrary(); $('library').showModal(); }
async function saveAlbum(link) {
  $('librarySay').textContent = 'Looking for the album…'; const r = await moonsleeve.addAlbum(link);
  if (r.problem) { $('librarySay').textContent = LIBRARY_PROBLEMS[r.problem]; return; }
  saved = r.library; $('librarySay').textContent = `Saved ${saved[0].name}.`; $('albumLink').value = ''; $('saveCurrent').hidden = true; drawLibrary();
}
async function startAlbum(a) {
  $('library').close();
  if (a.kind === 'youtube') { reset(); auto = true; connectAlbum(`https://music.youtube.com/playlist?list=${a.ref}`); return; }
  if (source !== 'spotify') { connect('spotify'); auto = true; } else if (!started) auto = true;
  await moonsleeve.playSpotifyAlbum(a.ref);
}
$('shelf').onclick = $('shelfStart').onclick = openLibrary; $('libraryClose').onclick = () => $('library').close();
$('libraryForm').onsubmit = (e) => { e.preventDefault(); saveAlbum($('albumLink').value.trim()); };
$('saveCurrent').onclick = () => saveAlbum(albumId);

/* ---------- Opening a card ---------- */
function closeOpened() { opened = null; stage.closeCard(); $('opened').hidden = true; body.classList.remove('has-open'); }
function openAt(i) {
  if (i < 0 || opened === i || body.dataset.mode === 'start' || !places[i]) return closeOpened();
  opened = i; stage.closeCard(); stage.openCard(i); const t = places[i];
  $('opened').style.setProperty('--card', t.tone.sat ? wallColour(t.tone) : '#34343b'); $('opened').style.setProperty('--accent', t.accent); $('opened').style.setProperty('--accent-ink', inkOn(t.accent)); $('openTitle').textContent = t.title; $('openBy').textContent = credit(t);
  $('openPlay').hidden = same(t, current) || !t.uri || (source === 'spotify' && !mac); $('openPlay').onclick = () => { command('play', t.uri); closeOpened(); };
  $('opened').hidden = false; body.classList.add('has-open'); $('tag').classList.remove('on');
}
$('openClose').onclick = closeOpened;

/* ---------- Mouse and keys ---------- */
let idleTimer, isFull = false, drag = null;
function wake() { body.classList.remove('idle'); clearTimeout(idleTimer); idleTimer = setTimeout(() => { if (body.dataset.mode === 'play' && opened === null && !document.querySelector('dialog[open]') && !document.activeElement?.matches(':focus-visible')) { body.classList.add('idle'); stage.hover = -1; $('tag').classList.remove('on'); } }, 3200); }
addEventListener('pointermove', (e) => {
  wake(); stage.pointer.x = (e.clientX / innerWidth) * 2 - 1; stage.pointer.y = (e.clientY / innerHeight) * 2 - 1;
  if (drag) { const d = e.clientY - drag.y; drag.moved += Math.abs(d) + Math.abs(e.clientX - drag.x); stage.nudge(d * 0.012); drag.y = e.clientY; drag.x = e.clientX; }
  const i = e.target === $('stage') && opened === null ? stage.pick(e.clientX, e.clientY) : -1; stage.hover = i;
  const tag = $('tag'), t = started ? places[i] : null; tag.classList.toggle('on', !!t); body.style.cursor = t ? 'pointer' : '';
  if (t) { tag.textContent = t.title; tag.style.background = t.accent; tag.style.color = inkOn(t.accent); tag.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - tag.offsetWidth - 12)}px, ${e.clientY + 18}px)`; }
});
$('stage').addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; });
addEventListener('pointerup', (e) => { if (drag && drag.moved < 6 && e.target === $('stage')) openAt(opened === null ? stage.pick(e.clientX, e.clientY) : -1); drag = null; });
addEventListener('wheel', (e) => { wake(); if (opened === null) stage.nudge(Math.max(-60, Math.min(60, e.deltaY + e.deltaX)) * 0.006); }, { passive: true });
$('ticks').onclick = (e) => { if (canSeek()) command('seek', (e.offsetX / $('ticks').clientWidth) * clock.duration); };
$('ticks').onkeydown = (e) => { if (canSeek() && ['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.stopPropagation(); command('seek', Math.max(0, Math.min(clock.duration - 1, position() + (e.key === 'ArrowRight' ? 10 : -10)))); } };

function setTheme(k) { settings.theme = k; moonsleeve.save({ theme: k }); applyTheme(); if (settings.lock && current) lockPicture(); }
const nextTheme = () => { const k = Object.keys(THEMES); setTheme(k[(k.indexOf(settings.theme) + 1) % k.length]); };
$('theme').onclick = nextTheme; $('full').onclick = () => moonsleeve.fullscreen();
moonsleeve.onFullscreen((on) => { isFull = on; $('full').lastElementChild.textContent = on ? 'Leave full screen' : 'Full screen'; moonsleeve.awake(on && clock.playing); });
addEventListener('keydown', (e) => {
  wake(); if (e.target.matches('input') || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (opened !== null) closeOpened(); else if (isFull) moonsleeve.fullscreen(); }
  else if (k === 'f') moonsleeve.fullscreen(); else if (k === 't') nextTheme();
  else if (started) {
    if (k === ' ' && !e.target.matches('button')) { e.preventDefault(); command('toggle'); }
    else if (k === 'l') toggleLyrics(); else if (k === 'arrowright') command('next'); else if (k === 'arrowleft') command('previous');
  }
});

/* ---------- Beat, lyrics, wallpaper and lock screen ---------- */
function showButtons() {
  $('react').setAttribute('aria-pressed', listener.on); $('words').setAttribute('aria-pressed', settings.lyrics); $('lock').setAttribute('aria-pressed', settings.lock); $('sketch').setAttribute('aria-pressed', settings.sketch); body.classList.toggle('no-lyrics', !settings.lyrics);
  const web = source === 'browser' ? current?.site !== 'spotify' : source !== 'spotify'; $('go').textContent = web ? (source === 'browser' ? 'Go to YouTube' : 'Go to YouTube Music') : 'Go to Spotify'; $('go').className = `solid go ${web ? 'youtube' : 'spotify'}`;
  $('volume').hidden = !(source === 'youtube' || (source === 'browser' && current?.site && level !== null) || (source === 'spotify' && mac));
  if (__NEXT_SONGS__) $('nextSongs').hidden = !(started && source === 'spotify' && (!linked || blocked));
}
function tellMenu() { if (wallpaper) moonsleeve.menu({ title: current?.title, playing: clock.playing, theme: settings.theme, themes: THEMES, lyrics: settings.lyrics, lock: settings.lock }); }
let warnedQuiet = false;
async function listen(on) {
  if (on) {
    try { await listener.start(); warnedQuiet = false; } catch {
      note(mac ? 'Moonsleeve can’t hear your Mac yet. In System Settings, open Screen & System Audio Recording and allow Moonsleeve, then press Beat again.' : 'Moonsleeve couldn’t listen to the computer’s sound.', 'sound', mac ? 'Open settings' : null, () => moonsleeve.openPrivacy('sound'));
    }
  } else listener.stop();
  showButtons();
}
window.moonsleeveListen = () => listen(true);
listener.onEnd = () => { showButtons(); note('Moonsleeve stopped hearing the sound. Press Beat to listen again.', 'sound', 'Listen again', () => listen(true)); };
$('react').onclick = async () => { await listen(!listener.on); settings.sound = listener.on; moonsleeve.save({ sound: listener.on }); };
function toggleLyrics() { settings.lyrics = !settings.lyrics; moonsleeve.save({ lyrics: settings.lyrics }); showButtons(); tellMenu(); lyrics.again(); if (current && !lyrics.any) findLyrics(current, clock.duration); }
$('words').onclick = toggleLyrics;
$('sketch').onclick = () => { settings.sketch = !settings.sketch; moonsleeve.save({ sketch: settings.sketch }); if (!settings.sketch) { sketch.clear(); stage.hush(false); } showButtons(); if (current && !lyrics.any) findLyrics(current, clock.duration); };

const resumeInfo = () => ({ video: source === 'youtube' ? tube.now()?.id : null, seconds: source === 'youtube' ? tube.now()?.position : 0, playing: true });
$('wall').onclick = () => moonsleeve.wallpaper(true, resumeInfo());

/** A still picture of the ring with the song's name, sized for the whole screen. */
async function lockPicture() {
  if (!current) return;
  const c = stage.snapshot(innerWidth, innerWidth * (boot.size.h / boot.size.w)), out = document.createElement('canvas'); out.width = boot.size.w; out.height = boot.size.h;
  const x = out.getContext('2d'), W = out.width, H = out.height, u = W / 100; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, W, H);
  const wall = wallOf(), g = x.createLinearGradient(0, H, 0, H * 0.55); g.addColorStop(0, `${wall}e0`); g.addColorStop(1, `${wall}00`); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = settings.theme === 'light' ? '#0c0c0e' : '#fff'; const family = getComputedStyle(body).fontFamily; let px = u * 4.4; const set = () => { x.font = `850 ${px}px ${family}`; x.letterSpacing = `${-px * 0.045}px`; };
  set(); while (x.measureText(current.title).width > W * 0.56 && px > u * 1.6) { px *= 0.94; set(); }
  x.fillText(current.title, u * 3, H - u * 6.4); x.letterSpacing = '0px'; x.font = `600 ${u * 1.25}px ${family}`; x.globalAlpha = 0.8; x.fillText(credit(current), u * 3.1, H - u * 4.2, W * 0.56);
  const file = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.92));
  return moonsleeve.lockPicture(new Uint8Array(await file.arrayBuffer()));
}
async function toggleLock() {
  settings.lock = !settings.lock; moonsleeve.save({ lock: settings.lock }); showButtons(); tellMenu();
  if (!settings.lock) { moonsleeve.lockRestore(); return; }
  if (current && !(await lockPicture())) { settings.lock = false; moonsleeve.save({ lock: false }); showButtons(); tellMenu(); note('Your computer didn’t accept the lock screen picture.', 'lock'); }
}
$('lock').onclick = toggleLock;
moonsleeve.onMenu(({ action, value }) => { if (action === 'theme') setTheme(value); else if (action === 'lyrics') toggleLyrics(); else if (action === 'lock') toggleLock(); else if (action === 'leave') moonsleeve.wallpaper(false, resumeInfo()); else command(action); });

let lastTick = 0;
stage.onFrame = (dt) => {
  listener.read(dt, stage.energy);
  if (!clock.playing) { stage.energy.live = false; stage.energy.beat = 0; } // another app's sound must not move a paused song
  body.style.setProperty('--beat', (1 + stage.kick * 0.9).toFixed(3));
  if (started) { const at = position(); if (settings.lyrics) lyrics.tick(at); if (settings.sketch) sketch.tick(lyrics.lines, at); stage.hush(settings.sketch && sketch.showing); }
  const now = performance.now();
  if (started && (listener.on ? now - lastTick > 32 : now - lastTick > 250)) { lastTick = now; drawTicks(); drawClock(); }
  if (listener.on && clock.playing && listener.quietFor > 8 && !warnedQuiet) {
    warnedQuiet = true;
    note(mac ? 'No sound is reaching Moonsleeve, so it can’t follow the beat. Allow Moonsleeve under Screen & System Audio Recording, and play the music on this Mac.' : 'No sound is reaching Moonsleeve. Check that the music plays on this computer.', 'sound', mac ? 'Open settings' : null, () => moonsleeve.openPrivacy('sound'));
  }
};
new ResizeObserver(() => lyrics.again()).observe($('lyrics'));

/* ---------- Every screen shape ---------- */
// The ring takes the space the title and the song panel leave free, whatever the window's shape.
const panel = document.querySelector('.panel'), tall = matchMedia('(max-aspect-ratio: 11/10)');
stage.rectOf = () => {
  const w = innerWidth, h = innerHeight, p = panel.getBoundingClientRect(), t = $('title').parentNode.getBoundingClientRect();
  if (!tall.matches) return p.width ? { x: w * 0.05, y: 0, w: p.left + p.width * 0.3 - w * 0.05, h } : { x: 0, y: 0, w, h };
  const end = p.height ? p.top : h; return { x: 0, y: h * 0.04, w, h: Math.max(h * 0.24, end - Math.min(t.height, end * 0.4) * 0.75 - h * 0.04) };
};
const refit = () => { body.style.setProperty('--panel', `${panel.offsetHeight || 0}px`); stage.fit(stage.rectOf()); const m = stage.middle; for (const [k, v] of [['--wx', m.x], ['--wy', m.y], ['--unit', m.unit]]) body.style.setProperty(k, `${v.toFixed(1)}px`); }; for (const el of [panel, $('title').parentNode]) new ResizeObserver(refit).observe(el); refit();
addEventListener('resize', refit);
for (const el of document.querySelectorAll('.glass:not(.rail)')) glass(el, el.matches('dialog') ? { blur: 26, bend: 60 } : { blur: 20, bend: 54 });
$('more').onclick = (e) => { e.stopPropagation(); const on = document.querySelector('.bar').classList.toggle('open'); $('more').setAttribute('aria-expanded', on); };
addEventListener('click', () => { document.querySelector('.bar').classList.remove('open'); $('more').setAttribute('aria-expanded', false); });

if (wallpaper) { note(mac ? 'Moonsleeve is your wallpaper now. Its controls are under the Moonsleeve icon at the top right of your screen.' : 'Moonsleeve is your wallpaper now. Its controls are under the Moonsleeve icon next to the clock.', 'hint'); setTimeout(() => { if (noteKind === 'hint') hideNote(); }, 12000); }
wake();
// Moonsleeve connects by itself: to last time's music, or else to the Spotify app on this computer.
// With Spotify the show begins at once. An album waits for Start, except when moving to or from the wallpaper.
if (settings.source === 'browser') connect('browser');
else if (boot.hasSpotify && (!settings.source || settings.source === 'spotify')) { mayWake = !boot.resume; connect('spotify', settings.source === 'spotify'); }
else if (settings.source === 'youtube' && settings.link) connectAlbum(settings.link, boot.resume);
else if (!settings.source) connect('browser', false); // no Spotify app here: Chrome is the way in
else chooseMusic();
