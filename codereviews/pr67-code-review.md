## 🔄 Request changes: [PR #67 — Show an interstitial after every 5 finished levels in each mode](https://github.com/pkennedy5421/swarm-season/pull/67)

Reviewed `addbfbf` against merge base `9f2ba85`. The branch counts completions separately, but it still decides when to show an ad and which counters to reset across all modes.

### 🔴 Blocking — One mode can trigger or clear another mode's ad

`src/monetization/ledger.ts:451–471` checks every counter for eligibility and resets every counter at or above five. `src/monetization/controller.ts:676–718` passes the current mode and wave when checking eligibility, but the ledger ignores them.

I reproduced this with the controller and a fake ad backend:

1. Spring reached five completions one minute after the previous ad. The four-minute cooldown correctly prevented an ad on switching to The Long Night.
2. The first Long Night level ended 245 seconds after the previous ad. With `{ "campaign:1": 5, "longNight": 1 }`, the controller preloaded and showed an ad before night two.
3. In a separate check with Spring and The Long Night both at five, one ad reset both counters to zero.

Use `adModeKey(ctx)` for eligibility and reset only the counter that triggered the ad. Keep `lastInterstitialAt` global. A direct switch should check the outgoing mode before the action changes it. When leaving a mode without starting a wave, explicitly preserve any pending transition instead of scanning all counters on every later start.

**Regression checks:** Switch during cooldown, finish one level in the new mode after cooldown, and expect no preload or ad. With two modes at five, verify that showing one ad preserves the other mode's count and still enforces the global cooldown.

### 🟡 Important — Older Year Two saves seed the wrong season

`src/game.ts:620–621` seeds the v27 counter before the legacy mode conversion at `src/game.ts:652–666`. `adModeKey()` treats the old `yearTwo` name as campaign play.

I migrated a v17 Year Two save at wave 63 with four completed levels. The game correctly resumed Spring Rematch, but the tally went to `campaign:2` (Summer). Finishing one more level produced `{ "campaign:2": 4, "rematch:1": 1 }` and no ad was due.

Move the one-time v27 seeding step after mode normalization. Extend the Year Two case in `scripts/sim-seasons.mjs` with a legacy count of four, verify the fifth completion is due in Spring Rematch, and reload to confirm the migration does not repeat.

### 🟢 Minor — Native players see demo instructions

`src/main.ts:1610–1615` renders the browser demo explanation whenever an interstitial is pending, including on native builds. Keep the neutral wait message for players and limit the demo explanation to `?store-demo`.

### Verification

- Passed on Node 22: `sim-monetization`, `sim-age`, `sim-settings`, `sim-save`, `sim-integration`, `sim-seasons`, `sim-sell`, `sim-house-columns`, and `sim-endgame`. The existing tests cover the age gate, Pro and Remove ads, and independent partial counts, but miss the cooldown crossover and pre-v19 migration cases above.
- TypeScript and an in-memory Vite production build passed with the lockfile's RevenueCat and Haptics dependencies supplied from an isolated npm cache. `git diff --check` passed.
- GitHub reported no CI checks. I did not run a browser walkthrough or test live AdMob, consent forms, or native builds. The wait-panel finding is from code inspection.
