import { app, BrowserWindow, clipboard, ipcMain, nativeImage, net, powerSaveBlocker, safeStorage, screen, session, shell, Menu, Tray } from 'electron';
import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.js';
import { isAllowedImage, parseAlbumLink, parseSpotifyAlbum, tidyVideoTitle } from './names.js';
import { spotifyMac } from './sources/spotify-mac.js';
import { createWindows, stopWindows } from './sources/windows.js';
import { createLyrics } from './lyrics.js';
import { createWebLink } from './web-link.js';
import { createLockPicture, placeBehindIcons } from './desktop.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const mac = process.platform === 'darwin';
const settingsFile = () => path.join(app.getPath('userData'), 'moonsleeve-settings.json');
const DEFAULTS = { look: 1, theme: 'scene', sketch: true, source: null, link: '', sound: true, lyrics: true, lock: false, wallpaper: false, account: null, library: [] };
let win, server, tray = null, resume = null, lockPicture, settings = { ...DEFAULTS }, blocker = null;

/* ---------- YouTube names and pictures ---------- */
const videos = new Map();
async function lookUp(id, fallbackTitle = '') {
  if (videos.has(id)) return videos.get(id);
  const base = { id: `yt:${id}`, uri: id, album: '', art: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
  try {
    const r = await net.fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const info = { ...base, ...tidyVideoTitle(j.title, j.author_name) };
    videos.set(id, info);
    return info;
  } catch {
    const t = fallbackTitle.replace(/^\(\d+\)\s*/, '').replace(/\s+[-|]\s+YouTube( Music)?$/, '');
    return { ...base, ...tidyVideoTitle(t || 'YouTube video') };
  }
}

const albums = new Map();
/** The album's name, or null when YouTube has no such album or can't be reached. */
async function albumName(listId) {
  if (albums.has(listId)) return albums.get(listId);
  try {
    const r = await net.fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/playlist?list=${listId}`)}`);
    if (!r.ok) return null;
    const name = String((await r.json()).title ?? '').replace(/^Album - /, '');
    albums.set(listId, name);
    return name;
  } catch { return null; }
}
async function findAlbum(text) {
  const link = parseAlbumLink(text);
  if (link.problem) return link;
  const name = await albumName(link.listId);
  return name === null ? { problem: 'missing' } : { ...link, name };
}

/* ---------- Library: saved albums ---------- */
async function addAlbum(text) {
  const spotify = parseSpotifyAlbum(text); let item;
  if (spotify) {
    try {
      const r = await net.fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/album/${spotify}`)}`);
      if (!r.ok) return { problem: 'missing' };
      const j = await r.json(); item = { id: `spotify:${spotify}`, kind: 'spotify', ref: spotify, name: String(j.title ?? 'Album'), art: isAllowedImage(j.thumbnail_url) ? j.thumbnail_url : null };
    } catch { return { problem: 'missing' }; }
  } else {
    if (/spotify/i.test(String(text))) return { problem: 'spotify' };
    const found = await findAlbum(text); if (found.problem) return found;
    const r = await net.fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/playlist?list=${found.listId}`)}`).then((x) => x.json()).catch(() => ({}));
    item = { id: `youtube:${found.listId}`, kind: 'youtube', ref: found.listId, name: found.name, art: isAllowedImage(r.thumbnail_url) ? r.thumbnail_url : null };
  }
  if (settings.library.some((a) => a.id === item.id)) return { problem: 'twice' };
  settings.library = [item, ...settings.library]; await saveSettings(); return { library: settings.library };
}

const pictures = new Map();
async function fetchImage(url) {
  if (!isAllowedImage(url)) return null;
  if (pictures.has(url)) return pictures.get(url);
  // The big YouTube picture isn't made for every video, so fall back to the one that always exists.
  const tries = /ytimg\.com\/vi\/.+\/hqdefault\.jpg$/.test(url) ? [url.replace('hqdefault', 'maxresdefault'), url] : [url];
  for (const u of tries) {
    try {
      const r = await net.fetch(u);
      const type = r.headers.get('content-type') ?? '';
      if (!r.ok || !type.startsWith('image/')) continue;
      let bytes = Buffer.from(await r.arrayBuffer());
      if (u.endsWith('/hqdefault.jpg')) { // this one comes with black bars above and below
        const p = nativeImage.createFromBuffer(bytes), { width, height } = p.getSize(), h = Math.round(width * 9 / 16);
        if (width && height > h) bytes = p.crop({ x: 0, y: Math.round((height - h) / 2), width, height: h }).toJPEG(92);
      }
      const data = `data:${type};base64,${bytes.toString('base64')}`;
      pictures.set(url, data);
      if (pictures.size > 60) pictures.delete(pictures.keys().next().value);
      return data;
    } catch { /* try the next one */ }
  }
  return null;
}

/* ---------- Spotify account and lyrics ---------- */
const saveSettings = () => writeFile(settingsFile(), JSON.stringify(settings, null, 2), { mode: 0o600 });
const edition = JSON.parse(await readFile(path.join(here, '..', 'dist', 'edition.json'), 'utf8').catch(() => '{}'));
const spotifyAccount = edition.nextSongs ? await import('./spotify-account.js') : null; // see tools/bundle.mjs
const account = spotifyAccount?.createAccount({
  fetch: (u, o) => net.fetch(u, o), open: (u) => shell.openExternal(u),
  store: { // the sign-in is kept locked with the computer's own password store
    get() { try { return settings.account ? JSON.parse(safeStorage.decryptString(Buffer.from(settings.account, 'base64'))) : null; } catch { return null; } },
    set(v) { settings.account = v ? safeStorage.encryptString(JSON.stringify(v)).toString('base64') : null; saveSettings(); },
  },
});
const findLyrics = createLyrics((u, o) => net.fetch(u, o));

/* ---------- What is playing ---------- */
const sources = mac
  ? { spotify: spotifyMac, browser: { read: async () => ({ state: 'idle' }), command: async () => {} } }
  : { spotify: createWindows('spotify'), browser: createWindows('browser') };
// The Chrome extension tells what plays in the browser. Without it, only Windows knows a little by itself.
const web = createWebLink({ onPlaying: () => win?.webContents.send('web') });
const plain = sources.browser;
sources.browser = {
  async read() { const now = web.read(); if (now) return now; return web.here ? { state: 'idle', extension: true, hint: web.hint } : { ...(await plain.read()), extension: false }; },
  async command(action, value) { if (web.here) web.command(action, value); else await plain.command(action, value); },
};
let watching = null, timer = null;
async function poll(name) {
  if (watching !== name) return;
  let now;
  try { now = await sources[name].read(); } catch { now = { state: 'idle' }; }
  if (watching !== name || win?.isDestroyed()) return;
  win.webContents.send('now', { source: name, ...now });
  timer = setTimeout(() => poll(name), name === 'browser' && !web.here ? 2000 : 1000);
}

function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    // Only our own page may ask; the YouTube frame may not.
    if (event.senderFrame !== win?.webContents.mainFrame || !event.senderFrame.url.startsWith(`${server.origin}/`)) throw new Error('refused');
    return fn(...args);
  });
}

function registerHandlers() {
  handle('boot', () => {
    const d = screen.getPrimaryDisplay(), from = resume; resume = null;
    const { account: _hidden, ...open } = settings;
    return { settings: open, linked: !!account && !!settings.account, hasSpotify: !!app.getApplicationNameForProtocol('spotify:'), resume: from, redirect: spotifyAccount?.REDIRECT, size: { w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor) },
      insets: { top: d.workArea.y - d.bounds.y, bottom: d.bounds.y + d.bounds.height - d.workArea.y - d.workArea.height, left: d.workArea.x - d.bounds.x } };
  });
  handle('library:add', addAlbum);
  handle('library:remove', async (id) => { settings.library = settings.library.filter((a) => a.id !== id); await saveSettings(); return settings.library; });
  handle('library:spotify', async (ref) => {
    if (!/^[A-Za-z0-9]{22}$/.test(ref)) return;
    if (mac) try { await spotifyMac.command('album', ref); return; } catch { /* open it instead */ }
    await shell.openExternal(`spotify:album:${ref}`);
  });
  handle('open:album', (listId) => (/^OLAK5uy_[\w-]+$/.test(listId ?? '') ? shell.openExternal(`https://music.youtube.com/playlist?list=${listId}`) : shell.openExternal('https://music.youtube.com/')));
  handle('lyrics', (song) => findLyrics(song));
  if (account) {
  handle('account:next', () => account.next());
  handle('account:link', (id) => account.link(String(id).trim()));
  handle('account:copy', () => clipboard.writeText(spotifyAccount.REDIRECT));
  handle('account:dashboard', () => shell.openExternal('https://developer.spotify.com/dashboard/create'));
  }
  handle('window:wallpaper', async (on, from) => { settings.wallpaper = !!on; resume = from ?? null; await saveSettings(); setTimeout(swapWindow, 0); });
  handle('window:menu', (state) => { menuState = state; drawMenu(); });
  // Listening to the computer's sound has to follow a click; this passes on the one that started the show.
  handle('window:gesture', () => { win.webContents.executeJavaScript('window.moonsleeveListen?.()', true).catch(() => {}); });
  handle('lock:show', async (jpeg) => { try { await lockPicture.show(Buffer.from(jpeg)); return true; } catch { return false; } });
  handle('lock:restore', () => lockPicture.restore().then(() => true, () => false));
  handle('settings:save', async (patch) => {
    for (const k of ['theme', 'sketch', 'source', 'link', 'sound', 'lyrics', 'lock']) if (patch && k in patch) settings[k] = patch[k];
    await saveSettings();
  });
  handle('source:watch', (name) => {
    clearTimeout(timer);
    watching = Object.hasOwn(sources, name ?? '') ? name : null;
    if (watching) poll(watching);
  });
  handle('source:command', async (action, value) => {
    if (!watching) return;
    const name = watching;
    try { await sources[name].command(action, value); } catch { /* the next read shows the real state */ }
    clearTimeout(timer);
    timer = setTimeout(() => poll(name), 200);
  });
  handle('extension:save', async () => { // puts the extension where it is easy to find and drag into Chrome
    const from = path.join(here, '..', 'extension'), to = path.join(app.getPath('downloads'), 'Moonsleeve for Chrome');
    try { await mkdir(to, { recursive: true }); for (const f of await readdir(from)) await writeFile(path.join(to, f), await readFile(path.join(from, f))); shell.showItemInFolder(to); return true; } catch { return false; }
  });
  handle('extension:page', async () => { // Chrome opens its own settings pages only when asked by name
    if (mac && await new Promise((ok) => execFile('/usr/bin/open', ['-a', 'Google Chrome', 'chrome://extensions'], (e) => ok(!e)))) return 'opened';
    clipboard.writeText('chrome://extensions'); return 'copied';
  });
  handle('image', fetchImage);
  handle('youtube:album', findAlbum);
  handle('youtube:video', (id) => (/^[\w-]{11}$/.test(id) ? lookUp(id) : null));
  handle('window:fullscreen', () => win.setFullScreen(!win.isFullScreen()));
  handle('window:awake', (on) => {
    if (on && blocker === null) blocker = powerSaveBlocker.start('prevent-display-sleep');
    if (!on && blocker !== null) { powerSaveBlocker.stop(blocker); blocker = null; }
  });
  handle('open:spotify', () => shell.openExternal('spotify:'));
  handle('open:getspotify', () => shell.openExternal('https://www.spotify.com/download/'));
  // Starts Spotify quietly, without covering what the person is doing (Windows has no such option).
  handle('spotify:wake', () => (mac ? new Promise((ok) => execFile('/usr/bin/open', ['-g', '-b', 'com.spotify.client'], (e) => ok(!e))) : shell.openExternal('spotify:').then(() => true, () => false)));
  handle('open:privacy', (which) => {
    if (!mac) return;
    const pane = which === 'sound' ? 'Privacy_ScreenCapture' : 'Privacy_Automation';
    return shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?${pane}`);
  });
}

/* ---------- Windows: a normal one, or one that sits behind the desktop icons ---------- */
async function createWindow() {
  const behind = settings.wallpaper, { bounds } = screen.getPrimaryDisplay();
  const shape = behind
    ? { ...bounds, frame: false, roundedCorners: false, hasShadow: false, movable: false, resizable: false, minimizable: false, focusable: false, skipTaskbar: true, enableLargerThanScreen: true }
    : { width: 1280, height: 800, minWidth: 380, minHeight: 480, titleBarStyle: mac ? 'hiddenInset' : 'default' };
  const mine = new BrowserWindow({
    ...shape, show: false, backgroundColor: '#060607', title: 'Moonsleeve', autoHideMenuBar: true,
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win = mine;
  mine.once('ready-to-show', async () => {
    if (!behind) { mine.show(); return; }
    // Just under the desktop icons. 
    if (mac) { mine.setVisibleOnAllWorkspaces(true); mine.setAlwaysOnTop(true, 'normal', -2147483624); }
    mine.setIgnoreMouseEvents(true); mine.setBounds(bounds); mine.showInactive();
    if (!mac && !(await placeBehindIcons(mine.getNativeWindowHandle()).catch(() => false))) { settings.wallpaper = false; swapWindow(); }
  });
  mine.on('enter-full-screen', () => mine.webContents.send('fullscreen', true));
  mine.on('leave-full-screen', () => mine.webContents.send('fullscreen', false));
  mine.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mine.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${server.origin}/`)) e.preventDefault(); });
  if (mac) { if (behind) app.dock.hide(); else await app.dock.show(); }
  drawMenu();
  await mine.loadURL(`${server.origin}/`);
}
// About two seconds after an app's last ordinary window goes, macOS asks the app to quit. A wallpaper doesn't count as
// a window, so that one request is refused. Quitting from the Moonsleeve icon still works at any time.
let refuseUntil = 0, asked = false;
async function swapWindow() {
  clearTimeout(timer); watching = null;
  const old = win; try { await createWindow(); } finally { old?.destroy(); if (mac && settings.wallpaper) refuseUntil = Date.now() + 6000; }
}

/* The wallpaper can't be clicked, so its controls live in the menu bar (Mac) or the tray (Windows). */
let menuState = {};
function drawMenu() {
  if (!settings.wallpaper) { tray?.destroy(); tray = null; return; }
  if (!tray) { tray = new Tray(nativeImage.createFromPath(path.join(here, '..', 'dist', 'tray.png')).resize({ width: 18, height: 18, quality: 'best' })); tray.setToolTip('Moonsleeve'); }
  const say = (action, value) => () => win.webContents.send('menu', { action, value });
  const { title, playing, theme, themes = {}, lyrics, lock } = menuState;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: title || 'Waiting for music', enabled: false }, { type: 'separator' },
    { label: playing ? 'Pause' : 'Play', click: say('toggle') }, { label: 'Next song', click: say('next') }, { label: 'Previous song', click: say('previous') }, { type: 'separator' },
    { label: 'Background', submenu: Object.entries(themes).map(([k, label]) => ({ label, type: 'radio', checked: k === theme, click: say('theme', k) })) },
    { label: 'Lyrics', type: 'checkbox', checked: !!lyrics, click: say('lyrics') }, { label: 'Lock screen picture', type: 'checkbox', checked: !!lock, click: say('lock') }, { type: 'separator' },
    { label: 'Leave wallpaper', click: say('leave') }, { label: 'Quit Moonsleeve', click: () => { asked = true; app.quit(); } },
  ]));
}

// Opening Moonsleeve again while it is the wallpaper brings the normal window back.
const single = app.requestSingleInstanceLock(); if (!single) app.exit();
let readyAt = Infinity;
const comeBack = () => { if (Date.now() - readyAt < 4000 || !win) return; if (settings.wallpaper) win.webContents.send('menu', { action: 'leave' }); else { if (win.isMinimized()) win.restore(); win.show(); } };
app.on('activate', comeBack); app.on('second-instance', comeBack);

app.whenReady().then(async () => {
  readyAt = Date.now(); await web.start();
  try { settings = { ...DEFAULTS, ...JSON.parse(await readFile(settingsFile(), 'utf8')) }; if (!(settings.look >= 2)) { settings.look = 2; settings.theme = 'scene'; } } catch { settings.look = 2; /* first start */ }
  server = await startServer(path.join(here, '..', 'dist'));
  const s = session.defaultSession;
  const ours = (url) => String(url ?? '').startsWith(server.origin);
  s.setPermissionRequestHandler((_wc, permission, done, details) => done(['display-capture', 'media'].includes(permission) ? ours(details.requestingUrl) : permission === 'fullscreen'));
  // Hands over the computer's sound for the light to follow. The picture part is only our own window.
  s.setDisplayMediaRequestHandler((request, done) => {
    if (!request.frame || !ours(request.securityOrigin)) return done({});
    done({ video: request.frame, audio: 'loopback' });
  });
  const pictures = path.join(app.getPath('userData'), 'lock-screen'); await mkdir(pictures, { recursive: true }); lockPicture = createLockPicture(pictures);
  screen.on('display-metrics-changed', () => { if (settings.wallpaper) win?.setBounds(screen.getPrimaryDisplay().bounds); });
  if (!mac) Menu.setApplicationMenu(null);
  registerHandlers();
  await createWindow();
});
app.on('window-all-closed', () => app.quit());
// Put the person's own picture back before leaving.
let tidied = false;
app.on('before-quit', (e) => {
  if (!asked && !tidied && Date.now() < refuseUntil) { refuseUntil = 0; e.preventDefault(); return; }
  if (tidied || !lockPicture) return;
  e.preventDefault(); tidied = true;
  Promise.race([lockPicture.restore().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]).then(() => app.quit());
});
app.on('will-quit', () => { clearTimeout(timer); stopWindows(); web.stop(); server?.close(); });
