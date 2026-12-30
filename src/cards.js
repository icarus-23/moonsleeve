// Paints a card: the song's own cover, nothing written over it.
const SIZE = 900;
export function cardOf(track) {
  return { key: `${track.id}|${track.stamp}`, accent: track.accent, track, paint: () => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
    const c = canvas.getContext('2d'), { image } = track; c.imageSmoothingQuality = 'high';
    const side = Math.min(image.width, image.height); // wide YouTube pictures are cut to the middle square
    c.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    return canvas;
  } };
}

/** An empty tile in the song's colour, for a place whose song isn't known yet: a dark sheet with one soft light. */
export function sleeveOf(i, wall, accent) {
  return { key: `sleeve|${i % 3}|${wall}`, accent, track: null, paint: () => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 450; const c = canvas.getContext('2d');
    c.fillStyle = '#0c0d0e'; c.fillRect(0, 0, 450, 450); c.globalAlpha = 0.55; c.fillStyle = wall; c.fillRect(0, 0, 450, 450); c.globalAlpha = 1;
    const [x, y] = [[90, 60], [380, 110], [225, 400]][i % 3], g = c.createRadialGradient(x, y, 0, x, y, 420); g.addColorStop(0, 'rgba(255,255,255,.17)'); g.addColorStop(1, 'rgba(0,0,0,.4)'); c.fillStyle = g; c.fillRect(0, 0, 450, 450);
    return canvas;
  } };
}
