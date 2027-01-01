---
type: Playbook
title: "Release: build the Android and iOS store apps"
description: Use this playbook when preparing a signed Google Play or App Store build of the Capacitor apps.
tags: [mobile, release, capacitor, playbook]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
sources:
  - id: mobile-release
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/mobile-release.md
    title: Mobile release (Android and iOS)
  - id: monetization-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/monetization.md
    title: Purchases and ads (Android and iOS)
  - id: accounts-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/accounts.md
    title: Player accounts and cloud saves
---

# Trigger

Peter wants a store build. Do not submit a listing from the repo.[^mobile-release]

# Steps

1. In `src/monetization/config.ts`, set `revenueCat.useTestStore` to `false`, fill in the real `appl_` and `goog_` keys and the AdMob app and unit IDs, and set `admob.testing` to `false`.[^monetization-doc]
2. Run `npm run monetization:release-check`. It fails on placeholder, test, or malformed keys and IDs, on `admob.testing` being on, and on non-https legal URLs.[^monetization-doc]
3. Choose the account config with `npm run account:native-config -- guest` or `-- prod`. A store release must be guest-only or `prod`.[^accounts-doc]
4. Bump Android `versionCode` and `versionName` in `android/app/build.gradle`, and iOS Version and Build in Xcode.[^mobile-release]
5. Android: with `android/keystore.properties` and the upload keystore in place (never committed), run `npm run android:bundle` to produce a signed `app-release.aab`.[^mobile-release]
6. iOS: run `npm run ios:release-sync`, then archive in Xcode. A Release build also runs the packaged monetization check.[^mobile-release]
7. Before submitting, the owner must fill in the placeholder Terms fields (developer name, mailing address, governing state) in `site/terms.html` and `site/privacy.html`.[^mobile-release]

Related: [Purchases](../policies/purchases.md), [Ads](../policies/ads.md), and [Change approval](../policies/change-approval.md).

[^mobile-release]: Mobile release (Android and iOS)
[^monetization-doc]: Purchases and ads (Android and iOS)
[^accounts-doc]: Player accounts and cloud saves
