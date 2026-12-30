# Publishing Moonsleeve

GitHub builds everything. You never have to build a release on your own computer.

## Once
1. **GitHub:** create a public repository and upload this folder. `.gitignore` already leaves out what must not go there.
2. **Download page:** it runs on Vercel, which reads `vercel.json`. See [DEPLOY.md](DEPLOY.md). Put the repository's address in `site/links.json` only after the first release is published, or the Mac and Windows buttons lead nowhere. (GitHub Pages also works: run the **Download page** workflow by hand.)
3. **Microsoft Store (free):** sign up as an individual developer at <https://storedeveloper.microsoft.com>. Create a new **MSIX or PWA** app and reserve its name. Have a second name ready in case it is taken. Then open **Product identity** and copy four values into **Settings → Secrets and variables → Actions → Variables** on GitHub:

   | Variable | Value from Microsoft |
   |---|---|
   | `MOONSLEEVE_STORE_TITLE` | the name you reserved |
   | `MOONSLEEVE_STORE_NAME` | Package/Identity/Name |
   | `MOONSLEEVE_STORE_PUBLISHER` | Package/Identity/Publisher (starts with `CN=`) |
   | `MOONSLEEVE_STORE_PUBLISHER_NAME` | Package/Properties/PublisherDisplayName |

4. **Apple (optional, 99 USD a year):** this removes the Mac warning. Add these under **Secrets**, never in a file: `CSC_LINK` (your Developer ID certificate as base64), `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`. Without them the Mac app still builds, and people press **Open Anyway** once.
5. **Android key:** phones accept an update only when it is signed with the same key as the first version. Keep the folder with `moonsleeve.jks` and `key.properties` outside this project, on the owner's computer only, and keep a second copy: a lost key can't be replaced. GitHub doesn't need it. Settle the app's permanent ID (`applicationId` in `android/app/build.gradle.kts`) before the first release.
6. **Android developer checks:** Google is starting to block apps from developers it hasn't verified, country by country. Register the app's ID and key in your Play Console account before people install it. To publish on Google Play as well, upload the bundle from `./gradlew bundleRelease`, then put the store link in `site/links.json` as `play`.

## Each version
1. Raise `version` in `package.json`, and `versionCode` and `versionName` in `android/app/build.gradle.kts`. The Store doesn't accept versions that start with 0.
2. If the Android app changed, build and sign it on the computer that has the key, then commit the new file. The page and the release both use it:
   ```bash
   cd android && MOONSLEEVE_ANDROID_KEY="/path/to/the/key/folder" ./gradlew testDebugUnitTest lintRelease assembleRelease
   cp app/build/outputs/apk/release/app-release.apk ../site/Moonsleeve-android.apk
   ```
3. Tag it, for example `v1.0.0`, and push the tag.
4. GitHub tests Moonsleeve, opens it on a Mac and on Windows, takes a picture of each, and prepares a **draft** release. Look at the pictures under **Actions**.
5. Try the Windows installer on a real PC: Spotify, beat, wallpaper and lock screen.
6. Press **Publish** on the draft. The download page finds the new version by itself.
7. For the Store, download **store-package** from the same run and upload it in Partner Center. The Store will ask why Moonsleeve needs the `runFullTrust` permission: *Moonsleeve is a desktop app. It reads the song Windows is playing and can place its window behind the desktop icons.*

## Chrome extension (later)
The Chrome Web Store gives an extension its own ID. When it does, add that ID next to `EXTENSION` in `main/web-link.js`, or Moonsleeve will refuse it. Then put the store link in `site/links.json` as `chrome`: the download page shows one **Add to Chrome** button and drops the Developer mode steps.
