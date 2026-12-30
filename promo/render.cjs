// Draws the film off screen and hands every frame to ffmpeg.
// electron promo/render.cjs --w=1080 --h=1920 --from=0 --to=1650 --out=part.mkv     or  --shots=0,60,120 --out=folder
const { app, BrowserWindow } = require('electron'); const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d, W = +arg('w', 1080), H = +arg('h', 1920), out = arg('out'), shots = arg('shots')?.split(',').map(Number), from = +arg('from', 0), to = +arg('to', 1650);
app.setPath('userData', path.join(require('os').tmpdir(), `moonsleeve-promo-${process.pid}`)); app.dock?.hide(); app.commandLine.appendSwitch('force-color-profile', 'srgb'); app.commandLine.appendSwitch('ignore-gpu-blocklist');
const root = path.join(__dirname, 'out/build'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
app.whenReady().then(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1'); await new Promise((r) => server.on('listening', r));
  const w = new BrowserWindow({ show: false, width: W, height: H, useContentSize: true, webPreferences: { offscreen: true, backgroundThrottling: false } }); w.webContents.setFrameRate(240);
  w.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') console.log(e.level, e.message, e.lineNumber); });
  await w.loadURL(`http://127.0.0.1:${server.address().port}/film.html?w=${W}&h=${H}`); const js = (c) => w.webContents.executeJavaScript(c); await js('film.ready()');
  const d = w.webContents.debugger; d.attach('1.3'); const snap = async () => Buffer.from((await d.sendCommand('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } })).data, 'base64');
  const start = Date.now();
  if (shots) { fs.mkdirSync(out, { recursive: true }); for (const n of shots) { await js(`film.to(${n})`); fs.writeFileSync(path.join(out, `${H}-${String(n).padStart(4, '0')}.png`), await snap()); } }
  else {
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', '60', '-i', '-', '-c:v', 'libx264rgb', '-crf', '0', '-preset', 'ultrafast', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let n = from; n < to; n++) { await js(`film.to(${n})`); if (!ff.stdin.write(await snap())) await new Promise((r) => ff.stdin.once('drain', r)); }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  }
  console.log('done', H, shots ? shots.length : `${from}-${to}`, `${((Date.now() - start) / 1000).toFixed(1)}s`); app.exit(0);
}).catch((e) => { console.error(e); app.exit(1); });
