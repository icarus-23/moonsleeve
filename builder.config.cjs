// How the installers are made. Nothing secret is written here: signing details come from the environment.
const { env } = process;
const own = env.MOONSLEEVE_NEXT_SONGS === '1'; // a copy for yourself, see tools/bundle.mjs
const apple = !!(env.APPLE_TEAM_ID && env.CSC_LINK);

module.exports = {
  appId: 'app.moonsleeve',
  productName: 'Moonsleeve',
  copyright: 'Copyright © 2026 The Moonsleeve authors. GPL-3.0-or-later',
  files: ['main/**', 'dist/**', 'extension/**', 'package.json', 'LICENSE', 'THIRD-PARTY.md', ...(own ? [] : ['!main/spotify-account.js'])],
  directories: { output: own ? 'installers' : 'release', buildResources: 'build' },
  npmRebuild: false,
  publish: null,
  mac: {
    category: 'public.app-category.music',
    icon: 'build/icon.png',
    artifactName: 'Moonsleeve-mac.${ext}',
    // With an Apple developer account the app is signed and checked by Apple, so it opens without a warning.
    ...(apple ? { hardenedRuntime: true, entitlements: 'build/entitlements.plist', entitlementsInherit: 'build/entitlements.plist', notarize: true } : { identity: '-', hardenedRuntime: false }),
    extendInfo: {
      NSAudioCaptureUsageDescription: 'Moonsleeve listens to the sound of this Mac so the cards can move with the music. Nothing is recorded.',
      NSAppleEventsUsageDescription: 'Moonsleeve asks Spotify which song is playing.',
      NSSupportsAutomaticTermination: false,
      NSSupportsSuddenTermination: false,
    },
  },
  dmg: { title: 'Moonsleeve' },
  win: { icon: 'build/icon.png', artifactName: 'Moonsleeve-windows.${ext}' },
  nsis: { oneClick: true, perMachine: false },
  // The Microsoft Store package. Microsoft signs it. The three names come from Partner Center, under "Product identity".
  appx: {
    applicationId: 'Moonsleeve',
    displayName: env.MOONSLEEVE_STORE_TITLE || 'Moonsleeve',
    identityName: env.MOONSLEEVE_STORE_NAME || 'MoonsleeveTest',
    publisher: env.MOONSLEEVE_STORE_PUBLISHER || 'CN=MoonsleeveTest',
    publisherDisplayName: env.MOONSLEEVE_STORE_PUBLISHER_NAME || 'Moonsleeve test',
    backgroundColor: '#0b0b0c',
    minVersion: '10.0.17763.0', // the first Windows 10 that tells apps which song is playing
    maxVersionTested: '10.0.26100.0',
    languages: ['en-US'],
    artifactName: 'Moonsleeve-${version}-store.${ext}',
  },
  toolsets: { nsis: '1.2.1' },
};
