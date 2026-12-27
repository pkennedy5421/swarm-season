## 🔄 Request changes: [PR #53 — Winter, waves 151–200](https://github.com/pkennedy5421/swarm-season/pull/53)

Reviewed [`77bb7d4`](https://github.com/pkennedy5421/swarm-season/commit/77bb7d4eed856bd7bdbdcfd75b5d456ea1c38821) on `cursor/winter-season-dc96` against `9621559` (20 files, +502/−61). The production build and seven simulations passed, but targeted combat tests reproduced two blockers: the Drone Controller spends its piercing hits on one bug, and boss escorts produce offspring that pay loot and advance the bounty counter.

### 🔴 Blocking: a Drone Controller dart hits the same bug three times

[`moveShots`](https://github.com/pkennedy5421/swarm-season/blob/77bb7d4eed856bd7bdbdcfd75b5d456ea1c38821/src/game.ts#L1897-L1981) checks collisions every tick without remembering which bugs a shot has hit. A dart can spend both pierces while still inside its first target. When the first hit kills the bug, the `!killed` condition ends the shot immediately.

I fired one 18-damage dart at two aligned Lawn Nibblers at (195, 560) and (195, 480), stepping at 60 Hz. With 1,000 HP each, the front bug took **54 damage** and the rear bug took **zero**. With the front bug at 1 HP, the rear bug still took zero. `scripts/sim-winter.mjs` checks `seek` and `pierce` flags but never fires the dart.

**Suggested fix:** Track hit IDs on each piercing shot and skip those IDs in collision and homing checks. Spend a pierce on each distinct target, whether or not it dies. Add both cases to the Winter sim and check that a surviving target takes one hit and the rear target takes another.

### 🔴 Blocking: Winter boss escorts generate paying offspring

[`callEscort`](https://github.com/pkennedy5421/swarm-season/blob/77bb7d4eed856bd7bdbdcfd75b5d456ea1c38821/src/game.ts#L2239-L2244) marks escorts as `bonus` so prolonged boss fights don't pay extra loot. It also sets `splitGen = 2`, but that only prevents ordinary splitting. [Frost Tick packs and Orchid Bee spore patches](https://github.com/pkennedy5421/swarm-season/blob/77bb7d4eed856bd7bdbdcfd75b5d456ea1c38821/src/game.ts#L2185-L2214) don't pass the flag to their spiderlings.

I isolated one pair of escorts from each boss and set the bounty counter to 49 before killing the offspring:

- Wave 180, Orchid Mantis: two Orchid Bees produced six paying spiderlings, six drops and a **15,300-Credit** bounty crate.
- Wave 190, Dust Queen: two Frost Ticks produced eight paying spiderlings, eight drops and a **16,150-Credit** bounty crate.

**Suggested fix:** Propagate `bonus` to pack offspring and through the spore patch to [each delayed spawn](https://github.com/pkennedy5421/swarm-season/blob/77bb7d4eed856bd7bdbdcfd75b5d456ea1c38821/src/game.ts#L2003-L2011). Test that escort descendants leave drops, Credits and bounty unchanged while regular packs and spores still pay. Rerun the economy sim after the fix.

### 🟡 Important

1. **Frozen Pond bugs appear in Snow Drift.** Both the Ice Skater and Glacier Beetle first spawn on wave 152, ahead of their scheduled introductions on waves 161 and 163. [Snow Drift's pattern choices and Winter's shared pressure packs](https://github.com/pkennedy5421/swarm-season/blob/77bb7d4eed856bd7bdbdcfd75b5d456ea1c38821/src/winter.ts#L12-L42) bypass the introduction order. Use previously introduced enemies until each debut and assert the first occurrence in `sim-winter`, not just the count on the intended wave.

2. **Purchase suggestions miss Winter's opening buys.** [`HOUSES`](https://github.com/pkennedy5421/swarm-season/blob/77bb7d4eed856bd7bdbdcfd75b5d456ea1c38821/src/suggestions.ts#L48-L57) ends at the Summer Villa, so the Winter Lodge is never suggested. [`gunOpen`](https://github.com/pkennedy5421/swarm-season/blob/77bb7d4eed856bd7bdbdcfd75b5d456ea1c38821/src/suggestions.ts#L120-L125) waits for wave 151 to be cleared before recommending the Drone Controller, although the Shed sells it immediately after wave 150. Share the Shed's eligibility checks and cover the Autumn victory screen with a Villa and sufficient Credits.

3. **The PR conflicts with `main` at `b4832c7`.** GitHub and a local `git merge-tree` check both reported a conflict in `src/main.ts`. Keep Winter's new season-end text, Start Winter button and Tier IV/Mk IV labels alongside `main`'s season-specific resume logic. Test continuing Winter from Spring Rematch and The Long Night after resolving the conflict.

### ✅ Verification

I ran `npm run build` and the `winter`, `autumn`, `sell`, `house-columns`, `integration`, `suggestions` and `economy` simulations on the isolated PR head. All passed. The active economy run reproduced **111.9 minutes** in Winter, **63,796 Credits per wave** and **606,363 Credits remaining** after wave 200. GitHub reported no CI checks. I didn't test the finale on a low-end Android device.

Reusing the season wave builder and the existing tier and mark pricing helpers keeps Winter consistent with earlier seasons. The new simulation covers the finale schedule, reduced boss health, blueprint gates and campaign transitions well. The missing coverage is how the new combinations of combat mechanics behave over multiple ticks.

---

## Resolutions

Fixed on `cursor/winter-season-dc96` after merging `main` at `b4832c7` (PRs 51 and 52).

### 🔴 Drone Controller dart hits the same bug three times: fixed

Each Drone dart now carries the IDs of the bugs it has hit (`Shot.hits` in `src/game.ts`). `moveShots` skips those bugs in collision checks, homing picks the nearest bug the dart hasn't hit (`nearestUnhit`), and each distinct target spends a pierce whether or not it dies. So one dart hits three different bugs. Nail Driver shots keep their existing rules.

`scripts/sim-winter.mjs` fires a real dart at two aligned Lawn Nibblers at 60 Hz. With 1,000 HP each, the front and rear bugs each take exactly one 18-damage hit. With the front bug at 1 HP, it dies and the rear bug still takes one hit.

### 🔴 Winter boss escorts generate paying offspring: fixed

A new `spawnOffspring` helper passes the parent's `bonus` flag to every bug born from another: pack spiderlings, splits, segment halves, eggs, buried nibblers and dropped passengers. Spore patches record `bonus` and pass it to each delayed spiderling.

`sim-winter` places a pair of Orchid Bees and a pair of Frost Ticks flagged as escorts, the way `callEscort` spawns them. It sets the bounty counter to 49 and kills the escorts and every descendant. They leave no drops, no Credits and no bounty progress. The same pairs placed as ordinary bugs still pay, and so do their spiderlings.

### 🟡 1. Frozen Pond bugs appear in Snow Drift: fixed

Snow Drift's lead and runner now use Autumn's Weevil and Strider, Frozen Pond's lead uses the Weevil, and Winter's shared pressure packs use the Strider instead of the Ice Skater. `sim-winter` now checks every Winter wave plan and fails if a Winter bug appears before its debut wave. The Ice Skater now first appears on wave 161 and the Glacier Beetle on wave 163.

### 🟡 2. Purchase suggestions miss Winter's opening buys: fixed

The Winter Lodge is in `HOUSES` in `src/suggestions.ts`. Suggestions now call the Shed's own eligibility checks, `gunUnlocked` and `houseUnlocked`, which are exported from `src/game.ts` and also used by `buy`. So the Drone Controller and Lodge are suggested as soon as wave 150 is won. The unused `cleared` helper is gone.

`scripts/sim-suggestions.mjs` covers the Autumn victory screen with a Villa and enough Credits: it suggests the Winter Lodge, then the Drone Controller once the Lodge is built. The browser check showed the same thing. On `main`, the Autumn victory screen suggested the Bug Bomb.

### 🟡 3. The PR conflicts with `main` at `b4832c7`: fixed

Merged `main` in commit `91d2ec2`. `src/main.ts` keeps `main`'s `inWaveView()`, season-specific `resumeCampaign(state, seasonId)` and resume fallbacks alongside Winter's season-end text, Start Winter button, full-height Seasons panel and Tier IV/Mk IV labels. Winter keeps `SAVE_VERSION` 23. The `house-columns`, `sell` and `integration` sims now expect 23.

Checked in the browser and in `sim-winter`: continuing from Spring Rematch opens Seasons and starts Winter at its first uncleared wave (173 in the test save). From The Long Night, **Leave Long Night** returns to that Winter wave.

### Tuning after the merge

After the merge, the difficulty sim failed. PR 51 moved the Snap Trap recharge out of the per-bug loop, so traps now recharge once per tick instead of once per bug per tick. That fix is correct and stays, but late waves with many bugs got much harder. `main` alone fails Autumn waves 137 (17%) and 147 (42%). Moving the recharge back into the per-bug loop restored every affected wave, and the review fixes themselves didn't change these results.

To compensate, I eased the affected waves: Winter 188 (0.7 → 0.55), 194 (new, 0.7) and 199 (0.75 → 0.6), and Autumn 137 (0.7), 147 (0.75) and 148 (0.8). In 12-trial runs, active players now win 100% of waves 188, 194, 199, 137 and 147.

### Winter Lodge price after the escort fix

Because escort offspring no longer pay, the active economy run earns about 7% less from Summer on. Running the economy sim on the merge commit alone gave exactly the old numbers, so the drop comes from this fix. Active players now reach wave 150 with 1,060,959 Credits instead of 1,247,440, which is short of the 1,200,000-Credit Winter Lodge. They bought the Drone first and held 770,296 Credits at wave 155, over the sim's 500,000 cap.

The Winter Lodge now costs **1,000,000 Credits** (`PRICES.lodge` in `src/data.ts`), so it again absorbs Autumn's leftover Credits when Winter opens.

### Merging `main` at `09de304` (PRs 54-56)

`main` then added night attacks with Flood Lights (#55), the Shed's purchasable filter (#54) and silver armor for gun-only bugs (#56). The merge was clean, and Winter keeps `SAVE_VERSION` 23 (`main` is on 22).

The difficulty sim now counts the 50% night clear bonus, so its gear-up can afford the 500,000-Credit Drone Controller by wave 163 instead of 167. That purchase comes before Tier IV in the sim's buying order, and the sim never holds the Drone, so Nail Posts and Zap Poles stay at Tier III. Winter waves 163 and 167 then fell from 100% to 0% for active players. Both are now eased, 163 to 0.75 and 167 to 0.85, and win 100% in 12-trial runs.

### Verification

Run on `main` at `09de304`:

- `npx tsc --noEmit` and `npm run build` pass.
- All 33 short sims pass, including `main`'s new `sim-night` and `sim-shed-filter`.
- `sim-difficulty --bands=autumn,winter` passes. Active players win 97% of Autumn waves (lowest 50%) and 99% of Winter waves (lowest 67%).
- `sim-economy` passes:
  - Active: 7 losses; 1,071,297 Credits at wave 150 and 270,292 at wave 155; Winter pays 59,141 Credits a wave over 112.0 minutes; whole Shed bought before wave 198; 408,268 unspent at the end.
  - Casual: finishes all 200 waves; 633,330 Credits at wave 155, which only the active run caps; whole Shed bought before wave 200; 248,120 unspent at the end.
- `sim-late-defense` passes.
- Playwright compared this branch with `main` at `09de304`:
  - On the Autumn victory screen, this branch suggests the Winter Lodge and `main` suggests the Bug Bomb.
  - Once the Lodge is built, this branch suggests the Drone Controller.
  - Continuing from Spring Rematch opens Winter at 173/200, and leaving The Long Night returns to Winter 173/200.
  - Drone darts fire and home on wave 176.
