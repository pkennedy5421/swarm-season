---
type: Reference
title: Local storage keys
description: The browser localStorage keys that the game writes, and what each one holds.
tags: [saves, accounts, storage]
generated: { by: "grok-build/composer", at: "2027-01-01T19:25:00Z" }
sources:
  - id: data-ts
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/src/data.ts
    title: src/data.ts (SAVE_KEY)
  - id: save-ts
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/src/save.ts
    title: src/save.ts (BACKUP_PREFIX)
  - id: accounts-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/accounts.md
    title: Player accounts and cloud saves
  - id: monetization-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/monetization.md
    title: Purchases and ads (Android and iOS)
---

The game keeps the [game save](game-save.md) and a few separate records in `localStorage`. Each web origin keeps its own keys, so the AWS stages, https://swarm-season.apps.grok.bot, and the apps do not share saves. Sending grok.bot visitors to https://dev.swarmseasons.com does not copy those grok.bot keys onto AWS dev.

| Key | Holds |
|---|---|
| `swarm-season-save` | The game save (`SAVE_KEY`).[^data-ts] |
| `swarm-season-save-backup-<time>` | Backups of unreadable saves and of the yard not kept in a cloud-save choice (`BACKUP_PREFIX`).[^save-ts][^accounts-doc] |
| `swarm-season-sync` | The cloud revision this device last matched and a progress fingerprint.[^accounts-doc] |
| `swarm-season-account` | The account session.[^accounts-doc] |
| `swarm-season-device` | The device ID.[^accounts-doc] |
| `swarm-season-age` | Only the age result, `under13` or `13plus`, outside the game save. The apps also mirror it to native preferences.[^monetization-doc] |

[^data-ts]: src/data.ts (SAVE_KEY)
[^save-ts]: src/save.ts (BACKUP_PREFIX)
[^accounts-doc]: Player accounts and cloud saves
[^monetization-doc]: Purchases and ads (Android and iOS)
