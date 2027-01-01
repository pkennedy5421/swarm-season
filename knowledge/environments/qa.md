---
type: AWS Environment
title: QA stage
description: SwarmSeasonQaStack, the QA game stage for https://qa.swarmseasons.com, defined in CDK and created only on an approved first deploy.
resource: https://qa.swarmseasons.com
tags: [aws, environments, qa]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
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
---

`SwarmSeasonQaStack` in `us-east-1` is a copy of the [dev stage](dev.md) for https://qa.swarmseasons.com, with its own bucket, distribution, certificate, DNS records, [player pool](../datasets/player-pool.md) `swarm-season-qa-players`, [PlayerSaves](../datasets/player-saves-table.md) table, and [save API](../apis/save-api.md). The README states that the stack is not created until a first deploy is approved, and that the Cognito domain prefix `swarm-season-qa-players` must still be free.[^infra-readme] This bundle has not checked the live AWS account, so confirm the stack's state there.

Like dev, the pool and saves table use the DESTROY removal policy.[^stack]

QA comes second in the [promotion order](../playbooks/promote-stage.md): deploy it only after dev, and only after `npm run test:qa` passes. Run `npm run infra:deploy:qa` only when Peter asks or approves.[^agents]

[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^stack]: infra/lib/swarm-season-stack.ts
[^agents]: Swarm Seasons agent guide
