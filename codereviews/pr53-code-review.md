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
