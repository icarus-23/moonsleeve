// Glass like on an iPhone: the picture behind bends at the rim, and a highlight follows the pointer.
const NS = 'http://www.w3.org/2000/svg';
const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.style.position = 'fixed'; document.body.append(svg);
const make = (name, set) => { const n = document.createElementNS(NS, name); for (const [k, v] of Object.entries(set)) n.setAttribute(k, v); return n; };
let count = 0;

/** Builds the map that says how far each point of the glass bends the picture: nothing in the middle, most at the rim. */
function bendMap(w, h, r) {
  const k = Math.min(1, 520 / Math.max(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)), c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), img = x.createImageData(W, H), rim = Math.min(24, h * 0.36); r = Math.min(r, w / 2, h / 2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const px = (i + 0.5) / k - w / 2, py = (j + 0.5) / k - h / 2, qx = Math.abs(px) - w / 2 + r, qy = Math.abs(py) - h / 2 + r;
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy), d = len + Math.min(Math.max(qx, qy), 0) - r;
    let nx, ny; if (len > 0) { nx = ox / len; ny = oy / len; } else if (qx > qy) { nx = 1; ny = 0; } else { nx = 0; ny = 1; }
    const s = Math.max(0, Math.min(1, 1 + d / rim)) ** 2.2, at = (j * W + i) * 4;
    img.data[at] = 128 - nx * Math.sign(px) * s * 127; img.data[at + 1] = 128 - ny * Math.sign(py) * s * 127; img.data[at + 2] = 128; img.data[at + 3] = 255;
  }
  x.putImageData(img, 0, 0); return c.toDataURL();
}

export function glass(el, { blur = 9, bend = 46 } = {}) {
  const id = `glass${count++}`, filter = make('filter', { id, x: 0, y: 0, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
  const map = make('feImage', { x: 0, y: 0, result: 'map', preserveAspectRatio: 'none' });
  filter.append(map, make('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: blur, result: 'soft' }), make('feDisplacementMap', { in: 'soft', in2: 'map', scale: bend, xChannelSelector: 'R', yChannelSelector: 'G' })); svg.append(filter);
  let timer, was = '';
  const fit = () => {
    const w = el.offsetWidth, h = el.offsetHeight, size = `${w}x${h}`; if (!w || !h || size === was) return; was = size;
    for (const n of [filter, map]) { n.setAttribute('width', w); n.setAttribute('height', h); }
    map.setAttribute('href', bendMap(w, h, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0));
    el.style.setProperty('--lens', `url(#${id})`);
  };
  new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(fit, was ? 90 : 0); }).observe(el);
}
addEventListener('pointermove', (e) => {
  const el = e.target.closest?.('.glass'); if (!el) return;
  const b = el.getBoundingClientRect(); el.style.setProperty('--mx', `${e.clientX - b.left}px`); el.style.setProperty('--my', `${e.clientY - b.top}px`);
}, { passive: true });
