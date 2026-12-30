// The sung word, large in the middle of the ring: fine wide letters that come into focus one after another.
import { wordAt } from './timing.js';
export class Sketch {
  constructor(box) { this.box = box; this.key = null; }
  get showing() { return this.key !== null; }
  /** Shows the word for this moment. Following the song's clock keeps it right after a pause or a jump. */
  tick(lines, seconds) {
    const now = wordAt(lines, seconds); if ((now?.key ?? null) === this.key) return;
    this.key = now?.key ?? null; const old = this.box.firstElementChild;
    if (!now) { old?.classList.add('gone'); setTimeout(() => { if (this.key === null) this.box.replaceChildren(); }, 260); return; }
    const word = now.word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}!?]+$/gu, '') || now.word, letters = [...word];
    const latin = /^[\u0020-\u017f\u2018\u2019]+$/.test(word), el = document.createElement('div'); el.className = 'ink';
    el.style.fontSize = `calc(var(--unit) * ${Math.min(0.98, 4.6 / Math.max(letters.length, 3)).toFixed(2)})`;
    // Scripts that join their letters stay in one piece.
    for (const [i, ch] of (latin ? letters : [word]).entries()) { const s = document.createElement('span'); s.textContent = ch; s.style.setProperty('--n', i); el.append(s); }
    this.box.replaceChildren(el);
  }
  clear() { this.key = null; this.box.replaceChildren(); }
}
