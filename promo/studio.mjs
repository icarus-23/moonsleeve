// A small studio: every instrument and the mixing desk, worked out in code. Nothing is sampled, so no one else's rights are involved.
import { writeFileSync } from 'node:fs';
export const SR = 48000, TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), hz = (m) => 440 * 2 ** ((m - 69) / 12);

/** A take that lasts LEN seconds. Notes go in with the instruments, and master() mixes them. */
export function studio(LEN, seed = 7) {
  const N = Math.round(SR * LEN), rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  const bus = () => [new Float32Array(N), new Float32Array(N)];
  const drums = bus(), bass = bus(), chords = bus(), lead = bus(), fx = bus(), verb = bus(), echo = bus();
  const KICKS = [];

function saw(p, dp) { let v = 2 * p - 1; if (p < dp) { const x = p / dp; v -= x + x - x * x - 1; } else if (p > 1 - dp) { const x = (p - 1) / dp; v -= x * x + x + x + 1; } return v; }
class Svf { constructor() { this.a = 0; this.b = 0; } run(x, f, q) { const g = Math.tan(Math.PI * clamp(f, 20, SR * 0.45) / SR), k = 1 / q, h = 1 / (1 + g * (g + k)), v3 = x - this.b, v1 = h * this.a + g * h * v3, v2 = this.b + g * h * this.a + g * g * h * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lp = v2; this.bp = v1 * k; this.hp = x - k * v1 - v2; return this; } }
function put(to, at, dur, gain, pan, fn, sends = {}) {
  const s = Math.round(at * SR), n = Math.round(dur * SR), l = Math.cos((pan + 1) * Math.PI / 4) * 1.414, r = Math.sin((pan + 1) * Math.PI / 4) * 1.414;
  for (let i = 0; i < n; i++) { const k = s + i; if (k < 0 || k >= N) continue; let v = fn(i / SR, i); let a, b; if (typeof v === 'number') { a = v * l; b = v * r; } else { a = v[0] * l; b = v[1] * r; } a *= gain; b *= gain; to[0][k] += a; to[1][k] += b; if (sends.verb) { verb[0][k] += a * sends.verb; verb[1][k] += b * sends.verb; } if (sends.echo) { echo[0][k] += a * sends.echo; echo[1][k] += b * sends.echo; } }
}
const tail = (t, dur, r = 0.012) => clamp((dur - t) / r, 0, 1);

/* ---------- Instruments ---------- */
function kick(at, g = 1, mark = true) { let p = 0; if (mark) KICKS.push([at, g]); put(drums, at, 0.42, 0.92 * g, 0, (t) => { p += (46 + 118 * Math.exp(-t * 34) + 60 * Math.exp(-t * 160)) / SR; return Math.tanh(1.7 * Math.sin(TAU * p)) * Math.exp(-t * 8.5) * tail(t, 0.42) + rnd() * 0.22 * Math.exp(-t * 420); }); }
function clap(at, g = 1) { const a = new Svf(), b = new Svf(); put(drums, at, 0.34, 0.62 * g, 0, (t) => { const n1 = rnd(), n2 = rnd(); let e = 0; for (const d of [0, 0.011, 0.023]) if (t >= d) e = Math.max(e, Math.exp(-(t - d) * 190)); e = Math.max(e * 0.9, t > 0.023 ? Math.exp(-(t - 0.023) * 19) * 0.75 : 0); return [a.run(n1, 1750, 0.8).bp * e, b.run(n1 * 0.6 + n2 * 0.4, 1950, 0.8).bp * e].map((x) => x * tail(t, 0.34)); }, { verb: 0.32 }); }
function hat(at, g = 1, open = false, pan = 0.16) { const f = new Svf(), d = open ? 0.24 : 0.07; put(drums, at, d, 0.44 * g, pan, (t) => f.run(rnd(), 8600, 0.7).hp * Math.exp(-t * (open ? 15 : 62)) * tail(t, d) * clamp(t * 2000, 0, 1)); }
function shaker(at, g) { const f = new Svf(); put(drums, at, 0.09, 0.24 * g, -0.3, (t) => f.run(rnd(), 6200, 1.4).bp * Math.sin(Math.PI * clamp(t / 0.09, 0, 1)) ** 1.5); }
function bassNote(at, m, dur, g = 1) { let p = 0; const f = new Svf(), h = hz(m); put(bass, at, dur, 0.46 * g, 0, (t) => { p = (p + h / SR) % 1; const x = 0.55 * saw(p, h / SR) + 0.75 * Math.sin(TAU * p); return Math.tanh(1.35 * f.run(x, 190 + 1250 * Math.exp(-t * 13), 1.1).lp) * clamp(t * 400, 0, 1) * tail(t, dur, 0.02); }); }
/** Five detuned saws a side through a closing filter. */
function stab(at, notes, dur, g = 1, bright = 1, send = 0.28) {
  const vs = notes.flatMap((m) => [-9, -4, 0.5, 5, 10].map((c, k) => ({ p: (rnd() + 1) / 2, h: hz(m + c / 100), pan: [-0.8, 0.5, 0, -0.45, 0.85][k] }))), a = new Svf(), b = new Svf();
  put(chords, at, dur, (0.21 * g) / Math.sqrt(notes.length), 0, (t) => { let l = 0, r = 0; for (const v of vs) { v.p = (v.p + v.h / SR) % 1; const x = saw(v.p, v.h / SR); l += x * (1 - v.pan); r += x * (1 + v.pan); } const f = (420 + 4300 * bright * Math.exp(-t * 7)), e = clamp(t * 260, 0, 1) * Math.exp(-t * 2.1) * tail(t, dur, 0.05); return [a.run(l * 0.5, f, 0.9).lp * e, b.run(r * 0.5, f, 0.9).lp * e]; }, { verb: send });
}
function pad(at, notes, dur, g = 1, f0 = 700, f1 = 1500) { const vs = notes.flatMap((m) => [-7, 0, 7].map((c, k) => ({ p: (rnd() + 1) / 2, h: hz(m + c / 100), pan: k - 1 }))), a = new Svf(), b = new Svf(); put(chords, at, dur, (0.11 * g) / Math.sqrt(notes.length), 0, (t) => { let l = 0, r = 0; for (const v of vs) { v.p = (v.p + v.h / SR) % 1; const x = saw(v.p, v.h / SR); l += x * (1 - v.pan * 0.7); r += x * (1 + v.pan * 0.7); } const f = f0 + (f1 - f0) * (t / dur), e = clamp(t / 0.12, 0, 1) * tail(t, dur, 0.18); return [a.run(l, f, 0.7).lp * e, b.run(r, f, 0.7).lp * e]; }, { verb: 0.35 }); }
/** An electric piano: two sine pairs, the bell part dying away first. */
function keys(at, m, dur, g = 1, pan = 0, sends = { verb: 0.3, echo: 0.22 }) { const h = hz(m); put(lead, at, dur + 0.5, 0.3 * g, pan, (t) => { const e = clamp(t * 500, 0, 1) * Math.exp(-t * 2.6) * (t > dur ? Math.exp(-(t - dur) * 14) : 1) * tail(t, dur + 0.5, 0.03), trem = 1 + 0.1 * Math.sin(TAU * 5.2 * (at + t)); return Math.sin(TAU * h * t + 1.25 * Math.exp(-t * 5) * Math.sin(TAU * h * t) + 0.42 * Math.exp(-t * 22) * Math.sin(TAU * h * 7 * t)) * e * trem; }, sends); }
/** The singing line: soft, a little breath and a late vibrato, gliding from note to note. */
function sing(notes, step, at, g = 1) {
  const dur = notes.reduce((s, n) => s + n[1], 0) * step; let p = 0, q = 0, f = hz(notes[0][0]); const a = new Svf(), b = new Svf(), c = new Svf(), starts = []; let x = 0; for (const n of notes) { starts.push([x * step, n[0], n[1] * step]); x += n[1]; }
  put(lead, at, dur + 0.35, 0.3 * g, 0, (t) => { const n = starts.findLast((s) => s[0] <= t), u = t - n[0], to = hz(n[1]); f += (to - f) * (1 - Math.exp(-1 / (SR * 0.011))); const vib = 1 + 0.0075 * clamp((u - 0.16) / 0.2, 0, 1) * Math.sin(TAU * 5.6 * t); p = (p + (f * vib) / SR) % 1; q = (q + (f * vib * 1.004) / SR) % 1; const s = (saw(p, f / SR) + saw(q, f / SR)) * 0.5 + rnd() * 0.03; const v = a.run(s, 720, 5).bp * 0.8 + b.run(s, 1240, 6).bp * 0.5 + c.run(s, 2700, 6).bp * 0.2 + Math.sin(TAU * p) * 0.4; return v * clamp(u / 0.022, 0.3, 1) * (0.72 + 0.28 * Math.exp(-u * 5)) * (t > dur ? Math.exp(-(t - dur) * 13) : 1) * clamp(t * 80, 0, 1) * tail(t, dur + 0.35, 0.03); }, { verb: 0.34, echo: 0.2 });
}
/* ---------- Effects, only on things seen on screen ---------- */
function click(at, g = 1) { const f = new Svf(); put(fx, at, 0.05, 0.5 * g, 0, (t) => f.run(rnd(), 3100, 2.2).bp * Math.exp(-t * 170) + 0.5 * Math.sin(TAU * 1900 * t) * Math.exp(-t * 260)); }
function whoosh(peak, before, after, g = 1, from = -0.5, to = 0.5) { const a = new Svf(), d = before + after; put(fx, peak - before, d, 0.42 * g, 0, (t) => { const u = t < before ? (t / before) ** 2.4 : Math.exp(-(t - before) * 9), pan = from + (to - from) * (t / d), x = a.run(rnd(), 380 + 4200 * u, 1.1).bp * u * tail(t, d, 0.04); return [x * (1 - pan), x * (1 + pan)]; }, { verb: 0.25 }); }
function crash(at, g = 1) { const a = new Svf(), b = new Svf(); put(drums, at, 1.9, 0.2 * g, 0, (t) => { const e = Math.exp(-t * 2.5) * tail(t, 1.9, 0.2); return [a.run(rnd(), 5200, 0.7).hp * e, b.run(rnd(), 5600, 0.7).hp * e]; }, { verb: 0.2 }); }
function boom(at, g = 1) { let p = 0; put(fx, at, 1.1, 0.5 * g, 0, (t) => { p += (38 + 40 * Math.exp(-t * 9)) / SR; return Math.sin(TAU * p) * Math.exp(-t * 3.6) * tail(t, 1.1, 0.1); }); }
function pop(at, m = 84, g = 1) { let p = 0; put(fx, at, 0.12, 0.3 * g, 0, (t) => { p += hz(m) * (1 + 0.5 * Math.exp(-t * 60)) / SR; return Math.sin(TAU * p) * Math.exp(-t * 34) * clamp(t * 900, 0, 1); }, { verb: 0.2 }); }


  /** A plucked string (Karplus and Strong), doubled and slightly out of tune for shimmer. */
  function pluck(at, m, dur, g = 1, pan = 0, { bright = 0.5, hold = 0.996, sends = { verb: 0.5, echo: 0.45 } } = {}) {
    const strings = [-5, 6].map((c) => { const len = SR / hz(m + c / 100), n = Math.floor(len - 0.5), b = new Float32Array(n + 1); let last = 0; for (let i = 0; i <= n; i++) { last += (rnd() - last) * (0.25 + 0.6 * bright); b[i] = last; } return { b, n: n + 1, i: 0, frac: len - 0.5 - n, prev: 0 }; });
    put(lead, at, dur + 0.4, 0.5 * g, pan, (t) => { const o = strings.map((s) => { const a = s.b[s.i], c = s.b[(s.i + 1) % s.n], y = a * (1 - s.frac) + c * s.frac; s.b[s.i] = (y * 0.5 + s.prev * 0.5) * hold; s.prev = y; s.i = (s.i + 1) % s.n; return y; }), e = clamp(t * 700, 0, 1) * (t > dur ? Math.exp(-(t - dur) * 9) : 1) * tail(t, dur + 0.4, 0.05); return [(o[0] + o[1] * 0.35) * e, (o[1] + o[0] * 0.35) * e]; }, sends);
  }
  /** A wide, slow-opening lead that slides between notes. */
  function soar(notes, step, at, g = 1, cut = 2100) {
    const dur = notes.reduce((s, n) => s + n[1], 0) * step, starts = [], ph = [0, 0.3, 0.6, 0.85]; let x = 0, f = hz(notes[0][0]); for (const n of notes) { starts.push([x * step, n[0]]); x += n[1]; } const a = new Svf(), b = new Svf();
    put(lead, at, dur + 0.6, 0.17 * g, 0, (t) => { const n = starts.findLast((s) => s[0] <= t), u = t - n[0]; f += (hz(n[1]) - f) * (1 - Math.exp(-1 / (SR * 0.035))); const v = f * (1 + 0.005 * clamp((u - 0.25) / 0.3, 0, 1) * Math.sin(TAU * 5.1 * t)); let l = 0, r = 0; [0.995, 1.004, 0.9985, 1.0015].forEach((d, k) => { const h = (v * d) / SR; ph[k] = (ph[k] + h) % 1; const y = saw(ph[k], h); if (k % 2) r += y; else l += y; }); const e = clamp(t / 0.06, 0, 1) * (t > dur ? Math.exp(-(t - dur) * 6) : 1) * tail(t, dur + 0.6, 0.08), c = cut * (0.75 + 0.35 * Math.exp(-u * 3)); return [a.run(l, c, 0.8).lp * e, b.run(r, c, 0.8).lp * e]; }, { verb: 0.6, echo: 0.3 });
  }
  function snare(at, g = 1, send = 0.75) { const a = new Svf(), b = new Svf(); let p = 0; put(drums, at, 0.4, 0.6 * g, 0, (t) => { p += (176 + 90 * Math.exp(-t * 60)) / SR; const body = Math.sin(TAU * p) * Math.exp(-t * 17) * 0.7, n = Math.exp(-t * 13) * 0.62; return [a.run(rnd(), 2300, 0.6).bp * n + body, b.run(rnd(), 2500, 0.6).bp * n + body].map((x) => x * tail(t, 0.4, 0.03)); }, { verb: send }); }
  function tom(at, m, g = 1, pan = 0) { let p = 0; put(drums, at, 0.5, 0.62 * g, pan, (t) => { p += hz(m) * (1 + 0.7 * Math.exp(-t * 28)) / SR; return Math.sin(TAU * p) * Math.exp(-t * 7.5) * tail(t, 0.5, 0.04) + rnd() * 0.08 * Math.exp(-t * 120); }, { verb: 0.45 }); }
  /** A small bell: partials that aren't in tune with each other. */
  function bell(at, m, g = 1, pan = 0, dur = 2.2) { const h = hz(m); put(lead, at, dur, 0.16 * g, pan, (t) => { let y = 0; for (const [r, a, d] of [[1, 1, 1.9], [2.756, 0.42, 3.4], [5.404, 0.2, 6], [8.933, 0.09, 11]]) if (h * r < 15000) y += a * Math.sin(TAU * h * r * t) * Math.exp(-t * d); return y * clamp(t * 900, 0, 1) * tail(t, dur, 0.2); }, { verb: 0.6, echo: 0.25 }); }
  /** A soft upright piano with felt on the strings. */
  function felt(at, m, dur, g = 1, pan = 0) { const h = hz(m), f = new Svf(); put(lead, at, dur + 0.6, 0.34 * g, pan, (t) => { let y = 0; for (let k = 1; k <= 6; k++) y += Math.sin(TAU * h * k * Math.sqrt(1 + 0.0004 * k * k) * t + k) * Math.exp(-t * (1.1 + k * 0.9)) / k ** 1.7; return f.run(y + rnd() * 0.16 * Math.exp(-t * 90), 2200, 0.6).lp * clamp(t * 180, 0, 1) * (t > dur ? Math.exp(-(t - dur) * 8) : 1) * tail(t, dur + 0.6, 0.05); }, { verb: 0.4, echo: 0.12 }); }
  /** A breathy wooden flute. */
  function flute(notes, step, at, g = 1) {
    const dur = notes.reduce((s, n) => s + n[1], 0) * step, starts = []; let x = 0, p = 0, f = hz(notes[0][0]), loud = 0; for (const n of notes) { starts.push([x * step, n[0]]); x += n[1]; } const a = new Svf();
    put(lead, at, dur + 0.5, 0.3 * g, -0.1, (t) => { const n = starts.findLast((s) => s[0] <= t), u = t - n[0]; loud += ((n[1] ? 1 : 0) - loud) * (1 - Math.exp(-1 / (SR * 0.05))); if (n[1]) f += (hz(n[1]) - f) * (1 - Math.exp(-1 / (SR * 0.045))); const v = f * (1 + 0.006 * clamp((u - 0.3) / 0.4, 0, 1) * Math.sin(TAU * 4.8 * t)); p = (p + v / SR) % 1; return (Math.sin(TAU * p) + 0.22 * Math.sin(TAU * 2 * p) + 0.07 * Math.sin(TAU * 3 * p) + a.run(rnd(), v * 2, 3).bp * 0.16) * loud * clamp(t * 14, 0, 1) * (t > dur ? Math.exp(-(t - dur) * 9) : 1) * tail(t, dur + 0.5, 0.05); }, { verb: 0.6, echo: 0.3 });
  }
  /** A hand drum: a round low stroke or a short high one. */
  function hand(at, high, g = 1) { let p = 0; const f = new Svf(); put(drums, at, high ? 0.16 : 0.5, 0.42 * g, high ? 0.22 : -0.12, (t) => { p += (high ? 330 + 60 * Math.exp(-t * 60) : 82 + 34 * Math.exp(-t * 14)) / SR; return (Math.sin(TAU * p) * Math.exp(-t * (high ? 30 : 8)) + f.run(rnd(), high ? 2600 : 900, 1).bp * 0.3 * Math.exp(-t * 80)) * tail(t, high ? 0.16 : 0.5, 0.03); }, { verb: 0.35 }); }
  /* ---------- Mixing ---------- */
  function master({ room = 0.82, wetness = 0.62, echoTime = 0.375, repeats = 0.42, pump = 0.72, fadeOut = 0.9, drive = 0.7, muffled = null } = {}) {
const duck = new Float32Array(N).fill(1); for (const [at] of KICKS) for (let i = 0; i < 0.34 * SR; i++) { const k = Math.round(at * SR) + i; if (k < N) { const t = i / SR; duck[k] = Math.min(duck[k], t < 0.012 ? 1 - pump * (t / 0.012) : 1 - pump + pump * Math.min(1, (t - 0.012) / 0.29) ** 1.5); } }
{ // echo: dotted eighth, crossing sides
  const d = Math.round(echoTime * SR), f = [new Svf(), new Svf()]; const l = new Float32Array(N), r = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = i >= d ? r[i - d] : 0, b = i >= d ? l[i - d] : 0; l[i] = echo[0][i] + f[0].run(a, 2600, 0.7).lp * repeats; r[i] = f[1].run(b, 2600, 0.7).lp * repeats + echo[1][i] * 0.2; lead[0][i] += i >= d ? l[i - d] * 0.8 : 0; lead[1][i] += i >= d ? r[i - d] * 0.8 : 0; }
}
const wet = [0, 1].map((c) => { // a small bright room (Schroeder and Moorer's comb and allpass design)
  const combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ b: new Float32Array(Math.round((n + c * 23) * SR / 44100)), i: 0, s: 0 })), alls = [225, 556, 441, 341].map((n) => ({ b: new Float32Array(Math.round((n + c * 23) * SR / 44100)), i: 0 })), y = new Float32Array(N), hp = new Svf();
  for (let i = 0; i < N; i++) { const x = hp.run((verb[0][i] + verb[1][i]) * 0.35 + verb[c][i] * 0.3, 240, 0.7).hp; let s = 0; for (const k of combs) { const o = k.b[k.i]; k.s = o * 0.72 + k.s * 0.28; k.b[k.i] = x * 0.22 + k.s * room; k.i = (k.i + 1) % k.b.length; s += o; } for (const k of alls) { const o = k.b[k.i]; k.b[k.i] = s + o * 0.5; s = o - s; k.i = (k.i + 1) % k.b.length; } y[i] = s; } return y; });
const mix = [new Float32Array(N), new Float32Array(N)], low = [new Svf(), new Svf()];
for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) {
  const d = duck[i], x = drums[c][i] * 0.95 + bass[c][i] * d * 0.9 + chords[c][i] * d * 1.12 + lead[c][i] * (0.62 + 0.38 * d) * 1.12 + fx[c][i] * 0.8 + wet[c][i] * wetness * (0.5 + 0.5 * d) + (muffled ? muffled[c][i] * 0.75 : 0);
  const fade = clamp((LEN - 0.02 - i / SR) / fadeOut, 0, 1) ** 1.3; mix[c][i] = Math.tanh(low[c].run(x, 28, 0.7).hp * drive) * fade;
}
  return mix; }
  return { N, KICKS, rnd, bus, Svf, put, tail, drums, bass, chords, lead, fx, verb, echo, saw, kick, clap, hat, shaker, bassNote, stab, pad, keys, sing, click, whoosh, crash, boom, pop, pluck, soar, snare, tom, bell, felt, flute, hand, master };
}

/** Writes a take as a 32 bit WAV file. */
export function save(file, mix) {
  const N = mix[0].length, data = Buffer.alloc(44 + N * 8); data.write('RIFF', 0); data.writeUInt32LE(36 + N * 8, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(3, 20); data.writeUInt16LE(2, 22); data.writeUInt32LE(SR, 24); data.writeUInt32LE(SR * 8, 28); data.writeUInt16LE(8, 32); data.writeUInt16LE(32, 34); data.write('data', 36); data.writeUInt32LE(N * 8, 40);
  for (let i = 0; i < N; i++) { data.writeFloatLE(mix[0][i], 44 + i * 8); data.writeFloatLE(mix[1][i], 48 + i * 8); }
  writeFileSync(file, data);
}
