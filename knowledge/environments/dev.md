---
type: AWS Environment
title: Dev stage
description: SwarmSeasonDevStack, the live development game stage at https://dev.swarmseasons.com with its own accounts and cloud saves.
resource: https://dev.swarmseasons.com
tags: [aws, environments, dev]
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
    resource: AWS account 759256059140, CloudFormation stack SwarmSeasonDevStack in us-east-1, queried 2027-01-01
    title: Live SwarmSeasonDevStack
---

`SwarmSeasonDevStack` in `us-east-1` serves the game at https://dev.swarmseasons.com. On 2027-01-01 the stack status was `UPDATE_COMPLETE`, last updated `2027-01-01T18:31:38Z`.[^aws-live] It has its own private S3 bucket, CloudFront distribution, ACM certificate, Route 53 aliases, [player pool](../datasets/player-pool.md) `swarm-season-dev-players`, [PlayerSaves](../datasets/player-saves-table.md) table, and [save API](../apis/save-api.md).[^infra-readme] Each deploy uploads `dist/` plus a generated `account-config.json`, which is what turns sign-in on for this host.[^infra-readme]

The pool and saves table use the DESTROY removal policy.[^stack] Deleting the stack, or deploying it without the accounts code, deletes every account and cloud save on dev. Check `npm run infra:diff:dev` for `[-]` removals before a deploy.[^agents]

Dev is the first step of the [promotion order](../playbooks/promote-stage.md). Deploy it with `npm run infra:deploy:dev` only when Peter asks or approves.[^agents]

# Live identifiers

| Output or resource | Value on 2027-01-01 |
|---|---|
| Site URL | `https://dev.swarmseasons.com`[^aws-live] |
| CloudFront URL | `https://d1o88383ccbekf.cloudfront.net`[^aws-live] |
| Site bucket | `swarmseasondevstack-sitebucket397a1860-d6nyhxiee1gd`[^aws-live] |
| User pool | `us-east-1_I9MoePMFA` (`swarm-season-dev-players`)[^aws-live] |
| App client | `4ch9hn5t6f1rdai4ursgs4co30`[^aws-live] |
| Auth domain | `swarm-season-dev-players.auth.us-east-1.amazoncognito.com`[^aws-live] |
| Save API | `https://az3yj29fre.execute-api.us-east-1.amazonaws.com`[^aws-live] |
| Auth providers | `email only`[^aws-live] |
| `account-config.json` | Served, with pool `us-east-1_I9MoePMFA`[^aws-live] |

[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^stack]: infra/lib/swarm-season-stack.ts
[^agents]: Swarm Seasons agent guide
[^aws-live]: Live SwarmSeasonDevStack
