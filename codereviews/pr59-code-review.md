## 🔄 Request changes: [PR #59 — Endgame](https://github.com/pkennedy5421/swarm-season/pull/59)

Reviewed remote commit `54df7ce`. I found four issues:

- 🔴 **Weekly rewards can be collected twice.** `game.ts:939` bypasses the weekly lock when already in weekly mode. I reproduced two payouts of 7,410 Credits and two blueprints. The UI guards against this, but the game logic doesn't.
- 🟡 **Weekly rollover rewards the wrong week.** Starting Sunday's boss and finishing Monday marks Monday's new boss as beaten.
- 🟡 **Blueprint prices disagree.** The Shed details quote 4,150 Credits for a Nail Post upgrade that actually costs 2,100, and 90,000 for a Lance upgrade that costs 45,000.
- 🟡 **Live Yard preference is lost.** Entering and leaving the weekly boss permanently enables Live Yard in the campaign, even when previously disabled.

The new `sim-endgame` passes, including save migration and Rematch progression. My targeted checks reproduced all four issues.

No files changed.