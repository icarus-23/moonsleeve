# Helping with Moonsleeve

Found a problem? Open an issue. Say which system you use (Mac, Windows or Android, and its version), where the music plays, and what you saw. A screenshot helps.

Want to change something? For anything bigger than a small fix, open an issue first so we can agree on it. Then:
1. Run `npm test` before you send the change.
2. If you touched a window, try the Wallpaper button on a packaged app.
3. If you touched `android/`, run `./gradlew testDebugUnitTest lintDebug` there. The drawing programs in `Shaders.kt` match `src/stage.js`: change both.
4. If you touched `extension/`, raise its version in `manifest.json`.

Rules the app keeps:
- It starts only with real music. There is no demo mode.
- From YouTube it follows music, not other videos.
- It never downloads, records or unlocks music.
- It collects nothing about people.

What you send is shared under the project's licence, GPL-3.0-or-later.
