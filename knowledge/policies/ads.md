---
type: Policy
title: Ads
description: When the native apps may show interstitial and rewarded AdMob ads, and how ads change for players under 13.
tags: [monetization, admob, ads, policy]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: monetization-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/monetization.md
    title: Purchases and ads (Android and iOS)
  - id: monetization-config
    resource: /datasets/monetization-config.md
    title: Monetization config
---

# Interstitials

1. Show one only after a level ends, when the player presses a button that starts the next wave or switches into another playable mode. Never during a wave, on the resume screen, or while the age question or consent form is up.[^monetization-doc]
2. Count finished levels per mode. After every 5th finished level in that mode, show at most one interstitial, and at most one every 4 minutes.[^monetization-doc]
3. A replay of the wave just finished does not count as a finished level.[^monetization-doc]
4. Remove ads and Pro stop every interstitial. Rewarded ads stay available because the player chooses each one.[^monetization-doc]

# Rewarded ads

- Watch an ad pays 300 Credits × the season multiplier, or 10% of the wave's clear bonus if that is more (rounded to 50), up to 5 per UTC day.[^monetization-doc]

# Age and consent

- Nothing asks for consent or requests an ad until the age question is answered.[^monetization-doc]
- Under 13: child-directed treatment, a G maximum rating, non-personalized requests, and no UMP form, ATT prompt, or Privacy choices button.[^monetization-doc]
- 13 and older: ads capped at Parental Guidance, with Google's UMP form where required and then Apple's ATT prompt on iOS.[^monetization-doc]
- `admob.testing` stays `true` until real ad unit IDs are in place.[^monetization-doc] On 2027-01-01 the checkout still used Google's test AdMob IDs and `admob.testing: true`; see [Monetization config](../datasets/monetization-config.md).[^monetization-config]

Related: [Purchases](purchases.md) and [Accounts and age](accounts-age.md).

[^monetization-doc]: Purchases and ads (Android and iOS)
[^monetization-config]: Monetization config
