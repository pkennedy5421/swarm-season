## 🔄 Request changes: [PR #26](https://github.com/pkennedy5421/swarm-season/pull/26)

The explosion is a big step up from bugs silently vanishing. Flung bugs, pops, and splats read well, and the code is clean and self-contained. Two problems should be fixed before merging:

- In any wave with more than a handful of bugs, the particle caps throw away the **main** fireball, and in big waves they also drop the bugs at the center of the blast. That brings back the original "everything just disappears" complaint, and it is visible in the PR's own screenshots.
- If the player pauses right after bombing, the yard keeps shaking and stays flashed and zoomed under the Paused overlay.

The PR is two commits on top of current `main`: `src/blast.ts` (new, 630 lines), `src/main.ts` (+30/−3), and 14 screenshots. GitHub reports it as mergeable, and no CI checks are reported. I ran `npm ci` and `npx tsc --noEmit`, which passed. I didn't re-run the sims. I ran the branch in a local Vite dev server with Playwright at 390×844, and ran a copy of `blast.ts` under `tsx` with its lists exposed, so I could count what survives the caps.

### 🔴 Blocking

#### 1. The caps evict the main blast first, and in big waves the bugs at the center

`pushCapped` (`src/blast.ts:140-143`) drops the **oldest** item once a list is full. `bombBlast` (`src/blast.ts:312-355`) pushes the main burst first, then up to 10 mini-bursts, then the flung bodies in nearest-first order. So whatever matters most is always the first thing to go.

- **Puffs (cap 90).** On the phone, the main burst adds 24 puffs (13 fire and 11 smoke). Each killed mini-burst adds 12, so 10 of them add 120. With 10 or more bugs outside the 60 px core, all 24 main puffs are evicted before the first frame is drawn. I counted this directly:

  | Scenario (phone lane) | Main fire puffs left | Main scorch after 1.5 s |
  |---|---|---|
  | 8 bugs, all in one knot | 13 of 13 | ✅ |
  | 17 bugs (the PR's screenshot wave) | **0 of 13** | ✅ |
  | 40 bugs | **0 of 13** | ❌ evicted |

  The PR's own frames show it. In `phone-390x844-t0160ms.png`, `t0320ms.png`, and `desktop-1440x900-t0160ms.png`, the small bursts on the outlying bugs have fireballs, but the main blast at the fence is only rings, clods, and a faint haze.
- **Flung bodies (cap 32).** The killed bugs are already dead in `GameState`, so when a flung copy is evicted, that bug just disappears. Because the list is sorted nearest-first, the evicted ones are the bugs at the heart of the blast. With 40 killed bugs (a knot of 8 at the fence plus 32 spread out), **7 of the 8 knot bugs vanish**. That's the original bug report, now limited to big waves.
- **Marks (cap 40).** One main scorch, 10 mini scorches, and one splat per killed bug go over 40 once about 30 bugs are killed. The main scorch is the oldest mark, so it's evicted first.
- **Bits (cap 220).** The main burst adds 41 bits and 10 mini-bursts add 170. Survivor sparks (6 each) and landing goo (7 or 20 each) then push out the main clods mid-flight.

**Suggested fix:** budget the burst before spawning, instead of evicting after.
- Give the main burst a reserved share, for example by pushing it last, or by keeping separate caps for main and mini puffs.
- Scale the mini-burst counts by the space that's left, for example `const room = (MAX_PUFFS - puffs.length - mainPuffs) / MINI_BLASTS`.
- For `flung`, skip the farthest bodies when the list is full instead of shifting out the nearest. They could get just a splat.
- For `marks`, evict the oldest splat rather than the oldest mark, or give splats their own cap.
- A small test that calls `bombBlast` with 40 bugs and checks that the main puffs, the main scorch, and the nearest bodies survive would lock this in. The module runs under `tsx` without a DOM.

#### 2. The yard keeps shaking, and stays flashed and zoomed, while paused

`stepBlasts` is skipped while the game is paused, counting down, or behind a notice (`src/main.ts:228`), so `shake` and `flash` freeze at whatever values they had. But `draw()` still calls `blastShake()` every frame (`src/main.ts:467`), and `blastShake` draws a fresh `rand(-amp, amp)` offset each call (`src/blast.ts:436-440`). The result:

- The yard keeps shaking behind the "Paused" overlay for as long as the game stays paused.
- It keeps shaking through the whole 3 s resume countdown.
- The yard stays zoomed in (about 1.06×), with the banner clipped.
- `drawBlastFlash` keeps a frozen cream wash over everything.

To trigger it, press Space or tap ⏸ within about 0.45 s of a bomb. This is likely when a player bombs at a panic moment and then pauses to look. A tab switch pauses the game the same way.

I reproduced this in the browser. I paused 90 ms after a blast and grabbed the canvas 4 times, 150 ms apart: all 4 frames were different, and frames 3 s into the pause were still different. As a control, pausing without a blast gave identical frames. Since reduced-motion players have `shake = 0`, they only get the frozen flash.

**Suggested fix:** let `flash` and `shake` decay in real time outside the freeze, and freeze only the particles. Alternatively, compute the offset once in `stepBlasts` and have `blastShake()` return that stored value, with zero offset and zoom 1 while paused. Drop the frozen flash in either case.

### 🟡 Important

1. **The main blast is clamped away from where bugs are bombed.** `blastCenter` clamps `y` to 140 to `FENCE_Y - 30` (518) (`src/blast.ts:172-175`), but bugs spawn at y = 36 and press on until `HOUSE_Y` (690), so a bug can be as low as about y = 675. The most common time to bomb is when bugs have broken through and are chewing the house. In that case the main fireball lands on the fence line, about 150 px above them. Early in a wave it lands about 100 px below the bugs instead. The comment says this is done to keep the blast "on the lawn above the house", but the result is the "blast on empty grass" problem the knot search was meant to fix.
   - **Suggestion:** clamp to the yard instead, for example `Math.max(50, Math.min(HOUSE_Y - 10, y))`. If the fireball over the house art is the concern, fade the ground scorch there instead of moving the blast.

2. **Reduced motion and repeated flashes.**
   - **The flash can repeat quickly.** `bombBlast` resets `flash = 1` and `shake` to full on every bomb (`src/blast.ts:315-316`). Against a boss (bombs only do 40 damage to bosses), pressing B repeatedly is a normal tactic. That gives several full-screen flashes per second at up to 55% cream over the yard. WCAG's general flash guideline is no more than 3 per second.
     - **Suggestion:** skip the flash (and don't re-arm the shake) if the last bomb was less than about 0.4 s ago. Use `flash = Math.max(flash, …)` rather than resetting it.
   - **Reduced motion still has a lot of motion.** It only drops the shake and halves the flash. Flung bugs still spin at 9 to 16 rad/s (about 2.5 turns a second) for about 150 px, and the rings still sweep the yard. Those are the movements most likely to bother players who set the preference.
     - **Suggestion:** under reduced motion, no flash, no spin (`vr = 0`), a short drop instead of a throw, and rings that fade in place.
   - **The preference is read once, when the module loads** (`src/blast.ts:102`). Use a `MediaQueryList` and read `.matches` when the bomb goes off, so changing the OS setting takes effect without a reload.

3. **Per-frame garbage on phones while marks fade.**
   - **`drawBlastGround` (`src/blast.ts:443-501`) allocates on every frame.** For each mark, every frame, it builds two closures (`at` and `blob`), and every `at()` call returns a new tuple. A splat draws two blobs (the rim and the fill), which is about 28 tuples, and a scorch about 22. With 40 marks, that's about 1,000 or more short-lived arrays per frame, or about 60,000 per second, for the 7 s a scorch lasts. On low-end Android that is the kind of steady garbage that causes GC hitches mid-wave.
     - **Suggestion:** the lobes never change, so build each mark's outline once as a `Path2D` (or a flat `Float32Array` of points) when the mark is created. Rebuild it in `remapBlasts`, and use `ctx.fill(path)` per frame.
   - **`drawBlastAir` does extra work per debris piece** (`src/blast.ts:528-549`). Each of the up to 220 non-ember pieces costs a `save()`/`translate`/`rotate`/`restore()` plus its own shadow path.
     - **Suggestion:** use `ctx.setTransform(...)` with a reset afterward, and batch all debris shadows into one path and one `fill()`, the same way the embers are already batched.

### 🟢 Minor

- **The shake moves the HUD banner.** The chapter banner is drawn inside the shake and zoom transform: `drawYard` calls `drawBanner` at `src/main.ts:583`, and on wide screens it's called again at `src/main.ts:488`. While shaking, the title slides partly off the top of the canvas. You can see the title cut off in `phone-390x844-t0060ms.png` and `desktop-1440x900-t0160ms.png`. Draw the banner after the `ctx.restore()`, or apply the shake only to the ground and air layers.
- **Debris and splats leave the lane and cover the banner.** Flung bugs launched from near the top fly over the title. In `phone-390x844-t3000ms.png`, a green splat sits on "Quarry Road · The Creek" and a red one is half off the left edge. Clamp landing positions to the lane and below the banner (about y ≥ 40), or bounce the sideways velocity off the lane edges.
- **The rings draw over the house.** They're drawn in `drawBlastAir`, after the house, so the large outer ring crosses the roof and the house health bar (`desktop-1440x900-t0320ms.png`, `phone-390x844-t0320ms.png`). They're meant to lie on the ground, so drawing them in `drawBlastGround` would put them under the house and fences.
- **Wide-lane sizing also grows vertically.** The main burst uses `1.3 * sqrt(laneScale())` (`src/blast.ts:314`), and `burst` multiplies that by `pieceScale()` for both axes. At 1440×900, the rings and fireball are about 1.54× taller than on the phone, but the yard is the same height. This is the same problem raised for ranges in the PR #25 review. Scale only the x radius by the lane, and size everything else with `pieceScale()`.
  - Related: `blastCenter`'s 90 px knot search (`src/blast.ts:160-164`) and the 60 px mini-burst threshold (`src/blast.ts:327`) use plain `Math.hypot`. `laneDist` from `yard.ts` would keep them consistent with gameplay on desktop.
- **Effects carry over between games and waves.** Nothing clears the blast lists. After **New game** (`src/main.ts:1600`), or when starting the next wave quickly, leftover scorches, splats, and any still-flying bodies from the previous yard show for up to 7 s. Add a `clearBlasts()` export and call it on reset and in the wave-start path.
- **Hidden bugs still get effects.** Bugs that can't be seen still get a burst, sparks, or a splat: underground Rumblers (`dug`) and buried cicadas (`buryTimer > 0`). `drawPaintedBug` draws nothing for a dug Rumbler, so a splat appears from empty ground. Skip these in `bombBlast`, or only give them a scorch.
- **`remapBlasts` only moves x.** Sizes, velocities, and `pieceScale` aren't updated when the yard switches between phone and wide mid-effect. That's fine for a 1–2 s effect, but the scorch marks keep their old size for up to 7 s.
- **Small allocations.** `blastShake()` returns a new object every frame even when idle; a shared `{ x: 0, y: 0, zoom: 1 }` would avoid that. `pushCapped` creates each particle object before possibly evicting one, using `shift()`, which is O(n). Fixing the caps with a budget (blocking item 1) mostly removes both.

### 🎉 What works well

- **Drawing the gradients only once** (`blastSprites`) and reusing them each frame is the right way to get glow and fire cheaply on phones. Filtering the lists in place also avoids new arrays per frame.
- **Purely cosmetic and safe for the sims.** Using `Math.random` leaves the game's seeded rolls untouched, nothing writes to `GameState`, and the `bugBombs < spent` check means a failed bomb (none left, or not mid-wave) does nothing.
- **Bug deaths look like bug deaths.** Reusing `drawPaintedBug` for flung bodies, big bugs swelling and popping, and colour-matched splats with a dark rim all look good. The delayed wave reaching far bugs later is a nice touch.
- **Layout.** Freezing with the yard (apart from the shake issue) and remapping effects on a lane resize fit the existing phone and desktop layout handling well.

I left the code unchanged. The Vite dev server is still running in tmux session `swarm-pr26-dev`, and the Playwright and `tsx` check scripts are in `/tmp`, outside the repo.
