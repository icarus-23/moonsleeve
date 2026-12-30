// Opens a finished copy of Moonsleeve with an empty profile, checks that it really started, and takes a picture.
// Usage: node tools/smoke.mjs <path to the app's program> <picture.jpg>
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [program, picture = 'smoke.jpg'] = process.argv.slice(2), port = 9391;
const profile = await mkdtemp(path.join(tmpdir(), 'moonsleeve-smoke-'));
// Start on the "choose your music" screen instead of looking for Spotify.
await writeFile(path.join(profile, 'moonsleeve-settings.json'), JSON.stringify({ look: 2, source: 'youtube', link: '' }));
const child = spawn(program, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, '--mute-audio'], { stdio: ['ignore', 'inherit', 'inherit'] });
const stop = (code, words) => { console.log(words); child.kill(); setTimeout(() => process.exit(code), 1500); };
child.on('error', (e) => stop(1, `Moonsleeve did not open: ${e.message}`));
let closed = false; child.on('exit', () => { closed = true; });

let page;
for (let i = 0; i < 80 && !page && !closed; i++) {
  await new Promise((r) => setTimeout(r, 500));
  page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((p) => p.type === 'page' && /^http:\/\/localhost/.test(p.url)), () => null);
}
if (!page) stop(1, closed ? 'Moonsleeve closed by itself.' : 'Moonsleeve showed no window.');
else {
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const waiting = new Map(), problems = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') problems.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); waiting.get(d.id)?.(d.result); };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable'); await new Promise((r) => setTimeout(r, 4000));
  const { result } = await send('Runtime.evaluate', { returnByValue: true, expression: `({ title: document.getElementById('title').textContent, choices: [...document.querySelectorAll('#pick button')].filter((b) => b.offsetParent).length, stage: !!document.getElementById('stage').width, nextSongs: !!document.getElementById('nextSongs') })` });
  await writeFile(picture, Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 })).data, 'base64'));
  console.log(result.value, problems);
  const good = result.value?.choices >= 3 && result.value.stage && !result.value.nextSongs && !problems.length;
  stop(good ? 0 : 1, good ? 'Moonsleeve opened correctly.' : 'Something is wrong. See the picture.');
}
