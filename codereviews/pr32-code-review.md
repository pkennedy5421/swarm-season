## ✅ Approve with follow-ups: [PR #32](https://github.com/pkennedy5421/swarm-season/pull/32)

The Capacitor wrap is solid and safe to merge. It doesn't touch `src/`, every generated file is ignored correctly, no secrets are committed, and the Android debug APK and both unsigned and signed release AABs build cleanly on Linux. Nothing here blocks the merge. A few things should be fixed **before the first store upload**, because players would see them on launch or Play would refuse the upload:

- The Google Fonts `@import` blocks rendering. On a slow or captive network, the app shows a blank screen after the splash until the font request times out.
- `npm run android:bundle` quietly produces an **unsigned** AAB when `keystore.properties` is missing, and Play rejects unsigned uploads.
- On Android 12 and later, the launch splash is white with the icon, not the dark game splash.
- Android Back, and edge swipes during a drag, send the game to the background with no confirmation.
- On iOS, saves live only in WKWebView `localStorage`, which the OS may evict. Capacitor's docs say not to keep important data there.

The PR is one commit (`8b25b85`) on current `main` (`7721008`). It changes 108 files (+4492/−141): `android/`, `ios/`, `capacitor.config.ts`, `package.json` and its lockfile, two asset scripts, `docs/mobile-release.md`, and `.gitignore`. It test-merges cleanly into `main`, and no CI checks are reported. On the branch I ran:

- `npm ci`, `npx tsc --noEmit`, `npm run build`, and `npx cap sync`. All passed, and the tree was clean after the sync.
- With a freshly installed Android SDK 36 and JDK 21: `./gradlew assembleDebug` (16.2 MB APK), `bundleRelease` without a keystore (15.1 MB, unsigned), and `bundleRelease` with a throwaway keystore in `/tmp` (signed with `UPLOAD.RSA`, and `git status` stayed clean).
- `aapt2 dump badging` and the merged release manifest.
- `npm audit`.
- The built web bundle in headless Chromium at iPad and Android tablet sizes, plus a Google Fonts offline test and a stalled-request test.

I couldn't build iOS, because that needs a Mac.

### 🟡 Important (fix before the first store submission)

> **Status:** all five items below are fixed on the PR branch, in the commit after `aa4e073`:
> 1. The fonts are self-hosted in `public/fonts/`.
> 2. `bundleRelease` fails without a key or with a missing keystore file.
> 3. The Android 12+ splash theme items are set.
> 4. `@capacitor/app` handles Back, and `MainActivity` uses immersive mode with transient bars that hide again.
> 5. Saves are mirrored to `@capacitor/preferences` on native, and `src/boot.ts` restores the mirror before the game loads.
>
> The minor items are unchanged, except that `sharp` is now a declared devDependency and the "installs both" doc nit is fixed.

1. **Google Fonts blocks first paint, so the app can start blank.** `src/style.css:1` is `@import url("https://fonts.googleapis.com/...")`. A CSS `@import` blocks rendering, and `display=swap` doesn't help, because that only covers the font files and not the imported stylesheet. I measured first contentful paint on the built bundle at 390×844:

   | Fonts request | First paint |
   |---|---|
   | Normal | 192 ms |
   | Offline (fails at once) | 156 ms |
   | **Stalled 8 s (weak signal, captive Wi-Fi)** | **8152 ms** |

   The splash hides after 800 ms (`capacitor.config.ts:25`), so on a bad connection the player gets a dark empty screen for as long as the request hangs. This also means the "works offline" claim in `docs/mobile-release.md:126` holds only when the network is cleanly down. The external request also makes the privacy answers harder: the docs tell the user to disclose Google Fonts in the privacy policy (`docs/mobile-release.md:101`) while answering "Data Not Collected" and "no data shared."

   **Suggested fix:** self-host the two families. Download the woff2 files into `public/fonts/` (Fraunces 600/700 with the opsz axis, and Source Sans 3 500/600/700, about 150–250 KB), replace the `@import` with local `@font-face` rules, and drop the Google Fonts sentence from the docs and the privacy policy. This helps the web build too. Optionally, set `launchAutoHide: false` and call `SplashScreen.hide()` after the first `draw()`, so the splash covers the startup.

2. **`android:bundle` silently builds an unsigned AAB.** `android/app/build.gradle:28-41` only attaches `signingConfigs.upload` when `keystore.properties` exists. Otherwise `bundleRelease` succeeds and writes `app-release.aab` with no signature (I confirmed this: there are no `META-INF/*.RSA` entries). Play Console rejects it at upload with an unclear error. The docs mention this in a table cell (`docs/mobile-release.md:30`), but the build gives no warning.

   **Suggested fix:** fail release *bundle* builds without a key, and keep debug builds and `assembleRelease` working:

   ```groovy
   gradle.taskGraph.whenReady { graph ->
       if (graph.allTasks.any { it.name == 'bundleRelease' } && !keystorePropertiesFile.exists()) {
           throw new GradleException("android/keystore.properties is missing; see docs/mobile-release.md#android-upload-key")
       }
   }
   ```

   Also consider resolving `storeFile` with `file(...)` and a check that it exists, so a typo gives a clear error instead of an AGP stack trace.

3. **Android 12+ shows a white launch splash with the icon, not the dark splash.** `AppTheme.NoActionBarLaunch` (`android/app/src/main/res/values/styles.xml:19-21`) only sets `android:background=@drawable/splash`. On Android 12 and later, the system splash ignores that drawable. The splash-screen plugin README says that `backgroundColor`, `androidScaleType` and the splash image "don't work on launch when using the Android 12 API", which covers `capacitor.config.ts:27-28`. Without `windowSplashScreenBackground`, the system draws the launcher icon on the theme's default light background, then cuts to the dark `#141a12` game. The 24 `drawable-*/splash.png` files (about 2.3 MB) are only used on Android 7–11.

   **Suggested fix:**

   ```xml
   <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
       <item name="android:background">@drawable/splash</item>
       <item name="windowSplashScreenBackground">#141a12</item>
       <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>
       <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
   </style>
   ```

   Check it on an Android 12+ device or emulator.

4. **Back and edge swipes leave the game, and swiped-in system bars never re-hide.** Capacitor 8 core has no back handling (there's no `OnBackPressedCallback` in `@capacitor/android`), and the PR doesn't add `@capacitor/app`. So the system Back button, or a gesture-navigation edge swipe, moves the task to the background on Android 12+, or finishes the activity on Android 7–11. Gameplay drags that start near the left or right edge can trigger that swipe. Progress isn't lost: `src/main.ts` autosaves every 2 s and on `visibilitychange`/`pagehide`. But a stray swipe drops a player out mid-wave.

   Separately, `SystemBars.hide()` (in `@capacitor/android`'s `SystemBars.java`) hides the bars once, at load, and never sets a bar behavior. With the default behavior, a swipe from the edge brings the bars back, and they stay until the app restarts. With `insetsHandling: "native"` (`capacitor.config.ts:19`), WebView 140 and later then reports new `env(safe-area-inset-*)` values, and older WebViews get padded, so the yard resizes mid-wave.

   **Suggested fix:**
   - Add `@capacitor/app`, and in `main.ts` (only when `Capacitor.isNativePlatform()`) handle `backButton` by closing the open overlay or pausing. Exit only from the paused or title screen, with `App.minimizeApp()`.
   - In `MainActivity`, set `WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`, and re-hide `systemBars()` in `onWindowFocusChanged(true)`. That gives true immersive mode, where swiped-in bars fade back out.
   - If edge-drag exits show up in testing, add `setSystemGestureExclusionRects` for the gameplay drag area. Android caps this at 200 dp per edge.

5. **iOS saves rely only on WKWebView `localStorage`.** The save code itself is careful. It writes every 2 s, on hide and on pagehide, it backs up unreadable saves, and multiple scenes are off (`Info.plist:31`), so the "other tab" lock can't trigger. But on iOS, WebKit storage for `capacitor://localhost` lives in `Library/WebKit`, and the OS may evict it. Capacitor's storage guide advises against keeping important data in `localStorage` for this reason. WebKit also flushes writes to disk asynchronously, so a write made moments before the app is swiped away can be lost. A save wipe on iOS would be the worst bug report this app could get, and it can't be fixed after the fact. On Android, `allowBackup="true"` (`AndroidManifest.xml:4`) means Auto Backup includes the WebView's storage, which is good for saves.

   **Suggested fix (follow-up PR):** on native platforms, mirror `SAVE_KEY` into `@capacitor/preferences` (UserDefaults on iOS, SharedPreferences on Android) inside `writeSave`. On load, fall back to the mirror when `localStorage` is empty. `loadSave` already deals with corrupt and newer saves, so the mirror only needs to be a second source. Also keep the warning in `docs/mobile-release.md:121-123` about never changing the scheme or hostname. It's correct and important.

### 🟢 Minor

- **Android 16 can honor the portrait lock for games.** `docs/mobile-release.md:13` says Android 16 ignores `screenOrientation="portrait"` on screens 600 dp and wider. That's true for this manifest, but Android 16 exempts apps that declare `android:appCategory="game"` on `<application>` (`AndroidManifest.xml:3`). Add it if tablets should get the phone layout in portrait. Otherwise, keep the current behavior and test the wide yard on a tablet in landscape. Either way, the doc line should mention the opt-out.
- **iPad layout works but looks small.** At 1032×1376 (13" iPad portrait), the game shows the phone frame with dark side bars, and the Pellet button sits in the bottom-left corner outside the yard. At 1376×1032 landscape it uses the wide yard. No button was off-screen at either size, nor at 744×1133 or 800×1280, and there were no page errors. Apple reviewers test on iPad, so look at iPad portrait once on a real device or simulator. Alternatively, set `TARGETED_DEVICE_FAMILY = 1` (`project.pbxproj:316,337`) to ship iPhone-only. iPads then run it in compatibility mode, and you don't need iPad screenshots (`docs/mobile-release.md:114`).
- **Duplicate splash art.** All six iOS splash PNGs are the same 460 KB file, light and dark, at 1x, 2x and 3x. Every Android `drawable-*-night*` splash is byte-identical to its day version. Git stores each image once, but the web publish packs the working tree, so about 2.3 MB on iOS and about 1.1 MB on Android are duplicates. One universal image in `Splash.imageset`, and dropping the `-night` folders (or `--splashBackgroundColorDark` in `cap:assets`), removes that. The total is fine for now: tracked files are 15.9 MB on disk, 5.8 MB of them native, well under the 50 MB limit.
- **`sharp` isn't a declared dependency.** `scripts/make-app-assets.mjs` and `scripts/compress-app-assets.mjs` import `sharp`, but it only arrives as a dependency of `@capacitor/assets`. Add `"sharp"` to `devDependencies`. Also, `@capacitor/assets@4.0.0` brings 5 dev-only `npm audit` findings (2 high, in `css-select` and `domutils` via `node-html-parser`), and adds a native `sharp` download to every `npm ci`, including the web publish. Production dependencies have 0 findings.
- **Template leftovers.**
  - `file_paths.xml:3` (`<external-path path=".">`) and the `FileProvider` (`AndroidManifest.xml:24-30`) are unused. Removing both shrinks the attack surface and the review questions.
  - The `google-services` classpath and `try` block (`android/build.gradle`, `app/build.gradle:68-75`) aren't used.
  - `drawable/ic_launcher_background.xml`, `drawable-v24/ic_launcher_foreground.xml` (the default Capacitor/Android vectors), and `values/ic_launcher_background.xml` (`#FFFFFF`) aren't referenced by the adaptive icon, which uses the mipmap PNGs.
  - `com.getcapacitor.myapp.Example*Test` don't match the app's package.
  - `UIRequiredDeviceCapabilities` is `armv7` (`Info.plist:54`). It's harmless, but `arm64` is accurate for iOS 15+.
- **`.gitignore` gaps.**
  - Android Studio writes `android/.idea/` files that the template list misses, such as `misc.xml`, `compiler.xml` and `deploymentTarget*.xml`. Ignore `android/.idea/` as a whole.
  - Add `.DS_Store`, `*.p12`, `*.p8` (App Store Connect API keys), and `*.mobileprovision` next to the keystore patterns.
  - Commit `ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved` once Xcode creates it.
- **Build script portability and AGP deprecations.** `android:build` and `android:bundle` run `cd android && ./gradlew`, which doesn't work on Windows. `npx cap build android` or a note in the docs would fix that. `aaptOptions` (`app/build.gradle:21`) is deprecated in favor of `androidResources`. `getDefaultProguardFile('proguard-android.txt')` (`:43`) stops being supported in AGP 9. It's harmless while `minifyEnabled false` and AGP is pinned to 8.13, but switch to `proguard-android-optimize.txt` when upgrading. Leaving R8 off is a reasonable choice for a WebView app.
- **The adaptive icon's background is inset too.** `mipmap-anydpi-v26/ic_launcher.xml` insets the **background** layer by 16.7% as well as the foreground. On launchers with square masks or parallax, that can show transparent edges around the moss. The hornet also ends up at about 40% of the icon's width. Insetting only the foreground, or neither (the art already keeps the hornet in the safe zone), would fix both. This is `@capacitor/assets` output, so the fix goes in the generator options or a post-step.
- **`og.jpg` (194 KB) ships inside the app.** It's only used for web link previews. This is minor; `vite.config.ts` could leave it out of native builds.
- **Doc nits.**
  - `docs/mobile-release.md:21` says "Android Studio installs both" after listing three items.
  - The SPM package points at `../../../node_modules` (`ios/App/CapApp-SPM/Package.swift`), so Xcode Cloud or any CI needs `npm ci` before building. Worth one line.
  - The store checklist could mention Play's other App content declarations: target audience (choosing under-13 brings in the Families policy), App access, and the News and Health declarations. It could also mention that Apple's updated age-rating questionnaire is required.
  - Versions are bumped by hand (`versionCode 1`, `app/build.gradle:18`). Fine for now.

### ✅ Checked and fine

- **No secrets.** No keystore, `.p12`, `local.properties`, or password is tracked. `keystore.properties` is ignored, and I confirmed this by creating one and running `git status`. Signing reads it only at build time, and the signed AAB verifies.
- **Generated files are ignored.** After `cap sync`, `assembleDebug`, and `bundleRelease`, `git status` is clean. `dist/`, `android/app/src/main/assets/public`, `capacitor.config.json`, `config.xml`, `capacitor-cordova-*-plugins`, `ios/App/App/public`, and the build folders all show as ignored.
- **Android target and manifest.** `minSdk 24`, `targetSdk 36`, `compileSdk 36`, AGP 8.13, Gradle 8.14.3, and Java 21 all match Capacitor 8 and Play's 2026 target-API rule. The only permission is `INTERNET` (plus AndroidX's auto-added non-exported receiver permission). There's no cleartext traffic, no native code, so Play's 16 KB page-size rule doesn't apply, and only the launcher activity and AndroidX's profile receiver are exported. `configChanges` covers orientation and size, so rotation and fold events resize the WebView instead of recreating the activity. `singleTask` launch mode is fine.
- **Capacitor config.** Every `SystemBars` key is valid for Capacitor 8.7. `viewport-fit=cover` is already in `index.html`, so `initialViewportFitValueHint: "cover"` is correct, and `style: "DARK"` gives light icons when the bars are swiped in. `ios.contentInset: "never"` plus the existing `env(safe-area-inset-*)` CSS, including the bottom inset at `style.css:135,363,501,544,551`, handles the notch and home indicator. `vite.config.ts` has `base: "./"`, and sprites use origin-root paths, which resolve under `https://localhost` and `capacitor://localhost`.
- **iOS project.** It uses SPM with Capacitor pinned to exactly 8.7.2, matching the lockfile, so there's no CocoaPods step. iOS 15 is the deployment target. Phones are portrait-only, and iPad has all four orientations with no `UIRequiresFullScreen`, so iPad multitasking works. `ITSAppUsesNonExemptEncryption = false` is right, since HTTPS through the OS is exempt. Capacitor's frameworks include their own (empty) privacy manifests, and the app's own Swift code uses no required-reason APIs, so it doesn't need an app-level `PrivacyInfo.xcprivacy`. The 1024×1024 App Store icon is an 8-bit palette PNG with no transparency, so it won't hit the "icon has alpha" upload error.
- **Store facts in the docs.** The $25 and $99 fees, the 12 testers for 14 days for new personal Play accounts, Play App Signing with an upload key, the screenshot sizes (6.9" 1320×2868 and iPad 13" 2064×2752), the guideline 4.2 note, and the Xcode 26 and Node 22 requirements are all accurate.
- **Save resilience in the web code.** It autosaves every 2 s, on `visibilitychange` and `pagehide`, backs up unreadable saves, and survives an Android process kill. Only the iOS eviction risk in Important item 5 remains.

### 🎉 What works well

- `src/` is untouched, so the web game and the app run the same code, and the PR stays easy to review.
- The asset pipeline is reproducible: one command builds icons and splashes from the game's own sprites and palette-compresses them from 25.8 MB to 5.7 MB.
- Signing is set up the right way for Play App Signing, with an upload key outside the repo, a gitignored properties file, and clear docs on backing it up and losing it.
- Pinning Capacitor 8.x to stay on Node 22, and choosing SPM over CocoaPods, keeps the toolchain small.
- `docs/mobile-release.md` is a genuinely useful runbook. The warning about never changing the scheme or hostname will save someone's saves one day.

I made no code changes besides this file. The Android SDK I installed for the build is at `~/android-sdk`, and a `vite preview` of the branch is still running in the tmux session `pr32-preview` (port 4180). The check script and the iPad screenshots are under `/tmp/pw`.
