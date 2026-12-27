## 💬 Comment: [PR #55](https://github.com/pkennedy5421/swarm-season/pull/55)

Night attacks are well built and well tested. The schedule, the night pay, house-only mounts, saves, sell and undo, and both merges all check out, and all 37 sims pass. I found nothing blocking. Three things are worth fixing before merging, though:

- **The Lance keeps hitting bugs hidden in the dark.** The PR description says it can't.
- **Fortress searchlights go dark at night.** They're drawn under the night layer and don't light anything.
- **Flood Lights are effectively required from Summer on.** In the dark without lights, active players win 0% on six of the night waves.

The PR is five commits on `9621559`, which is older than #51 and #54. It changes 23 files (+882/−53): three new modules (`night.ts`, `nightView.ts` and `night.css`) and the new `scripts/sim-night.mjs`. GitHub reports it as mergeable, and no CI checks are reported. The screenshots are on a separate branch.

On the branch I ran `npx tsc --noEmit`, `npm run build`, and all 37 `scripts/sim-*.mjs`. They all pass, including full runs of `sim-difficulty` (about 20 min), `sim-late-defense`, `sim-economy`, and `sim-night` with 4 trials per wave. I test-merged the branch with current `main` (which adds #51 and #54) and then with open PR #53 (Winter) on top. Both merges have no conflicts, and `tsc` passes on each. On the `main` merge, `build` passes, and so do `sim-night --rules`, `sim-layout`, `sim-arrange`, `sim-copies`, `sim-sell`, `sim-shed-info`, `sim-suggestions` and `sim-save`. I also ran a one-off `tsx` script for the edge cases below. I didn't drive the game in a browser. For visuals, I used the PR's screenshots and read the draw order.

### 🟡 Important

1. **The Lance keeps damaging a bug after it goes dark.** `fireLance` reuses its locked target whenever that bug is within 70 units of the crosshair (`src/game.ts:1529-1531`). It only falls back to `nearestBug`, which does check visibility, when the lock breaks. The visibility check never covers the locked bug.

   I tested this with one Flood Light on the left mount. I locked the Lance onto a bug in the lit left half, then stepped the bug into the dark right half while keeping the crosshair on it. `bugVisible` returned false there, and the Lance still dealt **219 damage in 1 s**, with the lock held throughout. The beams only reach about 40 units past the middle, so a single light leaves a dark side that a bug can walk into. Bugs can also walk out of a lawn-cell Yard Lamp's light the same way.

   **Suggested fix:** in `fireLance`, drop the lock when `!bugVisible(state, target)`. Then the `nearestBug` fallback, which already respects the dark, takes over. A `postFires`-style check in `sim-night` for the Lance would keep this from coming back.

2. **Fortress searchlights are buried under the dark.** `drawSearchlights` runs at `src/main.ts:666`, and `drawNight` runs after it at `:676`. So the Fortress's two sweeping beams (`src/defenses.ts:422-434`), which reach up to y = 130, end up under the 90% dark layer everywhere above the reveal line, unless a Flood Light beam happens to cover them. They also don't add to `sight()`.

   Two existing pieces are lights: Yard Lamps already counter Phase Moths and now light a pool at night, and searchlights counter Phase Moths too. By this tier (8, Autumn) a player is likely to see their searchlights cut off at the edge of the dark. Pick one:
   - Add the searchlight cones to `sight()` as small swept areas, or as fixed cones, if a sweeping light is too fiddly.
   - At least paint them after `drawNight` so they read as light rather than as a dim shape under the dark.

   Either way, mention it on the Fortress card (`shedInfo.ts:583`).

3. **From Summer on, a night without Flood Lights is a near-certain loss even for active players.** These are the `sim-night` rows for the dark with no lights (win rates for idle / casual / active):

   | Wave | Daylight | Dark, no Flood Light | Dark, two Flood Lights |
   |---|---|---|---|
   | Summer 72 | 0 / 0 / 100% | 0 / 0 / **0%** | 0 / 0 / 100% |
   | Summer 79 | 0 / 0 / 100% | 0 / 0 / **0%** | 0 / 0 / 100% |
   | Summer 91 | 0 / 0 / 100% | 0 / 0 / **0%** | 0 / 0 / 100% |
   | Rematch 11, 17, 35 | 0 / 0-25 / 100% | 0 / 0 / **0%** | 0 / 0-25 / 100% |

   The game does help here:
   - The result card and the Shed show a note before each night.
   - Purchase suggestions push the light.
   - After a loss, the next wave is the same night, so the note and suggestion show up again.
   - 1,500 Credits is cheap by Summer.

   So this is a design call rather than a bug. It's still worth deciding on purpose that the Flood Light is a required purchase. If not, soften the unlit dark from Summer on, for example with a larger `reveal`, or a shorter `adjust` than 20 s. Both are already in `NIGHT`. Either way, consider showing the note one wave earlier, so a player who arrives in the Shed with few Credits gets a wave to save up.

### 🟢 Minor

- **The Shed card can name a night that's already done.** The Flood Light card searches for the next night starting from `state.wave` (`src/shedInfo.ts:560`). In the Shed after a cleared wave, `state.wave` is still the wave just played. The Shed's own note gets this right with `waveStar(state) > 0 ? state.wave + 1 : state.wave` (`src/main.ts:1611`). I tested the Shed after clearing night wave 7: the note correctly shows nothing for wave 8, but the card says **"Next night attack: wave 7."** Share one "next wave" helper (`upcomingWave` in `suggestions.ts` already exists), and use `displayWave` instead of `next - MAX_WAVE` for the Rematch label.
- **`nightNote` can't be tested from Node.** It's pure text logic, but it lives in `nightView.ts`, which imports `./night.css` (line 7). `tsx` refuses to load that, which is why `sim-night` doesn't check the result and Shed notes (I hit this in my check script). Move `nightNote`, and `nightCue` if you like, into `night.ts`, and keep `nightView.ts` for canvas and CSS only.
- **The Bee Box rebuilds the sight test for every bug.** `state.bugs.find(... && bugVisible(state, bug))` (`src/game.ts:1766`) calls `sight(state)` once per bug, and the cooldown stays at 0 until a flyer shows up, so this runs every frame. That's the case d12999f fixed elsewhere. Hoist `const see = sight(state)` above the `find`.
- **The full-resolution dark layer is redrawn every frame.** `drawNight` clears and composites an offscreen canvas at device pixels: about 1170×2532 on a DPR 3 phone, and 2880×1800 on a Retina desktop. The dark is all soft gradients, so a half-resolution layer would look the same. Worth a quick profile on a low-end phone before deciding.
- **A maxed Flood Light card reads "Locked".** With two lights owned, `defenseLock` returns "Both house mounts lit" (`src/game.ts:2479`), so `copyItem` labels the button **Locked**. House cards say "Built" in the same situation. A label like "2/2" or "Both lit" would read as done, not blocked.
- **Chain hops reach hidden bugs.** Gun chain shots and Zap Pole chains pick their next hop with no visibility check (`src/game.ts:2056-2064`). This fits "area effects still work", but the README says turrets "can't aim at" hidden bugs. One line in the Flood Light card or README would set expectations.
- **`sim-night`'s casual-rate guards are sensitive.** Its seeds are fixed, so it won't flake between runs. But casual win rates per wave swing from 0 to 100% at 4-6 trials (Spring 43: 100% by day, 0% with lights). The band-level checks (`dark.casual > day.casual + 0.05`, `flood.casual + 0.05 < dark.casual`) could start failing after an unrelated balance change. Gating on the active rates, with casual as a report-only column, would be sturdier.
- **`NIGHT_WAVES` is a mutable export that sims edit.** `sim-night` restores it in a `finally`, so it's safe today. An optional `nightOverride` argument, or a setter, would keep production state out of reach of a sim that forgets to restore it.

### ✅ Checked and fine

- **Schedule.** Nights fall on waves 7, 13, 18, 25, 31, 36, 43, 49 / 54…98 / 104…146 / 153…195. Every gap is 5-7 waves, no night is a boss wave, and the first wave of a season (51, 101, 151) is never a night. The Long Night is excluded, and Rematch reuses the 51-100 schedule.
- **Night pay.** `convertPending` runs at `settle`, while `state.wave` is still the wave just played, so the 50% bonus lands on the right wave. A loss pays no clear bonus.
- **Who can see what.** The reveal line is at y = 450, 402 or 354 with 1, 2 or 3 fence rows. Bugs stop at `fenceY − 8 − radius`, well below that, so bugs chewing a fence are always visible. Spit Bugs park at y = 300 and stay hidden until the 20 s rule reveals them, as the PR says. Every `nearestBug` and `nearestBugInRange` caller (roof guns, Watchtower, Nail Posts, Lob Pot, Zap Pole, seeking shots, the Lance fallback) goes through the new `sight` filter.
- **House mounts.** They're exclusive both ways: `slotAllows` keeps Flood Lights out of grid cells and everything else off `RL`/`RR`. `settleYard` keeps mount slots, and the `placedSpots` cache now keys on `houseTier`, which mount positions depend on. Undo works as a stack, and houses can only be undone, never sold, so a light can never outlive its Cabin.
- **Saves.** No `SAVE_VERSION` bump is needed: `floodLightOwned` defaults through the `migrateSave` merge, and `sim-save` and `sim-night`'s save round trip pass.
- **#54's "Purchasable only" filter.** On the merge, `canPurchase` goes through `buyCopy`, and from there `defenseLock`, so the filter hides the Flood Light before the Cabin and once both are owned.
- **Screenshots.** The lit and dark desktop shots read clearly: the beams cover the lane and leave the side woods dark, and the reveal gradient sits above the lawn-row pieces.

### 🎉 What works well

- `sight()` builds the visibility test once and hands back a closure, or `null` by day, so daytime code pays nothing and every targeting path shares one rule.
- The 20 s "lingered" rule is a neat fix for the Spit Bug stall that `sim-late-defense` caught, and it's covered by its own `sim-night` check.
- House mounts as a separate slot type, rather than new grid cells, keep the 42-cell layout and all of its sims untouched.
- `sim-night` plays every night wave three ways (by day, in the dark, and lit) and fails if the dark stops mattering or the lights stop answering it. That's exactly the right guard for a feature like this.
- The PR description's tuning notes (beam reach, price against bonus) make the numbers easy to trust and revisit.

I made no code changes. The worktrees are at `/tmp/pr55b` (branch, with `node_modules`), `/tmp/pr55-merge` (merged with `main`), and `/tmp/pr55-w` (merged with `main` and #53). The sim logs are under `/tmp/pr55-sims/`, and the edge-case script is `/tmp/pr55-checks.mjs`.
