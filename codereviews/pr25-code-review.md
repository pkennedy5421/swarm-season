## 🔄 Request changes: [PR #25](https://github.com/pkennedy5421/swarm-season/pull/25)

The wide yard looks good, and the HUD fixes make sense, but one bug has to be fixed before merging. Saving and reloading during a wave on desktop moves bugs off the lane, sometimes off the screen. I reproduced this in a local preview of the branch. There's also a second issue worth fixing: defense ranges get much stronger on desktop than on the phone.

The PR is one commit on top of current `main`, with 11 files and about 500 changed lines, and GitHub reports it as mergeable. No CI checks are reported on GitHub. The PR description says TypeScript, the build, and the simulation scripts passed; I didn't re-run them, because I couldn't install dependencies.

### 🔴 Blocking: a desktop save is mapped twice on reload

Every page load starts with the phone lane, and the save stores the whole game state, including bug, aim, drop, and bridge positions. When the window is resized, `syncYard` → `remapYard` assumes the stored positions are in phone units. On desktop they're already in desktop units, so they get stretched a second time.

At 1440×900, the desktop lane runs from x = 123 to 820:

| | Bugs (x) | Aim (x) |
|---|---|---|
| Saved mid-wave | 342, 606, 408 | 471 |
| After reload | 735, 1206, 853 | 966 |

The canvas is only 943 units wide, so one restored bug is off the screen. Opening a desktop save on a phone breaks it the other way: nothing gets remapped, so bugs at x ≈ 800 all end up squeezed against the right edge of the 390-wide yard. Drops and Granny's bridges are affected too and could end up out of reach.

**Suggested fix:** always store positions in phone units (0–390). Map the state back to the phone lane in `persist` before saving. On load, the first resize will then convert it correctly in either direction. Also add a sim test that saves, reloads, and checks the positions survive.

### 🟡 Important

1. **Desktop balance changes a lot, and no test covers it.** `laneReach()` grows circular ranges by the lane's width ratio, which is about 1.8× at 1440×900 and 2.15× at 1920×1080. The yard only gets wider, not taller, so each circle covers a much bigger share of the yard than on the phone. That affects the Zap Pole (148 → about 265), sprinkler, Pop Pots, Thumper, splash damage, and the Salt Ring. The PR says "coverage stays similar," but that's only true sideways. Meanwhile bugs grow just 1.15×.
   - Suggestion: measure range with only the sideways distance divided by the lane ratio, for example `hypot((ax - bx) / laneScale(), ay - by) < phoneRange`.
   - The sims always run on the phone lane, so a short desktop-lane sim would help.

2. **Fence damage is drawn in the wrong places.** `drawFenceRow` repeats the 390-wide fence image across the lane, so a broken section shows up once per repeat, about twice at 1440 wide. Gameplay, though, divides the full lane width into the same number of sections, so the wood chips and health bar don't line up with the drawn gaps. Drawing the sections at their actual lane positions would fix this.

### 🟢 Minor

- **The fallback house isn't centered.** `drawPaintedHouse` in `paint.ts` still uses hard-coded positions (110 to 280, centered on 195). If the house images are still loading or fail to load, the house is drawn left of center on desktop while the gun fires from the lane center. `laneCenterX` is imported in that file but never used.
- **Resizing rebuilds the HUD on purpose.** `resize()` now clears `hudSig`, which forces a HUD rebuild on every window resize. That works against the earlier fix that keeps buttons stable under a finger mid-wave. The wide/narrow check is already part of the signature, so clearing it isn't needed.
- **The breakpoint is written twice.** `wideHud()` repeats the CSS breakpoint as a JavaScript string and runs the media query every HUD frame. A shared constant would keep them in sync, and caching the query result would avoid repeating it each frame.
- **Desktop position lookups create new objects.** `defenseSpots()` builds a fresh object on every call in the wide layout, and it's called per bug per frame through `onGlue` and `onSprinkler`. Caching it until the lane changes would avoid that garbage.
- **Late-wave tree art is stretched.** On waves above 20, `drawWideYardExtras` stretches the phone tree line sideways, so the trees look squashed.

### 🎉 What works well

- Moving the lane math into `yard.ts`, and routing spawns, aiming, and hit checks through `mapLaneX` and `laneReach`, keeps drawing and game logic consistent.
- The CSS side margins fix the gun stack running into the screen edge, and finally showing Bomb, Kit, and Decoy buttons for mouse players is a good call.
- The phone path is unchanged: it stays on the 390-wide lane.

I removed the temporary preview and snapshot files afterward, and no workspace files were changed.