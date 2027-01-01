---
type: Save Format
title: Game save
description: The versioned JSON save that holds a player's yard, progress, Credits, purchase ledger, and settings.
tags: [saves, migrations, schema]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
sources:
  - id: data-ts
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/src/data.ts
    title: src/data.ts (SAVE_KEY, SAVE_VERSION and version history)
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: accounts-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/accounts.md
    title: Player accounts and cloud saves
  - id: mobile-release
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/mobile-release.md
    title: Mobile release (Android and iOS)
---

The game save is one JSON object stored in `localStorage` under `swarm-season-save`, with a numeric `version` field. The current version is 29.[^data-ts] It holds the yard layout, progress, Credits, items, purchase records, and the `settings` object.[^agents] A signed-in player's whole save is also stored in [PlayerSaves](player-saves-table.md).[^accounts-doc]

In the native apps, every save is also mirrored to native preferences (UserDefaults on iOS, SharedPreferences on Android). At startup `src/boot.ts` copies the mirror back when the WebView save is missing. The app origins `https://localhost` (Android) and `capacitor://localhost` (iOS) must not change, or players lose their saves.[^mobile-release]

Older saves upgrade through chained migrations in `migrateSave` in `src/game.ts`; see [Save migrations](../policies/save-migrations.md) and [Add a save version](../playbooks/add-save-version.md). Persistence goes through `src/save.ts`, which protects against unreadable saves, saves from newer versions, write errors, and other tabs.[^agents] The other local keys are listed in [Local storage keys](local-storage-keys.md).

# Version history

| Version | Change |
|---|---|
| 16 | Paid ledger and Undo[^data-ts] |
| 17 | Per-gun levels[^data-ts] |
| 18 | Tier lines and retired items[^data-ts] |
| 19 | Seasons and Spring Rematch[^data-ts] |
| 20 | Summer and Long Night return[^data-ts] |
| 21 | Autumn, Hail Cannon and Summer Villa[^data-ts] |
| 22 | Arrange grid and unlimited copies[^data-ts] |
| 23 | Winter, Tier IV, Mk IV, Winter Lodge and Drone Controller[^data-ts] |
| 24 | Rematch for every season and the weekly boss[^data-ts] |
| 25 | Player settings (profile, audio, accessibility, gameplay) in one versioned `settings` object[^data-ts] |
| 26 | Swarm Seasons Pro in the store ledger, with Remove ads tracked apart from Pro[^data-ts] |
| 27 | What each purchase granted (`store.grants`), so cloud saves can be merged by transaction[^data-ts] |
| 28 | Per-mode interstitial counts (`store.adLevelsByMode`)[^data-ts] |
| 29 | Checkout IDs for pending Credit-pack quotes (`store.quoteIds`)[^data-ts] |

# Caveats

- A device never loads or overwrites a cloud save from a newer version.[^accounts-doc]
- Purchases from before v27 have no recorded grant amount. v27 migrates them with an empty `store.grants` map and does not invent amounts.[^accounts-doc]

[^data-ts]: src/data.ts (SAVE_KEY, SAVE_VERSION and version history)
[^agents]: Swarm Seasons agent guide
[^accounts-doc]: Player accounts and cloud saves
[^mobile-release]: Mobile release (Android and iOS)
