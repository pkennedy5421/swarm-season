---
type: Metric
title: Difficulty win rates
description: The share of simulated waves that idle, casual, and active bots win in each wave band, checked against fixed targets on Normal difficulty.
tags: [difficulty, simulations, balance]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
sources:
  - id: sim-difficulty
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/scripts/sim-difficulty.mjs
    title: scripts/sim-difficulty.mjs
---

# Definition

For each wave in a band, `scripts/sim-difficulty.mjs` plays the wave with three bots that spend the same earned Credits: **idle** (no aiming strategy), **casual** (`look: 40`, `spread: 50`, firing 84 of every 120 ticks), and **active** (`look: 15`, `spread: 14`, always firing). The win rate is the share of trials the bot wins, 6 trials per wave by default. The band value is the average over its waves.[^sim-difficulty] The targets apply to Normal difficulty.[^sim-difficulty]

The script is the computation. No attested executor or attester exists yet, so this bundle does not store a computation. Run `npx tsx scripts/sim-difficulty.mjs`, or use `--report` to print without enforcing targets.[^sim-difficulty]

# Bands

| Band | Waves |
|---|---|
| Campaign 1-15 | 4-15 |
| Campaign 16-30 | 16-30 |
| Campaign 31-50 | 31-50 (with the wall at 35-39) |
| Spring Rematch, Summer, Autumn, Winter | 51-100, 51-100, 101-150, 151-200 |
| Summer, Autumn and Winter Rematch | 101-150, 151-200, 201-250 |
| Weekly boss, by season | Every 10th wave of the season |
| Long Night | 2-30, every 2nd night |

These come from the `BANDS` table in the script.[^sim-difficulty]

# Targets

| Check | Fails when |
|---|---|
| Any wave | Active wins less than 50%, or a run never finishes |
| Waves 1-15 | Idle wins more than 60%, or active less than 90% |
| Waves 16-30 | Idle wins more than 10%, or casual more than 96% |
| Waves 31-50 | Casual wins more than 78% |
| Waves 35-39 | Casual never wins, or active wins less than 80% |
| Waves 16-30, waves 31-50, each later season, and each Rematch band | Active wins less than 80% |
| Rematches, weekly boss, and each later season | Idle wins more than 10% |
| Weekly boss bands | Active wins less than 70% |
| Summer, Autumn, Winter | Casual wins more than 5 points above the season before |
| Spring Rematch | Casual more than 12 points above waves 31-50, or active keeps more than 5 points more house |
| Long Night | Idle wins more than 45% |

All thresholds are from the failure checks at the end of the script.[^sim-difficulty] The [QA promotion suite](../playbooks/qa-promotion-suite.md) runs them, and [economy pacing](economy-pacing.md) covers the companion Credit targets.

[^sim-difficulty]: scripts/sim-difficulty.mjs
