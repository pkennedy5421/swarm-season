---
type: Policy
title: Save migrations
description: The rules for changing the save format so that every older save upgrades in order without losing progress, Credits, items, or purchases.
tags: [saves, migrations, policy]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
sources:
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: mobile-release
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/mobile-release.md
    title: Mobile release (Android and iOS)
---

# Rules

1. When the saved data changes, increase `SAVE_VERSION` in `src/data.ts` by exactly one, and add a chained migration to `migrateSave` in `src/game.ts`.[^agents]
2. Keep every earlier migration, so each older save upgrades in order to the current version. Each migration runs only once.[^agents]
3. Check the latest `main` before you change the version. If another change lands a new version first, rebase and renumber your migration to follow it, and update the version history comment and the simulations that pin the version.[^agents]
4. Keep existing progress, Credits, items, yard layout, and purchase records. Never reset a save to handle a schema change.[^agents]
5. Keep `SAVE_KEY` (`swarm-season-save`) and use `src/save.ts` for persistence. Keep its protections for unreadable saves, saves from newer versions, write errors, and other tabs.[^agents]
6. Keep the Capacitor origin settings (`server.hostname`, `androidScheme`, `iosScheme`) unchanged, or app players lose their saves.[^mobile-release]

The steps are in [Add a save version](../playbooks/add-save-version.md). The format and its history are in [Game save](../datasets/game-save.md).

[^agents]: Swarm Seasons agent guide
[^mobile-release]: Mobile release (Android and iOS)
