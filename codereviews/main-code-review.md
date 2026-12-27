## 🔄 Request changes: [main at `a0fbf9f`](https://github.com/pkennedy5421/swarm-season/commit/a0fbf9f2d593f54db29a0dac008c41bb58c4cfc3)

I found three release blockers: **Start over can consume a paid pack without delivering it**, **the Store accepts purchases when saving is off**, and **collecting an Overnight Catch can turn a loss into a win**. The first two matter before enabling live purchases. The third affects the web game today.

I reviewed the integrated `main`, including [PR #46](https://github.com/pkennedy5421/swarm-season/pull/46) (46 files, +3,792/−1,268). Local and GitHub `main` matched. GitHub reported no checks on that PR. In a clean checkout, `npm ci`, `npm run build` and 18 simulations passed. I also ran the real button handlers in jsdom with a stubbed canvas, simulated store responses and ran focused game-state checks. I didn't make purchases, serve ads, build the native apps or rerun the full difficulty sweep.

**Status:** All 12 findings were confirmed and fixed. Save version remains 22; the new saved fields are optional and older saves load without a version change.

### 🔴 Blocking

#### 1. Start over during checkout saves the receipt but loses the Credits

`buy()` captures the current game in `holder` before awaiting checkout (`src/monetization/controller.ts:193-218`). The Store disables its own rows while busy, but the Shed footer stays active and `runAction()` only blocks an interstitial (`src/main.ts:1574-1581,2010-2014`). Start over replaces the game while keeping the **same `store` object** (`src/main.ts:2289-2297`).

I started a Pocket of Credits purchase in Autumn, held the fake response, tapped Start over and waited for the destructive confirmation to arm. After confirming, I delivered the receipt through the purchase response before any listener update:

- The Store reported **“+6,000 Credits added. Thank you!”** The discarded game went from 100,000 to 106,000.
- The active game and its saved copy both had **0 Credits**, but the active ledger included the transaction ID.
- Restore returned the same history and added **0**. The ledger had already marked the purchase as delivered (`src/monetization/ledger.ts:119-135`).

**Suggested fix:** block reset and wave starts while checkout or a rewarded ad is pending, including in the action handler. Reacquire `this.host.state()` when the response arrives, as `applyInfo()` already does, so the receipt and balance always go to the same game. Test both callback orders, then reload and replay the receipt. The active save should contain one grant and 6,000 Credits.

**Resolution: Fixed.** Start over and every action that starts a wave are disabled, and rejected by the action handlers, while a checkout, restore or rewarded ad is in progress. The purchase response now grants to the current game. `scripts/sim-monetization.mjs` covers both callback orders, reloading and replaying the receipt.

#### 2. “Saving is off” still allows checkout

With `blockSaves()` active, the Shed showed **“Saving is off in this tab”** and an enabled Pocket button. I tapped it and the fake backend completed checkout. The in-memory balance went up by 6,000 and the thank-you message appeared, but the saved balance did not change.

`storeItems()` checks readiness, price and `busy`, not save availability (`src/main.ts:1887-1923`). `writeSave()` returns `"blocked"` before writing either the local save or the native mirror (`src/save.ts:100-109`). The controller gets no persistence result from `host.changed()`. A later reconciliation might recover the purchase, but the device hasn't saved either the grant or the season quote.

**Suggested fix:** disable Credit packs and the Starter Bundle with a reason when saving is blocked or failing. Check again before opening checkout and require the pending quote to save successfully. If a write fails after payment, retry persistence and show a recovery status. Keep Restore available. Cover both blocked saves and a failed write after checkout in `sim-monetization`.

**Resolution: Fixed.** Paid purchases, including Remove ads, are disabled with an explanation when saving is blocked or failing. Checkout rechecks saving and opens only after the quote is saved. A failed write after payment is retried, and a warning remains until autosave succeeds. Restore purchases remains available. `scripts/sim-monetization.mjs` covers blocked saves, failed writes before checkout and failed writes after payment.

#### 3. Collecting a catch after a loss offers Next wave instead of Retry

The result screen infers a loss from the first words of `state.message` (`src/main.ts:1399-1419`). Collect overwrites that message with the number of Credits and returns to the saved result screen (`src/main.ts:2107-2114`). The same field is also used for Daily rewards and migration notices.

I let wave 6 end with 0 house HP, saved on the loss screen and reloaded one hour later. After Collect, the heading was **“Wave 6 done”** and the button was **“Next wave”**. Clicking it started wave 7 with 0 HP and no star for wave 6. The first tick lost wave 7. `next` advances without the repair check used by `retry` and `back` (`src/main.ts:2220-2238,2261-2268`).

**Suggested fix:** store the outcome when `settle()` runs (`src/game.ts:2384-2421`) and use it for both rendering and navigation. For old result saves, a fallen house can identify a loss. Reject advancement after a loss even if the wrong action fires. Test a loss → reload → Collect → Retry, plus returning from Daily and a Long Night loss.

**Resolution: Fixed.** `settle()` records the wave outcome, and both the result screen and navigation use it. Older saves infer the outcome from the original message, house health or missing wave star when loaded. A Next wave action after a loss no longer advances. Covered by `scripts/sim-main-review.mjs` and browser checks of Overnight Catch, Daily rewards and The Long Night.

### 🟡 Important

1. **Snap Traps reset up to dozens of times faster in a swarm.** The loop that subtracts `dt` from every trap runs inside the loop over bugs (`src/game.ts:1022,1228,1258-1261`). I set one trap's cooldown to 4 seconds and timed it at 60 Hz with walkers away from the fence. It rearmed in **4.02 s with one walker, 0.42 s with ten and 0.12 s with forty**. With no bugs reaching that line the timer doesn't advance. Move the decrement before the bug loop, once per tick per trap. Check that empty and crowded yards both take about four seconds, then rerun swarm balance checks.
   **Resolution: Fixed.** Each Snap Trap's timer now decreases once per tick, independent of the number of bugs. `scripts/sim-main-review.mjs` checks empty yards and yards with 1, 10 and 40 bugs.

2. **Play Summer can start Autumn, and a broken house can start Rematch.** Every playable non-Spring card sends the same `"campaign"` action (`src/main.ts:1674-1688,2155-2159`). `resumeCampaign()` chooses the first uncleared wave across all seasons (`src/game.ts:813-820`). With waves 1–114 cleared, I clicked **Play Summer** and got **Autumn wave 115**. With a fallen house, Spring Rematch started at wave 51 and immediately lost. `campaign` and `rematch` skip the repair guard used by `long-night`. If replay isn't supported, offer a single **Continue Autumn** action and mark Summer as cleared. Otherwise pass the selected season and bound the wave search to it. Apply the same repair check to every mode entry.
   **Resolution: Fixed.** The campaign doesn't support replaying cleared seasons, so cleared seasons are marked Cleared and only the season containing the next uncleared wave offers a Continue or Play action. The action carries the selected season. Campaign, Spring Rematch and The Long Night all require a repaired house.

3. **A cancelled checkout can change what a different pending purchase pays.** `quotePack()` stores one amount per product ID (`src/monetization/ledger.ts:95-106`). Every checkout overwrites it before the store responds (`src/monetization/controller.ts:208-216,229-239`). I left a Summer Pocket pending at 3,000 Credits, entered Autumn, then cancelled a second Pocket checkout. When only the original transaction cleared, it paid **6,000**. That breaks the quoted-price rule in `docs/monetization.md:32-37`. Keep unresolved quotes separate, or prevent a second checkout for that product until the first resolves. Test approval after a season change, cancellation and reload.
   **Resolution: Fixed.** Each unresolved purchase keeps its own quote. Cancelling removes only the cancelled checkout's quote, and a successful checkout uses the quote it saved. Covered by `scripts/sim-monetization.mjs`, including a season change, cancellation and reload.

4. **An earlier mid-wave catch can erase a later Undo on reload.** After Collect and resume, `uiReturn` remains `"resume"` even after the wave ends and the player opens the Shed. `migrateSave()` treats that stale value as proof of a mid-wave save (`src/game.ts:684-687`). I collected 72 Credits, resumed wave 6, finished it and bought a Bug Bomb. An immediate round trip took Undo from **one entry to zero** with the bomb still owned. Check the return target only on screens that actually suspend a wave, or clear it on resume. Extend `sim-catch-resume` through the next Shed purchase.
   **Resolution: Fixed.** Loading considers the return target only on screens that suspend a wave, and resuming clears the old return target. `scripts/sim-catch-resume.mjs` now continues through a Shed purchase and reload.

5. **The held gun's level card can undo another gun's upgrade.** After upgrading Salt Scatter to level 2 and equipping the level-1 Pellet Popper, the **Pellet Popper level 2** card offered Undo. I clicked it and Salt dropped to level 1. `refundButton()` compares only the generic `"gun"` item (`src/main.ts:1743-1749,1996-2002`), even though `recordPurchase()` stores the gun-specific ledger key (`src/sell.ts:333-336`). Match that key against the held gun for the card. The global Undo bar can still undo Salt by name.
   **Resolution: Fixed.** The level card offers Undo only when the last purchase upgraded the held gun. The global Undo bar still undoes the other gun's upgrade by name.

6. **Switching guns changes the damage of a shot already in flight.** I fired a Pellet at the same `shield` bug twice. It took **2.24 damage** if I kept the Pellet equipped and **8** if I switched to the Nail Driver before impact. `hitBug()` checks `GUNS[state.gunId].pierce` at impact (`src/game.ts:2135`), although `fireGun()` records the weapon on the shot (`:1483-1493`). Use the firing weapon's armor behavior, separate from the remaining pierce count, and check both switch directions.
   **Resolution: Fixed.** Shots record the firing gun's armor behavior separately from their remaining pierce count, and chain hits carry it too. Older in-flight shots use the gun already recorded for their appearance. `scripts/sim-main-review.mjs` checks both switching directions.

### 🟢 Minor

- **The Lamp's advertised pull doesn't scale.** The Shed promises stronger pull (`src/shedInfo.ts:175,482-483`). In a half-second test, the same moth ended at exactly the same coordinates with Tier I, II and III lamps. The movement uses fixed speeds (`src/game.ts:1972-1984`); only targeting priority scales (`:2855`). Either scale movement or describe the actual targeting bonus.
  **Resolution: Fixed.** The Lamp's movement pull now scales with its tier (×1, ×1.6, ×2.5), matching the Shed description. Covered by `scripts/sim-main-review.mjs`.
- **Android Back minimizes the app during a sale confirmation.** `onBack()` sends `"confirm-sell"` to `leaveApp()` (`src/main.ts:463-469`, `src/native.ts:15-17`). Route it to `sell-cancel` as Escape already does. This is from code inspection, not an Android device test.
  **Resolution: Fixed.** Android Back now cancels the sale confirmation, as Escape does. Verified in the browser by invoking the Back handler; not tested on an Android device.
- **The Autumn completion screen promises an unavailable upgrade.** `src/main.ts:168-171` says Winter opens Tier IV now, while `src/tiers.ts:12-14` caps purchases at III. Say Tier IV is coming with the Winter update. The README introduction also still describes Year Two instead of Summer, Autumn and Spring Rematch.
  **Resolution: Fixed.** The Autumn completion screen and the Winter season card say Tier IV is coming with the Winter update. The README introduction and later mode description now cover Summer, Autumn and Spring Rematch.

### 🎉 What works well

- The v14–v16 fixtures check actual receipts, one-time retirement refunds, separate Rematch stars and a second migration with no further changes. The new integration sim covers each defense across buying, evolving, moving, selling and reloading.
- The earlier fence-health issue is fixed: the first row now uses a fixed base, and selling it requires removing the rebuild first. The purchase controller also now grants through one RevenueCat history ID, avoiding the two-ID double payout.
- The 18 passing sims were `integration`, `sell`, `save`, `arrange`, `rematch`, `seasons`, `summer`, `autumn`, `tiers`, `monetization`, `catch-resume`, `meta`, `copies`, `layout`, `desktop-lane`, `shed-info`, `loss-recovery` and `zap-rules`.

I left the application code unchanged. The build, simulations and one-off reproduction scripts ran in a separate checkout under `/tmp`.
