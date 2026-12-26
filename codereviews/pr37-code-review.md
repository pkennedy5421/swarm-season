## 🛠️ Request changes: [PR #37](https://github.com/pkennedy5421/swarm-season/pull/37)

Undo and Sell are well built. The undo snapshot is exact, the paid ledger stays consistent, and no buy, sell or undo sequence I could find creates Credits. Two things should be fixed before merge, and one before the rebase:

- **Selling the first fence and buying it back multiplies its HP.** After any rebuild, each sell-and-rebuy costs 360 Credits and multiplies the fence by the material factor: Plank goes 437 → 830 → 1577 → 2996 → 5692, and one Glowglass loop goes 828 → 2981. This is a real gameplay exploit, and I reproduced it through the UI on phone and desktop.
- **Migrated saves can sell old items for more than they paid.** Shed prices went up 50% on Dec 22 and doubled on Dec 24. The migration fills the ledger at today's list price, so anything bought before the doubling sells for 120% of what was paid (180% if bought before Dec 22). The confirm also tells those players "60% of the 1650 paid" when they paid 825.
- **The rebase must bump `SAVE_VERSION` by hand.** `main` (PR #33) and this PR both changed 13 → 14, so git merges `src/data.ts` with **no conflict** and leaves both at 14. It needs to go to **15** if this lands before PR #34, or **16** after it (PR #34 is at 15).

The PR is one commit (`b7afe52`) on `7721008`, which is now behind `main` (PRs #32 and #33 merged). It changes 7 files (+874/−6). The core is a new `src/sell.ts` with no DOM; the rest is hooks in `buy()`, `startWave()`, `phaseAfterLoad()` and `migrateSave()`, plus the UI in `main.ts` and `style.css`. On the branch I ran:

- `npx tsc --noEmit`, `npm run build`, `scripts/sim-sell.mjs`, and `sim-late-defense` (slow, passes). All passed.
- A test merge with current `main` (`a93c0c7`): one conflict in `src/main.ts` (details in the rebase section). With it resolved, `tsc`, `build`, `sim-sell` and every other sim except `sim-difficulty` passed; I skipped that one, as asked. `sim-late-defense` only hit my 300 s cap there; it passed on the branch.
- A throwaway probe script (not committed): the fence loop, migration refunds against historical prices, save size with a full undo list, and a fuzzer. The fuzzer ran 200 runs × 300 random buy/sell/undo/arrange steps and checked that Credits never rise, the ledger matches what is owned, there are no stray layout keys, and no two copies share a spot.
- Playwright in Chrome on a 390×844 touch phone and at 1440×900 desktop: buy, Undo from the bar, Shed-card Sell with the confirm, rebuying the fence, and Sell in Arrange yard. Videos are in the project store at `media/pr37-review/phone-sell-undo-fence-loop.webm` and `desktop-sell-undo-fence-loop.webm`.

### 🔴 Blocking

1. **Fence HP compounds when you sell the first fence and buy it back.** `buyItem("fence")` (`src/game.ts:2241-2245`) sets `fenceHp = fenceMaxFor(state.fenceMaterial, state.fenceMax)`. Before this PR that was safe, because rebuilds need `fenceOwned`, so the material was always `picket` when the fence was first bought. Now `sellItem("fence")` (`src/sell.ts:~373-374`) clears `fenceOwned` and zeroes `fenceHp`, but it leaves `fenceMaterial` and the already-scaled `fenceMax`. Buying the fence again applies the material multiplier on top of the scaled value:

   | Loop (Plank) | `fenceMax` | Credits spent |
   |---|---|---|
   | 0 | 437 | 0 |
   | 1 | 830 | 360 |
   | 2 | 1577 | 720 |
   | 3 | 2996 | 1080 |
   | 4 | 5692 | 1440 |

   On Glowglass one loop takes the fence from 828 to 2981. Repair cost is a share of max HP, so the bigger fence costs no more to mend, and it stays inflated until the next rebuild calls `rescaleFences`. The only gate is selling Spikes, Tall Netting and Deep Footing first, which costs 40% once. The same sale also leaves the rebuild owned and sellable with no fence (`sellQuote("plank")` returns `ok`), so the yard ends up in a state the Shed can't otherwise reach. The fuzzer hit that state 6 times.

   **Suggested fix:** both of these:
   - In `buyItem`, use the base: `state.fenceMax = fenceMaxFor(state.fenceMaterial, 230); state.fenceHp = state.fenceMax;`. That matches `rescaleFences`, `fence2` (320) and `fence3` (360). Better still, pull the 230/320/360 bases into named constants.
   - In `sellQuote`, block the first fence while a rebuild is owned, the same way the add-ons are blocked. For example: `if (item === "fence" && state.fenceMaterial !== "picket") return blocked(label, \`Sell ${ITEM_NAMES[state.fenceMaterial]} first\`)`. The rebuild ladder then unwinds in the same order it was bought. Because the reason contains "first", the card's Sell button already stays tappable, so phones can show the reason.
   - Add a `sim-sell` case: fence + plank, sell plank, sell fence, rebuy fence, then expect `fenceMax === 230`. Also assert the fence can't be sold while a rebuild is owned.

2. **The migration prices old purchases at today's list, which is up to 3× what players paid.** `reconcileLedger` (`src/sell.ts:142-150`) fills any unit the ledger doesn't cover with `listPrice` (`:131`), which is today's `PRICES`, `copyPrice` and `GUNS[gun].price`. Prices have gone up twice: `175ea1e` (+50%, Dec 22) and `155a27a` (×2, v11, Dec 24). So a save from before those changes owns items it paid ½ or ⅓ of list for. I migrated a typical mid-campaign yard as a v13 save (fence, fence2, plank, stone, 4 Nail Posts, a Zap Pole, a Sprinkler, Salt, Nail Driver, gun level 6, Glue, Snap, Pop Pots, Thumper) and sold everything:

   | Bought at | Paid | Refunded | Net |
   |---|---|---|---|
   | Today's prices | 48,650 | 29,189 | −19,461 |
   | Before Dec 24 (½) | 24,325 | 29,189 | **+4,864** |
   | Before Dec 22 (⅓) | 16,217 | 29,189 | **+12,972** |

   It only works once, since rebuying costs today's price, so it isn't an endless loop. But it is free Credits for early players, and the confirm states something false ("60% of the 1650 paid"). Separately, `reconcileLedger` backfills at list price **every time it runs** (from `buy`, `sellQuote` and `migrateSave`), not just during the migration. So any future way of getting an item without buying it would become sellable for 60% of list. That includes rewards, debug saves, a gift in PR #34's store, or a bug.

   **Suggested fix:**
   - Backfill legacy units at **half** of list (`Math.round(listPrice / 2)`). The refund is then 30% of list, which is below the lowest price anyone ever paid (⅓ of list), so no migrated save profits. Players who bought recently get somewhat less back, which is the safe direction.
   - Do the backfill only in `migrateSave`, for saves that had no `paid`. At runtime, treat a missing entry as 0 paid, so the item can't be sold, or log it. Then later grant paths can't turn into Credits.
   - Optionally, flag backfilled units, and word their confirm as "worth" instead of "paid".
   - Add a `sim-sell` case: a migrated yard's total refund is at most ⅓ of today's list value.

### 🟡 Important (rebase)

3. **`SAVE_VERSION` merges silently, plus one conflict in `main.ts`.** Here is what the rebase onto current `main` needs:
   - **`src/data.ts:5`:** set `SAVE_VERSION` to **15** if this merges before PR #34, or **16** after it. Git won't flag it, because both sides made the same 13 → 14 change. `main`'s v14 already means "the HUD choice is in the save" (`hudOpen`, which `sim-save` checks). Players on `main` already have v14 saves, so this PR's save must be at least 15, or an older build would load it without complaint. And if PR #34 merges first, `data.ts` will conflict 15-vs-14 anyway.
   - **`src/main.ts`** (the only textual conflict): keep `let pendingSell …`. Drop the branch's `// The wave HUD starts collapsed…` and `let hudOpen = loadHudOpen();` lines, because `main` moved `hudOpen` into `state` and removed `loadHudOpen`. Keep `main`'s `OLD_HUD_PREF_KEY` cleanup `try` block. I resolved it like that, and `tsc` and `build` pass.
   - **`scripts/sim-sell.mjs:240,273,300-303`:** update `SAVE_VERSION === 14` / "saves are v14" to the new number. Make the "sibling" case use a real `main` v14 save (with `hudOpen` and no `paid`) and check that it migrates. Also update the `// Before v14 …` comment at `src/game.ts:564`.
   - The migration checks whether fields exist, not the version number (`game.ts:565-567`). So whatever the merge order, a `main` v14 or PR #34 v15 save without `paid` still gets a ledger. That design is right. Just keep finding 2's backfill price in mind.
   - **PR #34:** it only grants Credits (packs and rewarded ads), not items, so it adds no free item that could be sold. Its new `store` field isn't changed by `buy()`, so undo never touches it. Adding `store` and `hudOpen` to `NOT_UNDONE` (`sell.ts:157`) would still be cheap insurance (see minor items).

### 🟢 Minor / nice to have

- **The undo list survives app updates and isn't validated.** `migrateSave` keeps `raw.undo` from any version (`game.ts:566`). An entry records raw field values from the build that wrote it, so after an update that renames or reshapes a field, Undo would write back the old shape. A malformed entry also throws in `undoPurchase`: `record[change.key]` can be undefined at `sell.ts:243`. **Suggested fix:** clear `undo` when `raw.version < SAVE_VERSION`, and drop entries that don't have `item`, a numeric `paid`, and an array of `changes`.
- **`NOT_UNDONE` is a denylist, so undo restores every field the purchase changed.** That is what makes undo exact today (house HP, tower, liveSlots, guide flags). But any new field that `buy()` touches as a side effect, such as a stat counter or a purchase-based achievement, will roll back silently. Worth a comment at `sell.ts:157` saying new non-yard fields belong in that set, or a small explicit allowlist of yard fields.
- **`sellQuote` changes state, and runs once per card on every render.** `refundButton` calls `sellQuote` for each of ~40 cards, and each call runs `reconcileLedger` over ~45 items and writes `state.paid` (`sell.ts:302`). It's cheap, but a quote that writes state is surprising, and it is how finding 2's runtime backfill happens. Reconcile in `buy`/`sellItem`/`undoPurchase`/`migrateSave`, and keep `sellQuote` read-only.
- **Arrange yard says a stored single piece "comes out of the yard".** For single pieces, `placed` is `item in SLOT_PIECES` (`sell.ts:327`), so it's true even when the piece is in the shed tray. A stored Glue Patch shows "It comes out of the yard." **Fix:** `slotOf(state, copyKey(item, 0)) !== null` when `pick === null` and `item in SLOT_PIECES`.
- **On a phone, the Arrange sell confirm covers the fence line and the house.** `.panel.sell-notice { align-self: end }` (`style.css:255`) puts a roughly 320 px card over the bottom of the yard at 390×844. The PR body says the picked piece stays in view, but pieces on the fence line (Snap Trap) or near the house are hidden behind it. Consider `align-self: start` in Arrange, or a smaller card that only holds the two buttons.
- **The Esc key doesn't close the sell confirm, and the confirm isn't announced as a dialog.** On desktop, Esc does nothing (I tested it); the card has no `role="dialog"`/`aria-modal`, and focus stays behind it. This matches the existing notices, so it could be a follow-up for all of them. Mapping Esc to `sell-cancel` alone would help.
- **Touch targets on the phone.** The Sell and Undo buttons on cards measure 43×36 and 53×36 px at 390×844, against 60×44 for Buy and the usual 44 px minimum. A mis-tap on Sell only opens the confirm, so that's harmless. But on the card you just bought, Undo sits right next to an active Buy for multi-copy pieces, so a near-miss while buying Nail Post 4 undoes Nail Post 3 with no confirm. Consider `min-height: 44px` and a slightly bigger gap.
- **The gun-level card's Sell button sells a different level than the card shows.** The card is titled "Gun level {next}" (`main.ts:1583`), but its Sell button sells the *current* level. The `aria-label` is correct; the visible label isn't. A small "Sell L5" or a line in the card text would clear it up.
- **The blocked Sell button has no accessible state.** `.refund.blocked` (`main.ts:1701`) is only dimmed. Add `aria-disabled="true"` and an `aria-label` with the reason, for example "Sell Plank Rebuild: sell Stone Rebuild first".
- **The undo bar is a live region that redraws on every render.** `role="status"` on `.undo-bar` (`main.ts:1493`) is rebuilt with `innerHTML` on each `renderUi`, including save-status renders, so screen readers may announce it again. Either set the live region once or drop the role; the toast already announces the result.
- **A sale clears every undo entry.** That is reasonable and the confirm warns about it ("Undo ends for those"). Noting it in case clearing only entries for the sold item feels kinder in testing. It would need care with houses and add-ons that depend on each other.

### ✅ Checked and fine

- **Undo is exact.** `sim-sell` checks each item undone on its own, and a 12-purchase trip undone in reverse, against a deep comparison of the yard. In the fuzzer, undo after random Arrange moves never left stray `yardLayout` keys or two copies on one spot. Undoing a Walled Homestead clears the tower and its layout key. Undoing the Cottage turns campaign Live Yard off. The held gun comes back. House damage is restored, so undo can't be used as a free repair.
- **There are no Credit loops besides the fence HP one.** Across 60,000 fuzzed operations Credits never went up. The copy ladder can't be gamed: refunds follow the newest price, and rebuying costs that price again. Damaged fences, Nail Posts and the Scarecrow can't be sold, so selling and rebuying can't replace a repair. Rebuilds keep the HP ratio, so buying one doesn't heal. Helpers used in a wave leave the ledger, and Patch Kits only work mid-wave.
- **Renting items for the Overnight Catch doesn't pay.** The catch rate goes up by a flat 4–14 per hour per item type, capped at 8 hours, so 32–112 Credits a night. Buying, collecting and selling loses 40%, at least 360 Credits. Undo is cleared whenever a catch pays out (`game.ts:480`). A reload within the catch's minimum wait keeps undo, which is correct.
- **Undo ends at the right times.** It's cleared in `startWave`, which covers Retry, Next, Year Two and Long Night entry. It's also cleared on any sale and on a catch payout. Undo and Sell refuse outside `shed`/`arrange`. Mid-wave and `resume` saves drop the list on load.
- **What can't be sold is sensible.** The Pellet, gun level 1, houses, repairs, the house's tower, the fence while add-ons are owned, an older rebuild, and damaged pieces. Selling the held gun switches to the Pellet. Selling the last copy clears its Live Yard slot. `removeCopy` shifts the later copies' spots down, and `sim-sell` case 6 confirms they stay where they stood.
- **The confirm can't be hit by a double tap.** The Sell button is disabled at 150 ms and arms at about 700 ms through the existing `data-arm` path, on both phone and desktop. The Undo/Sell buttons sit beside the Buy pill without overlapping it (checked by bounding box at 390 px).
- **The save and the native mirror round-trip.** `paid` and `undo` are plain JSON in the same string that `writeSave` sends to `localStorage` and to the Capacitor Preferences mirror. A save with every item and a full 30-entry undo list is about 11 KB, up from 5 KB; the undo list is 5.5 KB and the ledger 0.4 KB. `restoreSaveMirror` puts that string back unchanged, so a mirror restore loads exactly like a normal load.
- **No gameplay regressions in the sims.** Every sim I ran passes on both the branch and the merged tree. The PR body says their output matches `main` byte for byte apart from `saveVersion`. I didn't diff that myself, but nothing in the diff touches wave code.

### 🎉 What works well

- Keeping `sell.ts` free of DOM code, with `buy()` as the single place purchases are recorded, keeps this easy to review and test.
- Recording each purchase as the fields it changed, rather than special-casing each item, makes undo exact for houses, repairs and multi-copy pieces with very little code.
- Refunding the newest price in the ladder is the right call, and the PR body explains why.
- Damaged pieces and the add-on dependencies were thought through. The tappable blocked button with a reason is a nice touch for phones.
- `sim-sell.mjs` is thorough for a first pass. It covers per-item undo, whole trips, loops, the blocked cases, helpers, the save round trip and the migration.

### Verdict

**Request changes.** Fix the fence rebuy (finding 1) and lower the migration backfill (finding 2), each with a `sim-sell` case. Then rebase onto `main` with `SAVE_VERSION` bumped to 15 or 16 and the `main.ts` conflict resolved as described. After that it's ready to merge. The minor items can be follow-ups.

I made no code changes besides this file. The probe and Playwright scripts are under `/tmp/pr37-probe`, and a `vite preview` of the branch is still running in the tmux session `pr37-preview` (port 4187).

### Status

Addressed on the branch after this review (commits `2243884` and the merge of `main` at `31c2941`):

- **1. Fence HP compounding: fixed.** `buyItem` builds every fence row from `FENCE_BASE` (230/320/360), never from the current max. The first fence can't be sold while a rebuild is owned ("Sell Plank Rebuild first"), so the rebuild ladder unwinds in order and no yard is left with a rebuild but no fence. Saves from 10 up to 15 whose owned fence max is off its base are rescaled on load, which repairs any fence inflated by the preview build. `sim-sell` covers it: the fence is blocked under each rebuild; 4 sell-and-rebuy loops per material leave the fence at 230 and the same rebuilt max; a fence bought on Plank with a scaled max gets Plank health once (this case fails with the old `buyItem`); the outer rows don't grow.
- **2. Legacy prices: fixed.** Only `migrateSave` adds prices, at half of today's list, for saves that had no `paid`, and those prices are marked in a new `paidEstimated` field. The confirm then says "60% of 1950, its estimated price from before the Shed kept receipts". At runtime, `reconcileLedger` only trims, and an owned unit with no price on record can't be sold ("Not bought in the Shed"). `sellQuote` is read-only. `sim-sell` checks that a migrated mid-campaign yard sold off completely refunds at most a third of its list value, and that an unpaid item can't be sold.
- **3. Rebase: done.** Merged with `main` through PR #34. `SAVE_VERSION` is **16**, chained after PR #34's v15. `store` and `hudOpen` survive the migration, and both are in `NOT_UNDONE`. `sim-sell` migrates real v14 and v15 saves from `main`. `main.ts` was resolved as described. The `style.css` conflict with the store styles kept both sides.
- **Minor, fixed:**
  - The undo list is dropped when the save version changes, and malformed entries are dropped on load.
  - `undoPurchase` no longer throws on a missing object field.
  - `NOT_UNDONE` has a comment saying where new non-yard fields belong.
  - "It comes out of the yard" only shows for placed pieces; stored singles don't get it.
  - Esc closes the sell confirm. It has `role="dialog"`/`aria-modal`, and focus goes to "Keep it".
  - Undo and Sell buttons are 44 px tall with a 10 px gap. The undo bar button is 44 px.
  - From Arrange yard, the confirm sits at the top on a phone and in the left margin on desktop, so the fences and house stay visible.
  - The gun-level card's button says "Sell L5".
  - A blocked Sell has `aria-disabled` and its reason in `aria-label`.
  - The undo bar no longer has `role="status"`.
  - Confirm text: "Selling also ends Undo for your other purchases."
- **Skipped:**
  - Dialog semantics and Esc for the other notices (reset, unreadable save, other tab). That's a separate follow-up; only the sell confirm got them here.
  - Clearing only the sold item's undo entries. A sale still clears every undo entry, as the confirm says.
- **Later merge of `main` (PR #38, Shed item descriptions):** the (i) button and descriptions work alongside Undo/Sell on phone and desktop. `sim-shed-info` used to read the fence bases out of `game.ts` with a regex; it now compares them to the exported `FENCE_BASE`.
- **Checks:** `tsc --noEmit`, `npm run build`, and every sim except `sim-difficulty` pass on the merged tree, including `sim-monetization` and `sim-shed-info`. `sim-difficulty` was skipped, as asked. The Playwright flows were rerun on phone 390×844 touch and desktop 1440×900.
