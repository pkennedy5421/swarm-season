---
type: Policy
title: Accounts and age
description: Player accounts stay optional and are only for players 13 and older, with the age question asked before any sign-in field.
tags: [accounts, age, privacy, policy]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
sources:
  - id: accounts-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/accounts.md
    title: Player accounts and cloud saves
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
---

# Rules

1. Sign-in stays optional. Without it the game plays fully, with the save on the device.[^agents][^accounts-doc]
2. Accounts are for players 13 and older. The Account panel asks the birth month and year question before any sign-in field appears.[^agents][^accounts-doc]
3. Players under 13 see a guest message and no email, password, Apple, or Google sign-in. A saved session ends on a device whose answer is under 13, and the service refuses sign-up and sign-in for that answer.[^accounts-doc]
4. Sign-in appears only where the host serves `account-config.json`, which means an AWS game stage. A store release must be guest-only or bundle the `prod` config; a leftover `dev` or `qa` config fails the release check.[^accounts-doc][^agents]
5. **Delete account** deletes the cloud save and the Cognito user. The yard on the device stays.[^accounts-doc]
6. After changing accounts code, run `npx tsx scripts/sim-account-sync.mjs` and `npx tsx scripts/sim-account-service.mjs`.[^agents]

Related: [Player user pool](../datasets/player-pool.md), [Save API](../apis/save-api.md), and [Purchases](purchases.md).

[^accounts-doc]: Player accounts and cloud saves
[^agents]: Swarm Seasons agent guide
