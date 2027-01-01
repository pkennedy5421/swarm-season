---
type: Cognito User Pool
title: Player user pool
description: The Cognito user pool swarm-season-<stage>-players that holds optional player accounts on each AWS game stage.
tags: [accounts, cognito, aws]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: stack
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/lib/swarm-season-stack.ts
    title: infra/lib/swarm-season-stack.ts (addAccounts)
  - id: infra-readme
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/README.md
    title: Swarm Seasons AWS hosting (CDK)
  - id: accounts-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/accounts.md
    title: Player accounts and cloud saves
  - id: aws-live
    resource: AWS account 759256059140, Cognito user pools in us-east-1, queried 2027-01-01
    title: Live Swarm Seasons player pools
---

Each game stage has its own pool, named `swarm-season-<stage>-players`, with a hosted sign-in domain of the same prefix and a public app client `swarm-season-<stage>-game` that has no secret.[^stack] Players sign up with email and a verification code. Apple and Google sign-in are added per stage when their IDs are set under `swarmSeason:<stage>:auth` in `infra/cdk.json`, with secrets in Secrets Manager.[^infra-readme]

The pool uses the Lite feature plan, requires an email, allows self sign-up, and recovers accounts by email only. Passwords need at least 8 characters, a lowercase letter, and a digit.[^stack] Cognito sends codes from its default sender, which allows 50 emails a day. An SES sender is needed before a public launch.[^infra-readme]

On prod the pool has deletion protection and RETAIN. On dev and QA it is DESTROY.[^stack] Accounts are optional and for players 13 and older; see [Accounts and age](../policies/accounts-age.md).[^accounts-doc] A player's save lives in [PlayerSaves](player-saves-table.md), keyed by the pool's `sub`.

# Live pools

On 2027-01-01 only the dev and QA pools existed. Both had deletion protection inactive. No `swarm-season-prod-players` pool existed.[^aws-live]

| Stage | Name | Pool ID | Deletion protection |
|---|---|---|---|
| Dev | `swarm-season-dev-players` | `us-east-1_I9MoePMFA` | `INACTIVE` |
| QA | `swarm-season-qa-players` | `us-east-1_SZWWVZaKL` | `INACTIVE` |
| Prod | `swarm-season-prod-players` | None | Stack not created |

# App client settings

| Setting | Value |
|---|---|
| Auth flows | `userPassword`, `userSrp`[^stack] |
| Token validity | ID and access 1 hour; refresh 365 days[^stack] |
| OAuth | Authorization code grant; scopes `openid`, `email`, `profile`[^stack] |
| Callback URLs | The stage site, `/play` on the apex for prod, the local dev origins, and the app redirect `com.pkennedy.swarmseason://auth`[^stack] |
| Other | `preventUserExistenceErrors` and token revocation on[^stack] |

[^stack]: infra/lib/swarm-season-stack.ts (addAccounts)
[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^accounts-doc]: Player accounts and cloud saves
[^aws-live]: Live Swarm Seasons player pools
