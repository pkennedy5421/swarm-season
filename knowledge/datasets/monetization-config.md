---
type: Configuration
title: Monetization config
description: The RevenueCat and AdMob identifiers in src/monetization/config.ts; on 2027-01-01 the checkout still used the Test Store, placeholder store keys, and Google test ad IDs.
resource: https://github.com/pkennedy5421/swarm-season/blob/main/src/monetization/config.ts
tags: [monetization, revenuecat, admob]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: config
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/src/monetization/config.ts
    title: src/monetization/config.ts
  - id: monetization-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/monetization.md
    title: Purchases and ads (Android and iOS)
---

All RevenueCat keys, product IDs, entitlements, AdMob IDs, and ad limits live in `src/monetization/config.ts`.[^monetization-doc] The RevenueCat and AdMob dashboards were not readable from this workspace, so this page records only what the checkout contains.

# Checkout on 2027-01-01

| Setting | Value in the checkout |
|---|---|
| `revenueCat.useTestStore` | `true`[^config] |
| `revenueCat.iosApiKey` | `appl_REPLACE_WITH_REVENUECAT_IOS_KEY`[^config] |
| `revenueCat.androidApiKey` | `goog_REPLACE_WITH_REVENUECAT_ANDROID_KEY`[^config] |
| AdMob app and unit IDs | Google's public test IDs, publisher `3940256099942544`[^config] |
| `admob.testing` | `true`[^config] |

`npm run monetization:release-check` fails while this configuration is in place, including while `useTestStore` is on.[^monetization-doc] A store build needs real `appl_` and `goog_` keys, real AdMob IDs, and both testing flags off. See [Mobile release](../playbooks/mobile-release.md) and [Purchases](../policies/purchases.md).

# Not checked

- Whether a RevenueCat project already has App Store or Play apps, products, or a published paywall.
- Whether AdMob apps and real ad units already exist.

[^config]: src/monetization/config.ts
[^monetization-doc]: Purchases and ads (Android and iOS)
