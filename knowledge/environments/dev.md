---
type: AWS Environment
title: Dev stage
description: SwarmSeasonDevStack, the live development game stage at https://dev.swarmseasons.com with its own accounts and cloud saves.
resource: https://dev.swarmseasons.com
tags: [aws, environments, dev]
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

`SwarmSeasonDevStack` in `us-east-1` serves the game at https://dev.swarmseasons.com. It is live.[^infra-readme] It has its own private S3 bucket, CloudFront distribution, ACM certificate, Route 53 aliases, [player pool](../datasets/player-pool.md) `swarm-season-dev-players`, [PlayerSaves](../datasets/player-saves-table.md) table, and [save API](../apis/save-api.md) `swarm-season-dev-saves`.[^infra-readme] Each deploy uploads `dist/` plus a generated `account-config.json`, which is what turns sign-in on for this host.[^infra-readme]

The pool and saves table use the DESTROY removal policy.[^stack] Deleting the stack, or deploying it without the accounts code, deletes every account and cloud save on dev. Check `npm run infra:diff:dev` for `[-]` removals before a deploy.[^agents]

Dev is the first step of the [promotion order](../playbooks/promote-stage.md). Deploy it with `npm run infra:deploy:dev` only when Peter asks or approves.[^agents]

[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^stack]: infra/lib/swarm-season-stack.ts
[^agents]: Swarm Seasons agent guide
