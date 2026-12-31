# Swarm Season — main code review and mobile store readiness

**Request changes. Do not submit either build yet.** Reviewed [main at `3007a78`](https://github.com/pkennedy5421/swarm-season/commit/3007a78e02b6f2adfd3bf24dd28d9a1b52cad432) on December 31, 2026. This is a review of the integrated game and release paths, not a signed-binary validation or a guarantee of store approval.

The Android target and installed Apple SDK meet the published version minimums. The **release configuration fails**, iOS has two additional build/submission issues, and the public Terms are unfinished. The native build checked here has **accounts off**. The cloud-save findings below block enabling accounts with purchases, not guest-only play.

## 🔴 Release blockers

### 1. Both stores — the current build selects RevenueCat Test Store

`src/monetization/config.ts:43–53,112–126`, `src/monetization/native.ts:32–42`, `package.json:14–23`, `scripts/apply-monetization-config.mjs:19–34`

The read-only release check exited 1 on `useTestStore: true`. Both platform keys are placeholders, both AdMob app IDs and all four ad units are Google's samples, and testing is on. The ordinary consistency check passes because the native files match those **test** values. [RevenueCat documents a deliberate failure in release builds configured with Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store). This matters even before a purchase: the game configures the SDK at startup.

`android:bundle` runs the release check. `ios:sync` does not, and the Xcode target has no equivalent archive gate. A direct IDE release can therefore package a test build. Separately, with testing off, a valid privacy URL and **empty** platform keys, AdMob IDs and Terms URL, both validators returned no problems (`src/monetization/config.ts:264–296`).

**Before submission:** supply the real per-platform public SDK keys, products, entitlements, ad IDs and consent configuration. Reject blank, malformed and wrong-platform IDs and invalid legal URLs. Make archive and bundle jobs validate the actual packaged configuration, rebuild and sync from that configuration, and fail on test values. Keep Test Store in debug only. Verify the negative fixtures and then launch a release-mode sandbox build on each platform.

### 2. iOS — no app privacy manifest for Preferences

`src/native.ts:20–27`, `ios/App/CapApp-SPM/Package.swift:18,32`, `ios/App/App.xcodeproj/project.pbxproj:140–154`

The app mirrors saves and the age answer through Capacitor Preferences. The installed plugin uses `UserDefaults.standard` and its README requires an app manifest. No `PrivacyInfo.xcprivacy` is tracked in the iOS project or listed in the app's resource build phase. The ATT purpose string in `Info.plist` is a separate requirement.

**Before submission:** add a manifest to the App target, declare `NSPrivacyAccessedAPICategoryUserDefaults` with the reason matching actual use (`CA92.1` for app-only defaults), and verify it is in the archive. Generate Xcode's privacy report and check the embedded SDKs' own manifests and applicable signatures, including Capacitor. Do not assume a dependency's manifest covers the app.

Sources: [Apple required-reason APIs](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api), [Apple TN3183](https://developer.apple.com/documentation/technotes/tn3183-adding-required-reason-api-entries-to-your-privacy-manifest), [listed SDKs](https://developer.apple.com/support/third-party-SDK-requirements/), [Capacitor Preferences](https://capacitorjs.com/docs/apis/preferences).

### 3. iOS — the committed Swift package lockfile cannot reproduce the build

`ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved:23–28` pins `purchases-hybrid-common` to **22.2.1**. Both installed RevenueCat Capacitor packages, version 15.5.2, require exactly **22.4.0** in their `Package.swift` files.

`xcodebuild -resolvePackageDependencies -onlyUsePackageVersionsFromResolvedFile -skipPackageUpdates` exited **74**, explicitly rejecting the out-of-date lockfile. Automatic resolution may repair a developer's checkout, but the committed graph fails strict resolution. Regenerate the lockfile from `npm ci` and a fresh Capacitor sync, review the resulting pins, then repeat strict resolution and validate an archive. This is a reproducibility failure, not a claim that Apple rejects lockfiles.

### 4. Both stores — the linked Terms are unfinished; account disclosures depend on the build

`src/age.ts:10–12,93–95`, `src/main.ts:2664–2670`, `site/terms.html:25,218,269,299`, `site/privacy.html:27,346`

I fetched the actual [Terms](https://swarmseasons.com/terms) and [Privacy Policy](https://swarmseasons.com/privacy). Both were dated December 28. The live Terms still say `[GOVERNING STATE — TO BE CONFIRMED]`. The repository copies also contain unresolved developer name and mailing-address fields. Publishing those files unchanged would introduce additional placeholders. Apple [guideline 2.1](https://developer.apple.com/app-store/review/guidelines/#app-completeness) calls for final content and working URLs.

Both live pages say there are no accounts or synchronized saves. That is consistent with accounts being disabled in the native build tested here, but not with an account-enabled release. The repository policy describes optional accounts; the release instructions still advise device-only disclosures (`docs/mobile-release.md:110–115`, `docs/monetization.md:370–393`).

**Before submission:** have the owner finalize the legal details, reconcile the actual audience and data flows with the selected build, update effective dates and store questionnaires, and verify the public URLs from each app. Do not submit account-enabled builds with the present live disclosures. See [Google Play User Data](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) and [Apple privacy rules](https://developer.apple.com/app-store/review/guidelines/#privacy).

## 🔴 Additional blockers if native accounts are enabled

### 5. No production selection in the native account helper; no verified Play deletion URL

`scripts/account-native-config.mjs:9–16,28–31` supports only `dev`, and `package.json:26` explicitly chooses it. `src/account/config.ts:21–30` accepts the bundled config or hides sign-in. An earlier dev configuration can therefore be packaged by a later release build. The local native build had no bundled account config.

For accounts, explicitly select and verify production or fail the release. Keep a deliberate guest-only option. In-app deletion exists (`src/account/view.ts:210–216,397–398`, `infra/lambda/save-api/index.mjs:117–124`). The live policy does not provide an identifiable account-deletion request path outside the app. [Google Play requires both paths](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) when the app supports account creation. Provide a prominent public request link or instructions using the app name, explain retained data, test without the app installed and enter the URL in Play Console. An email route can qualify if clearly identified. Verify account and cloud deletion on both platforms, including failure recovery, against [Apple's deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/).

### 6. A pending Winter pack can lose 9,000 paid Credits

`src/account/sync.ts:177–220`, `src/account/service.ts:504–518`, `src/monetization/ledger.ts:237–243`

I quoted a Winter Pocket for **10,200** Credits, kept the Spring yard in a conflict, reloaded the merged save and delivered the transaction. It granted **1,200**; replay granted **0**. `mergePurchases()` carries completed grants but not the other yard's unresolved quotes. Without the quote, the grant uses the kept season's price.

Preserve pending checkouts by stable identity across merges and distinguish shared quotes from separate purchases of the same product. If the amount cannot be matched reliably, defer that choice until reconciliation. Test both choices, queued purchases, reload, cancellation and replay in `scripts/sim-account-sync.mjs`.

### 7. Undo can remove all six paid Starter Bundle helpers

`src/account/sync.ts:207–219` adds helpers without invalidating old Undo snapshots. The normal grant path already handles this at `src/monetization/ledger.ts:230–235`.

I bought one Bug Bomb and one Patch Kit in the kept yard, merged the other yard's Starter Bundle, and reloaded. Inventory was **4 of each**. Undoing the two ordinary purchases left **0 of each**, rather than **3 of each**. The paid transaction was already recorded; replay restored nothing. Clear or rebase the affected Undo entries when carrying paid helpers, preferably through a shared grant helper. Test reload and both conflict choices.

## 🟡 Important findings

**8. Ad reporting and child settings need verification before enabling live ads.** `src/monetization/native.ts:234–275,286–320`, `src/main.ts:2590–2603`. The app waits for an age answer, avoids ATT for under-13 players and requests G-rated, non-personalized ads for them. However, both child-directed and under-age-of-consent flags are set together on the ad SDK. [Google advises against this combination](https://developers.google.com/admob/android/targeting); child-directed treatment takes precedence. Keep the UMP request distinct from SDK targeting, use supported age settings, and test age changes after preloading. This is not evidence that personalized ads were served.

[Apple guideline 2.5.18](https://developer.apple.com/app-store/review/guidelines/#software-requirements) requires a way to report inappropriate ads. I found Privacy choices but no app-owned reporting action. Verify that **every** enabled creative/network supplies accessible reporting, targeting information and dismissal, or add the missing controls. If children are in the Play target audience, verify the exact [Families-certified SDK versions, neutral screen and ad format rules](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en). Do not infer compliance from the G rating alone.

**9. Nail Driver can spend three hits on one enemy.** `src/game.ts:1659–1666,2115,2136–2147`, `src/shedInfo.ts:302`. In a 60 Hz fixture, three aligned 100-HP bugs ended at `[67, 100, 100]` instead of `[89, 89, 89]`. The fallback neither records past targets nor continues after a lethal hit. Give piercing shots the distinct-target tracking used by Drone darts. Test surviving and lethal first targets.

**10. Old Pinch's shield timer stops at the fence.** `src/game.ts:1385–1425,1442–1448`. In a wave-20 fixture the timer stayed at 1.55 seconds while fence HP fell from 72.36 to 7.56. A shielded boss remained immune to gunfire during that interval. Advance the cycle before the fence and scarecrow branches that skip the rest of the tick. Test both starting shield states.

## Store checks still required

**Google Play**

- `android/variables.gradle:2–4` and `android/app/build.gradle:26–33` set min 24, compile/target **36**, matching the [phone/tablet target requirement](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en). The app ID matches Capacitor and iOS: `com.pkennedy.swarmseason`. Version is `1.0` (code `1`); check prior uploads before reusing it.
- Published Maven metadata links [hybrid-common 22.4.0](https://repo.maven.apache.org/maven2/com/revenuecat/purchases/purchases-hybrid-common/22.4.0/purchases-hybrid-common-22.4.0.pom) to [RevenueCat 11.11.1](https://repo.maven.apache.org/maven2/com/revenuecat/purchases/purchases/11.11.1/purchases-11.11.1.pom) to **Play Billing 9.2.1**, within the [support window](https://developer.android.com/google/play/billing/deprecation-faq). This is declared metadata, not a resolved release artifact.
- Use JDK 21 and SDK 36 to run release lint, dependency inspection and a signed AAB build. Gradle 8.14.3 rejected this machine's available Android Studio Java 25 runtime (`Unsupported class file major version 69`). Check the merged manifest for billing, advertising ID and unexpected permissions; verify signing, target, 64-bit and [16 KB compatibility](https://developer.android.com/guide/practices/page-sizes) for any packaged native libraries. Run Play's pre-launch checks, confirm testing eligibility, app access, ads, Data safety, target audience and content ratings.

**Apple App Store**

- Xcode and iOS SDK **27.3** are installed; deployment target **15.0** exceeds the [current minimums](https://developer.apple.com/support/upcoming-requirements/). `Info.plist` and the Xcode project passed `plutil`; the icon is 1024×1024 without alpha. The target supports iPhone and iPad, lists all iPad orientations, and includes an ATT purpose string. Version is `1.0` (build `1`). Verify the upload number, team, provisioning, export answers and both device families.
- Xcode also reported outdated CoreSimulator and incompatible CoreDevice components. Repair the local toolchain before device testing. Validate the signed archive, check privacy labels against the actual SDK report, and verify ATT denial leaves gameplay usable. Native social providers are currently filtered out; revisit [guideline 4.8](https://developer.apple.com/app-store/review/guidelines/#login-services) if enabling social login.

**Both:** verify first-run offline play, account access for reviewers if enabled, store listings and age ratings. Test real sandbox purchase delivery, restore on another device, cancellation, pending approval, subscription management and expiry, Pro/Remove ads, consent and ad dismissal. The code has localized plan prices, renewal text, legal links and Restore; the stores' product setup, hosted paywall and device behavior remain unverified.

## Verification scope

GitHub and local `main` matched. No recent GitHub Actions runs were returned. The review prioritized native packaging, public disclosures, accounts, purchase integrity and combat; it was not a line-by-line audit of every file. The previous main review is preserved.

- **Passed:** Node 22 TypeScript check, in-memory Vite production and native-mode builds, native ad-ID consistency, and 12 simulations: `account-sync` (69 checks), `account-service` (42 checks), `age`, `monetization`, `save`, `integration`, `settings`, `layout`, `arrange`, `sell`, `wave`, `endgame`.
- **Failed or blocked:** release configuration, strict Swift package resolution, and Gradle release dependency inspection. The two purchase cases and two combat cases above were separate targeted checks outside the passing suites.
- **Not performed:** signed builds, console submissions, physical-device or browser walkthroughs, live purchases, live ads, account operations, or deployments. No game, native project, or legal files were edited.
