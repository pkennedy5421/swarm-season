# Mobile release (Android and iOS)

Swarm Seasons ships to Google Play and the App Store as a [Capacitor](https://capacitorjs.com) app: the
normal Vite build (`dist/`) is copied into the native projects in `android/` and `ios/` and runs offline
in the system WebView. Gameplay code is the same as the web version.

- App ID: `com.pkennedy.swarmseason` (in `capacitor.config.ts`, `android/app/build.gradle` and the
  Xcode project). **Change it before the first store upload if you want a different one**; after
  that it is permanent for each store.
- App name: "Swarm Seasons".
- Phones are locked to portrait (the game's phone layout is a tall 390×780 frame). iPad allows every
  orientation, which Apple requires for iPad multitasking; landscape on iPad uses the wide yard.
  Android 16+ ignores the portrait lock on large screens (600dp+); the wide layout covers that too.
- Full screen: status and navigation bars are hidden (`SystemBars.hidden` in `capacitor.config.ts`);
  the HUD already pads for notches with `env(safe-area-inset-*)`. On Android, `MainActivity` uses
  immersive mode: an edge swipe shows the bars over the game for a moment, then they hide again,
  and they're re-hidden whenever the app regains focus. Transient bars don't change the insets,
  so the yard doesn't resize mid-wave.
- Android Back (button or edge swipe), handled in `src/main.ts` with `@capacitor/app`: during a wave
  it pauses ("Paused. Back again to leave"). In the Field Guide, Daily, Arrange yard, or a confirm
  dialog, it goes back one step. Anywhere else, it sends the app to the background (the save is
  already written). The web build doesn't register any of this.

## Requirements

| For | You need |
| --- | --- |
| Android | Node 22+, JDK 21, Android SDK platform 36 (Android Studio installs the JDK and the SDK) |
| iOS | A Mac with Xcode 26 or newer. iOS can't be built on Linux or Windows. |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run cap:sync` | Web build, then copies it and the config into both native projects |
| `npm run android:build` | Web build + sync + debug APK at `android/app/build/outputs/apk/debug/app-debug.apk` |
| `npm run android:bundle` | Web build + sync + packaged-config check of `dist/` and the synced Android assets + signed release AAB at `android/app/build/outputs/bundle/release/app-release.aab`. Fails with a clear message if `android/keystore.properties` or its keystore is missing, since Play rejects unsigned bundles |
| `npm run android:open` | Opens `android/` in Android Studio |
| `npm run ios:sync` | Web build + sync into `ios/` (debug / Test Store is allowed) |
| `npm run ios:release-sync` | Release check, native rebuild, sync into `ios/`, then packaged-config check of `dist/` and the synced iOS assets |
| `npm run ios:open` | Opens the Xcode project (Mac only) |
| `npm run cap:assets` | Regenerates launcher icons and splash screens from the game's sprites (`scripts/make-app-assets.mjs`) |
| `npm run web:icons` | Regenerates the browser favicon and web-app icons from the same hornet sprite (`scripts/make-web-icons.mjs`) |

Run `npm run cap:sync` (or the platform script) after every web change before building a store version.

Install a debug APK on a phone with USB debugging on: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.

## Versions

Bump both before every store upload:

- Android: `versionCode` (integer, must increase) and `versionName` in `android/app/build.gradle`.
- iOS: Version (`MARKETING_VERSION`) and Build (`CURRENT_PROJECT_VERSION`) in Xcode, target App > General.

The continue screen, Settings, and other overlay panels show that version. Native apps read it from the installed build (`1.0 (1) · iOS` or `Android`). Debug and simulator builds add `debug`. The web build shows `package.json` (`0.1.0 · web`); a local Vite or localhost session also shows `local`. A short git SHA identifies the web bundle when the store numbers have not changed.

## Signing

Never commit keystores, certificates or passwords. `.gitignore` already excludes `*.jks`, `*.keystore`,
`android/keystore.properties`, `*.apk` and `*.aab`.

### Android (upload key)

Google Play uses Play App Signing: you sign uploads with your own **upload key**, and Google re-signs
for users. Create the upload key once, on your own machine, and back it up (with its passwords) somewhere
safe outside the repo; you need it for every update.

```bash
keytool -genkeypair -v -keystore ~/keys/swarm-season-upload.jks \
  -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Then create `android/keystore.properties` (gitignored):

```properties
storeFile=/home/you/keys/swarm-season-upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

`npm run android:bundle` now produces a signed `app-release.aab` to upload in Play Console. It refuses to
build while `src/monetization/config.ts` has placeholder keys or Google's test ads; set
`ALLOW_TEST_MONETIZATION=1` for a test-track build.
If the upload key is lost, Play support can reset it; the app signing key stays with Google.

### iOS

1. Join the Apple Developer Program.
2. On the Mac: `npm ci && npm run ios:sync && npm run ios:open` for debug. For a store archive use `npm run ios:release-sync`.
3. In Xcode, target App > Signing & Capabilities: pick your Team and keep "Automatically manage signing".
   Change the Bundle Identifier here too if you changed the app ID.
4. Confirm `ios/App/App/PrivacyInfo.xcprivacy` is in the App target (UserDefaults reason `CA92.1`). After `npm ci` and a Capacitor sync, resolve Swift packages on the Mac and check `Package.resolved`. Then choose "Any iOS Device", Product > Archive, and
   Distribute App > App Store Connect. A Release build also runs `scripts/apply-monetization-config.mjs --release --packaged --check --ios`, which inspects `dist/` and `ios/App/App/public`.
5. The build shows up in App Store Connect / TestFlight after processing. `ITSAppUsesNonExemptEncryption`
   is already set to false (the game uses no encryption), so uploads skip the export question.

## Accounts and costs

| Store | Account | Cost |
| --- | --- | --- |
| Google Play | [Play Console](https://play.google.com/console) developer account, with identity verification | $25 one time |
| App Store | [Apple Developer Program](https://developer.apple.com/programs/) | $99 per year |

New **personal** Play Console accounts must run a closed test with at least 12 testers for 14 days
before they can publish to production. Organization accounts skip this but need a D-U-N-S number.

## Store listing

Paste-ready name, subtitle, keywords, descriptions, in-app purchase copy, screenshot shot list, and
review notes are in [store-listing.md](store-listing.md). Use the product name **Swarm Seasons**. Keep
bundle ID `com.pkennedy.swarmseason` and entitlement `swarm_season_pro` unchanged.

Both stores:

- **Privacy policy URL** (required by both): https://swarmseasons.com/privacy. Terms of Use (also linked from the
  RevenueCat paywall, and the App Store EULA field if a custom one is used): https://swarmseasons.com/terms. Both
  are in `site/`. Without an account, progress saves on the device. Optional accounts for players 13 and
  older can sync a save; see [accounts.md](accounts.md). Guest-only builds can say progress stays on the
  device. An account-enabled build must describe optional accounts and cloud saves. The owner still has to
  fill the unfinished Terms fields (governing state, developer name, mailing address) before submission.
  The game's fonts and art are bundled, but the apps show AdMob ads and sell in-app purchases through
  RevenueCat, which do use the network; see
  [Purchases and ads](monetization.md#5-privacy-policy-labels-and-forms) for what the policy must add.
  The live pages still have a legal-name and mailing-address placeholder; finish those before submit.
- Support URL or email, age rating questionnaire, and screenshots of real gameplay. Suggested support
  URL, category, and listing text are in [store-listing.md](store-listing.md). Peter still captures
  device screenshots and files the privacy forms.
- Do not submit a listing from this repo. Store keys stay out of git.

Google Play:

- App icon 512×512 PNG, feature graphic 1024×500, 2 to 8 phone screenshots (16:9 or 9:16, 320 to 3840 px).
- Short description (80 characters) and full description (4000 characters): copy from
  [store-listing.md](store-listing.md).
- Data safety form, Advertising ID declaration, content rating (IARC), target audience, ads: yes. See
  [Purchases and ads](monetization.md#5-privacy-policy-labels-and-forms).

App Store:

- 1024×1024 icon (already in the Xcode project). iPhone screenshots: App Store Connect currently requires
  iPhone with Dynamic Island (medium); 6.9" 1320×2868 portrait is accepted and scales. iPad 13"
  screenshots (2064×2752) because the app runs on iPad.
- Name, subtitle, keywords, description: copy from [store-listing.md](store-listing.md). Keywords still
  need Peter's approval. App Privacy answers (AdMob and purchase data, see
  [Purchases and ads](monetization.md#5-privacy-policy-labels-and-forms)) and age rating are filed in
  App Store Connect.
- Apple reviews web-wrapped apps under guideline 4.2 (minimum functionality). A full offline game
  bundled in the app usually passes; make sure the listing shows real gameplay.

## Purchases and ads

Credit packs, Remove ads and AdMob ads are covered in [monetization.md](monetization.md), including the
full list of App Store Connect, Play Console, RevenueCat and AdMob setup steps. All IDs live in
`src/monetization/config.ts`; the native scripts above run `npm run monetization:apply` to copy the AdMob
app IDs into the Android and iOS projects.

## Save data and web assets

- Progress is stored in WebView `localStorage`, which persists across launches and updates. The
  origin is `https://localhost` on Android and `capacitor://localhost` on iOS. **Don't change
  `server.hostname`, `androidScheme` or `iosScheme`**, or existing players lose their saves.
- In the app, every save is also mirrored to native preferences with `@capacitor/preferences`
  (UserDefaults on iOS, SharedPreferences on Android), because iOS may evict WebView storage. At
  startup, `src/boot.ts` copies the mirror back into `localStorage` when the save there is missing,
  before the game reads it. "Start over" clears the mirror too. The web build never touches it.
- App saves are separate from the browser version at the published web URL; uninstalling deletes them.
- All game art and both fonts (Fraunces and Source Sans 3, SIL OFL, in `public/fonts/`) are
  bundled and load from the app's own origin, so the game works fully offline and first paint never
  waits on the network.
- Sound effects and music are synthesized with Web Audio after the first tap. On iOS the audio session
  is set to "ambient", so it mixes with other apps and follows the ring/silent switch. Vibration uses
  `@capacitor/haptics`, which follows iOS System Haptics and Android's vibration settings, and the
  player can turn it off in Settings.

## Icons and splash

`npm run cap:assets` builds `assets/` (gitignored) from `public/sprites/hornet.png` and `house3.png`,
generates every Android and iOS size with `@capacitor/assets`, then palette-compresses them
(`scripts/compress-app-assets.mjs`) to keep the repo small for the web publish. Replace the art in
`scripts/make-app-assets.mjs` and rerun to change them.

`npm run web:icons` writes the browser favicon and web-app icons in `public/` from the same hornet
sprite: `favicon.ico`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`,
and `site.webmanifest`.

Android 12 and later draw the launch splash from the theme, not from those splash images: the dark
`#141a12` background (`windowSplashScreenBackground`, in `res/values/splash_colors.xml`) with the
launcher foreground (the hornet) in the middle. See `AppTheme.NoActionBarLaunch` in
`android/app/src/main/res/values/styles.xml`. The full splash images are used on Android 7 to 11 and on iOS.
