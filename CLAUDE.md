# Moonsleeve

A live music wallpaper for Mac, Windows (Electron, in `main/` and `src/`) and Android (Kotlin, in `android/`), a Chrome helper (`extension/`) and a download page (`site/`). To put it online, follow [DEPLOY.md](DEPLOY.md).

- Node 24. `npm test`, `npm run site` (builds the page into `site-dist/`), `npm start` (opens the app).
- Vercel hosts only the page. The Mac and Windows installers are too big for git and Vercel: GitHub Actions builds them, and they live in GitHub Releases.
- `site/Moonsleeve-android.apk` is the finished, signed Android app. Only the owner can sign a new one, on their own computer.
- Never commit signing keys, passwords, `.env` files, or anything `.gitignore` leaves out. Never print a secret.
- The app starts only with real music. YouTube videos count only when YouTube lists them as music.
- Look: dark glass, muted colours, one prism ring. No cartoon art and no bright solid colours.
- Keep the `key` in `extension/manifest.json` and `EXTENSION` in `main/web-link.js` as they are: the app trusts only that helper.
- The music in `promo/` and `site/` is original. Don't replace it with commercial songs.
- `src/stage.js` and `android/.../Shaders.kt` draw the same ring. Change both together.
