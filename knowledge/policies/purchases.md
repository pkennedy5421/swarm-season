---
type: Policy
title: Purchases
description: How in-app purchases grant Credits and entitlements exactly once, and why purchased Credits are never dropped.
tags: [monetization, revenuecat, purchases, policy]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: monetization-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/monetization.md
    title: Purchases and ads (Android and iOS)
  - id: accounts-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/accounts.md
    title: Player accounts and cloud saves
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: monetization-config
    resource: /datasets/monetization-config.md
    title: Monetization config
---

Purchases and ads run only in the native apps, through RevenueCat and AdMob. The web build hides the Store tab.[^agents] All product IDs, keys, and amounts are in `src/monetization/config.ts`.[^monetization-doc] On 2027-01-01 that file still used the Test Store and placeholder store keys; see [Monetization config](../datasets/monetization-config.md).[^monetization-config]

# Rules

1. Grant Credits only from RevenueCat's purchase history (`CustomerInfo.nonSubscriptionTransactions`), keyed by RevenueCat's transaction ID. Store every granted ID in `store.grantedTx`, so replays, retries, launches, and Restore add nothing twice.[^monetization-doc]
2. A pending purchase grants the amount its card showed at purchase time (`store.quotes`), even if the season changes before it clears.[^monetization-doc]
3. Only transactions newer than this install's start are reconciled, so Credit packs bought on another install are not granted again.[^monetization-doc]
4. A cloud-save conflict must never drop purchased Credits. Purchases merge by RevenueCat transaction ID, using the grant recorded in `store.grants` (save v27 and later).[^accounts-doc][^agents]
5. When an account signs in, the store calls `Purchases.logIn(<Cognito user ID>)`. Sign-out and deletion call `Purchases.logOut()`. Purchases wait until the store uses the intended account.[^accounts-doc]
6. Ads stay off while either `no_ads` or `swarm_season_pro` is active. Pro's daily bonus pays once per RevenueCat server day.[^monetization-doc]
7. A store build must not use the RevenueCat Test Store. `npm run monetization:release-check` always fails while `useTestStore` is on or a key starts with `test_`.[^monetization-doc]

Related: [Economy rules](economy.md), [Ads](ads.md), and [Mobile release](../playbooks/mobile-release.md).

[^monetization-doc]: Purchases and ads (Android and iOS)
[^accounts-doc]: Player accounts and cloud saves
[^agents]: Swarm Seasons agent guide
[^monetization-config]: Monetization config
