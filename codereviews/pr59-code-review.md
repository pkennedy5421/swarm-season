## 🔄 Request changes: [PR #59 — Endgame](https://github.com/pkennedy5421/swarm-season/pull/59)

Reviewed remote commit `54df7ce`. I found four issues:

- 🔴 **Weekly rewards can be collected twice.** `game.ts:939` bypasses the weekly lock when already in weekly mode. I reproduced two payouts of 7,410 Credits and two blueprints. The UI guards against this, but the game logic doesn't.
- 🟡 **Weekly rollover rewards the wrong week.** Starting Sunday's boss and finishing Monday marks Monday's new boss as beaten.
- 🟡 **Blueprint prices disagree.** The Shed details quote 4,150 Credits for a Nail Post upgrade that actually costs 2,100, and 90,000 for a Lance upgrade that costs 45,000.
- 🟡 **Live Yard preference is lost.** Entering and leaving the weekly boss permanently enables Live Yard in the campaign, even when previously disabled.

The new `sim-endgame` passes, including save migration and Rematch progression. My targeted checks reproduced all four issues.

No files changed.
## Resolutions

1. **Weekly rewards can be collected twice: fixed.** `enterWeekly` now enforces the weekly lock even when the player is already in weekly mode. As a second guard, settling a weekly win for a week that was already rewarded pays neither the clear bonus nor a blueprint.
2. **Weekly rollover rewards the wrong week: fixed.** The save records the week in which the fight started (`weeklyWeek`), and a win counts for that week. Finishing Sunday's boss on Monday leaves Monday's new boss available.
3. **Blueprint prices disagree: fixed.** The Seed Shed details for Tier and Mk upgrades show the discounted price while a blueprint is available, along with the full price. After the blueprint is spent, they show the full price again.
4. **Live Yard preference is lost: fixed.** The weekly fight no longer overwrites the saved Live Yard preference, including when the fight is retried or reloaded. Live Yard is still active during the fight, and returning to the campaign keeps the player's original setting.

`scripts/sim-endgame.mjs` has regression checks for all four findings.
