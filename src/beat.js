// Finds beats in a stream of sound spectra. Pure code, so it can be tested without sound.
export const BANDS = 14;

export class BeatFinder {
  constructor(rate, bins) {
    this.hz = rate / 2 / bins; this.bins = bins;
    this.before = new Float32Array(bins); this.history = []; this.since = 1; this.last = 0; this.rising = false;
    this.level = new Float32Array(BANDS); this.peak = new Float32Array(BANDS).fill(1e-4); this.slow = new Float32Array(BANDS);
    this.edges = Array.from({ length: BANDS + 1 }, (_, i) => 40 * (9000 / 40) ** (i / BANDS));
  }

  /** db: spectrum in decibels. dt: seconds since the last call. Returns { beat, bands, bass, loud }. */
  push(db, dt) {
    this.since += dt;
    const top = Math.min(this.bins, Math.ceil(9000 / this.hz)); let flux = 0, loud = 0;
    for (let i = 1; i < top; i++) {
      const size = db[i] > -100 ? 10 ** (db[i] / 20) : 0; const now = Math.log1p(size * 1000), f = i * this.hz; loud += size;
      // Only sudden rises count, and the drum range counts most. A held bass note has no rise, so it isn't a beat.
      const weight = f < 160 ? 5 : f < 2500 ? 0.08 : 0.01;
      if (now > this.before[i]) flux += (now - this.before[i]) * weight;
      this.before[i] = now;
    }
    const n = this.history.length, mean = n ? this.history.reduce((a, b) => a + b, 0) / n : flux;
    const spread = n ? Math.sqrt(this.history.reduce((a, b) => a + (b - mean) ** 2, 0) / n) : 0;
    let beat = 0;
    if (n > 20 && this.since > 0.24 && flux > mean + spread * 1.35 && flux > 0.6 && flux > Math.max(...this.history) * 0.42) { beat = Math.min(1, 0.55 + (flux - mean) / (spread * 9 + 1e-6)); this.since = 0; }
    this.history.push(flux); if (n > 90) this.history.shift();

    for (let b = 0; b < BANDS; b++) {
      const lo = Math.max(1, Math.floor(this.edges[b] / this.hz)), hi = Math.min(this.bins, Math.max(lo + 1, Math.ceil(this.edges[b + 1] / this.hz)));
      let s = 0; for (let i = lo; i < hi; i++) s += db[i] > -100 ? 10 ** (db[i] / 20) : 0;
      if (hi > lo) s /= hi - lo;
      this.slow[b] += (s - this.slow[b]) * (1 - Math.exp(-dt / 1.6)); // how loud this band usually is
      this.peak[b] = Math.max(s, this.peak[b] * Math.exp(-dt / 5), 1e-5);
      const v = Math.max(0, Math.min(1, (s - this.slow[b] * 0.7) / (this.peak[b] - this.slow[b] * 0.7 + 1e-6)));
      this.level[b] += (v - this.level[b]) * (1 - Math.exp(-dt * (v > this.level[b] ? 45 : 8)));
    }
    return { beat, bands: this.level, bass: (this.level[0] + this.level[1] + this.level[2]) / 3, loud };
  }
}
