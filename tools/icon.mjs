// Draws the icon: a ring of light split into colours, with one glass tile on its way round. Writes build/icon.svg.
import { writeFileSync } from 'node:fs';
const C = 512, R = 226, n = 180, TAU = Math.PI * 2, STOPS = [[0, [40, 44, 48]], [0.10, [38, 62, 150]], [0.24, [64, 176, 232]], [0.40, [240, 250, 255]], [0.56, [255, 236, 190]], [0.70, [255, 170, 84]], [0.84, [206, 74, 44]], [1, [40, 44, 48]]];
const split = (x) => { const k = STOPS.findIndex((s) => s[0] >= x) || 1, [a, p] = STOPS[k - 1], [b, q] = STOPS[k], t = (x - a) / (b - a); return p.map((v, i) => Math.round(v + (q[i] - v) * t)); };
const at = (a, r = R) => `${(C + Math.cos(a) * r).toFixed(1)} ${(C + Math.sin(a) * r).toFixed(1)}`;
// Two arcs of light, at the upper left and the lower right; dark steel in between.
const colour = (deg) => { for (const [from, long] of [[170, 150], [10, 118]]) { const x = ((deg - from + 720) % 360) / long; if (x < 1) return split(x); } return [40, 44, 48]; };
let ring = ''; for (let i = 0; i < n; i++) ring += `<path d="M${at((i / n) * TAU)}A${R} ${R} 0 0 1 ${at(((i + 1.5) / n) * TAU)}" stroke="rgb(${colour((i / n) * 360)})"/>`;
const shape = 'M100 356C100 160 160 100 356 100H668C864 100 924 160 924 356V668C924 864 864 924 668 924H356C160 924 100 864 100 668Z';
writeFileSync(new URL('../build/icon.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs><linearGradient id="g" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#2b3032"/><stop offset=".5" stop-color="#101314"/><stop offset="1" stop-color="#050606"/></linearGradient>
<linearGradient id="e" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset=".38" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/></linearGradient>
<radialGradient id="d"><stop offset="0" stop-color="#000"/><stop offset=".75" stop-color="#070808"/><stop offset="1" stop-color="#15191a"/></radialGradient>
<linearGradient id="t" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".48" stop-color="#e3eaec"/><stop offset=".5" stop-color="#c4d0d3"/><stop offset="1" stop-color="#93a3a8"/></linearGradient>
<filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="26"/></filter><filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="20"/></filter><clipPath id="c"><path d="${shape}"/></clipPath></defs>
<path d="${shape}" fill="url(#g)"/>
<g clip-path="url(#c)"><path d="M60 60H720L60 560Z" fill="#fff" opacity=".045"/><g fill="none" stroke-width="58" filter="url(#b)" opacity=".5">${ring}</g>
<circle cx="512" cy="512" r="206" fill="url(#d)"/><g fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="3"><circle cx="512" cy="512" r="164"/><circle cx="512" cy="512" r="124"/></g><circle cx="512" cy="512" r="30" fill="#dfe6e8"/>
<g fill="none" stroke-width="24">${ring}</g>
<rect x="578" y="262" width="212" height="212" rx="52" fill="#000" opacity=".6" filter="url(#s)" transform="translate(-8 22)"/><rect x="578" y="252" width="212" height="212" rx="52" fill="url(#t)"/><rect x="581" y="255" width="206" height="206" rx="49" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="5"/></g>
<path d="${shape}" fill="none" stroke="url(#e)" stroke-width="7"/></svg>
`);
