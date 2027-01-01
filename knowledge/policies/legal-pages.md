---
type: Policy
title: Legal pages
description: The Terms of Use and Privacy Policy must stay accurate and published at swarmseasons.com; the checkout still has unconfirmed legal fields, and the live pages lagged the checkout on 2027-01-01.
status: draft
tags: [legal, privacy, terms, policy]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: terms
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/site/terms.html
    title: site/terms.html
  - id: privacy
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/site/privacy.html
    title: site/privacy.html
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: mobile-release
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/mobile-release.md
    title: Mobile release (Android and iOS)
  - id: live-terms
    resource: https://swarmseasons.com/terms
    title: Live Terms of Use on 2027-01-01
  - id: live-privacy
    resource: https://swarmseasons.com/privacy
    title: Live Privacy Policy on 2027-01-01
---

This page is a draft because the owner has not confirmed the remaining legal fields.

The store listings, the in-app Store, and the RevenueCat paywall link to https://swarmseasons.com/terms and https://swarmseasons.com/privacy. Keep those paths, keep both pages accurate when purchases, ads, saves, or data handling change, and update their effective dates.[^agents][^mobile-release] Deploy them with the [home site](../environments/site.md) only when Peter asks or approves.[^agents]

# Checkout on 2027-01-01

`site/terms.html` still contains `[DEVELOPER LEGAL NAME — TO BE CONFIRMED]`, `[MAILING ADDRESS — TO BE CONFIRMED]`, and `[GOVERNING STATE — TO BE CONFIRMED]`. `site/privacy.html` still contains the legal-name and mailing-address placeholders.[^terms][^privacy] The mobile-release doc says the owner must fill those fields before a store submission.[^mobile-release]

# Live pages on 2027-01-01

The live Terms still show `[GOVERNING STATE — TO BE CONFIRMED]`. They name the other party as "the developer of Swarm Season" and give `contact@13thsun.com` for contact. They do not show the legal-name or mailing-address placeholders.[^live-terms]

The live Privacy Policy shows no `TO BE CONFIRMED` placeholders. It also names "the developer of Swarm Season", uses the product name Swarm Season rather than Swarm Seasons, and says there are no accounts.[^live-privacy] That live text does not match the current checkout privacy page, which uses Swarm Seasons and still has the legal-name and mailing-address placeholders.[^privacy]

Until the site stack is redeployed from a checkout whose legal fields are filled, treat the live pages and the repo pages as different documents.

[^terms]: site/terms.html
[^privacy]: site/privacy.html
[^agents]: Swarm Seasons agent guide
[^mobile-release]: Mobile release (Android and iOS)
[^live-terms]: Live Terms of Use on 2027-01-01
[^live-privacy]: Live Privacy Policy on 2027-01-01
