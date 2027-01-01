---
type: HTTP API
title: Save API
description: The per-stage HTTP API that reads, writes, and deletes a signed-in player's cloud save and account.
tags: [accounts, cloud-saves, api, aws]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: save-api
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/lambda/save-api/index.mjs
    title: infra/lambda/save-api/index.mjs
  - id: stack
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/lib/swarm-season-stack.ts
    title: infra/lib/swarm-season-stack.ts (addAccounts)
  - id: accounts-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/accounts.md
    title: Player accounts and cloud saves
  - id: aws-live
    resource: AWS account 759256059140, SwarmSeasonDevStack and SwarmSeasonQaStack outputs, queried 2027-01-01
    title: Live save API URLs
---

Each game stage has an API Gateway HTTP API named `swarm-season-<stage>-saves`. Every route except `OPTIONS` sits behind a JWT authorizer that accepts ID tokens for the stage's [player pool](../datasets/player-pool.md) app client. The default stage is throttled to 20 requests per second with a burst of 40.[^stack] Its base URL is the stack output `SaveApiUrl`.

On 2027-01-01 the live base URLs were `https://az3yj29fre.execute-api.us-east-1.amazonaws.com` for [dev](../environments/dev.md) and `https://vepmms6a2g.execute-api.us-east-1.amazonaws.com` for [QA](../environments/qa.md). There was no prod API because [prod](../environments/prod.md) was not deployed.[^aws-live]

One Lambda, `SaveApiHandler` (Node.js 22 on Arm, 256 MB, 10 s timeout, no bundled dependencies), handles all routes and stores data in [PlayerSaves](../datasets/player-saves-table.md). Its logs are kept one month.[^stack] The Lambda answers CORS itself, because API Gateway's CORS settings reject the iOS app's `capacitor://` origin. It allows the stage site, the apex on prod, the local dev origins, `capacitor://localhost`, and `https://localhost`.[^stack]

The client rules for when to upload, load, or ask the player live in `src/account/sync.ts` and are described in the accounts doc.[^accounts-doc]

# Routes

| Route | Request | Response |
|---|---|---|
| `GET /save` | None | `{ exists, save?, rev, updatedAt?, deviceId?, summary? }`[^save-api] |
| `PUT /save` | `{ save, baseRev, deviceId, summary }` | `{ rev, updatedAt }`, or 409 `{ conflict: true, current }` when `baseRev` is not the stored revision[^save-api] |
| `DELETE /account` | None | 204 after deleting the save item, then the Cognito user with `AdminDeleteUser`[^save-api] |

# Validation

- `save` must be a non-empty JSON string of at most 300,000 characters, and must parse to an object with a numeric `version`.[^save-api]
- `baseRev` must be a whole number of 0 or more. With 0, the write succeeds only when no revision exists yet, or the stored revision is 0.[^save-api]
- A request without the `sub` and username claims gets 401. An unknown route gets 404, and an unexpected error gets 500 with a generic message.[^save-api]

[^save-api]: infra/lambda/save-api/index.mjs
[^stack]: infra/lib/swarm-season-stack.ts (addAccounts)
[^accounts-doc]: Player accounts and cloud saves
[^aws-live]: Live save API URLs
