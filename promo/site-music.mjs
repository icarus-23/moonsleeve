// Two calm pieces for the website's sound button, made here so no one else's rights are involved. Each fades out and hands over to the other.
import { studio, save } from './studio.mjs';
const out = new URL('./out/', import.meta.url);

/* ---------- Lights: bright and wintry, 112 beats a minute ---------- */
{
  const q = 60 / 112, bar = q * 4, s = studio(bar * 20 + 3, 11), C = { G: [55, 59, 62, 66], D: [54, 57, 62, 64], Em: [52, 59, 62, 67], C: [55, 60, 64, 71] }, low = { G: 43, D: 42, Em: 40, C: 36 };
  const form = ['G', 'G', 'Em', 'C', 'G', 'D', 'Em', 'C', 'C', 'G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C', 'C', 'G', 'G'];
  form.forEach((n, b) => {
    const t = b * bar, c = C[n], full = b >= 4 && b < 17, end = b >= 18; s.pad(t, c, bar, end ? 0.8 : full ? 1.15 : 0.9, 500, full ? 1250 : 800);
    [0, 2, 1, 3, 2, 3, 1, 2].forEach((k, i) => { if (!end || i < 4) s.felt(t + (i * q) / 2, c[k] + 12, q * 0.9, (i % 4 ? 0.5 : 0.72) * (end ? 0.8 : 1), i % 2 ? 0.3 : -0.3); }); s.felt(t, low[n], bar * 0.9, 0.85, -0.05);
    if (full) { for (const [x, g] of [[0, 0.5], [2, 0.45], [2.5, 0.3]]) s.kick(t + x * q, g); for (let i = 0; i < 8; i++) s.shaker(t + (i * q) / 2, i % 2 ? 0.75 : 0.4); s.snare(t + q, 0.16); s.snare(t + 3 * q, 0.18); s.bassNote(t, low[n], q * 1.8, 0.45); s.bassNote(t + q * 2.5, low[n], q * 1.3, 0.38); }
  });
  for (const [b, notes] of [[2, [[0, 83], [1.5, 86], [3, 79]]], [4, [[0, 86], [1, 83], [2.5, 81]]], [6, [[0, 79], [1.5, 83], [2, 86], [3, 91]]], [8, [[0, 88], [2, 86], [3, 83]]], [10, [[0, 81], [1.5, 86], [3, 90]]], [12, [[0, 91], [1, 88], [2.5, 86]]], [14, [[0, 85.99], [1.5, 81], [2.5, 78]]], [16, [[0, 79], [1.5, 83], [3, 88]]], [18, [[0, 86], [1, 91]]], [19, [[0, 95]]]]) for (const [x, m] of notes) s.bell(b * bar + x * q, Math.round(m), 0.8, x % 2 ? 0.35 : -0.35);
  save(new URL('lights.wav', out), s.master({ room: 0.86, wetness: 0.6, echoTime: q * 0.75, repeats: 0.36, pump: 0.25, fadeOut: 3.2 }));
}

/* ---------- Waiting: slow and longing, 84 beats a minute ---------- */
{
  const q = 60 / 84, bar = q * 4, s = studio(bar * 14 + 3, 23), C = { Am: [57, 60, 64, 71], F: [53, 60, 64, 67], G: [55, 59, 62, 69], Em: [52, 59, 62, 67], Dm: [50, 57, 60, 65] }, low = { Am: 33, F: 29, G: 31, Em: 28, Dm: 38 };
  const form = ['Am', 'F', 'Am', 'F', 'G', 'Em', 'F', 'Am', 'Dm', 'F', 'G', 'Em', 'F', 'Am'];
  form.forEach((n, b) => {
    const t = b * bar, c = C[n], full = b >= 2 && b < 12; s.pad(t, c, bar, 1.3, 420, 1000);
    [0, 1, 2, 3, 2, 1, 2, 3].forEach((k, i) => s.pluck(t + (i * q) / 2, c[k] + (k ? 0 : 12) , q * 1.4, (i % 4 ? 0.5 : 0.7) * (b === 13 ? Math.max(0, 1 - i / 8) : 1), i % 2 ? 0.4 : -0.4, { bright: 0.25, hold: 0.994, sends: { verb: 0.45, echo: 0.2 } })); s.bassNote(t, low[n] + 12, bar * 0.8, full ? 0.5 : 0.35);
    if (full) for (const [x, high, g] of [[0, 0, 0.9], [0.75, 1, 0.4], [1.5, 1, 0.55], [2, 0, 0.55], [2.5, 0, 0.7], [3, 1, 0.6], [3.5, 1, 0.35], [3.75, 1, 0.3]]) s.hand(t + x * q, high, g);
  });
  const line = [[2, [[76, 3], [74, 1], [72, 3], [71, 1]]], [3, [[69, 5], [0, 3]]], [4, [[74, 3], [76, 1], [79, 2], [76, 2]]], [5, [[71, 5], [0, 3]]], [6, [[72, 2], [74, 1], [76, 3], [72, 2]]], [7, [[76, 1], [77, 1], [76, 4], [0, 2]]], [8, [[81, 3], [79, 1], [77, 2], [74, 2]]], [9, [[76, 2], [72, 4], [0, 2]]], [10, [[74, 2], [79, 3], [78.99, 1], [76, 2]]], [11, [[74, 1], [71, 5], [0, 2]]], [12, [[69, 2], [72, 2], [71, 1], [69, 3]]]];
  for (const [b, notes] of line) s.flute(notes.map(([m, d]) => [Math.round(m), d]), q / 2, b * bar, 0.4);
  save(new URL('waiting.wav', out), s.master({ room: 0.885, wetness: 0.62, echoTime: q * 0.75, repeats: 0.34, pump: 0.12, fadeOut: 3.2, drive: 0.6 }));
}
