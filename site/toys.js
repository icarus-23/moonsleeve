// The "Play" look: glass tiles with covers tumble down the page. Grab one and throw it.
import { SONGS, paintCover } from './covers.js';

const PICKED = [0, 9, 13, 2, 8, 5, 4, 1, 10, 7].map((i) => SONGS[i]);
/** One tile: the cover inside a frame of clear glass, lit from the upper left. */
function tile(song, n) {
  const el = document.createElement('canvas'); el.width = el.height = n; const c = el.getContext('2d'), m = n * 0.11, w = n - 2 * m, r = w * 0.17, f = w * 0.045, art = paintCover(song, 400);
  c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = n * 0.07; c.shadowOffsetY = n * 0.03; c.fillStyle = '#17191a'; c.beginPath(); c.roundRect(m, m, w, w, r); c.fill(); c.shadowColor = 'transparent';
  c.save(); c.clip(); c.filter = `blur(${n * 0.03}px)`; c.globalAlpha = 0.75; c.drawImage(art, m - w * 0.1, m - w * 0.1, w * 1.2, w * 1.2); c.restore();
  c.save(); c.beginPath(); c.roundRect(m + f, m + f, w - 2 * f, w - 2 * f, r - f * 0.8); c.clip(); c.imageSmoothingQuality = 'high'; c.drawImage(art, m + f, m + f, w - 2 * f, w - 2 * f); c.restore();
  const g = c.createLinearGradient(m, m, m + w * 0.6, m + w); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.4, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,.42)'); c.strokeStyle = g; c.lineWidth = Math.max(1, n * 0.008); c.beginPath(); c.roundRect(m, m, w, w, r); c.stroke(); return el;
}

export function createToys(root, { calm, onTap }) {
  let toys = [], on = false, frame = 0, last = 0, still = 0;
  function make() {
    const small = innerWidth < 700, r = small ? 38 : Math.min(74, innerWidth * 0.05);
    toys = PICKED.slice(0, small ? 6 : PICKED.length).map((song, i) => {
      const el = tile(song, Math.round(r * 2.5 * Math.min(2, devicePixelRatio)));
      el.style.width = el.style.height = `${r * 2.5}px`; root.append(el);
      const t = { el, r, x: innerWidth * (0.08 + 0.84 * ((i * 0.618) % 1)), y: calm ? innerHeight - r : -r * 2 - i * 90, vx: 0, vy: 0, a: (i % 5 - 2) * 0.16, va: 0, held: null };
      if (calm) t.x = r + (innerWidth - 2 * r) * (i / (PICKED.length - 1));
      el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); t.held = { x: e.clientX, y: e.clientY, dx: t.x - e.clientX, dy: t.y - e.clientY, at: performance.now(), far: 0 }; t.vx = t.vy = 0; wake(); });
      el.addEventListener('pointermove', (e) => { const h = t.held; if (!h) return; const now = performance.now(), dt = Math.max(0.008, (now - h.at) / 1000); t.vx = t.vx * 0.5 + ((e.clientX - h.x) / dt) * 0.5; t.vy = t.vy * 0.5 + ((e.clientY - h.y) / dt) * 0.5; h.far += Math.abs(e.clientX - h.x) + Math.abs(e.clientY - h.y); h.x = e.clientX; h.y = e.clientY; h.at = now; t.x = h.x + h.dx; t.y = h.y + h.dy; wake(); });
      const drop = () => { const h = t.held; if (!h) return; t.held = null; if (performance.now() - h.at > 90) t.vx = t.vy = 0; if (h.far < 6) { t.vy = -1150; t.vx = (Math.random() - 0.5) * 500; t.va = (Math.random() - 0.5) * 14; onTap(); } wake(); };
      el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
      return t;
    });
    place();
  }
  const place = () => { for (const t of toys) t.el.style.transform = `translate(${t.x - t.r * 1.25}px,${t.y - t.r * 1.25}px) rotate(${t.a}rad)`; };
  const wake = () => { still = 0; if (!frame && on) { last = performance.now(); frame = requestAnimationFrame(step); } };
  function step(now) {
    const dt = Math.min(0.032, (now - last) / 1000) / 2; last = now; let busy = false;
    for (let n = 0; n < 2; n++) {
      for (const t of toys) {
        if (t.held) { busy = true; continue; }
        t.vy += (calm ? 0 : 2600) * dt; t.vx *= 1 - 0.5 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.a += t.va * dt;
        const floor = innerHeight - t.r * 0.96;
        if (t.y > floor) { t.y = floor; t.vy = t.vy > 90 ? -t.vy * 0.5 : 0; t.vx *= 1 - 3 * dt; t.va += (t.vx / t.r - t.va) * Math.min(1, 14 * dt); }
        if (t.x < t.r) { t.x = t.r; t.vx = Math.abs(t.vx) * 0.6; } else if (t.x > innerWidth - t.r) { t.x = innerWidth - t.r; t.vx = -Math.abs(t.vx) * 0.6; }
      }
      for (let i = 0; i < toys.length; i++) for (let j = i + 1; j < toys.length; j++) { // tiles push each other apart
        const p = toys[i], q = toys[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, gap = p.r + q.r - d; if (gap <= 0) continue;
        const nx = dx / d, ny = dy / d, a = p.held ? 0 : q.held ? 1 : 0.5, hit = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
        p.x -= nx * gap * a; p.y -= ny * gap * a; q.x += nx * gap * (1 - a); q.y += ny * gap * (1 - a);
        if (hit > 0) { const k = hit * 0.75; if (!p.held) { p.vx -= nx * k; p.vy -= ny * k; } if (!q.held) { q.vx += nx * k; q.vy += ny * k; } }
      }
    }
    for (const t of toys) if (Math.hypot(t.vx, t.vy) > 26) busy = true;
    place(); still = busy ? 0 : still + 1; frame = on && still < 40 ? requestAnimationFrame(step) : 0;
  }
  let was = 0;
  addEventListener('scroll', () => { if (!on || calm) { was = scrollY; return; } const d = Math.max(-60, Math.min(60, scrollY - was)); was = scrollY; for (const t of toys) if (!t.held) { t.vy -= d * 9; t.vx += (Math.random() - 0.5) * d * 5; } wake(); }, { passive: true });
  addEventListener('resize', () => { if (on) { for (const t of toys) { t.x = Math.min(t.x, innerWidth - t.r); t.y = Math.min(t.y, innerHeight - t.r); } wake(); } });
  return { run(yes) { if (yes === on) return; on = yes; root.hidden = !yes; if (yes) { make(); if (!calm) wake(); } else { cancelAnimationFrame(frame); frame = 0; toys = []; root.replaceChildren(); } } };
}
