// Bundles the screen (src/) into dist/, which is what the app loads.
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// "Show next songs" needs each person's own Spotify developer app, so shared builds leave it out.
// MOONSLEEVE_NEXT_SONGS=1 puts it in a copy you build for yourself.
const nextSongs = process.env.MOONSLEEVE_NEXT_SONGS === '1';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, 'fonts'), { recursive: true });
await build({
  entryPoints: [path.join(root, 'src/app.js')],
  outfile: path.join(dist, 'app.js'),
  bundle: true, format: 'esm', target: 'chrome140', minify: true, logLevel: 'warning', define: { __NEXT_SONGS__: String(nextSongs) },
});
const page = await readFile(path.join(root, 'src/index.html'), 'utf8');
await writeFile(path.join(dist, 'index.html'), nextSongs ? page : page.replace(/<!--next-songs-->[\s\S]*?<!--\/next-songs-->\s*/g, ''));
await writeFile(path.join(dist, 'edition.json'), JSON.stringify({ nextSongs }));
await cp(path.join(root, 'src/style.css'), path.join(dist, 'style.css'));
const fonts = path.join(root, 'node_modules/@fontsource-variable/archivo');
for (const s of ['latin', 'latin-ext', 'vietnamese']) {
  await cp(path.join(fonts, `files/archivo-${s}-standard-normal.woff2`), path.join(dist, `fonts/archivo-${s}.woff2`));
}
for (const s of ['latin', 'latin-ext']) await cp(path.join(root, `node_modules/@fontsource-variable/figtree/files/figtree-${s}-wght-normal.woff2`), path.join(dist, `fonts/figtree-${s}.woff2`));
await cp(path.join(root, 'src/tray.png'), path.join(dist, 'tray.png'));
await cp(path.join(fonts, 'LICENSE'), path.join(dist, 'fonts/LICENSE'));
