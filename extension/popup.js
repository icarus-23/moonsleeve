const $ = (id) => document.getElementById(id);
chrome.runtime.sendMessage({ ask: 'state' }).then(({ connected, now, hint }) => {
  $('head').textContent = connected ? 'Connected to Moonsleeve' : 'Open Moonsleeve';
  $('say').textContent = !connected ? 'Start the Moonsleeve app on this computer and it connects by itself.' : now ? 'Moonsleeve is showing this song.' : hint === 'video' ? 'YouTube doesn’t list this video as music, so Moonsleeve skips it.' : hint === 'advert' ? 'An advert is playing. The song shows as soon as it ends.' : 'Play any music on YouTube, YouTube Music or Spotify. If Spotify’s page was already open, reload it once.';
  if (now) { $('song').hidden = false; $('title').textContent = now.title; $('artist').textContent = now.artist; if (/^https:/.test(now.art ?? '')) $('art').src = now.art; else $('art').hidden = true; }
});
