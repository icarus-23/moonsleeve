// Lyrics come with a time per line. The words inside a line are spread over the time that line lasts.
/** Seconds between two words. share: how much of the line's time the words may take. */
export function wordGap(line, next, share, most) {
  const n = Math.max(1, line.text.split(/\s+/).length), span = Math.min(7, (next?.at ?? line.at + 4) - line.at);
  return Math.min(most, (span * share) / n);
}
/** The word being sung at this moment, or null in a pause. hold: how long the last word stays. */
export function wordAt(lines, seconds, hold = 1.5) {
  const i = lines.findLastIndex((l) => l.at <= seconds + 0.12); if (i < 0 || !lines[i].text) return null;
  const words = lines[i].text.split(/\s+/), gap = wordGap(lines[i], lines[i + 1], 0.88, 0.62), t = seconds + 0.12 - lines[i].at, k = Math.min(words.length - 1, Math.floor(t / gap));
  if (t > gap * words.length + hold) return null;
  return { key: `${i}.${k}`, word: words[k], last: k === words.length - 1, seed: i * 31 + k };
}
