import { Stage } from '../src/stage.js';
import { cardOf } from '../src/cards.js';
import { SONGS, paintCover } from './covers.js';
import { createToys } from './toys.js';
import links from './links.json';

const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- The two downloads ---------- */
const agent = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
const device = /android/i.test(agent) ? 'android' : /iphone|ipad/i.test(agent) || (/macintosh/i.test(agent) && touch) ? 'phone' : /windows/i.test(agent) ? 'windows' : /macintosh/i.test(agent) ? 'mac' : 'other';
const file = (name) => (links.repo ? `https://github.com/${links.repo}/releases/latest/download/${name}` : ''), get = { mac: file('Moonsleeve-mac.dmg'), windows: links.store || file('Moonsleeve-windows.exe'), android: links.play || file('Moonsleeve-android.apk') || (__APK__ ? 'Moonsleeve-android.apk' : '') }; // the Android file is small enough to come with the page
for (const a of document.querySelectorAll('[data-file]')) {
  const kind = a.dataset.file; if (get[kind]) a.href = get[kind]; else { a.setAttribute('aria-disabled', true); a.querySelector('small').textContent = 'Coming soon'; }
  if (kind === 'windows' && links.store) a.querySelector('small').textContent = 'From the Microsoft Store'; a.classList.toggle('yours', kind === device);
}
if (device === 'android') document.querySelector('.two').prepend($('phone'));
if (links.play) document.querySelector('[data-file=android] small').textContent = 'From Google Play'; else if (__APK__ && get.android) document.querySelector('[data-file=android] small').textContent = `APK, ${__APK__}, Android 8 or newer`;
if (device === 'windows') $('files').prepend($('files').lastElementChild);
if (links.chrome) { const h = $('helper'); h.href = links.chrome; h.removeAttribute('download'); h.target = '_blank'; h.rel = 'noopener'; h.querySelector('b').textContent = 'Add to Chrome'; h.querySelector('small').textContent = 'From the Chrome Web Store'; }
for (const a of document.querySelectorAll('.code')) if (links.repo) a.href = `https://github.com/${links.repo}`; else a.hidden = true;
const flash = (el, words) => { const was = el.textContent; el.textContent = words; setTimeout(() => { el.textContent = was; }, 1800); };
if (device === 'phone') { $('away').hidden = false; $('send').onclick = async () => { const url = location.href.split('#')[0]; try { if (navigator.share) await navigator.share({ title: 'Moonsleeve', url }); else { await navigator.clipboard.writeText(url); flash($('send'), 'Link copied'); } } catch { /* closed without sharing */ } }; }
$('copy').onclick = async () => { const s = $('copy').lastElementChild; try { await navigator.clipboard.writeText('chrome://extensions'); flash(s, 'Copied'); } catch { getSelection().selectAllChildren($('copy').firstElementChild); flash(s, 'Press Ctrl or Cmd C'); } };

/* ---------- The guide: the right steps for this computer, and what is done already ---------- */
const memory = { read(k) { try { return localStorage.getItem(k); } catch { return null; } }, write(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
const kinds = [...document.querySelectorAll('[data-os]')], ticks = [...document.querySelectorAll('.guide input')]; let finished = new Set((memory.read('moonsleeve-steps') ?? '').split(',').filter(Boolean));
if (links.chrome) $('chromePart').remove(); // the Chrome store does all of this with one button
const asked = () => ticks.filter((t) => !t.closest('[hidden]'));
function progress() {
  const all = asked(), n = all.filter((t) => t.checked).length, next = all.find((t) => !t.checked);
  $('meter').style.scale = `${n / all.length} 1`; $('count').textContent = n === all.length ? 'All done' : n ? `${n} of ${all.length} done` : `${all.length} short steps`; $('done').hidden = n < all.length;
  for (const t of ticks) t.closest('li').classList.toggle('next', t === next);
  if ($('browser')) $('browser').dataset.at = ['c2', 'c3', 'c4'].find((id) => !$(id).checked) ?? 'end';
}
for (const t of ticks) { t.checked = finished.has(t.id); t.onchange = () => { finished[t.checked ? 'add' : 'delete'](t.id); memory.write('moonsleeve-steps', [...finished].join()); progress(); if (t.checked && stage) stage.energy.beat = 1; }; }
// The small Chrome window shows the step under the pointer.
for (const li of $('chromeSteps')?.children ?? []) { const id = li.firstElementChild.id; li.addEventListener('pointerenter', () => { if (id !== 'c1') $('browser').dataset.at = id; }); li.addEventListener('pointerleave', progress); }
function useOs(os, keep) { for (const b of kinds) { const on = b.dataset.os === os; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } for (const el of document.querySelectorAll('[data-for]')) el.hidden = !el.dataset.for.split(' ').includes(os); if (keep) memory.write('moonsleeve-os', os); progress(); }
kinds.forEach((b, i) => { b.onclick = () => useOs(b.dataset.os, true); b.onkeydown = (e) => { if (/^Arrow/.test(e.key)) { e.preventDefault(); const o = kinds[(i + (/Left|Up/.test(e.key) ? kinds.length - 1 : 1)) % kinds.length]; useOs(o.dataset.os, true); o.focus(); } }; });

/* ---------- The ring: the same one the app draws ---------- */
const hero = document.querySelector('.hero');
// Some phones say they can draw in 3D and then draw nothing. They get plain covers and a still picture of the ring.
const looks = SONGS.map((s) => paintCover(s)), empty = (c) => { const t = document.createElement('canvas'); t.width = t.height = 6; const x = t.getContext('2d'); x.drawImage(c, 0, 0, 6, 6); return x.getImageData(0, 0, 6, 6).data.every((v, i) => i % 4 === 3 || v < 4); }, flat = looks.every(empty);
if (flat) SONGS.forEach((s, i) => { const x = looks[i].getContext('2d'), n = looks[i].width, g = x.createRadialGradient(n * 0.7, n * 0.25, 0, n * 0.5, n * 0.5, n * 0.9); g.addColorStop(0, s.edge); g.addColorStop(0.5, s.wall); g.addColorStop(1, '#0a0c0d'); x.fillStyle = g; x.fillRect(0, 0, n, n); });
const tracks = SONGS.map((s, i) => ({ id: s.title, stamp: 0, title: s.title, artist: s.artist, accent: s.edge, wall: s.wall, image: looks[i], i }));
/* ---------- The sound button: two calm pieces made for Moonsleeve (promo/site-music.mjs). Off until someone asks for it ---------- */
const PIECES = [['lights.m4a', 60 / 112], ['waiting.m4a', 60 / 84]], film = document.querySelector('#film video');
const music = {
  on: false, piece: 0, beat: -1, el: null, ears: null, bins: null, bands: new Array(14).fill(0), context: null, gain: null, wait: 0,
  start() { // made on the first press: browsers only allow sound after one
    this.el = new Audio(); this.context = new AudioContext(); this.ears = this.context.createAnalyser(); this.ears.fftSize = 2048; this.ears.smoothingTimeConstant = 0.6; this.bins = new Uint8Array(1024); this.gain = this.context.createGain(); this.gain.gain.value = 0;
    this.context.createMediaElementSource(this.el).connect(this.ears).connect(this.gain).connect(this.context.destination); this.el.src = PIECES[0][0];
    this.el.onended = () => { this.piece = (this.piece + 1) % PIECES.length; this.beat = -1; this.el.src = PIECES[this.piece][0]; this.el.play().catch(() => this.set(false)); };
    this.el.onerror = () => this.set(false);
  },
  /** Fades out and pauses, or goes on, without switching the button. */
  hold(still) { clearTimeout(this.wait); const g = this.gain.gain, now = this.context.currentTime; g.cancelScheduledValues(now); g.setTargetAtTime(still ? 0 : 0.7, now, still ? 0.09 : 0.35); if (still) this.wait = setTimeout(() => { this.el.pause(); this.draw(true); }, 450); else { this.context.resume(); this.el.play().catch(() => this.set(false)); } },
  set(on) {
    if (on === this.on) return; if (on && !this.el) this.start(); this.on = on; if (on) film.pause(); this.hold(!on); if (on && !playing && !calm) setPlaying(true);
    $('sound').setAttribute('aria-pressed', on); $('soundWord').textContent = on ? 'Sound on' : 'Sound off'; this.place();
    if (!on && stage) Object.assign(stage.energy, { live: false, bands: null });
  },
  /** The ring moves with what is really playing. */
  move() {
    this.ears.getByteFrequencyData(this.bins); const hz = this.context.sampleRate / 2048;
    for (let b = 0; b < 14; b++) { const lo = 45 * 200 ** (b / 14), hi = 45 * 200 ** ((b + 1) / 14); let top = 0; for (let i = Math.max(1, Math.floor(lo / hz)); i <= Math.ceil(hi / hz); i++) top = Math.max(top, this.bins[i]); this.bands[b] = Math.max(0, Math.min(1, (top - 90) / 130)); }
    Object.assign(stage.energy, { live: true, bands: this.bands }); const n = Math.floor(this.el.currentTime / PIECES[this.piece][1]); if (n !== this.beat && !this.el.paused) { this.beat = n; stage.energy.beat = n % 4 ? 0.3 : 0.5; }
    this.draw(false);
  },
  draw(flat) { [...$('sound').querySelectorAll('i')].forEach((el, i) => el.style.setProperty('--v', flat ? 0 : this.bands[[1, 4, 6, 9][i]].toFixed(2))); },
  place() { $('sound').classList.toggle('float', this.on && scrollY > 90); }, // always in reach while it plays
};
$('sound').onclick = () => music.set(!music.on); film.addEventListener('play', () => music.set(false)); addEventListener('scroll', () => music.place(), { passive: true });
document.addEventListener('visibilitychange', () => { if (music.on) music.hold(document.hidden || (!playing && !calm)); });

let stage = null, at = -1, playing = !calm, changeAt = 0, beatAt = 0, heroSeen = true;
try { if (flat) throw 0; stage = new Stage($('stage'), { antialias: device !== 'android' }); /* the tiles soften their own edges */ } catch { $('stage').hidden = true; $('still').hidden = false; }
if (stage) {
  stage.rectOf = () => { // the ring keeps clear of the words, and fills the window behind the panels
    const w = hero.clientWidth, h = innerHeight; if (scrollY > h * 0.55) return { x: 0, y: 0, w, h };
    if (w >= 900) return { x: w * 0.47, y: h * 0.06, w: w * 0.54, h: h * 0.88 };
    const top = document.querySelector('.top').offsetHeight, words = document.querySelector('.pitch').offsetTop, free = Math.max(200, words - top); return { x: w * 0.08, y: top + free * 0.06, w: w * 0.84, h: free * 0.74 };
  };
  const fit = () => stage.resize(hero.clientWidth, innerHeight); addEventListener('resize', () => setTimeout(fit)); new ResizeObserver(fit).observe(hero); fit();
  document.fonts.ready.then(fit);
  stage.bg.set(tracks[0].wall); stage.setCards(tracks.map(cardOf)); stage.playing = playing;
  stage.pace = () => { stage.every = heroSeen ? 1 : 2; };
  new IntersectionObserver(([e]) => { heroSeen = e.isIntersecting; stage.pace(); }).observe(hero);
  let away = false; addEventListener('scroll', () => { const now = scrollY > innerHeight * 0.55; if (now !== away) { away = now; stage.fit(stage.rectOf()); } }, { passive: true });
  stage.refit = fit;
  stage.onFrame = () => {
    if (!playing) return; const now = performance.now();
    if (music.on) music.move(); else if (now > beatAt) { stage.energy.beat = 0.34; beatAt = now + 620; }
    if (now > changeAt) show(at + 1);
  };
  // Drag to spin, press a cover to play it, press anywhere else for a beat.
  let drag = null, moved = 0; const canvas = $('stage');
  const under = (e) => { const b = canvas.getBoundingClientRect(); return stage.pick(((e.clientX - b.left) / b.width) * innerWidth, ((e.clientY - b.top) / b.height) * innerHeight); };
  addEventListener('pointermove', (e) => { stage.pointer.x = (e.clientX / innerWidth) * 2 - 1; stage.pointer.y = (e.clientY / innerHeight) * 2 - 1; if (drag !== null) { moved += Math.abs(e.clientX - drag); stage.nudge((e.clientX - drag) * 0.012); drag = e.clientX; } });
  canvas.addEventListener('pointermove', (e) => { const i = drag === null && e.pointerType === 'mouse' ? under(e) : -1; stage.hover = i; canvas.classList.toggle('over', i >= 0); });
  canvas.addEventListener('pointerleave', () => { stage.hover = -1; });
  canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; moved = 0; });
  canvas.addEventListener('click', (e) => { if (moved > 8) return; const i = under(e); if (i >= 0) show(i); else stage.energy.beat = 1; });
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { drag = null; });
}
if (stage) setTimeout(() => { if (!document.hidden && !stage.works) { stage.renderer.setAnimationLoop(null); $('stage').hidden = true; $('still').hidden = false; } }, 2500);
if (location.hash === '#picture' && stage) globalThis.moonsleeveStage = { stage, tracks }; // only used to make ring.webp and share.jpg
function show(i) {
  at = (i + tracks.length) % tracks.length; const t = tracks[at]; changeAt = performance.now() + 7000;
  $('song').textContent = t.title; $('artist').textContent = t.artist; $('cover').src = t.image.toDataURL('image/jpeg', 0.85);
  document.documentElement.style.setProperty('--glow', t.accent);
  if (!stage) return;
  paint(); stage.bring(at);
  stage.setDisc(t.title, t.image, t.accent);
}
const PLAY = 'M7 4.5v15L19.5 12z', PAUSE = 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z';
function paint() { const t = tracks[at]; if (!stage || !t) return; stage.setScene(t.image, t.accent); stage.setTheme({ bg: '#07090a', glow: '#ffffff', edge: 0, scene: 1, silk: 1 }); }
import('../src/glass.js').then(({ glass }) => { for (const el of document.querySelectorAll('.lens')) glass(el, { blur: 12, bend: 44 }); });
// The covers can be tipped out onto the page, to grab and throw.
const toys = createToys($('toys'), { calm, onTap: () => { if (stage) stage.energy.beat = 1; } });
function toss(on) { $('toss').setAttribute('aria-pressed', on); $('toss').textContent = on ? 'Clear them away' : 'Drop the covers'; toys.run(on); }
$('toss').onclick = () => toss($('toss').getAttribute('aria-pressed') !== 'true');
new IntersectionObserver(([e]) => $('toys').classList.toggle('gone', !e.isIntersecting), { rootMargin: '-45% 0px 0px' }).observe(hero); // never in the way of the guide
// The light on a glass panel follows the pointer.
addEventListener('pointermove', (e) => { const el = e.target.closest?.('.pane,.card,.lens'); if (!el) return; const b = el.getBoundingClientRect(); el.style.setProperty('--mx', `${e.clientX - b.left}px`); el.style.setProperty('--my', `${e.clientY - b.top}px`); }, { passive: true });

// The files on the little desktop can be moved about.
for (const li of $('icons').children) {
  let from = null, x = 0, y = 0;
  li.addEventListener('pointerdown', (e) => { from = [e.clientX - x, e.clientY - y]; li.setPointerCapture(e.pointerId); li.classList.add('held'); });
  li.addEventListener('pointermove', (e) => { if (!from) return; const s = document.querySelector('.screen').getBoundingClientRect(), b = li.getBoundingClientRect(), nx = e.clientX - from[0], ny = e.clientY - from[1]; x += Math.max(s.left + 14 - b.left, Math.min(s.right - 14 - b.right, nx - x)); y += Math.max(s.top + 14 - b.top, Math.min(s.bottom - 14 - b.bottom, ny - y)); li.style.translate = `${x}px ${y}px`; });
  for (const k of ['pointerup', 'pointercancel']) li.addEventListener(k, () => { from = null; li.classList.remove('held'); });
}

function setPlaying(on) { playing = on; if (music.on) music.hold(!on); if (stage) stage.playing = on; changeAt = performance.now() + 7000; $('playIcon').setAttribute('d', on ? PAUSE : PLAY); $('play').setAttribute('aria-label', on ? 'Pause' : 'Play'); }
$('play').onclick = () => setPlaying(!playing); $('next').onclick = () => show(at + 1); $('back').onclick = () => show(at - 1);
setPlaying(playing); show(0);
useOs(device === 'android' ? 'android' : memory.read('moonsleeve-os') ?? (device === 'windows' ? 'windows' : 'mac'), false); if (new URLSearchParams(location.search).get('look') === 'play') toss(true);

/* ---------- The words, in time (an invented verse) ---------- */
const VERSE = ['I left the porch light on for you', 'the kettle sings a note or two', 'we danced the slow way round the room', 'and hummed until the garden bloomed'];
const DRAWN = new Set(['light', 'you', 'sings', 'two', 'danced', 'room', 'hummed', 'bloomed']);
$('verse').innerHTML = VERSE.map((l) => `<li>${l.split(' ').map((w) => `<b>${w}</b>`).join(' ')}</li>`).join('');
const rows = [...$('verse').children]; let row = 0, word = -1, timer = null;
function sing() {
  word++; const words = [...rows[row].children];
  if (word >= words.length) { word = -1; row = (row + 1) % rows.length; if (!row) for (const b of $('verse').querySelectorAll('b')) b.classList.remove('sung'); for (const r of rows) r.classList.toggle('on', r === rows[row]); timer = setTimeout(sing, 420); return; }
  const b = words[word]; b.classList.add('sung');
  if (DRAWN.has(b.textContent)) {
    const d = $('drawn'); d.textContent = b.textContent; 
    d.animate([{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% -10% -20% 0)' }], { duration: 420, easing: 'cubic-bezier(.3,0,.2,1)' });
  }
  timer = setTimeout(sing, 300);
}
rows[0].classList.add('on');
if (calm) { for (const b of rows[0].children) b.classList.add('sung'); $('drawn').textContent = 'light';  }
else new IntersectionObserver(([e]) => { clearTimeout(timer); if (e.isIntersecting) timer = setTimeout(sing, 300); }, { threshold: 0.3 }).observe($('verse'));
