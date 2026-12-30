// Builds the download page (site/) into site-dist/.
import { build } from 'esbuild';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { crc32, deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p), out = at('site-dist');
const links = JSON.parse(await readFile(at('site/links.json'), 'utf8'));
if (links.repo && !/^[\w.-]+\/[\w.-]+$/.test(links.repo)) throw new Error('In site/links.json, "repo" must look like name/moonsleeve');
await rm(out, { recursive: true, force: true }); await mkdir(path.join(out, 'fonts'), { recursive: true });
// The Android app comes with the page: the newest build if there is one, else the signed copy kept in site/.
let apk = null; for (const f of ['release/Moonsleeve-android.apk', 'site/Moonsleeve-android.apk']) if (!apk && (apk = await stat(at(f)).catch(() => null))) await cp(at(f), path.join(out, 'Moonsleeve-android.apk'));
await build({ define: { __APK__: JSON.stringify(apk ? `${Math.ceil(apk.size / 1024)} KB` : '') }, entryPoints: [at('site/page.js')], outdir: out, splitting: true, bundle: true, format: 'esm', target: ['chrome110', 'safari16', 'firefox115'], minify: true, logLevel: 'warning' });

/** The Chrome helper as one download: a zip with the folder "Moonsleeve for Chrome" in it. */
async function zip(folder, inside) {
  const parts = [], list = []; let at = 0; const day = ((2026 - 1980) << 9) | (1 << 5) | 1; // a fixed date, so the same files always give the same zip
  for (const f of (await readdir(folder)).filter((x) => !x.startsWith('.')).sort()) {
    const data = await readFile(path.join(folder, f)), packed = deflateRawSync(data, { level: 9 }), title = Buffer.from(`${inside}/${f}`), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(day, 12); h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(packed.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(title.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42); list.push(c, title); parts.push(h, title, packed); at += 30 + title.length + packed.length;
  }
  const index = Buffer.concat(list), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length / 2, 8); end.writeUInt16LE(list.length / 2, 10); end.writeUInt32LE(index.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, index, end]);
}
const helper = await zip(at('extension'), 'Moonsleeve for Chrome'); await writeFile(path.join(out, 'Moonsleeve-for-Chrome.zip'), helper);

const [owner, name] = links.repo.split('/'), live = process.env.VERCEL_PROJECT_PRODUCTION_URL; // Vercel fills this in by itself
const home = links.home ? links.home.replace(/\/*$/, '/') : live ? `https://${live}/` : links.repo ? `https://${owner.toLowerCase()}.github.io/${name}/` : '';
const share = home ? `<meta property="og:url" content="${home}"><meta property="og:image" content="${home}share.jpg"><meta name="twitter:card" content="summary_large_image">` : '';
await writeFile(path.join(out, 'index.html'), (await readFile(at('site/index.html'), 'utf8')).replace('<!--share-->', share).replace('<!--zip-size-->', `${Math.ceil(helper.length / 1024)} KB`));
for (const f of ['style.css', 'ring.webp', 'share.jpg', 'film.jpg', 'film.mp4', 'lights.m4a', 'waiting.m4a']) await cp(at('site', f), path.join(out, f)).catch((e) => { if (e.code !== 'ENOENT') throw e; console.warn(`missing: site/${f}`); });
await cp(at('build/icon.svg'), path.join(out, 'icon.svg')); await cp(at('build/icon.png'), path.join(out, 'icon.png'));
await cp(at('node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2'), path.join(out, 'fonts/archivo-latin.woff2'));
await cp(at('node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2'), path.join(out, 'fonts/figtree-latin.woff2'));

// The privacy page is PRIVACY.md, so there is only one text to keep right.
const safe = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const inline = (s) => safe(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, '<a href="$2">$1</a>');
const body = (await readFile(at('PRIVACY.md'), 'utf8')).trim().split(/\n\n+/).map((part) => {
  if (part.startsWith('# ')) return `<h1>${inline(part.slice(2))}</h1>`;
  const [first, ...rest] = part.split('\n'); const items = (l) => `<ul>${l.map((x) => `<li>${inline(x.slice(2))}</li>`).join('')}</ul>`;
  if (first.startsWith('- ')) return items([first, ...rest]);
  return `<p>${inline(first)}</p>${rest.length ? items(rest) : ''}`;
}).join('\n');
await writeFile(path.join(out, 'privacy.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Privacy: Moonsleeve</title><link rel="icon" href="icon.svg" type="image/svg+xml"><link rel="stylesheet" href="style.css"></head>
<body class="paper"><a class="brand" href="index.html"><img src="icon.svg" alt="" width="40" height="40">Moonsleeve</a><article>${body}</article></body></html>`);
