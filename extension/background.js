// Passes the playing song to the Moonsleeve app on this computer (127.0.0.1), and Moonsleeve's buttons back to the page.
const MOONSLEEVE = 'http://127.0.0.1:43880';
const tabs = new Map(); // tab id -> { now, since }
let connected = false, waiting = false, sending = false, last = 0;

const post = (path, body) => fetch(MOONSLEEVE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
/** The tab that leads: the one that started playing last, or else the one that played last. */
function lead() { return [...tabs].filter(([, t]) => t.now?.title).sort(([, a], [, b]) => (b.now.playing - a.now.playing) || b.since - a.since)[0] ?? null; }

async function send() {
  if (sending) return; sending = true;
  try { const r = await post('/now', lead()?.[1].now ?? [...tabs.values()].find((t) => t.now?.hint)?.now ?? null); connected = r.ok; } catch { connected = false; } finally { sending = false; last = Date.now(); }
  chrome.action.setBadgeText({ text: connected ? '' : '!' }); chrome.action.setBadgeBackgroundColor({ color: '#ff5a3c' });
  if (connected) listen();
}
/** Keeps one question open at the app, so a press in Moonsleeve reaches the page at once. */
async function listen() {
  if (waiting) return; waiting = true;
  try {
    while (connected) {
      const r = await post('/wait', null); if (!r.ok) break;
      await chrome.runtime.getPlatformInfo(); // keeps this worker awake while a song is paused in a hidden tab
      for (const c of await r.json()) {
        const to = lead()?.[0]; if (!to) continue;
        if (c.action === 'show') { const t = await chrome.tabs.update(to, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); }
        else await chrome.tabs.sendMessage(to, { do: c });
      }
    }
  } catch { connected = false; } finally { waiting = false; }
}
chrome.runtime.onMessage.addListener((m, from, reply) => {
  if (m?.ask === 'state') { send().then(() => reply({ connected, now: lead()?.[1].now ?? null, hint: [...tabs.values()].find((t) => t.now?.hint)?.now.hint })); return true; }
  if (typeof m?.now !== 'string' || !from.tab) return;
  let now; try { now = JSON.parse(m.now); } catch { return; }
  const was = tabs.get(from.tab.id), started = now?.playing && !was?.now?.playing;
  tabs.set(from.tab.id, { now, seen: Date.now(), since: started || !was ? Date.now() : was.since });
  if (now || was?.now || Date.now() - last > 5000) send();
});
// The page was left: forget its song unless its reader speaks up again.
chrome.tabs.onUpdated.addListener((id, change) => { if (change.status === 'loading' && tabs.has(id)) setTimeout(() => { if (Date.now() - (tabs.get(id)?.seen ?? 0) > 2500) { tabs.delete(id); send(); } }, 3000); });
chrome.tabs.onRemoved.addListener((id) => { if (tabs.delete(id)) send(); });
/** When its folder on this computer holds a newer version, start again with that one, so nobody has to press reload. */
async function renew() { try { const { version } = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json(); if (version && version !== chrome.runtime.getManifest().version) chrome.runtime.reload(); } catch { /* the folder is being written: look again later */ } }
chrome.alarms.create('look', { periodInMinutes: 0.5 }); chrome.alarms.onAlarm.addListener(() => { send(); renew(); });
send(); // says hello at once, so Moonsleeve knows the extension is there before any music plays
// YouTube pages that were already open are read straight away. Spotify's page needs one reload.
chrome.runtime.onInstalled.addListener(async () => {
  for (const t of await chrome.tabs.query({ url: ['https://music.youtube.com/*', 'https://www.youtube.com/*'] })) {
    try { await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['bridge.js'] }); await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['youtube.js'], world: 'MAIN' }); } catch { /* a sleeping tab is read when it wakes */ }
  }
});
