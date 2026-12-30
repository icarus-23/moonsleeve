// Carries messages between the page's player and the extension. Only the song on screen is passed on.
if (!window.moonsleeveBridge) {
  window.moonsleeveBridge = true;
  const alive = () => !!chrome.runtime?.id;
  document.addEventListener('moonsleeve:song', (e) => { if (alive() && typeof e.detail === 'string') chrome.runtime.sendMessage({ now: e.detail }).catch(() => {}); });
  chrome.runtime.onMessage.addListener((m) => { if (m?.do) document.dispatchEvent(new CustomEvent('moonsleeve:press', { detail: JSON.stringify(m.do) })); });
}
