// Development helper: drives the running app over its debug port. node tools/shots.mjs <port> <folder> <steps.json>
import { readFile, writeFile } from 'node:fs/promises';
const [port, dir, steps] = process.argv.slice(2);
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost')).webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') console.log('EXCEPTION', d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); else if (d.method === 'Log.entryAdded') console.log('LOG', d.params.entry.level, d.params.entry.text, d.params.entry.url ?? ''); };
const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await send('Runtime.enable'); await send('Log.enable');
for (const s of JSON.parse(await readFile(steps, 'utf8'))) {
  if (s.js) { const r = (await send('Runtime.evaluate', { expression: s.js, awaitPromise: true, returnByValue: true, userGesture: true })).result; if (r.exceptionDetails) console.log('ERR', r.exceptionDetails.exception?.description); else if (r.result.value !== undefined) console.log(JSON.stringify(r.result.value)); }
  if (s.wait) await new Promise((r) => setTimeout(r, s.wait));
  if (s.shot) { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); await writeFile(`${dir}/${s.shot}.jpg`, Buffer.from(r.result.data, 'base64')); }
}
ws.close();
