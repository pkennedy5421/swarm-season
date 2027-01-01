---
type: Playbook
title: "Verify: run the QA promotion suite"
description: Use this playbook before promoting to AWS QA or prod, or after a broad gameplay change.
tags: [testing, simulations, playbook]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: test-qa
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/scripts/test-qa.mjs
    title: scripts/test-qa.mjs
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: last-run
    resource: checkout 1a4cefeae4e3fc3b632792e3f95131d1ef093e41, partial simulation rerun on 2027-01-01
    title: Partial QA simulation rerun on 2027-01-01
---

# Trigger

You are about to deploy [QA](../environments/qa.md) or [prod](../environments/prod.md), or you made a broad gameplay change.[^agents]

# Steps

1. Use Node 22.18 or newer.[^agents]
2. Run `npm run test:qa`.
3. The script runs `npx tsc --noEmit`, then `npm run build`, and stops at the first failure.[^test-qa]
4. It then runs every `scripts/sim-*.mjs` in name order with `npx --yes tsx`, with no flags, so `sim-difficulty.mjs` runs all bands with 6 trials and enforces its targets.[^test-qa]
5. It prints `FAILED: scripts/<name>` for each failing simulation, keeps going, and exits non-zero if any failed.[^test-qa]
6. Fix every failure before promoting. The difficulty and economy targets are in [Difficulty win rates](../metrics/difficulty-win-rates.md) and [Economy pacing](../metrics/economy-pacing.md).

`tsx` is not a project dependency, and plain `node` cannot resolve the extensionless TypeScript imports, so run single simulations with `npx tsx`.[^agents]

On 2027-01-01, `scripts/sim-winter.mjs`, `scripts/sim-economy.mjs`, and `scripts/sim-difficulty.mjs --bands=mid` all passed on checkout `1a4cefe`. The full `npm run test:qa` suite was not run in that check.[^last-run]

[^test-qa]: scripts/test-qa.mjs
[^agents]: Swarm Seasons agent guide
[^last-run]: Partial QA simulation rerun on 2027-01-01
