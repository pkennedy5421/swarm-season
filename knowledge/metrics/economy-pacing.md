---
type: Metric
title: Economy pacing
description: Credits earned, Credits on hand, losses, and sim time per season for bots that play the campaign in order, checked against pacing targets.
tags: [economy, credits, simulations, balance]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: sim-economy
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/scripts/sim-economy.mjs
    title: scripts/sim-economy.mjs
  - id: last-run
    resource: checkout 1a4cefeae4e3fc3b632792e3f95131d1ef093e41, npx tsx scripts/sim-economy.mjs on 2027-01-01
    title: sim-economy run on 2027-01-01
---

# Definition

`scripts/sim-economy.mjs` plays the campaign in order like a player: shop, fight, repair after a loss, retry, and earn in The Long Night after a few losses in a row. It reports Credits and time per wave. Time is sim seconds plus a fixed shop time per attempt, and real players take about 2-3 times as long.[^sim-economy] The bots are `active` and `casual`. The casual bot grinds The Long Night when stuck, so it is not held to the all-bought target.[^sim-economy]

The script is the computation. No attested executor or attester exists yet, so this bundle does not store a computation. Run `npx tsx scripts/sim-economy.mjs`, or add `--report` to print without enforcing targets.[^sim-economy]

# Targets

| Target | Value | Intent |
|---|---|---|
| Any bot finishes | Not stuck at a wave | Every bot must reach the end.[^sim-economy] |
| `activeLossesMax` | 20 | Per-gun levels must not make the climb a wall.[^sim-economy] |
| `allBoughtFrom` | Wave 60 | The active bot should not own the whole Shed before Spring Rematch is well under way.[^sim-economy] |
| `minutesToWave41Min` | 45 min | About an hour of sim time to reach the Lance.[^sim-economy] |
| `summerMinutesMin`, `summerPerWave` | 60 min; 15,000 to 40,000 per wave | Summer pays about 25,000 a wave.[^sim-economy] |
| `autumnMinutesMin`, `autumnPerWave` | 90 min; 30,000 to 80,000 per wave | Autumn pays about 50,000 a wave.[^sim-economy] |
| `winterMinutesMin`, `winterPerWave` | 110 min; 50,000 to 130,000 per wave | Winter pays about 85,000 a wave.[^sim-economy] |
| `onHand155Max` | 500,000 | The Winter Lodge and Drone Controller soak up Autumn's surplus early in Winter.[^sim-economy] |
| `winterUnspentShareMax` | 30% | At most this share of Winter's income is left at wave 200.[^sim-economy] |
| Lost wave payout | 10 Chitinium pending pays exactly their drop value | Losing must not pay like winning.[^sim-economy] |

The rules these targets protect are in [Economy rules](../policies/economy.md). The [QA promotion suite](../playbooks/qa-promotion-suite.md) runs this script.

# Last check

On 2027-01-01, `npx tsx scripts/sim-economy.mjs` on checkout `1a4cefe` printed `economy ok`. The active bot finished with 3 losses, 421,358 Credits on hand at wave 155, and 523,851 unspent at wave 200. The casual bot also finished.[^last-run] The 31 December review had recorded failures on older commits; those failures were not present on this run. This is one run, not a standing guarantee.

[^sim-economy]: scripts/sim-economy.mjs
[^last-run]: sim-economy run on 2027-01-01
