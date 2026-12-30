// The promo, frame by frame. Everything on screen is worked out from the time t, on a 120 beats a minute grid. levels.json says how much slower the song is, and the film slows down with it.
import { Stage, SLOTS } from '../src/stage.js';
import { cardOf } from '../src/cards.js';
import { Sketch } from '../src/sketch.js';
import { glass } from '../src/glass.js';
import { SONGS, paintCover } from '../site/covers.js';

const $ = (id) => document.getElementById(id), ask = new URLSearchParams(location.search), W = +ask.get('w') || 1080, H = +ask.get('h') || 1920, FPS = 60, wide = W > H, tall = H > 1600;
document.body.style.height = `${H}px`;
/* ---------- Curves ---------- */
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, at = (t, from, dur) => clamp((t - from) / dur);
const outExpo = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)), inOut = (x) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2), inCubic = (x) => x ** 3, back = (x, s = 1.7) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
const mixRect = (a, b, k) => Object.fromEntries(Object.keys(a).map((n) => [n, mix(a[n], b[n], k)]));

/* ---------- Where things go in each shape ---------- */
// Wide: the words on the left, the ring on the right. Tall: the words above, the ring below.
const RIGHT = { x: 1050, y: 136, w: 768, h: 808 };
const L = wide ? { ring: RIGHT, lyricRing: RIGHT, cardRing: RIGHT, lyric: 640, card: 480, cardX: 464, desk: { x: 868, y: 196, w: 960, h: 600, r: 40 }, end: 148, endScale: 244,
  headX: 110, headW: 760, align: 'left', font: 118, small: 78, heads: [380, 398, 232, 160, 380, 392], lyricX: 110, lyricW: 760 }
  : tall
  ? { head: 268, ring: { x: 16, y: 690, w: W, h: 915 }, lyricRing: { y: 958, u: 119 }, lyric: 1385, cardRing: { y: 905, u: 116 }, card: 1165, desk: { x: 60, y: 800, w: 960, h: 600, r: 40 }, deskHead: 408, end: 560, endScale: 306 }
  : { head: 84, ring: { x: 16, y: 494, w: W, h: 795 }, lyricRing: { y: 716, u: 105 }, lyric: 1090, cardRing: { y: 655, u: 103 }, card: 845, desk: { x: 60, y: 480, w: 960, h: 600, r: 40 }, deskHead: 132, end: 268, endScale: 292 };
if (!wide) Object.assign(L, { cardX: W / 2, headX: 0, headW: W, align: 'center', font: 134, small: 94, heads: [L.deskHead, L.head, L.head, L.head, L.deskHead, L.deskHead], lyricX: 90, lyricW: 900 });
for (const [k, v] of Object.entries({ W: `${W}px`, H: `${H}px`, hx: `${L.headX}px`, hw: `${L.headW}px`, ta: L.align, font: `${L.font}px`, lx: `${L.lyricX}px`, lw: `${L.lyricW}px` })) document.documentElement.style.setProperty(`--film-${k}`, v);
const FULL = { x: 0, y: 0, w: W, h: H, r: 0 };

/* ---------- The songs, with the app's own ring ---------- */
const order = ['Paper Lantern', 'Night Ferry', 'Sugar Moon', 'Garden Radio', 'Slow Elevator', 'Satellite Kitchen', 'Mango Season', 'Half Past Blue', 'Velvet Static', 'Little Thunder', 'Cold Tea', 'Long Way to Monday', 'Rain on Tin', 'Cassette Heart'];
const BLACK = '#060707', dark = (hex, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
const tracks = order.map((n) => { const s = SONGS.find((x) => x.title === n); return { id: n, stamp: 0, title: n, artist: s.artist, accent: s.edge, wall: s.wall, image: paintCover(s, 900) }; });
const covers = tracks.map((t) => t.image.toDataURL());
const stage = new Stage($('stage')); stage.calm = false; stage.rectOf = null;
let shine = 0; // a sweep of light when the song changes
function play(i, { sweep = 1 } = {}) { // the same steps the app takes when a song starts
  const s = tracks[i]; shine = 1; document.body.style.setProperty('--card', s.wall); document.body.style.setProperty('--glow', s.accent);
  stage.setTheme({ bg: dark(s.wall, 0.3), glow: '#ffffff', edge: 0, scene: 1, silk: 1 }); stage.setScene(s.image, s.accent); stage.setDisc(s.title, s.image, s.accent);
  const gap = ((((i / SLOTS) * Math.PI * 2 - (3.5 + 1.2 * (stage.now?.lie ?? 0)) - stage.spin) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); stage.owed = gap + (sweep > 1 ? Math.PI * 2 : 0);
  $('cover').src = covers[i]; $('nowTitle').textContent = s.title; $('nowBy').textContent = s.artist;
}
/* ---------- Words ---------- */
// Each headline: when its words land, when it leaves, and how it arrives.
const HEADS = [
  { rows: ['Your wallpaper', 'is boring.'], ink: '#fff', in: -9, out: 1.42, how: 'still' },
  { rows: ['Your music is', 'the wallpaper.'], ink: '#fff', in: [2, 2.125, 2.375, 2.5, 2.75], out: 5.7, how: 'slam' },
  { rows: ['Every word,', 'right on time.'], ink: '#fff', in: [6, 6.12, 6.24, 6.36, 6.48], out: 9.72, how: 'blur' },
  { rows: ['New song.', 'New colours.'], ink: '#fff', in: [10, 10.25, 10.5, 10.75], out: 13.5, how: 'rise' },
  { rows: ['It lives behind', 'your icons.'], ink: '#fff', in: [14.25, 14.37, 14.49, 14.61, 14.73], out: 15.85, how: 'blur' },
  { rows: ['Plays along with', 'Spotify and YouTube.'], ink: '#fff', in: [16, 16.12, 16.24, 16.5, 16.75, 17], out: 17.72, how: 'rise', small: true },
].map((h, n) => { const p = document.createElement('p'); p.style.cssText = `top:${L.heads[n]}px;color:${h.ink};${h.small ? `font-size:${L.small}px;line-height:1.1` : ''}`; const words = []; h.rows.forEach((r, i) => { if (i) p.append(document.createElement('br')); r.split(' ').forEach((w, k) => { if (k) p.append(' '); const s = document.createElement('span'); s.textContent = w; p.append(s); words.push(s); }); }); $('heads').append(p); return { ...h, p, words }; });
function drawHeads(t) {
  for (const h of HEADS) {
    const first = Array.isArray(h.in) ? h.in[0] : h.in, gone = at(t, h.out, 0.2), on = t >= first && gone < 1; h.p.style.visibility = on ? 'visible' : 'hidden'; if (!on) continue;
    h.p.style.opacity = 1 - gone; h.p.style.filter = gone ? `blur(${(gone * 12).toFixed(2)}px)` : 'none'; h.p.style.transform = gone ? `translateY(${(-36 * inCubic(gone)).toFixed(2)}px)` : 'none';
    h.words.forEach((s, i) => {
      if (h.how === 'still') return; const a = h.in[i] ?? h.in.at(-1), st = s.style; let o = 1, tr = 'none', b = 0;
      if (h.how === 'slam') { const x = at(t, a, 0.34), e = outExpo(x); o = clamp(x * 5); b = (1 - e) * 10; tr = `scale(${mix(1.55, 1, e)})`; }
      if (h.how === 'blur') { const x = at(t, a, 0.24); o = x; b = (1 - x) * 14; }
      if (h.how === 'rise') { const x = at(t, a, 0.5), e = outExpo(x); o = clamp(x * 7); b = (1 - e) * 5; tr = `translateY(${(1 - e) * 96}px) rotate(${(1 - e) * (i % 2 ? -5 : 5)}deg)`; }
      st.opacity = o; st.transform = tr; st.filter = b > 0.05 ? `blur(${b.toFixed(2)}px)` : 'none';
    });
  }
}
// The invented verse from the download page. One word on every half beat, one sung note each.
const VERSE = [['I left the porch', 'light on for you', 6], ['we danced the slow', 'way round the room', 8]].map(([a, b, from]) => { const p = document.createElement('p'); const words = [...a.split(' '), null, ...b.split(' ')].flatMap((w) => { if (w === null) { p.append(document.createElement('br')); return []; } const s = document.createElement('span'); s.textContent = w; p.append(s, ' '); return [s]; }); $('lyric').append(p); return { p, words, from }; });
$('lyric').style.top = `${L.lyric}px`; $('lyricBox').style.top = `${L.lyric - 48}px`; glass($('lyricBox'), { blur: 10, bend: 60 });
const sketch = new Sketch($('word')); // drawn on every beat, like the app's own lettering
const DRAWN = [[6, 'left', 0], [6.5, 'porch', 1], [7, 'light', 2], [7.5, 'you', 3], [8, 'danced', 4], [8.5, 'slow', 5], [9, 'round', 6], [9.5, 'room', 7]];
function drawLyric(t) {
  for (const v of VERSE) { const end = v.from + 2, o = at(t, v.from - 0.05, 0.12) * (1 - at(t, end - (v.from === 8 ? 0.28 : 0.16), 0.1)); v.p.style.opacity = o; v.p.style.filter = o < 1 ? `blur(${(1 - o) * 8}px)` : 'none'; v.words.forEach((s, i) => { const x = at(t, v.from + i * 0.25, 0.3), e = outExpo(x), p = x > 0 && x < 1 ? Math.sin(Math.PI * Math.min(1, x * 1.4)) : 0; s.style.opacity = mix(0.36, 1, clamp(x * 6)); s.style.transform = `translateY(${-9 * p}px) scale(${1 + 0.05 * p})`; }); }
  const d = DRAWN.findLast((x) => t >= x[0]), on = d && t < 9.86; stage.hush(t >= 5.6 && t < 9.86); { const x = outExpo(at(t, 5.8, 0.5)), g = inCubic(at(t, 9.66, 0.26)), b = $('lyricBox').style; b.visibility = x && g < 1 ? 'visible' : 'hidden'; b.transform = `translateY(${(1 - x) * 640 + g * 700}px)`; };
  if (!on) { if (sketch.key !== null) sketch.clear(); return; }
  // One word per line for the app's own code: it takes the word of the line being sung.
  sketch.tick(DRAWN.map(([a, w]) => ({ at: a, text: w })), t + 1e-4 - 0.12);
  const m = stage.middle, s = $('word').style; s.setProperty('--wx', `${m.x}px`); s.setProperty('--wy', `${m.y}px`); s.setProperty('--unit', `${m.unit * 1.3}px`);
}
/* ---------- The song card ---------- */
glass($('card'), { blur: 9, bend: 46 });
const songAt = [10, 11, 12, 13]; let bands = null;
function drawCard(t) {
  const x = outExpo(at(t, 9.92, 0.6)), gone = inCubic(at(t, 13.42, 0.34)), on = t >= 9.92 && gone < 1; $('cardBox').style.visibility = on ? 'visible' : 'hidden'; if (!on) return;
  $('cardBox').style.left = `${L.cardX}px`; $('cardBox').style.top = `${L.card + (1 - x) * 700 + gone * 900}px`; const s = songAt.findLast((a) => t >= a) ?? 10, pos = 47 + (s - 10) * 21 + Math.max(0, t - s), whole = 171 + (s - 10) * 13;
  const stamp = (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`; $('time').textContent = `${stamp(pos)} / ${stamp(whole)}`;
  const c = $('ticks'), r = 2.4, w = c.clientWidth, h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const q = c.getContext('2d'); q.setTransform(r, 0, 0, r, 0, 0); q.clearRect(0, 0, w, h); q.fillStyle = '#fff'; const n = 40, done = pos / whole;
  for (let i = 0; i < n; i++) { const b = (i / n) * SLOTS, k = Math.floor(b), v = bands[k] * (1 - (b - k)) + (bands[k + 1] ?? 0) * (b - k), high = 5 + v * (h - 6); q.globalAlpha = (i + 0.5) / n <= done ? 1 : 0.34; q.fillRect((i * (w - 3)) / (n - 1), h - high, 3, high); }
  q.globalAlpha = 1; q.fillRect(done * (w - 2), 0, 2, h);
  const press = Math.max(...[10.95, 11.95, 12.95].map((a) => (t < a ? at(t, a - 0.07, 0.07) : 1 - at(t, a, 0.16)))); $('next').style.scale = 1 - press * 0.16; $('next').style.background = `rgba(255,255,255,${0.11 + press * 0.4})`;
}
/* ---------- The pointer ---------- */
function drawCursor(t) {
  const c = $('cursor'); let x, y, on = false, press = 0;
  const target = { x: L.desk.x + 412, y: L.desk.y + 300 };
  if (t < 1.75) { const k = inOut(at(t, 0.12, 0.76)); x = mix(W - 150, target.x, k) + Math.sin(k * Math.PI) * 50; y = mix(L.desk.y + L.desk.h + 190, target.y, k); press = Math.max(...[1, 1.25].map((a) => (t < a ? at(t, a - 0.06, 0.06) : 1 - at(t, a, 0.1)))); on = at(t, 1.42, 0.2) < 1; c.style.opacity = 1 - at(t, 1.42, 0.2); }
  else if (t >= 10.4 && t < 13.6) { const b = $('next').getBoundingClientRect(), k = outExpo(at(t, 10.4, 0.5)), z = inCubic(at(t, 13.2, 0.36)); x = mix(W + 60, b.x + b.width * 0.52, k) + z * 420; y = mix(b.y + 260, b.y + b.height * 0.55, k) + z * 160; press = Math.max(...[10.95, 11.95, 12.95].map((a) => (t < a ? at(t, a - 0.07, 0.07) : 1 - at(t, a, 0.16)))); on = true; c.style.opacity = 1; }
  c.style.visibility = on ? 'visible' : 'hidden'; if (on) c.style.transform = `translate(${x}px,${y}px) scale(${1 - press * 0.17})`;
}
/* ---------- The screen: a monitor, then the whole frame, then a monitor, then the app's icon ---------- */
const files = [...$('files').children], ICON = { x: W / 2 - 150, y: L.end, w: 300, h: 300, r: 86 };
function screenAt(t) {
  if (t < 1.5) return L.desk; if (t < 2) return mixRect(L.desk, FULL, inCubic(at(t, 1.5, 0.5)));
  if (t < 13.7) return FULL; if (t < 14.4) return mixRect(FULL, L.desk, inOut(at(t, 13.7, 0.7)));
  if (t < 17.8) return L.desk; if (t < 18.5) return mixRect(L.desk, ICON, inOut(at(t, 17.8, 0.7))); return FULL;
}
/** Where a ring stands on the frame: its middle, pixels per unit, and how far it lies down. A place is a box to fill, or a middle and a size. */
function spot(p) {
  if (p.u) return { x: W / 2, y: p.y, u: p.u, lie: 1 };
  const q = clamp((p.w / p.h - 0.95) / 1), lie = q * q * (3 - 2 * q); return { x: p.x + p.w / 2, y: p.y + p.h / 2, u: Math.min(p.h / mix(7.5, 5.7, lie), p.w / mix(5.9, 9.6, lie)), lie };
}
function drawScreen(t) {
  const s = screenAt(t), st = $('screen').style, full = s.w >= W && s.h >= H, last = t >= 18.5, desk = t < 2 || (t > 13.7 && !last);
  const rim = desk && !full ? mix(0, 14, clamp((W - s.w) / 120)) * (t > 17.8 ? 1 - at(t, 17.8, 0.45) : 1) : 0;
  Object.assign(st, { transform: `translate(${s.x}px,${s.y}px)`, width: `${s.w}px`, height: `${s.h}px`, borderRadius: `${s.r}px`, boxShadow: rim ? `0 0 0 1.5px rgba(255,255,255,${0.03 * rim}), 0 0 0 ${rim}px #23231f, 0 0 0 ${rim + 2}px rgba(255,255,255,${0.045 * rim}), 0 0 ${rim * 6}px rgba(255,255,255,${0.012 * rim}), 0 ${rim * 4}px ${rim * 8}px rgba(0,0,0,.6)` : 'none' });
  const w = Math.max(2, Math.round(s.w)), h = Math.max(2, Math.round(s.h));
  // The ring's place in the frame
  const deskRing = { x: w * 0.02, y: h * 0.09, w: w * 0.86, h: h * 0.8 }, depth = (u) => h / (2 * Math.tan((44 * Math.PI) / 360) * u);
  stage.resize(w, h, full && t < 5.66 ? L.ring : t < 2 ? { x: 0, y: 0, w, h } : deskRing);
  const place = t >= 5.66 && t < 14.4 ? spot(t < 9.9 ? L.lyricRing : L.cardRing) : null;
  if (place) { const d = stage.view, k = inOut(at(t, 13.7, 0.7)); stage.view = { x: mix(place.x - s.x - w / 2, d.x, k), y: mix(place.y - s.y - h / 2, d.y, k), z: depth(mix(place.u, depth(1) / d.z, k)), lie: mix(place.lie, d.lie, k) }; }
  if (last) { const k = L.endScale; stage.view = { x: 0, y: L.end + 390 - H / 2, z: H / (2 * Math.tan((44 * Math.PI) / 360) * k), lie: 0.8 }; }
  if (desk || (last && t < 19.4)) Object.assign(stage.now, { x: stage.view.x, y: stage.view.y, z: stage.view.z }); if (last && t < 19.4) stage.now.lie = 0.8;
  if (t >= 5.66 && t < 6.3) for (const n of ['x', 'y', 'z', 'lie']) stage.now[n] = mix(stage.now[n], stage.view[n], 0.09); // settled before the first word
  // The flood of colour out of the icon, once Moonsleeve is opened
  const a = at(t, 1.28, 0.42), dull = t < 1.75; $('dull').style.visibility = dull ? 'visible' : 'hidden'; $('stage').style.clipPath = dull ? `circle(${a ? 40 + inOut(a) * 1500 : 0}px at ${(385 / 960) * 100}% ${(278 / 600) * 100}%)` : 'none';
  // Icons on the desktop
  const over = $('over').style; over.visibility = desk ? 'visible' : 'hidden'; over.transform = `scale(${s.w / 960},${s.w / 960})`;
  const opening = t < 2; over.opacity = opening ? 1 - at(t, 1.4, 0.14) : 1 - at(t, 17.75, 0.18);
  files.forEach((li, i) => { if (opening) { li.style.transform = 'none'; li.style.opacity = 1; return; } const x = at(t, 14.5 + i * 0.25, 0.42); li.style.opacity = clamp(x * 6); li.style.transform = `scale(${x ? mix(0.3, 1, back(x, 2.2)) : 0.3})`; });
  const app = $('app'), hit = Math.max(1 - at(t, 1, 0.12) * (t >= 1 ? 1 : 0), 0); app.style.visibility = opening ? 'inherit' : 'hidden'; app.children[1].style.background = t >= 1 ? '#fff' : 'transparent'; app.children[1].style.color = t >= 1 ? '#0b0b0d' : '#fff';
  const hop = t > 1.25 ? Math.sin(Math.PI * at(t, 1.25, 0.3)) : 0; app.children[0].style.transform = `translateY(${-26 * hop}px) scale(${1 + hop * 0.14 - 0.06 * (t < 1 ? at(t, 0.94, 0.06) : t < 1.25 ? 1 - at(t, 1, 0.1) : 0)})`; app.children[0].style.filter = `brightness(${t >= 1 && t < 1.25 ? 0.8 : 1})`;
  // The monitor's foot
  const foot = $('stand').style, hide = opening ? inCubic(at(t, 1.46, 0.3)) : t < 17 ? 1 - outExpo(at(t, 14.2, 0.45)) : inCubic(at(t, 17.78, 0.2)); foot.visibility = desk && hide < 1 ? 'visible' : 'hidden'; foot.transform = `translate(${L.desk.x + L.desk.w / 2}px,${L.desk.y + L.desk.h + 12 + hide * -120}px)`; foot.opacity = 1;
}
/* ---------- The ground behind it, and the end ---------- */
$('name').innerHTML = [...'Moonsleeve'].map((c) => `<span>${c}</span>`).join(''); const letters = [...$('name').children];
$('endBox').style.top = `${L.end - 74}px`; glass($('endBox'), { blur: 13, bend: 90 }); $('mark').style.top = `${L.end}px`; $('name').style.top = `${L.end + 306}px`; $('line').style.top = `${L.end + 572}px`; $('pill').style.top = `${L.end + 672}px`;
function drawEnd(t) {
  const g = $('ground').style, lit = t < 10 ? 0 : 1 - at(t, 17.9, 0.5); g.setProperty('--lit', lit.toFixed(3)); g.setProperty('--go', `${((t - 14) * 26).toFixed(1)}px`); g.setProperty('--up', (stage.kick * 0.35).toFixed(3)); g.backgroundColor = t < 2 ? '#1a1f22' : BLACK;
  { const x = outExpo(at(t, 18.41, 0.5)), e = $('endBox').style; e.visibility = t >= 18.41 ? 'visible' : 'hidden'; e.transform = `scale(${mix(0.3, 1, x)})`; }
  const on = t >= 18.32; $('end').style.visibility = on ? 'visible' : 'hidden'; if (!on) return;
  const m = at(t, 18.41, 0.09), land = at(t, 18.5, 0.5); $('mark').style.opacity = m; $('mark').style.transform = `scale(${(land ? 1 + 0.16 * (1 - outExpo(land)) : 1) * 1.17 * (1 + stage.kick * 0.05)})`; // the icon file has a margin round the shape
  letters.forEach((s, i) => { const x = at(t, 18.5 + i * 0.125, 0.45), e = outExpo(x); s.style.opacity = clamp(x * 8); s.style.transform = `translateY(${(1 - e) * 130}px) rotate(${(1 - e) * (i % 2 ? 9 : -9)}deg)`; });
  const l = at(t, 19.5, 0.3); $('line').style.opacity = l; $('line').style.filter = l < 1 ? `blur(${(1 - l) * 12}px)` : 'none';
  const p = at(t, 20, 0.45); $('pill').style.opacity = clamp(p * 8); $('pill').style.transform = `translateX(-50%) scale(${p ? mix(0.5, 1, back(p, 2)) : 0.5})`;
}
/* ---------- What happens when ---------- */
const CUES = [
  [1.25, () => { stage.bg.set(BLACK); play(0); }],
  [1.42, () => { stage.setCards(tracks.map(cardOf)); for (const c of stage.cards) c.delay *= 0.5; stage.playing = true; }],
  [2, () => { stage.now.z = stage.view.z * 0.42; stage.push = 3.4; }],
  [3.92, () => play(1, { sweep: 2 })],
  [5.92, () => play(2, { sweep: 2 })],
  [9.95, () => play(3, { sweep: 2 })], [10.95, () => play(4)], [11.95, () => play(5)], [12.95, () => play(6)],
  [15.95, () => play(7, { sweep: 2 })],
  [18.5, () => { for (const c of stage.cards) { c.key = null; c.next = null; c.swap = 1; c.shown = 0; } stage.record.key = null; stage.record.next = null; stage.record.shown = 0; stage.back.uSilk.value = 0; stage.back.uScene.value = 0; stage.bg.set(BLACK); stage.setTheme({ bg: BLACK, glow: '#ffffff', edge: 0, scene: 0.75, silk: 0.8 }); stage.setScene(tracks[7].image, tracks[7].accent); document.body.style.setProperty('--card', '#141414'); document.body.style.setProperty('--glow', '#ffffff'); stage.owed = 0; }],
  [19.42, () => { stage.setCards(tracks.map(cardOf)); for (const c of stage.cards) c.delay *= 0.35; stage.push = 2.2; }],
].map(([t, f]) => ({ t, f, done: false }));

let frame = -1, levels, kicks, rate = 1, last = 22 * FPS; const born = new WeakMap(); 
function step() {
  frame++; const t = (frame / FPS) * rate; window.filmTime = 1000 + t * 1000; bands = levels[Math.min(levels.length - 1, frame)];
  for (const c of CUES) if (!c.done && t >= c.t - 1e-6) { c.done = true; c.f(); }
  while (kicks.length && kicks[0] <= t + 1e-6) { kicks.shift(); stage.energy.beat = 0.8; }
  stage.energy.live = true; stage.energy.bands = bands;
  shine *= 0.93; stage.bg.lerp(stage.bgTo, 0.1); { const m = stage.back.uMix; if (m.value > 0 && m.value < 0.95) m.value += 0.035; } stage.backTo.silk = stage.time ? 1 + shine * 0.45 : 0; if (shine > 0.4) stage.back.uSilk.value = mix(stage.back.uSilk.value, stage.backTo.silk, 0.2);
  drawScreen(t); window.runFrames(); document.body.style.setProperty('--beat', (1 + stage.kick * 0.9).toFixed(3));
  drawHeads(t); drawLyric(t); drawCard(t); drawCursor(t); drawEnd(t);
  for (const a of document.getAnimations()) { if (!born.has(a)) { born.set(a, t); a.pause(); } a.currentTime = (t - born.get(a)) * 1000; }
}
window.film = {
  async ready() { ({ bands: levels, kicks, rate, frames: last } = await (await fetch('levels.json')).json()); await Promise.all(['800 20px Figtree', '650 20px Figtree', '560 20px Archivo', '300 20px Archivo', '620 20px Archivo'].map((f) => document.fonts.load(f))); await Promise.all([...document.images].filter((i) => i.src).map((i) => i.decode())); await Promise.all(covers.map((c) => { const i = new Image(); i.src = c; return i.decode(); })); await new Promise((r) => setTimeout(r, 300)); return last; },
  /** Moves on to frame n and waits until it is really drawn. */
  async to(n) { while (frame < n) step(); await new Promise((r) => window.realFrame(() => window.realFrame(r))); return frame; },
};
