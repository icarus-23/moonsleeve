# Moonsleeve

Turns the music you are playing into a live wallpaper: the covers circle your screen, the lyrics follow the song, and everything moves with the beat. For Mac, Windows and Android. Free and open source.

**[Download the latest version](../../releases/latest)**

## Start
The easiest way is to play music in Chrome and let Moonsleeve follow it. You need two things, once:
1. **The Moonsleeve app:** install it and open it.
2. **Moonsleeve for Chrome:** download `Moonsleeve-for-Chrome.zip` from the download page and unpack it. In Chrome, open `chrome://extensions`, switch on **Developer mode**, press **Load unpacked** and choose the folder. The app can also save the folder for you (**Change music → Connect Chrome**).

Then play any music on YouTube, YouTube Music or Spotify's website: songs, music videos, mixes and playlists. Other videos are skipped. The download page has the same steps with pictures.

**Without Chrome:** play a song in the Spotify app and Moonsleeve finds it by itself, with no sign-in and with a free account too. Or paste a music album link from YouTube or YouTube Music.

**On Android:** install `Moonsleeve-android.apk`, open Moonsleeve and press **Allow access**. It then follows Spotify, YouTube Music and YouTube by itself, without a helper. Newer phones may say "Restricted setting": press **App info** in Moonsleeve, open the **⋮** menu, choose **Allow restricted settings**, and press **Allow access** again.

**The first time you open it**
- **Mac:** if your Mac says it can't check Moonsleeve, open **System Settings → Privacy & Security** and press **Open Anyway**. Then allow Moonsleeve to control Spotify and to record system audio. The sound is only used for the beat.
- **Windows:** if a blue window appears, press **More info → Run anyway**. The Microsoft Store version doesn't show it.

Moonsleeve needs macOS 13, Windows 10 (version 1809) or Android 8, or anything newer.

## What it does
- **Cards:** one for each song, in the cover's colours. YouTube albums, mixes and playlists show the next songs. With Spotify the ring fills with the songs you have played.
- **Lyrics** in time with the song, from [LRCLIB](https://lrclib.net), with each sung word large in the middle.
- **Beat:** the ring and the record in the middle move with the sound.
- **Wallpaper** behind your desktop icons, and a **lock screen** picture that changes with each song. Mac and Windows don't let an app move things on the lock screen. Many Android phones do.
- **Library** for the Spotify and YouTube albums you like.

What Moonsleeve sends and what it doesn't: [PRIVACY.md](PRIVACY.md).

## Work on it
You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm start
npm test
```

| Command | Makes |
|---|---|
| `npm run dist:mac` | the Mac installer (Apple and Intel chips) |
| `npm run dist:win` | the Windows installer |
| `npm run dist:store` | the Microsoft Store package (needs Windows) |
| `npm run site` | the download page |

- `main/` is the app: windows, music sources, lyrics, library.
- `src/` is the screen: `stage.js` draws the ring.
- `extension/` is the Chrome extension.
- `android/` is the Android app, in Kotlin with no added libraries. It needs Java 21 and the Android SDK: `cd android && ./gradlew assembleDebug`.
- `site/` is the download page. `npm run site` also packs `extension/` as `Moonsleeve-for-Chrome.zip`.
- `promo/` makes the promo videos (`sh promo/make.sh`, needs ffmpeg). Their music and the website's is original and made in code: `promo/studio.mjs` holds the instruments.
- Beat listening works only in the packaged app, not with `npm start`.

How to publish a version is in [RELEASING.md](RELEASING.md).

**Spotify's list of next songs** is available only to apps registered with Spotify, so the shared version leaves it out. If you have Spotify Premium and your own Client ID, a copy you build for yourself with `MOONSLEEVE_NEXT_SONGS=1` can show it. Spotify's developer terms then apply to you.

## Licence
[GPL-3.0-or-later](LICENSE): use it, change it and share it, as long as shared versions stay open too. Parts made by others are listed in [THIRD-PARTY.md](THIRD-PARTY.md).

Moonsleeve is not made by or connected with Spotify, YouTube or Google. Those names belong to their owners.
