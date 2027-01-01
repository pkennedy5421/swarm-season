## 🔄 Request changes: [main at `7fc3ed2`](https://github.com/pkennedy5421/swarm-season/commit/7fc3ed27cc4e7df92c3e9dc7480217b42b9d03c2)

I reviewed the integrated `main` branch at `7fc3ed2` (matching `origin/main` at review time), focusing on the 72 files (`+1,469 / -312`) changed since the prior review baseline at `3007a78` across PRs [#83](https://github.com/pkennedy5421/swarm-season/pull/83)–[#91](https://github.com/pkennedy5421/swarm-season/pull/91), alongside store-readiness and full-suite simulation checks.

**Correction after later `main`:** the QA numbers below were measured on `7fc3ed2`. [PR #92](https://github.com/pkennedy5421/swarm-season/pull/92) moved the held gun onto the roof, and [PR #93](https://github.com/pkennedy5421/swarm-season/pull/93) and [PR #94](https://github.com/pkennedy5421/swarm-season/pull/94) landed after that. Re-running the failing sims on current `origin/main` `e5a57ae60760633e6e6b8b953f57dc12e8f3ea44` shows the same three sims still fail, with different economy details: `casual` now finishes the campaign, and `active` ends wave 155 with `556352` Credits. The `7fc3ed2` figures (`casual` stuck at wave 8, `active` `612044` at wave 155, muzzle `y ≈ 744`) are no longer current. Store-readiness placeholders are unchanged and still block a production mobile store release.

---

### 🔴 Blocking

#### 1. `scripts/sim-economy.mjs` fails on current `main` (`active` excess Cash at wave 155)

On `7fc3ed2`, `casual` was stuck at wave 8 and `active` had `612044` Credits at wave 155. Those figures are stale.

On current `main` `e5a57ae`, `scripts/sim-economy.mjs --aims=active` fails with **`active: 556352 on hand at wave 155`**, above `TARGETS.onHand155Max = 500000`. `active` reaches wave 150 with `856,936` Credits on hand, which cannot buy the Winter Lodge at `1,000,000`, buys the Drone Controller for `500,000`, and still holds more than `500,000` at wave 155. A `--report` run of both profiles shows `casual` finishes the campaign (`204` attempts, wave 155 on hand `553,777`); the casual wave-8 stall from `7fc3ed2` is gone after the held gun moved to the roof in PR #92. The `500,000` cap is still the right check.

**Suggested fix:** Make the Winter Lodge buyable from Autumn leftover so Winter soaks those Credits, without raising the `500,000` wave-155 cap.

#### 2. `scripts/sim-winter.mjs` fails on current `main` (`the Yeti Weevil's trophy is its blueprint []`)

The trophy check still fails on `e5a57ae`. The `7fc3ed2` write-up blamed the house-front muzzle at `y ≈ 744`. PR #92 moved the held gun onto the roof, and the Pellet trophy shot still misses: springtail escorts intercept the pellets before the Yeti Weevil dies. Wave 160 is fought with the Glow Lance, which hits the aimed boss through those escorts.

**Suggested fix:** Keep the trophy assertion, and have the check use the Glow Lance the wave is actually fought with.

#### 3. `scripts/sim-difficulty.mjs` fails on current `main` (`waves 16-30: too easy, casual wins 99%`)

A mid-band rerun on `e5a57ae` still fails the unchanged ceiling: Campaign waves 16–30 casual wins are `99%` (lowest wave `83%`), above `0.96`. The roof guns from PR #90 and the held roof gun from PR #92 left this band too easy. The `96%` mid ceiling and the `78%` late ceiling should stay.

**Suggested fix:** Bring mid-campaign casual wins back under `96%` by tuning combat, such as the Farmhouse and Brick House roof-gun share, rather than raising the ceiling.

#### 4. Store-release placeholders remain open in monetization config and legal pages

- **`src/monetization/config.ts:45-52, 113-127`:** `revenueCat.useTestStore` is still `true`, `iosApiKey` and `androidApiKey` hold placeholder strings (`appl_REPLACE_WITH_REVENUECAT_IOS_KEY`, `goog_REPLACE_WITH_REVENUECAT_ANDROID_KEY`), AdMob IDs are Google's public test IDs (`ca-app-pub-3940256099942544...`), and `admob.testing` is `true`. `npm run monetization:release-check` and Gradle's `checkReleaseMonetization` (`android/app/build.gradle:4-12`) correctly reject this configuration, blocking any store submission until real keys and ad unit IDs are filled in.
- **`site/privacy.html:27, 346` and `site/terms.html:25, 218, 269, 299`:** Live legal pages still contain `[DEVELOPER LEGAL NAME — TO BE CONFIRMED]`, `[MAILING ADDRESS — TO BE CONFIRMED]`, and `[GOVERNING STATE — TO BE CONFIRMED]`. These URLs (`https://swarmseasons.com/privacy` and `https://swarmseasons.com/terms`) are linked from the in-app Store and app store listings (`docs/store-listing.md:17-19`).

---

### 🟡 Important

#### 1. `apply-monetization-config.mjs --release --packaged` validates `dist/` rather than synced Android/iOS web assets

`android/app/build.gradle:4-12` runs `node scripts/apply-monetization-config.mjs --release --packaged --check` before `bundleRelease` and `assembleRelease`. Inside `scripts/apply-monetization-config.mjs:99-126`, `packagedReleaseProblems()` scans `dist/`.

- **Risk:** If `src/monetization/config.ts` is updated and `npm run build:native` is run (updating `dist/`), running `./gradlew bundleRelease` directly without `npx cap sync android` will pass `checkReleaseMonetization` while `android/app/src/main/assets/public/` still packages stale JS/HTML bundles. Similarly, invoking bare `"node"` in `android/app/build.gradle:7` assumes Gradle's non-login shell resolves Node ≥ 22.18 (required to import `.ts` files directly).
- **Suggestion:** Have `--packaged` also inspect `android/app/src/main/assets/public/` (when present) or remind callers in the error message, and verify `cap sync` runs before native release builds as `npm run android:bundle` / `npm run ios:release-sync` already do.

#### 2. `migrateLedger` in `src/monetization/ledger.ts:146` does not sanitize `raw.quotes` values

In `src/monetization/ledger.ts:164-175`, `migrateLedger` carefully filters `raw.queuedQuotes` entries with `typeof credits === "number" && Number.isFinite(credits) && credits >= 0`. However, `raw.quotes` at `src/monetization/ledger.ts:146` is copied with `{ ...raw.quotes }` without checking that each value is a non-negative finite number.

- **Suggestion:** Sanitize `raw.quotes` with the same numeric check as `queuedQuotes` so a malformed or partially corrupted save cannot pass `NaN` or non-numeric values into `quoteList()` / `packAmount()`.

#### 3. Procedural fallback house health bar in `src/paint.ts:936-938` has stale positioning

`src/layout.ts:94-96` simplified `houseHealthY` to `Math.max(586, houseTop - 10)` to accommodate one-story late-game houses ([PR #87](https://github.com/pkennedy5421/swarm-season/pull/87)) and roof-mount guns ([PR #90](https://github.com/pkennedy5421/swarm-season/pull/90)). The procedural canvas fallback `drawPaintedHouse` in `src/paint.ts:936-938` still uses the older `tier >= 4 && !isWideYard() && fallbackBar < roofStripBottom() + 2 ? top + 4 : top - 12` formula.

- **Suggestion:** Reuse `houseHealthY(tier, top)` in `src/paint.ts:936-938` so the fallback stays aligned with the sprite house renderer in `src/main.ts`.

---

### 🟢 Minor

- **`scripts/sim-layout.mjs:262, 319`:** `mountCases` loops `tier = 2..9` and `fixedCases` loops `tier = 1..9`, while `houseGunCases` at line 290 loops `tier = 1..10` (Winter Lodge is tier 10). Since `houseBounds` and `roofMountsFor` clamp to tier 8, layout geometry is identical, but updating those two loops to `10` keeps test coverage explicit across all 10 house tiers.
- **Working tree hygiene:** `.DS_Store` is currently modified (`M .DS_Store`) and `.cursor/.DS_Store` is untracked (`?? .cursor/.DS_Store`) on the local workspace.

---

### 🎉 What works well

- **Store-readiness defense-in-depth ([PR #89](https://github.com/pkennedy5421/swarm-season/pull/89)):** `testStoreProblems()` cannot be bypassed by `ALLOW_TEST_MONETIZATION=1`, native `bundleRelease`/`assembleRelease` and Xcode release builds gate on `--release --packaged --check`, iOS includes `PrivacyInfo.xcprivacy` and pinned RevenueCat SPM versions (`5.115.1`), `mergePendingQuotes()` disambiguates concurrent pack checkouts with per-checkout `quoteIds`, Nail Driver tracks `hits: []`, and `advancePinchShield()` runs regardless of fence/scarecrow branch returns.
- **Weapon & visual updates ([PR #83](https://github.com/pkennedy5421/swarm-season/pull/83), [PR #85](https://github.com/pkennedy5421/swarm-season/pull/85), [PR #90](https://github.com/pkennedy5421/swarm-season/pull/90), [PR #91](https://github.com/pkennedy5421/swarm-season/pull/91)):** Shot lifetimes (`playerShotLife`) and sprite aging (`shot.maxLife`) reach the top of the yard cleanly, and roof-mount + house-front gun placements satisfy all 42-cell, phone, and desktop bounds checks (`sim-layout.mjs`).
- **Product rename ([PR #86](https://github.com/pkennedy5421/swarm-season/pull/86)):** User-facing strings across `index.html`, `src/`, `site/`, `docs/`, `infra/`, and native display names consistently use **Swarm Seasons** while keeping `com.pkennedy.swarmseason`, `swarm_season_pro`, `SAVE_KEY`, and stack identities intact.

---

### Verification summary

- **Typecheck & builds:**
  - `npx tsc --noEmit` — passed
  - `npm run build` — passed
  - `npm run build:native` — passed
  - `npm run --prefix infra build` — passed (`infra:synth` was not run outside the sandbox due to sandbox `tsx` IPC `EPERM`)
  - `npm run monetization:release-check` — exited `1` on dev config as expected (`revenueCat.useTestStore is true`)
- **Simulations (`scripts/sim-*.mjs`, 48 total; run under Node `v22.24.0` with `tsx` loader due to sandbox IPC `EPERM` on `npx tsx`):**
  - **45 passed:** `sim-account-service`, `sim-account-sync`, `sim-age`, `sim-arrange`, `sim-autumn`, `sim-bomb-clear`, `sim-catch-resume`, `sim-copies`, `sim-crater`, `sim-desktop-lane`, `sim-endgame`, `sim-fence-sight`, `sim-gun-power`, `sim-house-columns`, `sim-integration`, `sim-ironbacks`, `sim-lance`, `sim-late-defense`, `sim-layout`, `sim-loss-recovery`, `sim-main-review`, `sim-meta`, `sim-monetization`, `sim-night`, `sim-orchard`, `sim-quarry`, `sim-rematch`, `sim-replay`, `sim-save`, `sim-seasons`, `sim-sell`, `sim-settings`, `sim-shed-filter`, `sim-shed-info`, `sim-shed-power`, `sim-shot-range`, `sim-suggestions`, `sim-summer`, `sim-tiers`, `sim-wave`, `sim-wave2`, `sim-wave6`, `sim-wave10-zap`, `sim-wave11`, `sim-zap-rules`.
  - **3 failed on `7fc3ed2`:** `scripts/sim-economy.mjs` (`casual: stuck at wave 8`, `active: 612044 on hand at wave 155`), `scripts/sim-winter.mjs` (`the Yeti Weevil's trophy is its blueprint []`), `scripts/sim-difficulty.mjs` (`waves 16-30: too easy, casual wins 99%`).
  - **Still failing on current `main` `e5a57ae`, rechecked for this correction:** `scripts/sim-economy.mjs` (`active: 556352 on hand at wave 155`; `casual` finishes), `scripts/sim-winter.mjs` (`the Yeti Weevil's trophy is its blueprint []`), `scripts/sim-difficulty.mjs` mid band (`waves 16-30: too easy, casual wins 99%`). The full `npm run test:qa` sweep was not re-run on `e5a57ae` for this correction.
- **Not run:** live browser UI click-through, native Android/iOS device builds, and `infra:synth`.
