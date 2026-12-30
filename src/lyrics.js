import { wordGap } from './timing.js';
// Shows timed lyrics: the line being sung comes in word by word, the others wait softly around it.
export class LyricsView {
  constructor(box) { this.box = box; this.say = document.createElement('p'); this.say.className = 'say'; box.append(this.say); this.roll = document.createElement('div'); this.roll.className = 'roll'; const win = document.createElement('div'); win.className = 'window'; win.append(this.roll); box.append(win); this.set([]); }
  set(lines, message = '') {
    this.say.textContent = message;
    this.lines = lines ?? []; this.at = -2;
    this.roll.replaceChildren(...this.lines.map((l) => { const p = document.createElement('p'); p.textContent = l.text || '• • •'; if (!l.text) p.className = 'gap'; return p; }));
    this.roll.style.transform = '';
  }
  get any() { return this.lines.length > 0; }
  tick(seconds) {
    if (!this.lines.length) return;
    let i = this.lines.findLastIndex((l) => l.at <= seconds + 0.12);
    if (i === this.at) return;
    const rows = this.roll.children, old = rows[this.at];
    if (old) old.textContent = this.lines[this.at].text || '• • •';
    this.at = i;
    [...rows].forEach((p, k) => { p.classList.toggle('now', k === i); p.classList.toggle('past', k < i); p.style.setProperty('--far', Math.min(4, Math.abs(k - Math.max(i, 0)))); });
    const row = rows[Math.max(i, 0)];
    if (i >= 0 && this.lines[i].text) {
      const words = this.lines[i].text.split(/\s+/), gap = wordGap(this.lines[i], this.lines[i + 1], 0.88, 0.62);
      row.replaceChildren(...words.flatMap((w, k) => { const s = document.createElement('span'); s.textContent = w; s.style.animationDelay = `${(k * gap).toFixed(3)}s`; return k ? [' ', s] : [s]; }));
    }
    this.roll.style.transform = `translateY(${(this.box.clientHeight * 0.4 - row.offsetTop - row.offsetHeight / 2).toFixed(1)}px)`;
  }
  again() { this.at = -2; }
}
