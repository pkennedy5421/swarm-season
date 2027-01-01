---
type: DynamoDB Table
title: PlayerSaves
description: One item per signed-in player holding that player's whole game save and its revision number.
tags: [accounts, cloud-saves, dynamodb, aws]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: stack
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/lib/swarm-season-stack.ts
    title: infra/lib/swarm-season-stack.ts (addAccounts)
  - id: save-api
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/lambda/save-api/index.mjs
    title: infra/lambda/save-api/index.mjs
  - id: infra-readme
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/README.md
    title: Swarm Seasons AWS hosting (CDK)
  - id: aws-live
    resource: AWS account 759256059140, DynamoDB tables in us-east-1, queried 2027-01-01
    title: Live PlayerSaves tables
---

`PlayerSaves` is the cloud-save table for optional player accounts. Each game stack ([dev](../environments/dev.md), [QA](../environments/qa.md), [prod](../environments/prod.md)) creates its own copy, and the physical table names are generated per stack.[^infra-readme] The grain is one item per Cognito user: the partition key is the user's `sub`, and there is no sort key.[^stack]

The table uses on-demand (pay-per-request) billing. On prod it has deletion protection and a RETAIN removal policy. On dev and QA the removal policy is DESTROY, so deleting those stacks, or deploying them without the accounts code, deletes every cloud save on that stage.[^stack]

Only the [save API](../apis/save-api.md) Lambda reads and writes the table. Writes use optimistic concurrency: a `PUT /save` must name the revision the device last saw, or it fails with HTTP 409.[^save-api] The item layout follows the [game save](game-save.md) format, stored as one JSON string.

# Live tables

On 2027-01-01 these tables existed in `us-east-1`. Point-in-time recovery was disabled on both. No prod table existed.[^aws-live]

| Stage | Physical table name | Status | Deletion protection |
|---|---|---|---|
| Dev | `SwarmSeasonDevStack-PlayerSaves0A45CE39-BRSS6ASU3RG5` | `ACTIVE`, pay-per-request, key `userId` | Off |
| QA | `SwarmSeasonQaStack-PlayerSaves0A45CE39-AJSSHPG0R593` | `ACTIVE`, pay-per-request, key `userId` | Off |
| Prod | None | Stack not created | — |

# Schema

| Attribute | Type | Description |
|---|---|---|
| `userId` | `S` (partition key) | The Cognito `sub` claim of the signed-in player.[^save-api] |
| `save` | `S` | The whole game save as a JSON string. The API rejects strings over 300,000 characters and saves without a numeric `version`.[^save-api] |
| `rev` | `N` | The revision. Each accepted write sets it to `baseRev + 1`.[^save-api] |
| `updatedAt` | `S` | ISO 8601 time of the last accepted write.[^save-api] |
| `deviceId` | `S` | The writing device's ID, cut to 64 characters.[^save-api] |
| `summary` | `M` | Finite numbers only, from these keys: `season`, `wave`, `credits`, `boughtCredits`, `stars`, `trophies`, `lastActiveAt`, `version`.[^save-api] |

# Caveats

- A fully equipped save is about 11 KB, well under DynamoDB's 400 KB item limit.[^save-api]
- `DELETE /account` deletes the item first, then the Cognito user.[^save-api]

[^stack]: infra/lib/swarm-season-stack.ts (addAccounts)
[^save-api]: infra/lambda/save-api/index.mjs
[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^aws-live]: Live PlayerSaves tables
