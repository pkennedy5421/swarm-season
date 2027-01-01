---
type: Policy
title: Economy rules
description: The rules that keep Credits, unlocks, and prices fair when the economy is rebalanced or Credits are sold.
tags: [economy, credits, policy]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
sources:
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: monetization-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/monetization.md
    title: Purchases and ads (Android and iOS)
  - id: readme
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/README.md
    title: Swarm Seasons README
---

# Rules

1. Unlocks depend on waves, trophies, and blueprints. Paid Credit packs must not skip them.[^agents] Even the $99.99 pack cannot open a yard, gun, or house tier early.[^monetization-doc]
2. When you rebalance, keep players' existing Credits and refund removed items.[^agents]
3. A player who loses must still be able to continue.[^agents]
4. Grid defenses have no copy limits. Each extra copy costs more, and copies past the free cells wait in the shed. The exceptions are Flood Lights (the two house mounts only), at most three fence rows, and single purchases of fence materials, Spikes, and house upgrades.[^agents]
5. Sell returns 60% of the newest unit's price, and no buy, sell, or Undo loop may create Credits.[^readme]
6. Every Seed Shed card needs a description in `src/shedInfo.ts`. Update it when mechanics or prices change.[^agents]

The pacing targets that the simulations enforce are in [Economy pacing](../metrics/economy-pacing.md). Rules for paid Credits are in [Purchases](purchases.md).

[^agents]: Swarm Seasons agent guide
[^monetization-doc]: Purchases and ads (Android and iOS)
[^readme]: Swarm Seasons README
