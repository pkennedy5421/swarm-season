## 🔄 Request changes: [PR #27](https://github.com/pkennedy5421/swarm-season/pull/27)

The bigger desktop yard reads well, the HUD has no clipping at any size I tested, and the phone is unchanged. One gameplay bug must be fixed before merging: **on desktop, walking bugs never reach the Scarecrow**, so it stops protecting the house. I confirmed this with a sim. Separately, moving defense spots vertically shifts a few other ranges (most of all the Glue), the Shed shows much less at 1024×659, and open PR #28 will collide with the new spot mapping both in the text and in behaviour.

The PR is two commits on `576c99a`, which is older than the PR #26 merge. It changes 9 source and script files (+258/−108) and adds 18 screenshots. GitHub reports it as mergeable, and no CI checks are reported. On the branch, I ran `npx tsc --noEmit` and all 17 `scripts/sim-*.mjs`, and all passed. I also test-merged it with current `main` and with PR #28 in scratch worktrees. I drove the game in Playwright from Vite dev servers for this branch and for `main`, at 390×844, 1024×659, 1280×800, and 1440×900, and ran one-off `tsx` checks against the layout and game modules.

### 🔴 Blocking: walking bugs never reach the Scarecrow on desktop

`defenseSpots` now moves home pieces away from the fence with `wideGround` (`src/layout.ts:106-109`). The ground line starts below the grown fence foot (548 + 32 × 1.32 = 590 instead of 580), and the rest of the layout is stretched by 1.15 below that. That pushes the Scarecrow's gameplay point from y = 692 to **719**. Bugs stop at the house at `HOUSE_Y − radiusOf(bug)`, which is about 672 for a Lawn Nibbler now that `radiusOf` grows 1.32×. So the nearest a walking bug gets is 47 units above the Scarecrow. The contact check at `src/game.ts:1049` needs `laneDist < radius / laneScale + 18`, which is about 29, so it never fires. Bugs bite the house instead.

I measured this with one bug walking straight down onto the Scarecrow for 8 s:

| | Scarecrow y | Bug stops at | Scarecrow damage | House damage |
|---|---|---|---|---|
| Phone (both branches) | 692 | 660 | 30 | 0 |
| `main`, 1440×900 | 692 | 665 | 28.6 | 0 |
| **PR 27, 1440×900** | **719** | **672** | **0** | **26.6** |

A Pill Roller gave the same result (41.6 → 0 Scarecrow damage, 0 → 39.1 house damage). Flying Sippers still reach the Scarecrow because they aren't stopped at the house line. Pouncers jump to `scarecrow.y − 8` = 711, which is past the house line, so they're pushed straight back onto the house. The new sim check (`scripts/sim-desktop-lane.mjs:88-99`) only covers six fence-side pieces, so none of the sims catch this.

**Suggested fix:** separate a piece's gameplay point from where its art is drawn. Keep every `defenseSpots` y at the phone value, the way `zapPoleReachAt()` already keeps the Zap Pole's reach at y = 580, and move only the drawing with `wideGround`. This also fixes the Glue and Nail Post drift in Important item 1. Then extend `sim-desktop-lane` so it checks every spot that a range or contact test reads, not only the six fence-side ones. A short walk-down sim like the one above would also catch a regression.

### 🟡 Important

1. **Other defense spots move away from their phone positions.** The PR description says ranges match the phone, and `main` kept every spot's y unchanged. On PR 27, spots move by the same amount at every desktop size (1024 to 1920 wide) and with 1 or 3 fence rows:

   | Moved | y change (world units) | Effect on gameplay |
   |---|---|---|
   | Glue | **−16.2** | `onGlue` slows bugs within ±28 of the Glue's y. The slow band moves 29% of its height up the lawn. |
   | Nail Post | +15.0 | The bite check (`game.ts:1054`) and the Rumbler knock-down (`laneDist < 70`) measure from a point 15 units lower. |
   | Scarecrow | +27.0 | See the blocking issue. |
   | Tower, Zap Pole, Lamp, Bee Box, Lob Pot, Bell, Bench | −25 to +31 | Unlimited-range or no-range pieces, so only the shot and chain origins move. This is fine. |
   | Salt Ring, Snap, Pop Pots, Thumper, Sprinkler, Burner | −2.7 to −4.2 | Within the sim's 8-unit tolerance. |

   Targeting itself still follows the rule: limited ranges use `laneDist` (`nearestBugInRange(..., laneRange = true)`), and held-gun aim, Tower, Lob Pot, and Nail Post shots use screen `dist`. The problem is only that some ranges now start from a different point. The fix in the blocking section covers this.

2. **The Shed shows much less on short desktop windows.** `minmax(322px, 1fr)` (`src/style.css:670`), together with the bigger padding and fonts, drops the grid from 3 columns to 2 at 1024×659. I measured fully visible shop cards with the Offense tab and everything owned:

   | Viewport | `main` | PR 27 |
   |---|---|---|
   | 1024×659 | 9 (3 columns) | **4** (2 columns) |
   | 1280×800 | 15 | 9 |
   | 1440×900 | 18 | 15 |

   Nothing is clipped, since the list still scrolls. But at 1024×659 the heading, status lines, and tabs now take up more than half of the panel's height. Keep 3 columns on laptops, for example with `minmax(min(322px, calc((100% - 24px) / 3)), 1fr)`, or keep the larger type only above about 800 px of height. See `shed-1024x659-main.png` and `shed-1024x659-pr27.png` in the review media.

3. **Conflicts with open PR #28 (extra defense copies).** A test merge of PR #28 into this branch conflicts in `src/defenses.ts` (imports), `src/game.ts` (imports, and the Zap Pole chain origin now loops over each pole as `pole.y - 36`), and `scripts/sim-layout.mjs` (this PR rewrote the loop into `checkYard(view, hud)`). The conflict that won't show up as a text conflict is in `src/layout.ts`:
   - `layout.ts` auto-merges, but PR #28's `copySpots` places extra copies at `{ x: mapLaneX(spot.x), y: spot.y }` (phone y). Only the first copy goes through this PR's `wideGround`. On the merged code, with everything bought, drawing copies at `defenseScale()`, I found these overlaps at all three desktop sizes, with both 1 and 3 fence rows:
     - **Nail Post 4 and Nail Post 5 overlap the Glue.**
     - **Nail Post 6 overlaps the Lob Pot.**

     The phone has no overlaps. PR #28's own "115% art" check only uses phone coordinates, so it can't see this.
   - When resolving the merge:
     - Apply `defenseScale()` to each pole's chain origin (`pole.y - 36 * defenseScale()`).
     - Run PR #28's copies inside `checkYard` for the desktop views.
     - Map extras through the same per-spot function as `defenseSpots`. Pull the loop body out into a helper such as `wideSpot(id, spot, row)`.

     If the blocking fix keeps gameplay points at phone y, the copies only need the art offset.
   - Whichever PR lands second should own this. Landing this PR first keeps the new `checkYard` structure, so PR #28 would then add its copies there.

### 🟢 Minor

- **PR #26 blast and `pieceScale`.** This branch merges with current `main` without conflicts. The merged tree passes `tsc` and the `sim-layout`, `sim-desktop-lane`, `sim-save`, and `sim-crater` sims. `src/blast.ts` already reads `pieceScale()` everywhere, so it picks up 1.32 automatically.
  - For flung bodies and splats (`bugRadius`, the fling speeds), that's **correct**: they have to match the bug art, which also uses `pieceScale()`.
  - The burst itself grows about 12% more than it did on `main`. At 1440×900 the main burst scale goes from 2.00 to 2.24, against 1.3 on the phone. The outer shockwave's vertical radius then reaches about 235 world units, so the ring spans about 60% of the yard's height.
  - I'd keep `pieceScale()` in `blast.ts`, but size the rings' vertical radius and the fireball with `defenseScale()` (or cap them), and scale only the x radius by the lane, as the PR #26 review suggested. Nothing needs to change in this PR for the merge itself.
- **The fence stretch gets stronger.** `drawFenceRow` scales the fence art vertically only (`src/fence.ts:926`, unchanged from `main`), so going from 1.15 to 1.32 makes the boards and posts visibly taller without getting wider. The art top now sits 69 units above the line, over the feet of the fence-side lawn pieces. `sim-layout`'s comment accepts the overlap. Consider a uniform scale, or capping the fence art at 1.15.
- **The desktop balance gap widens.** `radiusOf` now grows 1.32×, so a shot hits a Lawn Nibbler within 23.8 units instead of 20.7 on `main` and 18 on the phone (`game.ts:1673`). Bugs also stop about 0.32 × radius higher at fences. This was already the case at 1.15, and the PR makes the gap bigger. Worth a line in the PR description or a desktop-lane balance sim.
- **The Live Yard offset is hard-coded.** `.helper-strip ~ .live-yard-hud { bottom: 140px }` (`src/style.css:615`) fixes the Decoy button covering the Salt chip on `main` at every desktop size. But it assumes three 43 px helper buttons are showing. Each helper hides when its count reaches 0, which leaves a gap under the chips. Stacking the helper strip and the Live Yard in one flex column would follow the real height.
- **Layout constants are duplicated.**
  - The HUD rows use fixed offsets: `.bounty { top: 80px }` and `.topbar-secondary { top: 93px }`.
  - `scripts/sim-layout.mjs` copies `SIDE_PAD = 202` and `TOP_BOXES_PX = 134` from CSS.
  - The next size change will let these drift apart. A comment pointing each copy at the others, or a shared constant, would help.
- **The expanded top boxes cover more of the lane.** At 1024×659 they now cover about 159 world units of the yard, compared with about 137 on `main`, so new spawns stay hidden a little longer. The HUD can be collapsed, so this is minor.

### ✅ Checked and fine

- **HUD clipping.** At 1024×659, 1280×800, and 1440×900, with the HUD expanded, no button, pill, or chip is off-screen, and no HUD buttons overlap each other. The only reported overflows were 2 px border rounding on the HUD toggle and the pause button, and those are identical on `main` and on the phone.
- **The phone 390×844 layout is unchanged.**
  - Every CSS change is inside the wide-desktop `@media` block (`src/style.css:558-704`).
  - Every JS change is gated on the wide yard: `pieceScale()` and `defenseScale()` return 1, and `defenseSpots` skips the mapping on the phone lane.
  - A pixel diff against `main` at 390×844, with DPR 2 and touch, differs only in the credit digits (0.03% of pixels). See `phone-390x844-shed-diff-vs-main.png`.
- **Save compatibility.** The save format is unchanged, and x positions are still stored in phone units (`saveInPhoneLane`). No y value that's saved depends on `pieceScale`. Bugs near the house are re-clamped by their radius after loading on the other layout. `sim-save` passes.
- **Targeting rules.** `nearestBugInRange` is unchanged, and the Zap Pole's reach stays at y = 580 (`zapPoleReachAt`), which the new sim check covers.

### 🎉 What works well

- Splitting `defenseScale()` from `pieceScale()`, and capping it at the lane ratio, is a sensible way to let bugs and the house grow without cramming the defense layout.
- `grownHouseWidth` keeps tall houses under the main fence, and the `grown()` helper in `defenses.ts` scales pieces around their ground contact, so shadows and health bars stay put.
- `sim-layout` now checks every desktop size, with the real house sprite aspect ratios and the HUD boxes. That's a big improvement and is the right place to add PR #28's copies.
- Keeping side-wood trees inside their strip so they never overhang the lane is a nice touch.

Review media is in the Project store under `media/pr27-review/`. I made no code changes. The dev servers are still running in tmux sessions `swarm-pr26-dev` (this branch, port 4173) and `swarm-main-dev` (`main`, port 4174), and the scratch worktrees and check scripts are under `/tmp`.
