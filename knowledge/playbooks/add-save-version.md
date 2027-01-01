---
type: Playbook
title: "Saves: add a save version"
description: Use this playbook when a change adds, removes, or reshapes data stored in the game save.
tags: [saves, migrations, playbook]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
sources:
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: data-ts
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/src/data.ts
    title: src/data.ts (SAVE_VERSION and version history)
---

# Trigger

A change alters what the [game save](../datasets/game-save.md) stores.

# Steps

1. Check the latest `main` for the current `SAVE_VERSION`. It is 29 as of this writing.[^agents][^data-ts]
2. Increase `SAVE_VERSION` in `src/data.ts` by exactly one, and add a line for it to the version history comment above it.[^agents][^data-ts]
3. Add a chained migration to `migrateSave` in `src/game.ts` that runs only once. Keep every earlier migration.[^agents]
4. Keep all progress, Credits, items, yard layout, and purchase records. Do not reset the save.[^agents]
5. Update the simulations that pin the version, and add fixtures to `scripts/fixtures/` as needed.[^agents]
6. Run `npx tsx scripts/sim-save.mjs` and `npx tsx scripts/sim-integration.mjs`.[^agents]
7. If another change lands a new version first, rebase and renumber your migration to follow it.[^agents]

The rules behind these steps are in [Save migrations](../policies/save-migrations.md).

[^agents]: Swarm Seasons agent guide
[^data-ts]: src/data.ts (SAVE_VERSION and version history)
