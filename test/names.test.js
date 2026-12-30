import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAlbumLink, parseSpotifyAlbum, tidyVideoTitle, isAllowedImage } from '../main/names.js';
import { parseSpotify } from '../main/sources/spotify-mac.js';
import { parseWindowsLine } from '../main/sources/windows.js';
import { strongColour, wallColour, contrast } from '../src/colour.js';

const ID = 'dQw4w9WgXcQ', ALBUM = 'OLAK5uy_kxLZ2nBQo0xHqkqHq8b1xBqWl0zvYy3dE';
test('only album links connect', () => {
  assert.deepEqual(parseAlbumLink(`https://music.youtube.com/playlist?list=${ALBUM}&si=x`), { listId: ALBUM, videoId: null });
  assert.deepEqual(parseAlbumLink(`https://www.youtube.com/watch?v=${ID}&list=${ALBUM}`), { listId: ALBUM, videoId: ID });
  assert.deepEqual(parseAlbumLink(ALBUM), { listId: ALBUM, videoId: null });
  for (const u of [`https://www.youtube.com/watch?v=${ID}`, `youtu.be/${ID}`, 'https://www.youtube.com/playlist?list=PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI', `https://www.youtube.com/watch?v=${ID}&list=RD${ID}`]) assert.equal(parseAlbumLink(u).problem, 'album', u);
  assert.equal(parseAlbumLink('https://music.youtube.com/browse/MPREb_abc').problem, 'share');
  for (const u of ['', null, 'hello there', `https://evil.example/playlist?list=${ALBUM}`, `https://youtube.com.evil.example/playlist?list=${ALBUM}`]) assert.equal(parseAlbumLink(u).problem, 'link', String(u));
});
test('Spotify album links', () => {
  const id = '4m2880jivSbbyEGAKfITCa';
  for (const u of [`https://open.spotify.com/album/${id}?si=x`, `spotify:album:${id}`, `open.spotify.com/intl-de/album/${id}`]) assert.equal(parseSpotifyAlbum(u), id, u);
  for (const u of [`https://open.spotify.com/track/${id}`, `https://open.spotify.com/playlist/${id}`, `https://evil.example/album/${id}`, '', null]) assert.equal(parseSpotifyAlbum(u), null, String(u));
});
test('video titles', () => {
  assert.deepEqual(tidyVideoTitle('Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)', 'Rick Astley'), { artist: 'Rick Astley', title: 'Never Gonna Give You Up' });
  assert.deepEqual(tidyVideoTitle('Clair de Lune', 'Debussy - Topic'), { artist: 'Debussy', title: 'Clair de Lune' });
  assert.deepEqual(tidyVideoTitle('Paper Moon | Lina Vale | Night Film', 'Film Songs'), { artist: 'Film Songs', title: 'Paper Moon' });
  assert.deepEqual(tidyVideoTitle('Lina Vale - Paper Moon (Official Music Video) | Night Film', 'Film Songs'), { artist: 'Lina Vale', title: 'Paper Moon' });
  assert.deepEqual(tidyVideoTitle('(Official Video)', 'X'), { artist: 'X', title: '(Official Video)' });
});
test('pictures only come from Spotify and YouTube', () => {
  assert.ok(isAllowedImage('https://i.scdn.co/image/ab67')); assert.ok(isAllowedImage(`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`));
  for (const u of ['http://i.scdn.co/x', 'https://i.scdn.co.evil.example/x', 'file:///etc/passwd', 'x']) assert.ok(!isAllowedImage(u), u);
});
test('Spotify answer', () => {
  const r = parseSpotify(['playing', 'spotify:track:1', 'Song', 'Band', 'Album', 'https://i.scdn.co/image/a', '201000', '42500'].join('\u001f'));
  assert.equal(r.track.duration, 201); assert.equal(r.track.position, 42.5); assert.equal(r.track.playing, true);
  assert.equal(parseSpotify('stopped').state, 'idle');
});
test('Windows answer', () => {
  assert.equal(parseWindowsLine('{"state":"ok","want":"spotify","title":"A","artist":"B","playing":true,"duration":10,"position":2}').track.title, 'A');
  assert.equal(parseWindowsLine('{"state":"ok","want":"browser","title":"Cat video","album":""}').state, 'idle');
  assert.equal(parseWindowsLine('{"state":"ok","want":"browser","title":"Song","album":"Record"}').state, 'ok');
  assert.equal(parseWindowsLine('{"state":"idle","want":"browser"}').state, 'idle'); assert.equal(parseWindowsLine('noise'), null);
});
test('cover colours stay readable', () => {
  for (const rgb of [[250, 220, 30], [20, 90, 220], [240, 60, 60], [40, 200, 90]]) {
    const px = Uint8ClampedArray.from(Array.from({ length: 64 }, () => [...rgb, 255]).flat());
    assert.ok(contrast(wallColour(strongColour(px)), '#ffffff') >= 6);
  }
  assert.equal(strongColour(new Uint8ClampedArray(256).fill(128)).sat, 0);
});
