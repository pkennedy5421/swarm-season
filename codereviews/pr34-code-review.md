## 🔄 Request changes: [PR #34](https://github.com/pkennedy5421/swarm-season/pull/34)

The structure is good: the plugins are isolated from the web build, consent runs before any ad request, Remove ads is honored everywhere, and pending or unfinished purchases are designed to self-heal. But two bugs must be fixed before this ships, and a few more items should be fixed before the first store submission:

- **Every Credit pack is granted twice on a real device.** RevenueCat reports the same purchase under two different IDs, and the game grants once for each.
- **An interstitial started from the Shed doesn't block the Shed.** The player can start the wave under the ad, and when the ad closes the wave restarts. I reproduced this in the browser.
- On Android, Remove ads can't be restored after a reinstall unless the product is marked Non-consumable in RevenueCat. The docs don't say to do that.
- Purchase reconciliation trusts the device clock, so a phone that was set ahead at first launch can lose a pending purchase for good.
- Nothing stops a release build from shipping placeholder keys and Google's test ads, and the Store never retries after an offline launch.

I reviewed head `921d7de` (three commits on current `main` `a93c0c7`, rebased by the owner, with `SAVE_VERSION` 15). It changes 24 files (+1665/−20). No CI checks are reported. On the branch I ran:

- `npm ci`, `npx tsc --noEmit`, and `npm run build`. All passed.
- `npx tsx scripts/sim-monetization.mjs` and every other `scripts/sim-*.mjs`. All passed, except `sim-difficulty`, which is a long balance sim that hit my 5-minute cutoff and isn't touched by this PR.
- `npx cap sync`, which found all 5 plugins and left the tree clean, and `./gradlew assembleDebug` with Android SDK 36 and JDK 21. It built a 30.8 MB APK. I checked the merged manifest with `aapt2`.
- I checked the built `dist/` for web isolation.
- I ran a one-off `tsx` script that feeds `Monetization` the ID shapes RevenueCat really returns.
- I drove the dev build (`?store-demo`) in headless Chromium with the fake interstitial delayed by 3 s. The delay was a local edit that isn't committed.
- I read the plugin sources: `@capacitor-community/admob` 8.5.1, and `@revenuecat/purchases-capacitor` 15.5.1, which uses `purchases-hybrid-common` 22.2.1, `purchases-android` 11.10.1 and `purchases-ios` 5.114.0.

I couldn't build or run iOS, because that needs a Mac, and I couldn't make real store purchases.

### 🔴 Blocking

1. **Each Credit pack adds its Credits twice.** `buy()` grants the purchase result's transaction and then reconciles the purchase's `customerInfo` (`src/monetization/controller.ts:148-151`). Both go through `grantTransaction`, which dedupes by `transactionIdentifier` (`src/monetization/ledger.ts:66-75`). On real devices those are two *different* IDs for the same purchase:

   | Where | Android | iOS |
   |---|---|---|
   | `purchaseStoreProduct().transaction.transactionIdentifier` | Google `orderId` (`StoreTransactionMapper.kt`: `orderId`) | StoreKit transaction ID (`StoreTransaction+HybridAdditions.swift`) |
   | `customerInfo.nonSubscriptionTransactions[].transactionIdentifier` | RevenueCat's own ID (`purchases-android` `Transaction.kt:77`: `jsonObject.getString("id")`) | RevenueCat's own ID (`NonSubscriptionTransaction.swift`; the store ID is a separate `storeTransactionIdentifier` that the hybrid mapper doesn't expose) |

   The `customerInfo` returned by the purchase already contains the new transaction, so `direct` and `later` both add the pack. The update listener (`applyInfo`) can't save it either, because it also uses the RevenueCat ID. I fed `Monetization` one purchase with those ID shapes (`GPA.3301-…` in the result and `o1_aBcDeFgHiJ` in `customerInfo`). It added **5,000 Credits for the 2,500 pack**, showed "+5,000 Credits added. Thank you!", and recorded both IDs in `grantedTx`. The sim doesn't catch this, because `FakeStore.purchase` returns the very same object in both places (`scripts/sim-monetization.mjs:55-61`).

   **Suggested fix:** grant consumables from `CustomerInfo` only, keyed by RevenueCat's transaction ID, which is stable across the listener, launches and Restore:

   ```ts
   const result = await this.store.purchase(productId);
   const added = reconcile(holder, result.customerInfo).granted;
   ```

   Drop `grantTransaction(holder, result.transaction)` from `buy()`, or keep `result.transaction` only to log it. Make `FakeStore.purchase` return a store-style ID in `transaction` and a different `rc-…` ID in `customerInfo`, so the sim covers this. Update `docs/monetization.md:41` ("from the purchase's store transaction ID") to say RevenueCat transaction ID. Once reconcile is the only grant path, its clock cutoff matters more; see Important item 4.

2. **An interstitial before a Shed-started wave re-enables the Shed, so the wave starts under the ad and then restarts.** `runAction` disables the overlay buttons and sets `adBeforeWave` (`src/main.ts:1734-1746`). But `shop.beforeWave()` calls `host.changed()` synchronously (`controller.ts:254-255`), and `shopHost.changed` re-renders the overlay whenever `phase === "shed"` (`main.ts:147-150`). That rebuilds every Shed button enabled. The same happens for any RevenueCat listener update or price load while the ad is up. With the fake interstitial delayed 3 s, starting at wave 8 in the Shed:

   | Time | Phase | Wave clock |
   |---|---|---|
   | First tap on "Retry wave" (ad starts) | shed | 0.2 |
   | +300 ms | shed, **button enabled again** | 0.2 |
   | Second tap | **play (wave running while the ad "shows")** | 0 → 1.7 |
   | Ad closes, `.finally(() => onAction("back"))` runs | play | **reset to 0** (wave restarted) |

   On a device, the native ad covers the screen once it's shown. But while it *loads* (no preload after a relaunch, or a slow fill), the Shed is live. That includes the Store buttons, so a purchase sheet and an ad can open together. The queued `onAction(act)` then runs whatever the game state is by then. "Stuck at most 120 s" doesn't hold either: `INTERSTITIAL_TIMEOUT_MS` (`native.ts:78`) covers only the show step, and `prepareInterstitial` (`native.ts:138`) has no timeout. While it hangs, Back is swallowed (`main.ts:403`).

   **Suggested fix:**
   - At the top of `runAction` (and of the `iap:`/`ad-` branches), ignore actions while `adBeforeWave` is set.
   - Have `renderUi()` (or `storeRow`/`shedHtml`) render every button disabled while `adBeforeWave` is set, or skip `renderUi` from `shopHost.changed` during the ad.
   - In the `finally`, run `onAction(act)` only if the phase is still the one the tap came from.
   - Race the whole `beforeWave()` against a single timeout, about 10 s to load and then the existing show timeout.
   - Add a sim case that drives `runAction("back")` from the Shed with a slow `showInterstitial`.

   Recording: `media/pr34-review/interstitial-double-start.webm` in the Project store.

### 🟡 Important (fix before the first store submission)

3. **Remove ads won't restore on Android after a reinstall unless it's set to Non-consumable in RevenueCat.** RevenueCat consumes every Google Play one-time product that isn't marked Non-consumable in its dashboard. `purchases-android` 11.x uses Play Billing 8, which can't query consumed purchases. The app uses anonymous RevenueCat IDs, so a reinstall or a new phone gets a new user. Restore then can't find a consumed Remove ads, and the player loses a $2.99 purchase for good. RevenueCat's 8→9 migration guide calls out this exact case: no login system, anonymous IDs. The docs say the opposite of what's needed: "Play doesn't mark consumable vs one-time; RevenueCat consumes the Credit packs" (`docs/monetization.md:108-109`). Step 3.3/3.4 (`:122-124`) never mention product type.

   **Suggested fix:** in RevenueCat > Product catalog, set `swarm_remove_ads` to **Non-consumable** and the three packs to **Consumable**, on both apps, *before* the first test purchase. Fix the Play step's wording, and add "uninstall, reinstall, Restore on Android" to the "Before release" checklist (`:181-185`).

4. **The reconcile cutoff trusts the device clock, so pending and unfinished purchases can be lost.** `since` is `Date.now()` when the ledger is created (`ledger.ts:37-39,58`; for upgraded saves, at migration time via `game.ts:503`). Reconcile skips any transaction older than `since − 1 h` (`ledger.ts:92-96`). `purchaseDate` comes from the store's server clock. If the phone's clock was more than an hour ahead when the ledger was made (players do this for timer games), every purchase that relies on reconcile is silently dropped. That covers Ask to Buy and slow-card pending purchases, the app closed mid-purchase, and *every* purchase once item 1 is fixed. Meanwhile the player was told "Your Credits arrive as soon as it clears." A clock set far *behind* does the opposite and lets a transferred purchase history re-grant.

   **Suggested fix:** anchor the cutoff on RevenueCat's server time, not the device. Add `firstSeen` to `CustomerInfoLike`, and on the first successful `CustomerInfo` set `store.since = Date.parse(info.firstSeen)` if it's earlier than the stored value (or record it as a separate `rcSince`). The anonymous RevenueCat user is per install, so `firstSeen` is the install's start by the server's clock. Add a sim case with a skewed clock.

5. **Nothing stops a release from shipping placeholders or test ads, and players would see a raw error.** At runtime, missing keys fail safe. `sdk()` throws `unavailable` for `REPLACE` keys (`native.ts:17`), nothing is granted, and the packs show "Unavailable". But the player also sees `Store unavailable: store keys aren't set up yet` (`controller.ts:105`), which is developer text. `android:bundle` happily builds with Google's test app and unit IDs and `testing: true` (`config.ts:17-18,32-46`). That gives a live app with test ads and no revenue, and nothing warns about it.

   **Suggested fix:** add a `--release` mode to `scripts/apply-monetization-config.mjs` that exits 1 when any RevenueCat key contains `REPLACE`, any AdMob ID starts with `ca-app-pub-3940256099942544`, or `admob.testing` is true. Run it from `android:bundle`, and list it in the iOS archive steps. Show players a neutral "The store isn't available right now." and keep the detail in `console.warn`.

6. **After an offline launch the Store stays "Unavailable" until the app restarts.** If `getCustomerInfo` or `getProducts` fails in `start()` (`controller.ts:96-108`), `storeState` stays `"error"` for the session, and nothing calls `start()` or `loadPrices()` again. A player who opened the game on a plane can't buy anything later that day without force-quitting. **Suggested fix:** when the Store tab opens (and on `App` resume) with `storeState === "error"`, retry `start()` once, guarded against overlapping calls. `addCustomerInfoUpdateListener` should be registered only on the first success.

### 🟢 Minor

- **The rewarded cap resets when the clock moves.** If a player sets the clock a day ahead, `adDay` becomes tomorrow, and they get 5 more ads. When they set it back, `adDay !== dayKey(now)`, so `rewardedLeft` returns 5 again (`ledger.ts:107-123`). They can repeat this as often as they like. The reverse affects interstitials: a `lastInterstitialAt` in the future makes `now − last` negative, which suppresses interstitials until real time catches up (`ledger.ts:144`). **Fix:** treat `dayKey(now) < adDay` as still capped (string compare works for `YYYY-MM-DD`), and clamp `lastInterstitialAt` to `now` when it's in the future.
- **Rewarded ads use the launch consent after Privacy choices.** `privacyChoices()` updates `this.consent`, but `prepareAds()` keeps returning the old `consentTask` (`controller.ts:121-138,223-235`), and `watchRewarded` uses that. **Fix:** `this.consentTask = Promise.resolve(this.consent)` after the form closes.
- **Interstitials also play before buttons that don't start a wave.** `retry`/`back` with `houseHp <= 0` ("Repair first") only opens Repairs (`main.ts:1927`), and "Done" at wave 50/100 only shows the win screen (`main.ts:1904-1925`). But `runAction` treats both as wave starts. An ad right after the house falls feels punitive. **Fix:** check those two conditions in `runAction` before calling `beforeWave`.
- **The App Tracking Transparency prompt shows even when UMP says ads can't be requested** (`native.ts:104-107`). This is harmless, but it asks for tracking the app won't use. Consider asking only when `consent.canRequestAds`.
- **Ad content rating isn't capped.** `AdMob.initialize` (`native.ts:93`) doesn't set `maxAdContentRating`. For a 13+ cartoon game, `MaxAdContentRating.ParentalGuidance` (or `Teen`) keeps mature ads out and matches the IARC answers. The cartoon art also makes Play's "appeals to children" review more likely, so keep the listing and screenshots clearly not aimed at children, as the docs already advise at `:175`.
- **A preloaded interstitial never expires.** `interstitialLoaded` (`native.ts:83,131-139`) stays true across app restarts within a session and past AdMob's 1-hour ad expiry. A stale ad fails to show and is skipped, so this is harmless, but it wastes the slot. Reset the flag after about 55 minutes.
- **"Start a new save" after an unreadable save starts a fresh ledger.** The backup's `grantedTx` and `since` aren't carried over (`replace-confirm`), so packs bought in the last hour can be granted again. This is rare and low value. It can be fixed by carrying `store` over, as Start over does.
- **Start over deletes bought Credits.** The confirm dialog says so (`main.ts:1364`), and the choice is the player's, so it should pass review. Apple's 3.1.1 wording ("credits … may not expire") is the one place a reviewer could object.
- **Doc and tooling nits.**
  - `docs/monetization.md:152` says `docs/mobile-release.md` still has "no ads or analytics", but this PR already rewrote that text.
  - `npm run monetization:apply` runs `node` on a script that imports a `.ts` file. That needs Node 22.18 or later, where type stripping is on by default. Older Node 22 versions fail inside `cap:sync`. Add `"engines": { "node": ">=22.18" }` or run it with `tsx`.
  - The debug APK grew from 16.2 MB to 30.8 MB, partly because `purchases-capacitor` always bundles the Amazon IAP SDK. This is worth a glance at release AAB size, but needs no action.
  - The SKAdNetwork list only has Google's ID. The docs already flag this (`:146-148`).

### ✅ Checked and fine

- **Web build isolation.** `dist/index.html` loads only the main bundle. The `native-*.js` chunk, and the RevenueCat and AdMob ESM chunks behind it, are reached only through `import("./native")` after `Capacitor.getPlatform()` returns `ios` or `android` (`src/monetization/index.ts:8-11`). The `?store-demo` code is dead-code-eliminated from production, and no `demo` string appears in `dist/`. The Store tab is hidden on the web, and a saved `shedTab: "store"` falls back to Offense (`main.ts`, `shedHtml`).
- **Consent before ads.** `prepare()` runs `requestConsentInfo`, then `showConsentForm` when required, then ATT on iOS, then `initialize` only if `canRequestAds` (`native.ts:98-111`). That matches the plugin README's order. No ad is loaded before that: rewarded awaits `prepareAds()`, and interstitials require `consent.canRequestAds`. Players who own Remove ads aren't prompted at launch. "Privacy choices" appears only when UMP says it's required.
- **Remove ads is honored.** `interstitialDue` checks `adsRemoved` first, the flag is cached in the save for offline launches, and buying it stops interstitials at once. Rewarded ads stay optional, which is what the store listing will say.
- **Never during a wave** (apart from Blocking item 2). `interstitialDue` rejects `play` and `resume`. `waveFinished()` runs once per wave end, inside the block that runs on the transition out of `play` (`main.ts:258-263`). The caps are wave 6, then every 4 waves, with a 4-minute gap.
- **Purchase outcomes.** Cancelled, pending, already-owned (which falls back to Restore), network, not-allowed and unavailable are mapped from RevenueCat's codes (`native.ts:65-76`). Each shows a clear note and leaves no Credits. A double tap is ignored through `busy`. With item 1 fixed, the "app closed after paying" and "pending clears later" paths are correct: RevenueCat consumes or finishes only after posting to its backend, and the transaction then appears in `CustomerInfo` at the next launch or listener update.
- **Rewarded reward detection.** The plugin resolves `showRewardVideoAd` only on `onUserEarnedReward`, and rejects with `REWARDED_AD_CANCELLED` on early dismissal, on both platforms. So `native.ts:119-129` grants only earned rewards.
- **Save migration v13/v14 → v15.** `migrateLedger` fills defaults and filters `grantedTx`. Start over keeps `hudOpen` and `store` (`main.ts:1961-1964`). `sim-save` and `sim-monetization` cover v13 and v14 saves. The native Preferences mirror stores the whole save, so the ledger is mirrored too. If an iOS `localStorage` loss rolls the save back to an older mirror, reconcile re-grants the missing pack (once item 4 anchors the cutoff correctly).
- **Native config.** The Android manifest has the `APPLICATION_ID` meta-data. The merged manifest adds `BILLING`, `AD_ID` and the AdServices permissions, with no foreground-service types that would need a Play declaration. `Info.plist` has `GADApplicationIdentifier`, a reasonable `NSUserTrackingUsageDescription`, and `SKAdNetworkItems`. `monetization:apply --check` passes, and the native scripts run it before every sync or build.
- **Android Back.** On the Store tab, Back goes to Offense. While a purchase sheet or an ad is open, it's ignored, and the native UI handles its own Back (`main.ts:403,413`).
- **Store policy basics.** Restore purchases is visible (Apple 3.1.1). Prices come localized from the store. Rewarded ads are opt-in with the reward stated up front and a daily cap. No gameplay is gated behind ads. The docs' privacy-label and Data safety lists match Google's AdMob guidance. The 13+ target audience avoids the Families ad-SDK rules.

### 🎉 What works well

- The split into `config`, a pure `ledger`, a testable `controller`, and thin `native`/`demo` backends makes the money logic checkable in Node. The sim covers far more than most IAP integrations get.
- Keeping the ledger in the save, outside Start over, and reconciling from RevenueCat history is the right design for a game with no accounts. Only the ID key (item 1) and the clock anchor (item 4) need changing.
- Ads only at wave breaks, a gentle cadence, no consent prompts for paying players, and an honest "Ad closed early, so no Credits" note are all player-friendly choices.
- `docs/monetization.md` is a thorough setup runbook. The agreements, banking, keys, consent messages and app-ads.txt steps are all there, and they're in the right order.

I made no code changes besides this file. The Android SDK I installed is at `~/android-sdk`, and a Vite dev server for the PR head is still running in the tmux session `pr34-dev` (port 4173, open `/?store-demo`) from a scratch worktree at `/tmp/pr34`. The Playwright script is `/tmp/pw/interstitial-double.mjs`.

## Status

Addressed on the branch after `7a23c63`. Tests for each fix are in `scripts/sim-monetization.mjs`, whose fake store now gives one purchase two different ID shapes, like the real SDK: the purchase result has `GPA.3301-…`, and `CustomerInfo` has `rc_…`.

**Blocking**

1. ✅ **Fixed.** Credit packs are granted only through `reconcile(customerInfo)`, keyed by RevenueCat's transaction ID. `buy()` no longer grants `result.transaction`. The "+N Credits added" note counts `boughtCredits` across the purchase call, so it stays right when the update listener grants first. The docs now say "RevenueCat transaction ID".
2. ✅ **Fixed.** `Monetization.gateWaveStart()` owns the `adBeforeWave` flag. While it is set:
   - `runAction` ignores every tap.
   - `renderUi` renders every overlay button disabled.
   - `shopHost.changed` skips re-rendering.
   - Back is ignored, as before.

   After the ad, the wave starts only if the phase, the wave and the notice are unchanged. `beforeWave()` races the ad against one 135 s limit, and each ad load (interstitial and rewarded) has its own 10 s timeout. In the browser demo, with a 2.5 s fake interstitial started from the Shed, every button is disabled, a second tap does nothing, and the wave starts once. Recording: `media/monetization/phone-interstitial-gate.webm`.

**Important**

3. ✅ **Fixed (docs).** RevenueCat step 3.3 now says to set the Credit packs to Consumable and `swarm_remove_ads` to Non-consumable before the first test purchase, and explains why. The Play step's wording is fixed, and "uninstall, reinstall, Restore on Android" is on the release checklist.
4. ✅ **Fixed.** `CustomerInfoLike.firstSeen` sets `store.since` (server clock) the first time RevenueCat answers. The new `sinceFromServer` field defaults to false, so no save-version bump is needed. Sim cases cover a device clock 5 h ahead (a pending purchase still arrives) and a clock 30 days behind (older history is still excluded).
5. ✅ **Fixed.**
   - `scripts/apply-monetization-config.mjs --release` (`npm run monetization:release-check`) exits 1 for placeholder RevenueCat keys, Google test app or unit IDs, or `admob.testing`. `ALLOW_TEST_MONETIZATION=1` overrides it for a test-track build.
   - `android:bundle` runs the check, and the iOS archive steps list it.
   - Players see "The store isn't available right now. Try again later." or "Something went wrong with the store. Try again later." The detail goes to `console.warn`.
6. ✅ **Fixed.** `retryStore()` runs again after a failed start when the Store tab opens or the app becomes visible. Overlapping calls share one attempt, and the RevenueCat update listener is registered only once.

**Minor**

- ✅ **Rewarded cap and clock.** If `dayKey(now) < adDay`, the cap stays at 0. A `lastInterstitialAt` in the future is clamped to now in `noteWaveFinished`.
- ✅ **Privacy choices.** `consentTask` is replaced with the new consent.
- ✅ **No interstitial before non-wave buttons.** `startsWave()` skips "Repair first" (house at 0 HP) and "Done" (wave 50 or 100 cleared).
- ✅ **ATT.** The prompt now appears only when UMP says ads can be requested.
- ✅ **Ad content rating.** `maxAdContentRating: ParentalGuidance` is set.
- ✅ **Preload expiry.** A preloaded interstitial expires after 55 minutes.
- ✅ **"Start a new save" after an unreadable save.** It carries the ledger over from the backup.
- ✅ **Doc and tooling nits.** The stale "no ads or analytics" line is removed, and `engines.node >=22.18` is added.
- ⏭️ **Skipped: Start over deletes bought Credits.** This is the player's choice, and the confirm dialog says so. Keeping pack Credits through a reset would undo the reset, so I left it as designed.
- ⏭️ **Skipped: APK size.** The review said no action is needed.
- ⏭️ **Skipped: full SKAdNetwork list.** It must come from Google's current list when Peter sets up AdMob, and it's already a step in the setup docs. I didn't want to commit a copy that may be stale.

**Checks:**

- `tsc --noEmit` and `npm run build` pass, and `sim-monetization` passes.
- 20 of the other 21 sims pass; `sim-difficulty` is still running (see the PR comment for its result).
- Screenshots: `media/monetization/*-5-store-offline.png`, `*-6-store-retried.png` and `*-7-ad-before-wave-locked.png`, on the `cursor/screenshots-monetization-dda8` branch at `f3f7610`.
