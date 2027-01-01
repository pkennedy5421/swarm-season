## 🔄 Request changes: [main at `7fc3ed2`](https://github.com/pkennedy5421/swarm-season/commit/7fc3ed27cc4e7df92c3e9dc7480217b42b9d03c2)

I reviewed the integrated `main` branch at `7fc3ed2` (matching `origin/main`), focusing on the 72 files (`+1,469 / -312`) changed since the prior review baseline at `3007a78` across PRs [#83](https://github.com/pkennedy5421/swarm-season/pull/83)–[#91](https://github.com/pkennedy5421/swarm-season/pull/91), alongside store-readiness and full-suite simulation checks.

I found **three failing QA simulations** (`scripts/sim-economy.mjs`, `scripts/sim-winter.mjs`, and `scripts/sim-difficulty.mjs`) on `main`, plus the **remaining store-readiness placeholders** (RevenueCat/AdMob test configuration and legal entity placeholders in `site/privacy.html` and `site/terms.html`) that intentionally block a production mobile store release.

---

### 🔴 Blocking

#### 1. `scripts/sim-economy.mjs` fails on `main` (`casual` stuck at wave 8; `active` excess Cash at wave 155)

Running `scripts/sim-economy.mjs` fails on both simulated player profiles:

1. **`casual: stuck at wave 8` (400 attempts, 393 losses):** `casual` clears waves 1–7, then loses wave 8 393 times in a row. Wave 8 introduces gun-only Ironbacks (`nibbler(iron)`), and because `longNightUnlocked(state)` requires reaching wave 20 (`src/game.ts`), the bot never grinds The Long Night and instead spends ~1,150 Credits per attempt on repairs while remaining at ~2,018 Credits on hand.
2. **`active: 612044 on hand at wave 155` (exceeds `TARGETS.onHand155Max = 500000`):** `active` reaches wave 150 with `896,668` Credits on hand, cannot afford Winter Lodge (`1,000,000` Credits) at wave 151, buys Drone Controller (`500,000`) instead, and accumulates `612,044` Credits by wave 155.

**Cause in `3007a78..7fc3ed2`:**
- [PR #91](https://github.com/pkennedy5421/swarm-season/pull/91) (`a1cc8fc`) moved the player weapon muzzle in `fireGun()` (`src/game.ts:1629-1631`) from `{ x: laneCenterX(), y: 668 }` down to `houseGunAt(state.houseTier)` (`y ≈ 742.4..747.9` in `src/layout.ts:111-114`), adding ~78 world units (~0.18s at Pellet speed `430`) to bullet travel time, which degrades accuracy for the delayed/spread `casual` aim profile (`look: 40, spread: 50`) against wave 8 Ironbacks.
- [PR #89](https://github.com/pkennedy5421/swarm-season/pull/89) (`3e5fadb`) fixed Nail Driver pierce tracking (`hits: []` in `src/game.ts:1667`), and [PR #83](https://github.com/pkennedy5421/swarm-season/pull/83) (`0e6587e`, `9544a14`) restricted Glow Lance to `LANCE_AIM_REACH = 70` (`src/game.ts:1706-1710`), shifting `active` pacing (3 losses, slightly lower net Credits entering Winter).

**Suggested fix:** Decide whether early-wave Pellet / Ironback pacing or the `casual` simulation profile needs tuning after the `houseGunAt` muzzle change, and rebalance Winter Lodge / Autumn economy or `sim-economy.mjs` shopping/targets so `npm run test:qa` passes cleanly.

#### 2. `scripts/sim-winter.mjs` fails on `main` (`the Yeti Weevil's trophy is its blueprint []`)

`scripts/sim-winter.mjs:126-144` spawns `yetiWeevil` on wave 160, sets `yeti.hp = 1`, and aims a tier-1 / level-1 Pellet Popper directly at `(yeti.x, yeti.y)` (`x ≈ 195, y ≈ 36`):

- With the muzzle moved down to `houseGunAt(1).y ≈ 744.4` (`src/game.ts:1629`), Pellet shots take ~1.65s instead of ~1.47s to reach `y = 36`.
- During that extra ~0.18s window, `springtail`s spawned right after `yetiWeevil` cross into `x ≈ 195` at `y ≈ 164..203`, intercepting every subsequent Pellet until they destroy the tier-1 house at `t = 13.0s` (`houseHp = 0`, `trophies = []`).

**Suggested fix:** Either update `scripts/sim-winter.mjs:126-144` to isolate the Yeti Weevil kill test (e.g., clear/omit escort springtails or use an unblocked weapon/position), or verify whether the 76px lower muzzle origin should keep a slightly faster projectile speed / closer mount offset.

#### 3. `scripts/sim-difficulty.mjs` fails on `main` (`waves 16-30: too easy, casual wins 99%`)

Running the full `scripts/sim-difficulty.mjs` sweep fails on `scripts/sim-difficulty.mjs:289` (`if (s.mid && s.mid.casual > 0.96)`): across Campaign waves 16–30, the `casual` profile wins `99%` of trials (lowest wave `83%`), above the `96%` ceiling. All other campaign, rematch, weekly, and Long Night difficulty bands passed.

**Suggested fix:** Tune mid-Spring wave pacing (waves 16–30) or verify whether `sim-difficulty.mjs:289`'s ceiling needs adjustment alongside the `sim-economy.mjs` early-wave fixes.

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
  - **3 failed:** `scripts/sim-economy.mjs` (`casual: stuck at wave 8`, `active: 612044 on hand at wave 155`), `scripts/sim-winter.mjs` (`the Yeti Weevil's trophy is its blueprint []`), `scripts/sim-difficulty.mjs` (`waves 16-30: too easy, casual wins 99%`).
- **Not run:** live browser UI click-through, native Android/iOS device builds, and `infra:synth`.
