// Finds a strong colour in a cover and builds readable colours from it.
export function toHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function toHex(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export const inkOn = (hex) => (contrast(hex, '#ffffff') >= 3.2 ? '#ffffff' : '#0b0b0c');

export function strongColour(pixels) {
  const bins = Array.from({ length: 24 }, () => ({ w: 0, s: 0, l: 0, x: 0, y: 0 }));
  let coloured = 0, light = 0, n = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const [h, s, l] = toHsl(pixels[i], pixels[i + 1], pixels[i + 2]); n++; light += l;
    if (s < 0.18 || l < 0.08 || l > 0.94) continue;
    const w = s * (1 - Math.abs(l - 0.52) * 1.3); if (w <= 0) continue;
    const b = bins[Math.floor(h / 15) % 24]; const a = (h * Math.PI) / 180;
    b.w += w; b.s += s * w; b.l += l * w; b.x += Math.cos(a) * w; b.y += Math.sin(a) * w; coloured += w;
  }
  if (!n || coloured / n < 0.012) return { hue: 0, sat: 0, accent: light / Math.max(1, n) > 0.5 ? '#3a3a40' : '#c9c9d1' };
  const b = bins.reduce((x, y) => (y.w > x.w ? y : x));
  const hue = ((Math.atan2(b.y, b.x) * 180) / Math.PI + 360) % 360;
  const sat = Math.min(0.92, Math.max(0.55, b.s / b.w)), l = Math.min(0.62, Math.max(0.45, b.l / b.w));
  return { hue, sat, accent: toHex(hue, sat, l) };
}

/** A deep solid version of the cover's colour that white text stays readable on. */
export function wallColour({ hue, sat }) {
  let l = 0.4;
  const s = Math.min(0.78, sat);
  while (l > 0.08 && contrast(toHex(hue, s, l), '#ffffff') < 6) l -= 0.01;
  return toHex(hue, s, l);
}
