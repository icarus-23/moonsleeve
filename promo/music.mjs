// The trailer's own music: slow, wide and dreamy, made here so no one else's rights are involved. 96 beats a minute, 11 bars, 27.5 seconds.
// Also writes levels.json: how loud each of 14 bands is in every film frame, which moves the ring's cards.
import { writeFileSync } from 'node:fs';
import { studio, save, SR, TAU, clamp } from './studio.mjs';
const BPM = 96, K = 120 / BPM, LEN = 22 * K, out = new URL('./out/', import.meta.url); // the film is written on a 120 grid; K stretches it to this song
const s = studio(LEN), { N, Svf, rnd, put, tail, drums, bass, chords, lead, fx, verb } = s, BEATS = [];
/** Film time to real time. */
const T = (t) => t * K, E = T(0.25);
const kick = (t, g = 1, mark = true) => { s.kick(T(t), g, mark); if (mark) BEATS.push(t); }, snare = (t, g = 1) => { s.snare(T(t), g); if (g > 0.6) BEATS.push(t); };

/* ---------- The song ---------- */
const A = [57, 61, 64, 68, 71], B = [59, 64, 66, 71, 75], Cm = [61, 64, 68, 71, 75], Gm = [56, 59, 63, 66, 71], Fm = [54, 61, 64, 68, 69], Em = [52, 59, 64, 66, 68, 71];
const ROOT = new Map([[A, 33], [B, 35], [Cm, 37], [Gm, 32], [Fm, 30], [Em, 28]]), up = (c) => c.map((m) => m + 12);
const ARP = [0, 2, 4, 3, 1, 3, 4, 2];
const shimmer = (t, chord, g = 1, n = 8, bright = 0.5) => { for (let i = 0; i < n; i++) s.pluck(T(t + i * 0.25), up(chord)[ARP[i % 8]], 0.75, g * (i % 2 ? 0.75 : 1), i % 2 ? 0.55 : -0.55, { bright }); };
const low = (t, chord, n = 8, g = 1) => { for (let i = 0; i < n; i++) s.bassNote(T(t + i * 0.25), ROOT.get(chord) + (i === 7 ? 7 : 0), E * 0.86, g * (i % 2 ? 0.7 : 0.95)); };

// Bar 1: the dull desktop. The same song, as if heard through a wall (made quiet and muffled below).
const muffled = s.bus();
for (const [t, c] of [[0, A], [1, B]]) { s.pad(T(t), up(c), T(1), 1.6, 900, 1200); for (let i = 0; i < 4; i++) s.stab(T(t + i * 0.25), up(c), 0.28, i % 2 ? 0.45 : 0.7, 0.5, 0.1); low(t, c, 4, 1.1); }
for (const t of [0, 0.5, 1, 1.5]) kick(t, 0.75, false);
{ const cut = Math.round(T(1.72) * SR); for (const b of [drums, bass, chords, verb]) for (let c = 0; c < 2; c++) { const f = new Svf(), h = new Svf(); for (let i = 0; i < T(2.6) * SR; i++) { const y = f.run(b[c][i], 340, 0.8).lp; muffled[c][i] += h.run(y, 95, 0.7).hp * (i < cut ? 1.15 : 1.15 * Math.max(0, 1 - (i - cut) / (0.15 * SR))); b[c][i] = 0; } } }
s.click(T(1)); s.click(T(1.25)); // the double click that opens Moonsleeve
{ const d = T(0.73), f = new Svf(), g = new Svf(); put(fx, T(1.25), d, 0.36, 0, (t) => { const u = t / d; return [f.run(rnd(), 500 + 6200 * u * u, 1.6).bp, g.run(rnd(), 520 + 6300 * u * u, 1.6).bp].map((x) => x * u ** 1.8 * tail(t, d, 0.03)); }, { verb: 0.35 }); }

/** A bar of the band: slow drums with a big room, a steady bass, ringing strings and a warm bed. */
const band = (bar, chord, { full = true, g = 1, wide = 1 } = {}) => {
  const t = bar * 2; kick(t); kick(t + 0.75, 0.7); kick(t + 1, 0.95); if (full) kick(t + 1.25, 0.6);
  snare(t + 0.5, full ? 1 : 0.62); snare(t + 1.5, full ? 1 : 0.62);
  for (let i = 0; i < 8; i++) { s.hat(T(t + i * 0.25), full ? [0.9, 0.5][i % 2] : 0.45, full && i === 7); s.shaker(T(t + i * 0.25 + 0.125), full ? 0.8 : 0.5); }
  low(t, chord, 8, g); shimmer(t, chord, full ? 0.95 : 0.6); s.pad(T(t), chord, T(2), full ? 1.5 * wide : 1.1, full ? 900 : 600, full ? 2300 * wide : 1100);
  if (full) { s.stab(T(t), up(chord), 1.5, 0.75, 0.75, 0.6); s.stab(T(t + 1), up(chord), 1.3, 0.5, 0.6, 0.6); }
};
// Bars 2 and 3: the ring takes over.
s.crash(T(2)); s.boom(T(2)); band(1, A); band(2, B); s.whoosh(T(4), 0.35, 0.35, 0.6);
s.soar([[76, 3], [80, 1], [83, 2], [80, 2]], E, T(2), 1); s.soar([[78, 3], [75, 1], [71, 4]], E, T(4), 1);
s.tom(T(5.5), 50, 0.8, -0.3); s.tom(T(5.625), 50, 0.6, -0.3); s.tom(T(5.75), 45, 0.9, 0.3); s.tom(T(5.875), 45, 0.7, 0.3);
// Bars 4 and 5: one note for each word of the invented verse.
s.whoosh(T(6), 0.4, 0.35, 0.5, 0.5, -0.5); band(3, Cm, { full: false }); band(4, Gm, { full: false });
s.sing([[68, 1], [71, 1], [73, 1], [71, 1], [75, 1], [73, 1], [71, 1], [68, 1]], E, T(6), 1.5); s.sing([[71, 1], [73, 1], [75, 1], [78, 1], [75, 1], [73, 1], [71, 1], [75, 1]], E, T(8), 1.5);
for (let i = 0; i < 6; i++) s.snare(T(9.25 + i * 0.125), 0.12 + i * 0.07, 0.5);
// Bars 6 and 7: a new song, and a new colour, every second beat.
s.crash(T(10), 0.9); s.boom(T(10), 0.6); band(5, A, { wide: 1.15 }); band(6, B, { wide: 1.15 });
for (const t of [10, 11, 12, 13]) { if (t > 10) s.click(T(t - 0.05), 0.8); s.whoosh(T(t + 0.05), 0.15, 0.4, 0.4, t % 2 ? 0.6 : -0.6, t % 2 ? -0.6 : 0.6); s.bell(T(t), [88, 83, 90, 87][t - 10], 0.8, t % 2 ? 0.4 : -0.4); }
s.soar([[80, 2], [83, 2], [85, 3], [83, 1]], E, T(10), 1.05); s.soar([[83, 2], [78, 2], [80, 1], [78, 1], [75, 2]], E, T(12), 1.05);
// Bars 8 and 9: back to the desktop.
s.whoosh(T(14.15), 0.55, 0.4, 0.7, 0, 0); s.crash(T(14), 0.6); band(7, Cm); band(8, Fm);
[14.5, 14.75, 15, 15.25].forEach((t, i) => s.bell(T(t), [80, 83, 87, 92][i], 1, i % 2 ? 0.3 : -0.3)); s.soar([[75, 2], [76, 2], [80, 4]], E, T(14), 0.7); s.soar([[81, 3], [80, 1], [76, 2], [73, 2]], E, T(16), 0.75);
s.tom(T(17.5), 52, 0.85, -0.35); s.tom(T(17.625), 50, 0.7, -0.1); s.tom(T(17.75), 47, 0.9, 0.15); s.tom(T(17.875), 42, 0.95, 0.35);
// Bars 10 and 11: the name, and one long chord to end on.
s.whoosh(T(18.3), 0.4, 0.35, 0.6, 0, 0); s.crash(T(18), 0.5);
for (const [t, c] of [[18, A], [19, B]]) { kick(t); snare(t + 0.5); kick(t + 0.75, 0.7); low(t, c, 4); shimmer(t, c, 1, 4); s.pad(T(t), c, T(1), 1.7, 1200, 2600); s.stab(T(t), up(c), 1.1, 0.75, 0.8, 0.6); for (let i = 0; i < 4; i++) s.hat(T(t + i * 0.25), [0.9, 0.5][i % 2]); }
[[18.5, 76], [18.75, 80], [19, 83], [19.25, 85], [19.5, 87]].forEach(([t, m], i) => s.bell(T(t), m, 0.95, i % 2 ? 0.3 : -0.3)); s.soar([[76, 2], [80, 2], [78, 2], [83, 2]], E, T(18), 0.75);
s.crash(T(20), 1); s.boom(T(20), 0.9); kick(20); s.stab(T(20), up(Em), 2.2, 1.1, 1, 0.7); s.pad(T(20), Em, T(2), 2, 2400, 500); s.bassNote(T(20), 40, 1.9); s.bell(T(20), 88, 1.1, 0, 2.4);
[[20, 76], [20.25, 80], [20.5, 83], [20.75, 88], [21, 92]].forEach(([t, m], i) => s.pluck(T(t), m, 1.3, 1 - i * 0.1, (i % 2 ? 1 : -1) * 0.4));

/* ---------- Mixing ---------- */
const mix = s.master({ room: 0.875, wetness: 0.7, echoTime: E * 1.5, repeats: 0.46, pump: 0.4, fadeOut: 1.3, drive: 0.5, muffled }); save(new URL('raw.wav', out), mix);

/* ---------- What the ring hears ---------- */
const W = 2048, FPS = 60, edges = Array.from({ length: 15 }, (_, i) => 45 * (13000 / 45) ** (i / 14)), rows = [];
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } } for (let l = 2; l <= n; l <<= 1) for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) { const a = (-TAU * k) / l, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + l / 2, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
for (let f = 0; f < LEN * FPS; f++) { const re = new Float64Array(W), im = new Float64Array(W), s = Math.round((f / FPS) * SR) - W / 2; for (let i = 0; i < W; i++) re[i] = (mix[0][s + i] ?? 0) * (0.5 - 0.5 * Math.cos((TAU * i) / W)); fft(re, im); rows.push(edges.slice(0, 14).map((lo, b) => { const a = Math.max(1, Math.floor((lo * W) / SR)), z = Math.max(a + 1, Math.ceil((edges[b + 1] * W) / SR)); let e = 0; for (let i = a; i < z; i++) e = Math.max(e, Math.hypot(re[i], im[i])); return e; })); }
const top = edges.slice(0, 14).map((_, b) => rows.map((r) => r[b]).sort((x, y) => x - y)[Math.floor(rows.length * 0.97)]);
writeFileSync(new URL('levels.json', out), JSON.stringify({ bands: rows.map((r) => r.map((v, b) => +clamp(v / top[b], 0, 1).toFixed(3))), kicks: BEATS.sort((a, b) => a - b), rate: 1 / K, frames: LEN * FPS }));
for (const [a, z] of [[2, 6], [6, 10], [10, 14], [14, 18]]) console.log(`${a}-${z}`, Object.entries({ drums, bass, chords, lead, fx }).map(([k, v]) => { let e = 0; for (let i = Math.round(T(a) * SR); i < T(z) * SR; i++) e += v[0][i] ** 2; return `${k} ${(10 * Math.log10(e / (T(z - a) * SR) + 1e-9)).toFixed(1)}`; }).join('  '));
let peak = 0; for (const c of mix) for (const v of c) peak = Math.max(peak, Math.abs(v)); console.log('peak', peak.toFixed(3), 'beats', BEATS.length, 'seconds', LEN);
