---
type: AWS Environment
title: QA stage
description: SwarmSeasonQaStack, the live QA game stage at https://qa.swarmseasons.com with its own accounts and cloud saves.
resource: https://qa.swarmseasons.com
tags: [aws, environments, qa]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: infra-readme
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/README.md
    title: Swarm Seasons AWS hosting (CDK)
  - id: stack
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/lib/swarm-season-stack.ts
    title: infra/lib/swarm-season-stack.ts
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: aws-live
    resource: AWS account 759256059140, CloudFormation stack SwarmSeasonQaStack in us-east-1, queried 2027-01-01
    title: Live SwarmSeasonQaStack
---

`SwarmSeasonQaStack` in `us-east-1` is a copy of the [dev stage](dev.md) for https://qa.swarmseasons.com, with its own bucket, distribution, certificate, DNS records, [player pool](../datasets/player-pool.md) `swarm-season-qa-players`, [PlayerSaves](../datasets/player-saves-table.md) table, and [save API](../apis/save-api.md).[^infra-readme]

On 2027-01-01 the stack was live: status `UPDATE_COMPLETE`, last updated `2026-12-31T20:39:36Z`, and https://qa.swarmseasons.com/account-config.json served pool `us-east-1_SZWWVZaKL`.[^aws-live] The CDK README still says the stack is not created until a first deploy is approved.[^infra-readme] Prefer the live stack state over that sentence.

Like dev, the pool and saves table use the DESTROY removal policy.[^stack] Live deletion protection is off on both.[^aws-live]

QA comes second in the [promotion order](../playbooks/promote-stage.md): deploy it only after dev, and only after `npm run test:qa` passes. Run `npm run infra:deploy:qa` only when Peter asks or approves.[^agents]

# Live identifiers

| Output or resource | Value on 2027-01-01 |
|---|---|
| Site URL | `https://qa.swarmseasons.com`[^aws-live] |
| CloudFront URL | `https://ddnlwrirk8i3w.cloudfront.net`[^aws-live] |
| Site bucket | `swarmseasonqastack-sitebucket397a1860-26mjpidkd9zl`[^aws-live] |
| User pool | `us-east-1_SZWWVZaKL` (`swarm-season-qa-players`)[^aws-live] |
| App client | `525c636pdoere0qmunqbhgkpkg`[^aws-live] |
| Auth domain | `swarm-season-qa-players.auth.us-east-1.amazoncognito.com`[^aws-live] |
| Save API | `https://vepmms6a2g.execute-api.us-east-1.amazonaws.com`[^aws-live] |
| Auth providers | `email only`[^aws-live] |

[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^stack]: infra/lib/swarm-season-stack.ts
[^agents]: Swarm Seasons agent guide
[^aws-live]: Live SwarmSeasonQaStack
